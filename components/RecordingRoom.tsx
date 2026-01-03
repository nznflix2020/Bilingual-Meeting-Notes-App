
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { GoogleGenAI, Modality, Blob as GenAIBlob, LiveServerMessage } from '@google/genai';
import { Meeting, TranscriptionTurn } from '../types';
import { encode } from '../utils/audio';

interface RecordingRoomProps {
  meeting: Meeting;
  onFinish: (m: Meeting) => void;
  onCancel: () => void;
  onLogout: () => void;
}

const RecordingRoom: React.FC<RecordingRoomProps> = ({ meeting, onFinish, onCancel, onLogout }) => {
  const [sessionInitialized, setSessionInitialized] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isDarkMode, setIsDarkMode] = useState(true);
  const [transcription, setTranscription] = useState<TranscriptionTurn[]>([]);
  const [timer, setTimer] = useState(0);
  const [status, setStatus] = useState("Waking up...");
  const [freqData, setFreqData] = useState<number[]>(new Array(40).fill(0));
  const [showTranslationPanel, setShowTranslationPanel] = useState(false);
  const [currentSpeaker, setCurrentSpeaker] = useState<string>("Speaker 1");
  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  
  const timerRef = useRef<any>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const sessionPromiseRef = useRef<Promise<any> | null>(null);
  const transcriptionRef = useRef<string>("");
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const wakeLockRef = useRef<any>(null);
  const scriptProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const startTimeRef = useRef<number>(Date.now());
  const activeSpeakerRef = useRef<string>("Speaker 1");
  
  const recognitionRef = useRef<any>(null);
  const lastTranscriptUpdateRef = useRef<number>(0);

  const translationsOnly = useMemo(() => 
    transcription.filter(t => t.translation && t.translation.trim().length > 0),
    [transcription]
  );

  useEffect(() => {
    startSession();
    return () => stopSession();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({
        top: scrollContainerRef.current.scrollHeight,
        behavior: 'smooth'
      });
    }
  }, [transcription]);

  const formatTime = (s: number) => {
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const getRelativeTimeAt = (ts: number) => {
    const diff = Math.floor((ts - startTimeRef.current) / 1000);
    return formatTime(Math.max(0, diff));
  };

  const startSession = async () => {
    try {
      setStatus("Syncing...");
      const stream = await navigator.mediaDevices.getUserMedia({ 
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } 
      });

      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
      
      // CRITICAL: Force resume AudioContext. Mobile browsers (especially Safari) 
      // often start it in a 'suspended' state even if requested in a click handler.
      if (audioCtx.state === 'suspended') {
        await audioCtx.resume();
      }
      audioContextRef.current = audioCtx;

      setSessionInitialized(true);
      
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      analyserRef.current = analyser;
      const dataArray = new Uint8Array(analyser.frequencyBinCount);

      const updateLevel = () => {
        if (!analyserRef.current) return;
        analyserRef.current.getByteFrequencyData(dataArray);
        const bins = 40;
        const newFreqData = [];
        const step = Math.floor(dataArray.length / bins);
        for (let i = 0; i < bins; i++) {
          let sum = 0;
          for (let j = 0; j < step; j++) sum += dataArray[i * step + j];
          newFreqData.push(Math.min(100, (sum / step) * 1.5));
        }
        setFreqData(newFreqData);
        if (!isPaused) requestAnimationFrame(updateLevel);
      };

      if (!navigator.onLine) {
        setStatus("Offline Mode");
        startOfflineFallback(stream);
      } else {
        const sessionPromise = ai.live.connect({
          model: 'gemini-2.5-flash-native-audio-preview-09-2025',
          callbacks: {
            onopen: () => {
              setStatus("Listening...");
              setIsRecording(true);
              startTimeRef.current = Date.now();
              startTimer();
              requestAnimationFrame(updateLevel);
              
              const source = audioCtx.createMediaStreamSource(stream);
              const scriptProcessor = audioCtx.createScriptProcessor(1024, 1, 1);
              scriptProcessorRef.current = scriptProcessor;
              
              scriptProcessor.onaudioprocess = (e) => {
                if ((window as any).isMajlisPaused) return; 
                sessionPromiseRef.current?.then((session) => {
                  const inputData = e.inputBuffer.getChannelData(0);
                  session.sendRealtimeInput({ media: createPcmBlob(inputData) });
                });
              };
              
              source.connect(analyser);
              source.connect(scriptProcessor);
              scriptProcessor.connect(audioCtx.destination);
            },
            onmessage: async (message: LiveServerMessage) => {
              if (message.serverContent?.inputTranscription) {
                const text = message.serverContent.inputTranscription.text;
                if (text?.trim()) handleNewTranscription('user', text.trim());
              } 
              else if (message.serverContent?.outputTranscription) {
                 const text = message.serverContent.outputTranscription.text;
                 if (text) handleAIEnrichment(text);
              }
            },
            onerror: (e) => {
              console.error("Live Hub Error:", e);
              setStatus("Error: Tap Finish");
            },
            onclose: () => setStatus("Session Over")
          },
          config: {
            responseModalities: [Modality.AUDIO],
            inputAudioTranscription: { }, 
            outputAudioTranscription: { },
            systemInstruction: `VERBATIM DIARIZED TRANSCRIBER. 
            The target language for translations is ${meeting.targetLanguage}.
            Identify speakers by voice characteristics and label them (e.g., Speaker 1, Speaker 2).
            Format turn changes with "SPEAKER: [Label]".`
          }
        });
        sessionPromiseRef.current = sessionPromise;
      }
    } catch (err) {
      console.error("Critical Start Error:", err);
      setStatus("No Audio");
      alert("Recording Failed: Ensure you have granted microphone access to the site and try again.");
    }
  };

  const startOfflineFallback = (stream: MediaStream) => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitRecognition;
    if (SpeechRecognition) {
      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.onresult = (e: any) => {
        const result = e.results[e.resultIndex];
        if (result.isFinal) handleNewTranscription('user', result[0].transcript);
      };
      recognition.onend = () => { if (!isPaused && isRecording) recognition.start(); };
      recognition.start();
      recognitionRef.current = recognition;
    }
  };

  const createPcmBlob = (data: Float32Array): GenAIBlob => {
    const int16 = new Int16Array(data.length);
    for (let i = 0; i < data.length; i++) {
      const s = Math.max(-1, Math.min(1, data[i]));
      int16[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
    }
    return { data: encode(new Uint8Array(int16.buffer)), mimeType: 'audio/pcm;rate=16000' };
  };

  const handleNewTranscription = (speaker: 'user' | 'model', text: string) => {
    const now = Date.now();
    const currentLabel = activeSpeakerRef.current;
    const timeLabel = getRelativeTimeAt(now);
    
    setTranscription(prev => {
      const last = prev[prev.length - 1];
      if (last && last.speakerLabel === currentLabel && (now - lastTranscriptUpdateRef.current < 2000)) {
        const updated = [...prev];
        updated[updated.length - 1].text += (updated[updated.length - 1].text.endsWith(' ') ? '' : ' ') + text;
        lastTranscriptUpdateRef.current = now;
        return updated;
      }
      lastTranscriptUpdateRef.current = now;
      return [...prev, { 
        speaker, 
        text, 
        timestamp: now, 
        speakerLabel: currentLabel,
        timeLabel: timeLabel
      }];
    });
    
    transcriptionRef.current += ` [${timeLabel}] ${currentLabel}: ${text}\n`;
  };

  const handleAIEnrichment = (enrichmentText: string) => {
    const translationMatch = enrichmentText.match(/\[Translation\s*\|\s*([^\]]+)\]:\s*(.*)/i);
    const refinementMatch = enrichmentText.match(/REFINED:\s*(.*)/i);
    const speakerMatch = enrichmentText.match(/SPEAKER:\s*(.*)/i);
    
    if (speakerMatch) {
      const newLabel = speakerMatch[1].trim();
      if (activeSpeakerRef.current !== newLabel) {
        activeSpeakerRef.current = newLabel;
        setCurrentSpeaker(newLabel);
        lastTranscriptUpdateRef.current = 0; 
      }
    }

    setTranscription(prev => {
      if (prev.length === 0) return prev;
      const next = [...prev];
      const lastTurn = next[next.length - 1];
      if (translationMatch) {
        lastTurn.translation = (lastTurn.translation || "") + " " + translationMatch[2].trim();
      } else if (refinementMatch) {
        lastTurn.text = refinementMatch[1].trim();
      }
      return next;
    });
  };

  const startTimer = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => setTimer(t => t + 1), 1000);
  };

  const stopTimer = () => clearInterval(timerRef.current);

  const stopSession = () => {
    stopTimer();
    setIsRecording(false);
    if (scriptProcessorRef.current) scriptProcessorRef.current.disconnect();
    if (audioContextRef.current) audioContextRef.current.close().catch(() => {});
    if (sessionPromiseRef.current) {
      sessionPromiseRef.current.then(s => { if (s && s.close) s.close(); }).catch(() => {});
      sessionPromiseRef.current = null;
    }
  };

  const handleFinish = async () => {
    const finalTranscription = transcriptionRef.current;
    const finalDuration = timer;
    stopSession();
    onFinish({ ...meeting, transcription: finalTranscription, duration: finalDuration });
  };

  if (!sessionInitialized) {
    return (
      <div className={`flex flex-col h-full items-center justify-center p-8 text-center ${isDarkMode ? 'bg-slate-950 text-white' : 'bg-slate-50 text-slate-900'}`}>
        <div className="w-16 h-16 border-4 border-blue-500/20 border-t-blue-500 rounded-full animate-spin mb-6" />
        <h2 className="text-2xl font-black mb-2 tracking-tight">Syncing Hub</h2>
        <p className="text-slate-500 text-sm mb-8">Authorizing secure audio stream...</p>
        <button onClick={startSession} className="px-8 py-4 bg-blue-600 rounded-2xl font-bold shadow-lg shadow-blue-500/20 active:scale-95">Re-Sync</button>
      </div>
    );
  }

  return (
    <div className={`flex flex-col h-full transition-colors duration-500 p-6 relative overflow-hidden ${isDarkMode ? 'bg-slate-950 text-white' : 'bg-slate-50 text-slate-900'}`}>
      <div className="flex justify-between items-center mb-6 z-10">
        <button onClick={onCancel} className="p-2 text-slate-500 hover:text-white">
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
        </button>
        <div className="flex flex-col items-center">
          <span className={`text-[10px] font-bold uppercase tracking-[0.3em] ${isPaused ? 'text-amber-500' : 'text-emerald-500'}`}>{status}</span>
          <div className="mt-1 px-3 py-1 bg-blue-600/10 text-blue-400 rounded-full text-[9px] font-black uppercase tracking-widest">{currentSpeaker}</div>
        </div>
        <button onClick={() => setIsDarkMode(!isDarkMode)} className="p-2 text-slate-400">{isDarkMode ? '🌙' : '☀️'}</button>
      </div>

      <div className="text-center mb-4 z-10">
        <div className="flex justify-center items-end gap-[2px] h-10 mb-2">
           {freqData.map((val, i) => (
             <div key={i} className={`w-1 rounded-full transition-all duration-75 ${isDarkMode ? 'bg-blue-400' : 'bg-blue-600'}`} style={{ height: `${Math.max(4, val)}%` }} />
           ))}
        </div>
        <h2 className="text-5xl font-mono font-bold tracking-tighter tabular-nums">{formatTime(timer)}</h2>
      </div>

      <div ref={scrollContainerRef} className={`flex-1 overflow-y-auto mb-6 rounded-[2.5rem] p-5 border transition-colors ${isDarkMode ? 'bg-slate-900/40 border-slate-800' : 'bg-white border-slate-200 shadow-sm'}`}>
        <div className="space-y-6">
          {transcription.map((turn, idx) => (
            <div key={idx} className="flex flex-col animate-in fade-in slide-in-from-bottom-2">
              <div className="flex items-center gap-2 mb-1 px-1">
                <span className="text-[10px] font-black text-blue-500 uppercase">{turn.speakerLabel}</span>
                <span className="text-[10px] font-mono text-slate-500">[{turn.timeLabel}]</span>
              </div>
              <div className={`p-4 rounded-2xl border text-sm ${isDarkMode ? 'bg-slate-800/80 border-slate-700/50 text-slate-200' : 'bg-slate-50 border-slate-100 text-slate-800'}`}>
                {turn.text}
                {turn.translation && <p className="mt-2 text-emerald-400 italic text-[13px] border-t pt-2 border-slate-700/30">"{turn.translation}"</p>}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-3 z-10 flex-shrink-0 safe-pb">
        <div className="flex gap-3">
          <button onClick={() => { (window as any).isMajlisPaused = !isPaused; setIsPaused(!isPaused); }} className={`flex-1 py-4 rounded-2xl font-bold border transition-all ${isPaused ? 'bg-amber-500 text-slate-900' : 'bg-slate-800 text-white border-slate-700'}`}>
            {isPaused ? 'Resume' : 'Pause'}
          </button>
          <button onClick={() => setShowTranslationPanel(!showTranslationPanel)} className="px-6 rounded-2xl border bg-slate-800 text-white border-slate-700">🌍</button>
        </div>
        <button onClick={handleFinish} className="w-full py-5 rounded-[2rem] font-black text-lg bg-blue-600 text-white shadow-xl active:scale-95 transition-all">Finish Session</button>
      </div>

      {showTranslationPanel && (
        <div className="absolute inset-x-0 bottom-0 h-[65%] bg-slate-950 border-t border-slate-800 rounded-t-[3rem] z-30 p-6 flex flex-col animate-in slide-in-from-bottom-full duration-300">
           <div className="w-12 h-1.5 bg-slate-700 rounded-full mx-auto mb-6" onClick={() => setShowTranslationPanel(false)} />
           <h3 className="text-blue-400 font-black tracking-tight mb-4 uppercase text-[10px] tracking-widest text-center">Live {meeting.targetLanguage} Stream</h3>
           <div className="flex-1 overflow-y-auto space-y-4 custom-scrollbar">
              {translationsOnly.length === 0 ? <p className="text-center text-slate-600 text-xs italic mt-10">Waiting for multilingual segments...</p> : translationsOnly.map((t, i) => (
                <div key={i} className="p-4 bg-slate-900/50 rounded-2xl border border-slate-800">
                  <div className="flex justify-between items-center mb-1">
                    <p className="text-[10px] text-slate-500 font-bold uppercase">{t.speakerLabel}</p>
                    <p className="text-[9px] text-slate-600">[{t.timeLabel}]</p>
                  </div>
                  <p className="text-emerald-400 font-bold text-sm leading-relaxed">{t.translation}</p>
                </div>
              ))}
           </div>
        </div>
      )}
    </div>
  );
};

export default RecordingRoom;
