using Microsoft.CognitiveServices.Speech;
using Microsoft.CognitiveServices.Speech.Audio;

namespace SpeechToTextApi.Models;

public class TranscriptionSession : IDisposable
{
    public SpeechRecognizer Recognizer { get; }
    public PushAudioInputStream AudioStream { get; }

    public TranscriptionSession(SpeechRecognizer recognizer, PushAudioInputStream audioStream)
    {
        Recognizer = recognizer;
        AudioStream = audioStream;
    }

    public void Dispose()
    {
        Recognizer.Dispose();
        AudioStream.Dispose();
    }
}
