import { Component, OnDestroy, signal, computed } from '@angular/core';
import * as signalR from '@microsoft/signalr';
import { environment } from '../../environments/environment';
import { FormsModule } from '@angular/forms';
import { DatePipe } from '@angular/common';

interface SavedNote {
  id: number;
  text: string;
  savedAt: Date;
}

@Component({
  selector: 'app-transcriber',
  standalone: true,
  imports: [FormsModule, DatePipe],
  template: `
    <div class="transcriber">
      <h1>Real-Time Speech-to-Text</h1>

      <div class="controls">
        <button class="btn-record" (click)="startRecording()" [disabled]="isRecording()">Record</button>
        <button class="btn-stop" (click)="stopRecording()" [disabled]="!isRecording()">Stop</button>
      </div>

      <div class="transcript-area">
        <h2>Transcript</h2>
        <p class="final-transcript">{{ finalTranscript() }}</p>
        <span class="partial-transcript">{{ partialTranscript() }}</span>
      </div>

      @if (finalTranscript()) {
        <div class="edit-area">
          <h2>Edit & Save as Note</h2>
          <textarea [(ngModel)]="editableText" rows="4"></textarea>
          <button class="btn-save" (click)="saveNote()">Save Note</button>
        </div>
      }

      @if (savedNotes().length) {
        <div class="saved-notes">
          <h2>Saved Notes</h2>
          @for (note of savedNotes(); track note.id) {
            <div class="note-card">
              @if (editingNoteId() === note.id) {
                <textarea [(ngModel)]="editingText" rows="3"></textarea>
                <div class="note-actions">
                  <button class="btn-update" (click)="updateNote(note.id)">Update</button>
                  <button class="btn-cancel" (click)="cancelEdit()">Cancel</button>
                </div>
              } @else {
                <p class="note-text">{{ note.text }}</p>
                <div class="note-meta">
                  <span class="note-date">{{ note.savedAt | date:'medium' }}</span>
                  <div class="note-actions">
                    <button class="btn-edit" (click)="startEdit(note)">Edit</button>
                    <button class="btn-delete" (click)="deleteNote(note.id)">Delete</button>
                  </div>
                </div>
              }
            </div>
          }
        </div>
      }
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
    .btn-record { background: #28a745; }
    .btn-stop { background: #dc3545; }
    .btn-save { background: #007bff; margin-top: 0.5rem; }
    .btn-edit { background: #ffc107; color: #333; padding: 0.4rem 1rem; font-size: 0.85rem; }
    .btn-delete { background: #dc3545; padding: 0.4rem 1rem; font-size: 0.85rem; }
    .btn-update { background: #28a745; padding: 0.4rem 1rem; font-size: 0.85rem; }
    .btn-cancel { background: #6c757d; padding: 0.4rem 1rem; font-size: 0.85rem; }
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
    .edit-area {
      margin-top: 1.5rem;
    }
    .edit-area textarea {
      width: 100%;
      padding: 0.75rem;
      font-size: 1rem;
      border: 1px solid #ccc;
      border-radius: 6px;
      resize: vertical;
      font-family: inherit;
      box-sizing: border-box;
    }
    .saved-notes {
      margin-top: 2rem;
    }
    .note-card {
      border: 1px solid #ddd;
      border-radius: 8px;
      padding: 1rem 1.25rem;
      margin-bottom: 0.75rem;
      background: #fff;
    }
    .note-card textarea {
      width: 100%;
      padding: 0.5rem;
      font-size: 0.95rem;
      border: 1px solid #ccc;
      border-radius: 4px;
      resize: vertical;
      font-family: inherit;
      box-sizing: border-box;
    }
    .note-text {
      margin: 0 0 0.5rem;
      color: #333;
      line-height: 1.5;
    }
    .note-meta {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .note-date {
      font-size: 0.8rem;
      color: #999;
    }
    .note-actions {
      display: flex;
      gap: 0.5rem;
      margin-top: 0.5rem;
    }
  `]
})
export class TranscriberComponent implements OnDestroy {
  private connection: signalR.HubConnection;
  private audioContext: AudioContext | null = null;
  private mediaStream: MediaStream | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private nextNoteId = 1;

  isRecording = signal(false);
  finalTranscript = signal('');
  partialTranscript = signal('');
  editableText = '';
  savedNotes = signal<SavedNote[]>([]);
  editingNoteId = signal<number | null>(null);
  editingText = '';

  constructor() {
    this.loadNotes();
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
      this.editableText = this.finalTranscript();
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

  saveNote(): void {
    const text = this.editableText.trim();
    if (!text) return;
    const note: SavedNote = { id: this.nextNoteId++, text, savedAt: new Date() };
    this.savedNotes.update(notes => [note, ...notes]);
    this.persistNotes();
    this.editableText = '';
    this.finalTranscript.set('');
  }

  startEdit(note: SavedNote): void {
    this.editingNoteId.set(note.id);
    this.editingText = note.text;
  }

  cancelEdit(): void {
    this.editingNoteId.set(null);
    this.editingText = '';
  }

  updateNote(id: number): void {
    const text = this.editingText.trim();
    if (!text) return;
    this.savedNotes.update(notes =>
      notes.map(n => n.id === id ? { ...n, text } : n)
    );
    this.persistNotes();
    this.cancelEdit();
  }

  deleteNote(id: number): void {
    this.savedNotes.update(notes => notes.filter(n => n.id !== id));
    this.persistNotes();
  }

  private persistNotes(): void {
    localStorage.setItem('stt-notes', JSON.stringify(this.savedNotes()));
  }

  private loadNotes(): void {
    const stored = localStorage.getItem('stt-notes');
    if (stored) {
      const notes: SavedNote[] = JSON.parse(stored);
      this.savedNotes.set(notes.map(n => ({ ...n, savedAt: new Date(n.savedAt) })));
      this.nextNoteId = notes.reduce((max, n) => Math.max(max, n.id), 0) + 1;
    }
  }
}
