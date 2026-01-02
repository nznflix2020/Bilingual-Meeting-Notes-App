
export interface DiarizedTurn {
  speaker: string;
  role: string;
  text: string;
  timeOffset?: string; // Format: "MM:SS"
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
  audioStorageKey?: string; // Key for IndexedDB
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
}
