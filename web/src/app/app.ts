import { Component } from '@angular/core';
import { TranscriberComponent } from './transcriber/transcriber.component';

@Component({
  selector: 'app-root',
  imports: [TranscriberComponent],
  template: '<app-transcriber />',
  styleUrl: './app.css',
})
export class App {}
