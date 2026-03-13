using System.Collections.Concurrent;
using Microsoft.AspNetCore.SignalR;
using Microsoft.CognitiveServices.Speech;
using Microsoft.CognitiveServices.Speech.Audio;
using SpeechToTextApi.Hubs;
using SpeechToTextApi.Models;

namespace SpeechToTextApi.Services;

public class TranscriptionService
{
    private readonly ConcurrentDictionary<string, TranscriptionSession> _sessions = new();
    private readonly IConfiguration _configuration;
    private readonly IHubContext<TranscriptionHub> _hubContext;
    private readonly ILogger<TranscriptionService> _logger;

    public TranscriptionService(
        IConfiguration configuration,
        IHubContext<TranscriptionHub> hubContext,
        ILogger<TranscriptionService> logger)
    {
        _configuration = configuration;
        _hubContext = hubContext;
        _logger = logger;
    }

    public async Task StartSessionAsync(string connectionId)
    {
        var speechKey = _configuration["AzureSpeech:Key"]
            ?? throw new InvalidOperationException("AzureSpeech:Key is not configured.");
        var speechRegion = _configuration["AzureSpeech:Region"]
            ?? throw new InvalidOperationException("AzureSpeech:Region is not configured.");

        var speechConfig = SpeechConfig.FromSubscription(speechKey, speechRegion);
        speechConfig.SpeechRecognitionLanguage = "en-US";

        var audioFormat = AudioStreamFormat.GetWaveFormatPCM(16000, 16, 1);
        var pushStream = AudioInputStream.CreatePushStream(audioFormat);
        var audioConfig = AudioConfig.FromStreamInput(pushStream);
        var recognizer = new SpeechRecognizer(speechConfig, audioConfig);

        recognizer.Recognizing += async (s, e) =>
        {
            if (e.Result.Reason == ResultReason.RecognizingSpeech)
            {
                await _hubContext.Clients.Client(connectionId)
                    .SendAsync("ReceivePartialTranscript", e.Result.Text);
            }
        };

        recognizer.Recognized += async (s, e) =>
        {
            if (e.Result.Reason == ResultReason.RecognizedSpeech && !string.IsNullOrEmpty(e.Result.Text))
            {
                await _hubContext.Clients.Client(connectionId)
                    .SendAsync("ReceiveFinalTranscript", e.Result.Text);
            }
        };

        recognizer.Canceled += async (s, e) =>
        {
            _logger.LogWarning("Recognition canceled for {ConnectionId}: {Reason} - {Details}",
                connectionId, e.Reason, e.ErrorDetails);
            if (e.Reason == CancellationReason.Error)
            {
                await _hubContext.Clients.Client(connectionId)
                    .SendAsync("ReceiveError", $"Speech recognition error: {e.ErrorDetails}");
            }
        };

        var session = new TranscriptionSession(recognizer, pushStream);

        if (!_sessions.TryAdd(connectionId, session))
        {
            session.Dispose();
            throw new InvalidOperationException("Session already exists for this connection.");
        }

        await recognizer.StartContinuousRecognitionAsync();
        _logger.LogInformation("Started transcription session for {ConnectionId}", connectionId);
    }

    public void PushAudioChunk(string connectionId, byte[] audioData)
    {
        if (_sessions.TryGetValue(connectionId, out var session))
        {
            _logger.LogDebug("Received {Bytes} bytes of audio from {ConnectionId}", audioData.Length, connectionId);
            session.AudioStream.Write(audioData);
        }
        else
        {
            _logger.LogWarning("No session found for {ConnectionId} when pushing audio", connectionId);
        }
    }

    public async Task StopSessionAsync(string connectionId)
    {
        if (_sessions.TryRemove(connectionId, out var session))
        {
            session.AudioStream.Close();
            await session.Recognizer.StopContinuousRecognitionAsync();
            session.Dispose();
            _logger.LogInformation("Stopped transcription session for {ConnectionId}", connectionId);
        }
    }
}
