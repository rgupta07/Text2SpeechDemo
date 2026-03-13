using Microsoft.AspNetCore.SignalR;
using SpeechToTextApi.Services;

namespace SpeechToTextApi.Hubs;

public class TranscriptionHub : Hub
{
    private readonly TranscriptionService _transcriptionService;
    private readonly ILogger<TranscriptionHub> _logger;

    public TranscriptionHub(TranscriptionService transcriptionService, ILogger<TranscriptionHub> logger)
    {
        _transcriptionService = transcriptionService;
        _logger = logger;
    }

    public async Task StartRecording()
    {
        _logger.LogInformation("StartRecording invoked by {ConnectionId}", Context.ConnectionId);
        await _transcriptionService.StartSessionAsync(Context.ConnectionId);
    }

    public void ReceiveAudioChunk(byte[] audioData)
    {
        _transcriptionService.PushAudioChunk(Context.ConnectionId, audioData);
    }

    public async Task StopRecording()
    {
        _logger.LogInformation("StopRecording invoked by {ConnectionId}", Context.ConnectionId);
        await _transcriptionService.StopSessionAsync(Context.ConnectionId);
    }

    public override async Task OnDisconnectedAsync(Exception? exception)
    {
        _logger.LogInformation("Client disconnected: {ConnectionId}", Context.ConnectionId);
        await _transcriptionService.StopSessionAsync(Context.ConnectionId);
        await base.OnDisconnectedAsync(exception);
    }
}
