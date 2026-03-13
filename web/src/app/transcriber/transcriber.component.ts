import { Component, OnDestroy, signal } from '@angular/core';
import * as signalR from '@microsoft/signalr';
import { environment } from '../../environments/environment';

@Component({
  selector: 'app-transcriber',
  standalone: true,
  template: `
    <div class="transcriber">
      <h1>Real-Time Speech-to-Text</h1>

      <div class="controls">
        <button (click)="startRecording()" [disabled]="isRecording()">Record</button>
        <button (click)="stopRecording()" [disabled]="!isRecording()">Stop</button>
      </div>

      <div class="transcript-area">
        <h2>Transcript</h2>
        <p class="final-transcript">{{ finalTranscript() }}</p>
        <span class="partial-transcript">{{ partialTranscript() }}</span>
      </div>
    </div>
  `,
  styles: [`
    .transcriber {
      max-width: 700px;
      margin: 2rem auto;
      padding: 2rem;
      font-family: sans-serif;
    }
    .controls {
      display: flex;
      gap: 1rem;
      margin-bottom: 1.5rem;
    }
    button {
      padding: 0.75rem 1.5rem;
      font-size: 1rem;
      border: none;
      border-radius: 6px;
      cursor: pointer;
      color: #fff;
    }
    button:first-child {
      background: #28a745;
    }
    button:last-child {
      background: #dc3545;
    }
    button:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
    .transcript-area {
      border: 1px solid #ddd;
      border-radius: 8px;
      padding: 1.5rem;
      min-height: 150px;
      background: #fafafa;
    }
    .final-transcript {
      color: #333;
      line-height: 1.6;
    }
    .partial-transcript {
      color: #888;
      font-style: italic;
    }
  `]
})
export class TranscriberComponent implements OnDestroy {
  private connection: signalR.HubConnection;
  private audioContext: AudioContext | null = null;
  private mediaStream: MediaStream | null = null;
  private workletNode: AudioWorkletNode | null = null;

  isRecording = signal(false);
  finalTranscript = signal('');
  partialTranscript = signal('');

  constructor() {
    this.connection = new signalR.HubConnectionBuilder()
      .withUrl(`${environment.apiUrl}/transcriptionHub`)
      .withAutomaticReconnect()
      .build();

    this.connection.on('ReceivePartialTranscript', (text: string) => {
      this.partialTranscript.set(text);
    });

    this.connection.on('ReceiveFinalTranscript', (text: string) => {
      this.finalTranscript.update(prev => prev ? `${prev} ${text}` : text);
      this.partialTranscript.set('');
    });

    this.connection.on('ReceiveError', (error: string) => {
      console.error('Server error:', error);
    });

    this.connection.start().catch(err => console.error('SignalR connection error:', err));
  }

  async startRecording(): Promise<void> {
    try {
      await this.connection.invoke('StartRecording');

      this.audioContext = new AudioContext({ sampleRate: 16000 });
      await this.audioContext.audioWorklet.addModule('pcm-processor.js');

      this.mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          sampleRate: 16000,
        }
      });

      const source = this.audioContext.createMediaStreamSource(this.mediaStream);
      this.workletNode = new AudioWorkletNode(this.audioContext, 'pcm-processor');

      this.workletNode.port.onmessage = (event: MessageEvent) => {
        const pcmBuffer: ArrayBuffer = event.data;
        const uint8 = new Uint8Array(pcmBuffer);
        const base64 = this.uint8ToBase64(uint8);
        this.connection.send('ReceiveAudioChunk', base64);
      };

      source.connect(this.workletNode);
      this.workletNode.connect(this.audioContext.destination);

      this.isRecording.set(true);
    } catch (err) {
      console.error('Failed to start recording:', err);
    }
  }

  async stopRecording(): Promise<void> {
    try {
      if (this.workletNode) {
        this.workletNode.disconnect();
        this.workletNode = null;
      }

      if (this.mediaStream) {
        this.mediaStream.getTracks().forEach(track => track.stop());
        this.mediaStream = null;
      }

      if (this.audioContext) {
        await this.audioContext.close();
        this.audioContext = null;
      }

      await this.connection.invoke('StopRecording');
      this.isRecording.set(false);
    } catch (err) {
      console.error('Failed to stop recording:', err);
    }
  }

  private uint8ToBase64(bytes: Uint8Array): string {
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }

  async ngOnDestroy(): Promise<void> {
    if (this.isRecording()) {
      await this.stopRecording();
    }
    await this.connection.stop();
  }
}
