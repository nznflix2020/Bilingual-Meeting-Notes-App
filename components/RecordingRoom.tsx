
import React, { useState, useEffect, useRef, useMemo } from 'react';
// Import Blob as GenAIBlob to avoid naming collision with global browser Blob
import { GoogleGenAI, Modality, Blob as GenAIBlob, LiveServerMessage } from '@google/genai';
import { Meeting, TranscriptionTurn } from '../types';
import { encode } from '../utils/audio';
import { saveAudioBlob } from '../services/storageService';

interface RecordingRoomProps {
  meeting: Meeting;
  onFinish: (m: Meeting) => void;
  onCancel: () => void;
  onLogout: () => void;
}

const RecordingRoom: React.FC<RecordingRoomProps> = ({ meeting, onFinish, onCancel, onLogout }) => {
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isDarkMode, setIsDarkMode] = useState(true);
  const [transcription, setTranscription] = useState<TranscriptionTurn[]>([]);
  const [timer, setTimer] = useState(0);
  const [status, setStatus] = useState("Initializing Mic...");
  const [freqData, setFreqData] = useState<number[]>(new Array(40).fill(0));
  const [showTranslationPanel, setShowTranslationPanel] = useState(false);
  const [currentSpeaker, setCurrentSpeaker] = useState<string>("Speaker 1");
  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  
  const timerRef = useRef<any>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const sessionPromiseRef = useRef<Promise<any> | null>(null);
  const transcriptionRef = useRef<string>("");
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const translationScrollRef = useRef<HTMLDivElement>(null);
  const wakeLockRef = useRef<any>(null);
  const scriptProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const startTimeRef = useRef<number>(Date.now());
  const activeSpeakerRef = useRef<string>("Speaker 1");
  
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  // Uses global browser Blob type for audio chunks
  const audioChunksRef = useRef<Blob[]>([]);
  const recognitionRef = useRef<any>(null);
  
  const lastTranscriptUpdateRef = useRef<number>(0);

  const translationsOnly = useMemo(() => 
    transcription.filter(t => t.translation && t.translation.trim().length > 0),
    [transcription]
  );

  const hasArabic = (text: string) => /[\u0600-\u06FF]/.test(text);

  useEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({
        top: scrollContainerRef.current.scrollHeight,
        behavior: 'smooth'
      });
    }
  }, [transcription]);

  useEffect(() => {
    const handleStatus = () => setIsOffline(!navigator.onLine);
    window.addEventListener('online', handleStatus);
    window.addEventListener('offline', handleStatus);
    return () => {
      window.removeEventListener('online', handleStatus);
      window.removeEventListener('offline', handleStatus);
    };
  }, []);

  useEffect(() => {
    startSession();
    requestWakeLock();

    return () => {
      stopSession();
      releaseWakeLock();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const requestWakeLock = async () => {
    if ('wakeLock' in navigator) {
      try {
        wakeLockRef.current = await (navigator as any).wakeLock.request('screen');
      } catch (err: any) { 
        console.debug("WakeLock disallowed by policy:", err.message); 
      }
    }
  };

  const releaseWakeLock = () => {
    if (wakeLockRef.current) {
      wakeLockRef.current.release().catch(() => {});
      wakeLockRef.current = null;
    }
  };

  const startOfflineFallback = (stream: MediaStream) => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = 'en-US'; // Default to English for local fallback
      
      recognition.onresult = (event: any) => {
        const result = event.results[event.resultIndex];
        if (result.isFinal) {
          handleNewTranscription('user', result[0].transcript);
        }
      };
      
      recognition.onerror = () => {
        if (!isPaused) recognition.start();
      };
      
      recognition.onend = () => {
        if (!isPaused && isRecording) recognition.start();
      };

      recognition.start();
      recognitionRef.current = recognition;
    }
  };

  const startSession = async () => {
    try {
      setStatus("Booting Bilingual AI...");
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      
      const stream = await navigator.mediaDevices.getUserMedia({ 
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } 
      });

      // Start Parallel Audio Recording for Verified Playback
      const mediaRecorder = new MediaRecorder(stream, { mimeType: 'audio/webm;codecs=opus' });
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];
      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };
      mediaRecorder.start(1000); // Capture chunks every second

      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
      audioContextRef.current = audioCtx;
      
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
          for (let j = 0; j < step; j++) {
            sum += dataArray[i * step + j];
          }
          newFreqData.push(Math.min(100, (sum / step) * 1.5));
        }
        setFreqData(newFreqData);
        
        if (isRecording) requestAnimationFrame(updateLevel);
      };

      if (isOffline) {
        setStatus("Offline Mode");
        startOfflineFallback(stream);
        setIsRecording(true);
        startTimer();
        requestAnimationFrame(updateLevel);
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
              const scriptProcessor = audioCtx.createScriptProcessor(4096, 1, 1);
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
              console.error("Live Error", e);
              setStatus("Offline Fallback");
              startOfflineFallback(stream);
            },
            onclose: () => setStatus("Paused")
          },
          config: {
            responseModalities: [Modality.AUDIO],
            inputAudioTranscription: { }, 
            outputAudioTranscription: { },
            systemInstruction: `
              You are a high-fidelity, expert verbatim transcriber for bilingual meetings.
              
              CORE MISSION:
              - Capture EVERY SINGLE WORD spoken in the room. 
              - You must recognize and transcribe English from ALL global accents and dialects.
              - You must recognize and transcribe Saudi Arabic in all its regional dialects.
              
              SPEAKER DIARIZATION:
              - Label them "Speaker 1", "Speaker 2", etc.
              - When you detect a change in speaker, output: "SPEAKER: Speaker X".
              
              REAL-TIME BILINGUAL FEATURES:
              - Arabic to English translations: "[Translation | Speaker X]: <English Text>".
              - Reconstruction: "REFINED: <Full Correct Sentence>".
              
              BEHAVIOR:
              - DO NOT SPEAK. Output ONLY text tags and translations.
            `
          }
        });

        sessionPromiseRef.current = sessionPromise;
      }

    } catch (err) {
      setStatus("Mic Permission Denied");
    }
  };

  // Uses GenAIBlob alias to specify the @google/genai format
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

    setTranscription(prev => {
      const last = prev[prev.length - 1];
      if (last && last.speaker === speaker && last.speakerLabel === currentLabel && (now - lastTranscriptUpdateRef.current < 5000)) {
        const updated = [...prev];
        const lastEntry = updated[updated.length - 1];
        lastEntry.text += (lastEntry.text.endsWith(' ') ? '' : ' ') + text;
        lastTranscriptUpdateRef.current = now;
        return updated;
      }
      lastTranscriptUpdateRef.current = now;
      return [...prev, { speaker, text, timestamp: now, speakerLabel: currentLabel }];
    });
    transcriptionRef.current += ` ${text}`;
  };

  const handleAIEnrichment = (enrichmentText: string) => {
    const translationMatch = enrichmentText.match(/\[Translation\s*\|\s*([^\]]+)\]:\s*(.*)/i);
    const refinementMatch = enrichmentText.match(/REFINED:\s*(.*)/i);
    const speakerMatch = enrichmentText.match(/SPEAKER:\s*(.*)/i);
    
    if (speakerMatch) {
      const newLabel = speakerMatch[1].trim();
      const now = Date.now();
      
      if (activeSpeakerRef.current !== newLabel) {
        activeSpeakerRef.current = newLabel;
        setCurrentSpeaker(newLabel);
        // Reset the timer to force the next incoming transcription 
        // into a new turn block with the corrected speaker and timestamp
        lastTranscriptUpdateRef.current = 0;
      }

      setTranscription(prev => {
        if (prev.length === 0) return prev;
        const next = [...prev];
        const lastTurn = next[next.length - 1];
        
        // Retroactively update the speaker label and timestamp of the current turn
        // ensuring the identification point is clearly marked in the UI history.
        lastTurn.speakerLabel = newLabel;
        lastTurn.timestamp = now; 
        
        return next;
      });
    }

    setTranscription(prev => {
      if (prev.length === 0) return prev;
      const next = [...prev];
      const lastTurn = next[next.length - 1];
      
      if (translationMatch) {
        const labelFromMatch = translationMatch[1].trim();
        activeSpeakerRef.current = labelFromMatch;
        setCurrentSpeaker(labelFromMatch);
        lastTurn.speakerLabel = labelFromMatch;
        lastTurn.translation = (lastTurn.translation || "") + " " + translationMatch[2].trim();
        lastTranscriptUpdateRef.current = 0; // Force split for next words
      } else if (refinementMatch) {
        const refined = refinementMatch[1].trim();
        if (refined.length > lastTurn.text.length) {
          lastTurn.text = refined;
        }
      }
      return next;
    });
  };

  const startTimer = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => setTimer(t => t + 1), 1000);
  };

  const stopTimer = () => { if (timerRef.current) clearInterval(timerRef.current); };

  const togglePause = () => {
    setIsPaused(prev => {
      const newState = !prev;
      (window as any).isMajlisPaused = newState;
      if (newState) { 
        stopTimer(); 
        setStatus("Paused");
        setFreqData(new Array(40).fill(0));
        mediaRecorderRef.current?.pause();
        recognitionRef.current?.stop();
      } 
      else { 
        startTimer(); 
        setStatus(isOffline ? "Offline Mode" : "Listening..."); 
        mediaRecorderRef.current?.resume();
        if (isOffline) recognitionRef.current?.start();
      }
      return newState;
    });
  };

  const stopSession = () => {
    stopTimer();
    setIsRecording(false);
    if (scriptProcessorRef.current) {
      scriptProcessorRef.current.disconnect();
      scriptProcessorRef.current = null;
    }
    if (audioContextRef.current) {
      if (audioContextRef.current.state !== 'closed') {
        audioContextRef.current.close().catch(() => {});
      }
      audioContextRef.current = null;
    }
    if (sessionPromiseRef.current) {
      sessionPromiseRef.current.then(s => s.close().catch(() => {}));
      sessionPromiseRef.current = null;
    }
    mediaRecorderRef.current?.stop();
    recognitionRef.current?.stop();
    (window as any).isMajlisPaused = false;
  };

  const handleFinish = async () => {
    const finalTranscription = transcriptionRef.current;
    const finalDuration = timer;
    
    // Finalize MediaRecorder
    if (mediaRecorderRef.current) {
      mediaRecorderRef.current.onstop = async () => {
        // Uses the global browser Blob constructor here
        const fullBlob = new Blob(audioChunksRef.current, { type: 'audio/webm;codecs=opus' });
        await saveAudioBlob(meeting.id, fullBlob);
        onFinish({ 
          ...meeting, 
          transcription: finalTranscription, 
          duration: finalDuration,
          audioStorageKey: meeting.id 
        });
      };
      stopSession();
    } else {
      stopSession();
      onFinish({ ...meeting, transcription: finalTranscription, duration: finalDuration });
    }
  };

  const formatTime = (s: number) => {
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const getRelativeTime = (ts: number) => {
    const diff = Math.floor((ts - startTimeRef.current) / 1000);
    return formatTime(Math.max(0, diff));
  };

  return (
    <div className={`flex flex-col h-full transition-colors duration-500 p-6 relative overflow-hidden ${isDarkMode ? 'bg-slate-950 text-white' : 'bg-slate-50 text-slate-900'}`}>
      <div className="flex justify-between items-center mb-6 z-10">
        <button onClick={onCancel} className={`p-2 transition-colors ${isDarkMode ? 'text-slate-500 hover:text-white' : 'text-slate-400 hover:text-slate-900'}`}>
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
        </button>
        
        <div className="flex flex-col items-center">
          <span className={`text-[10px] font-bold uppercase tracking-[0.3em] ${isPaused ? 'text-amber-500' : 'text-emerald-500'}`}>
            {status}
          </span>
          <div className={`mt-1 px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-wider ${isDarkMode ? 'bg-slate-800 text-blue-400' : 'bg-white text-blue-600 shadow-sm border border-slate-100'}`}>
            Active: {currentSpeaker}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button 
            onClick={() => setIsDarkMode(!isDarkMode)}
            className={`p-2 rounded-xl transition-all ${isDarkMode ? 'bg-slate-800 text-amber-400' : 'bg-white text-slate-400 shadow-sm border border-slate-200'}`}
          >
            {isDarkMode ? (
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" /></svg>
            ) : (
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" /></svg>
            )}
          </button>

          <button 
            onClick={() => setShowTranslationPanel(!showTranslationPanel)}
            className={`relative p-2 rounded-xl transition-all ${showTranslationPanel ? 'bg-blue-600 text-white' : (isDarkMode ? 'bg-slate-800 text-slate-400' : 'bg-white text-slate-400 shadow-sm border border-slate-200')}`}
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 104 0 2 2 0 012-2h1.064M15 20.488V18a2 2 0 012-2h3.064M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            {translationsOnly.length > 0 && !showTranslationPanel && (
              <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-red-500 border-2 border-slate-900 rounded-full animate-pulse"></span>
            )}
          </button>
        </div>
      </div>

      <div className="text-center mb-8 z-10">
        <div className="flex justify-center items-end gap-[3px] h-16 mb-4">
           {freqData.map((val, i) => {
             const centerDist = Math.abs(i - 19.5);
             const height = isPaused ? 4 : Math.max(4, val * (1 - centerDist / 40));
             return (
               <div 
                 key={i} 
                 className={`w-[4px] rounded-full transition-all duration-75 ${
                   isDarkMode ? 'bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.3)]' : 'bg-emerald-500 shadow-[0_0_5px_rgba(16,185,129,0.2)]'
                 }`}
                 style={{ 
                   height: `${height}%`,
                   opacity: Math.max(0.2, (val / 100))
                 }}
               />
             );
           })}
        </div>
        <h2 className="text-6xl font-mono font-bold tracking-tighter tabular-nums">{formatTime(timer)}</h2>
      </div>

      <div ref={scrollContainerRef} className={`flex-1 overflow-y-auto mb-6 rounded-[3rem] p-6 border transition-colors duration-500 z-10 ${isDarkMode ? 'bg-slate-900/40 border-slate-800' : 'bg-white border-slate-200 shadow-sm'}`}>
        {transcription.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-slate-500 text-sm text-center px-10">
            <p className="font-semibold italic opacity-50 text-emerald-500/80 mb-2">Bilingual high-fidelity tracking active</p>
            <p className="text-xs opacity-40">Capturing audio and text {isOffline ? 'locally' : 'via AI'}...</p>
          </div>
        ) : (
          <div className="space-y-8">
            {transcription.map((turn, idx) => (
              <div key={idx} className="flex flex-col animate-in fade-in slide-in-from-bottom-4">
                <div className={`flex items-center gap-2 mb-2 px-1 text-[10px] font-black uppercase tracking-widest ${isDarkMode ? 'text-slate-500' : 'text-slate-400'}`}>
                  <div className={`w-1.5 h-1.5 rounded-full ${turn.speakerLabel === 'Speaker 1' ? 'bg-blue-500' : turn.speakerLabel === 'Speaker 2' ? 'bg-purple-500' : 'bg-amber-500'}`}></div>
                  {turn.speakerLabel || 'Speaker'} 
                  <span className="font-mono ml-1">[{getRelativeTime(turn.timestamp)}]</span>
                </div>
                <div className={`p-5 rounded-3xl border text-sm leading-relaxed transition-colors duration-500 shadow-sm ${isDarkMode ? 'bg-slate-800/80 border-slate-700/50 text-slate-200' : 'bg-slate-50 border-slate-100 text-slate-800'}`}>
                  {turn.text}
                  {turn.translation && (
                    <div className={`mt-4 pt-4 border-t flex flex-col gap-1 ${isDarkMode ? 'border-slate-700/50' : 'border-slate-200'}`}>
                      <span className="text-[8px] uppercase font-black text-emerald-500/60">English Translation</span>
                      <p className="text-emerald-400 font-medium italic">
                        "{turn.translation}"
                      </p>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-4 z-10">
        <button onClick={togglePause} className={`w-full py-4 rounded-3xl font-bold border transition-all ${isPaused ? 'bg-amber-500 text-slate-900 border-amber-400' : (isDarkMode ? 'bg-slate-800 text-white border-slate-700' : 'bg-white text-slate-900 border-slate-200 shadow-sm')}`}>
          {isPaused ? 'Resume Recording' : 'Pause Session'}
        </button>
        <button onClick={handleFinish} className={`w-full py-5 rounded-[2rem] font-black text-lg shadow-xl active:scale-95 transition-all ${isDarkMode ? 'bg-white text-slate-900' : 'bg-blue-600 text-white shadow-blue-100'}`}>
          Finish & Summarize
        </button>
      </div>

      <div 
        className={`absolute bottom-0 left-0 right-0 backdrop-blur-xl border-t transition-all duration-500 ease-in-out z-20 shadow-[0_-20px_50px_rgba(0,0,0,0.5)] ${showTranslationPanel ? 'h-3/4 translate-y-0' : 'h-0 translate-y-full'} ${isDarkMode ? 'bg-slate-950/95 border-slate-800 rounded-t-[3rem]' : 'bg-white/95 border-slate-200 rounded-t-[3rem]'}`}
      >
        <div className="flex flex-col h-full p-6 pt-2">
          <div className={`w-12 h-1.5 rounded-full mx-auto mb-6 ${isDarkMode ? 'bg-slate-700' : 'bg-slate-200'}`} onClick={() => setShowTranslationPanel(false)}></div>
          
          <div className="flex items-center justify-between mb-6">
            <h3 className={`text-lg font-black tracking-tight flex items-center gap-2 ${isDarkMode ? 'text-blue-400' : 'text-blue-600'}`}>
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 104 0 2 2 0 012-2h1.064M15 20.488V18a2 2 0 012-2h3.064M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              Live Translations
            </h3>
            <button 
              onClick={() => setShowTranslationPanel(false)}
              className={`text-[10px] font-bold uppercase tracking-widest px-3 py-1.5 rounded-full ${isDarkMode ? 'text-slate-500 bg-slate-800' : 'text-slate-400 bg-slate-100'}`}
            >
              Hide
            </button>
          </div>

          <div ref={translationScrollRef} className="flex-1 overflow-y-auto space-y-6 pr-2 custom-scrollbar">
            {translationsOnly.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center px-12">
                <p className={`text-sm italic ${isDarkMode ? 'text-slate-600' : 'text-slate-400'}`}>Waiting for Arabic speech to translate...</p>
              </div>
            ) : (
              translationsOnly.map((turn, idx) => (
                <div key={idx} className={`p-5 rounded-3xl border animate-in fade-in slide-in-from-right-4 transition-colors duration-500 ${isDarkMode ? 'bg-slate-900 border-blue-500/10' : 'bg-slate-50 border-slate-200'}`}>
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-[10px] font-black text-blue-500/80 uppercase tracking-tighter">{turn.speakerLabel}</span>
                    <span className={`text-[9px] font-mono ${isDarkMode ? 'text-slate-600' : 'text-slate-400'}`}>[{getRelativeTime(turn.timestamp)}]</span>
                  </div>
                  <p className={`text-sm leading-relaxed italic mb-3 opacity-60 ${isDarkMode ? 'text-slate-300' : 'text-slate-600'}`}>
                    "{turn.text}"
                  </p>
                  <div className="flex flex-col gap-1">
                    <span className="text-[8px] uppercase font-black text-emerald-500/60">English</span>
                    <p className={`text-emerald-400 font-bold leading-relaxed`}>
                      {turn.translation}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default RecordingRoom;
