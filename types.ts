export interface DiarizedTurn {
  speaker: string;
  role: string;
  text: string;
  timeOffset?: string; // Format: "MM:SS"
  confidence?: number; // 0 to 1
  voiceProfile?: string; // Brief description of voice characteristics
}

export interface Meeting {
  id: string;
  title: string;
  date: string;
  transcription: string;
  summary?: string;
  minutes?: string[];
  actionItems?: string[];
  diarizedTranscript?: DiarizedTurn[];
  duration: number; // in seconds
  targetLanguage?: string;
}

export enum AppView {
  AUTH = 'AUTH',
  DASHBOARD = 'DASHBOARD',
  RECORDING = 'RECORDING',
  SUMMARY = 'SUMMARY'
}

export interface TranscriptionTurn {
  speaker: 'user' | 'model';
  speakerRole?: 'host' | 'attendee' | 'ai';
  speakerLabel?: string;
  text: string;
  translation?: string;
  timestamp: number;
  timeLabel?: string; // Human readable timestamp
}