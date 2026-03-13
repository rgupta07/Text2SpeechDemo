# Real-Time Speech-to-Text Streaming App

A real-time Speech-to-Text web application that captures microphone audio in the browser, streams it over SignalR WebSockets to a .NET backend, and uses Azure AI Speech Services to return live transcription results.

## Architecture

- **Backend** — .NET 10 Web API with SignalR, using the Azure Cognitive Services Speech SDK for continuous recognition
- **Frontend** — Angular 21 standalone app (PWA) with Web Audio API (AudioWorklet) for PCM capture and `@microsoft/signalr` for real-time communication

```
┌──────────────┐  PCM audio (base64)  ┌──────────────────┐  Audio stream   ┌─────────────────┐
│   Angular    │ ──── SignalR WS ───► │  .NET API        │ ─────────────►  │  Azure Speech   │
│   Frontend   │ ◄─── SignalR WS ──── │  (SignalR Hub)   │ ◄──────────── │  Services        │
│              │  transcription text   │                  │  transcription  │                 │
└──────────────┘                      └──────────────────┘                └─────────────────┘
```

## Prerequisites

- [.NET 10 SDK](https://dotnet.microsoft.com/download)
- [Node.js](https://nodejs.org/) (v18+) and npm
- [Angular CLI](https://angular.dev/) (`npm install -g @angular/cli`)
- An [Azure AI Speech Services](https://azure.microsoft.com/en-us/products/ai-services/speech-to-text) resource (key + region)

## Getting Started

### 1. Clone the repository

```bash
git clone <repo-url>
cd Text2SpeechDemo
```

### 2. Configure Azure Speech credentials

Open `api/SpeechToTextApi/appsettings.json` and set your Azure Speech key and region:

```json
{
  "AzureSpeech": {
    "Key": "<YOUR_AZURE_SPEECH_KEY>",
    "Region": "<YOUR_AZURE_SPEECH_REGION>"
  }
}
```

> **Tip:** For local development you can use .NET User Secrets instead of storing credentials in `appsettings.json`:
>
> ```bash
> cd api/SpeechToTextApi
> dotnet user-secrets init
> dotnet user-secrets set "AzureSpeech:Key" "<YOUR_KEY>"
> dotnet user-secrets set "AzureSpeech:Region" "<YOUR_REGION>"
> ```

### 3. Run the API

```bash
cd api/SpeechToTextApi
dotnet run
```

The API will start on `http://localhost:5041` by default. The SignalR hub is available at `/transcriptionHub`.

### 4. Run the Angular frontend

```bash
cd web
npm install
ng serve
```

The app will be available at `http://localhost:4200`.

### 5. Use the app

1. Open `http://localhost:4200` in your browser
2. Click **Record** — grant microphone permission when prompted
3. Speak into your microphone — you'll see partial (gray) and final (black) transcriptions appear in real time
4. Click **Stop** to end the session

## Project Structure

```
Text2SpeechDemo/
├── api/SpeechToTextApi/
│   ├── Hubs/                  # SignalR TranscriptionHub
│   ├── Models/                # TranscriptionSession model
│   ├── Services/              # TranscriptionService (Azure Speech SDK)
│   ├── Program.cs             # App config (SignalR, CORS, DI)
│   └── appsettings.json       # Configuration
├── web/
│   ├── public/
│   │   └── pcm-processor.js   # AudioWorklet processor (Float32 → Int16 PCM)
│   ├── src/
│   │   ├── app/transcriber/   # Main transcriber component
│   │   └── environments/      # Dev/prod API URLs
│   └── angular.json
└── instructions.md
```

## Live Demo

**[https://lively-sea-0ceb61410.2.azurestaticapps.net](https://lively-sea-0ceb61410.2.azurestaticapps.net)**
