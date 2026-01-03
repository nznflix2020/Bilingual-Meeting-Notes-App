import React, { useState, useEffect, useRef, useMemo } from 'react';
import { GoogleGenAI, Modality, Blob as GenAIBlob, LiveServerMessage } from '@google/genai';
import { Meeting, TranscriptionTurn } from '../types';
import { encode } from '../utils/audio';

interface RecordingRoomProps {
  meeting: Meeting;
  preppedStream: MediaStream;
  preppedAudioContext: AudioContext;
  onFinish: (m: Meeting) => void;
  onCancel: () => void;
}

const RecordingRoom: React.FC<RecordingRoomProps> = ({ meeting, preppedStream, preppedAudioContext, onFinish, onCancel }) => {
  const [sessionInitialized, setSessionInitialized] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isDarkMode, setIsDarkMode] = useState(true);
  const [transcription, setTranscription] = useState<TranscriptionTurn[]>([]);
  const [timer, setTimer] = useState(0);
  const [status, setStatus] = useState("AI Linking...");
  const [freqData, setFreqData] = useState<number[]>(new Array(24).fill(0));
  const [showTranslationPanel, setShowTranslationPanel] = useState(false);
  const [currentSpeaker, setCurrentSpeaker] = useState<string>("Speaker 1");
  
  const timerRef = useRef<any>(null);
  const sessionPromiseRef = useRef<Promise<any> | null>(null);
  const transcriptionRef = useRef<string>("");
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const scriptProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const startTimeRef = useRef<number>(0);
  const activeSpeakerRef = useRef<string>("Speaker 1");
  const lastTranscriptUpdateRef = useRef<number>(0);

  const translationsOnly = useMemo(() => 
    transcription.filter(t => t.translation && t.translation.trim().length > 0),
    [transcription]
  );

  useEffect(() => {
    // Force start session immediately
    startSession();
    return () => stopSession();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({ top: scrollContainerRef.current.scrollHeight, behavior: 'smooth' });
    }
  }, [transcription]);

  const formatTime = (s: number) => {
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const startSession = async () => {
    try {
      setStatus("Establishing...");
      
      const audioCtx = preppedAudioContext;
      const stream = preppedStream;

      // Final check for state before engine start
      if (audioCtx.state !== 'running') {
        await audioCtx.resume();
      }

      setSessionInitialized(true);
      
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      analyserRef.current = analyser;
      const dataArray = new Uint8Array(analyser.frequencyBinCount);

      const updateLevel = () => {
        if (!analyserRef.current || isPaused) return;
        analyserRef.current.getByteFrequencyData(dataArray);
        const bins = 24;
        const newFreqData = [];
        const step = Math.floor(dataArray.length / bins);
        for (let i = 0; i < bins; i++) {
          let sum = 0;
          for (let j = 0; j < step; j++) sum += dataArray[i * step + j];
          newFreqData.push(Math.min(100, (sum / step) * 2.5));
        }
        setFreqData(newFreqData);
        requestAnimationFrame(updateLevel);
      };

      const sessionPromise = ai.live.connect({
        model: 'gemini-2.5-flash-native-audio-preview-09-2025',
        callbacks: {
          onopen: () => {
            setStatus("LIVE");
            setIsRecording(true);
            startTimeRef.current = Date.now();
            startTimer();
            requestAnimationFrame(updateLevel);
            
            const source = audioCtx.createMediaStreamSource(stream);
            // Increased buffer for mobile Chrome stability
            const scriptProcessor = audioCtx.createScriptProcessor(8192, 1, 1);
            scriptProcessorRef.current = scriptProcessor;
            
            scriptProcessor.onaudioprocess = (e) => {
              if (isPaused) return; 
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
            console.error("Session Error:", e);
            setStatus("LINK_FAIL");
          },
          onclose: () => {
            setStatus("ENDED");
          }
        },
        config: {
          responseModalities: [Modality.AUDIO],
          inputAudioTranscription: { }, 
          outputAudioTranscription: { },
          systemInstruction: `SYSTEM ROLE: High-Precision Bilingual Transcriber.
          GUIDELINES:
          1. TRANSCRIBE ALL ENGLISH VERBATIM. Pick up English words regardless of heavy accents (Arabic, Hindi, Urdu accents).
          2. LIVE TRANSLATION: If the speaker talks in Arabic, Hindi, or Urdu, provide an IMMEDIATE English translation.
          3. FORMAT: Transcription of non-English speech must be followed by "[English Translation]: [Text]".
          4. DIARIZATION: Clearly label speaker transitions: "SPEAKER: [Name/Label]".
          5. FOCUS: Accurate English capturing is the top priority.`
        }
      });
      sessionPromiseRef.current = sessionPromise;
    } catch (err) {
      console.error("Hardware pipeline failed:", err);
      setStatus("HARDWARE_ERROR");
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
    
    setTranscription(prev => {
      const last = prev[prev.length - 1];
      // Group sentences within a 4s window for cleaner flow
      if (last && last.speakerLabel === currentLabel && (now - lastTranscriptUpdateRef.current < 4000)) {
        const updated = [...prev];
        updated[updated.length - 1].text += (updated[updated.length - 1].text.endsWith(' ') ? '' : ' ') + text;
        lastTranscriptUpdateRef.current = now;
        return updated;
      }
      lastTranscriptUpdateRef.current = now;
      const diff = Math.floor((now - startTimeRef.current) / 1000);
      const timeLabel = formatTime(Math.max(0, diff));
      return [...prev, { speaker, text, timestamp: now, speakerLabel: currentLabel, timeLabel }];
    });
    
    transcriptionRef.current += ` ${currentLabel}: ${text}\n`;
  };

  const handleAIEnrichment = (enrichmentText: string) => {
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
      const translationMatch = enrichmentText.match(/\[English Translation\]:\s*(.*)/i);
      if (translationMatch) {
        lastTurn.translation = (lastTurn.translation || "") + " " + translationMatch[1].trim();
      }
      return next;
    });
  };

  const startTimer = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => setTimer(t => t + 1), 1000);
  };

  const stopTimer = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
  };

  const stopSession = () => {
    stopTimer();
    setIsRecording(false);
    if (scriptProcessorRef.current) {
      scriptProcessorRef.current.disconnect();
      scriptProcessorRef.current = null;
    }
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
      <div className={`flex flex-col h-full items-center justify-center p-16 text-center ${isDarkMode ? 'bg-slate-950 text-white' : 'bg-slate-50 text-slate-900'}`}>
        <div className="w-32 h-32 border-[16px] border-blue-500/10 border-t-blue-500 rounded-full animate-spin mb-14 shadow-2xl" />
        <h2 className="text-6xl font-black mb-8 tracking-tighter">Starting AI</h2>
        <p className="text-slate-500 text-3xl font-bold mb-16 leading-relaxed px-6 italic">Connecting audio pipelines...</p>
        <button onClick={onCancel} className="w-full h-28 bg-slate-800 rounded-[3.5rem] font-black text-white text-4xl active:bg-slate-700">Abort Session</button>
      </div>
    );
  }

  return (
    <div className={`flex flex-col h-full transition-colors duration-500 px-8 relative overflow-hidden ${isDarkMode ? 'bg-slate-950 text-white' : 'bg-slate-50 text-slate-900'}`}>
      <div className="flex justify-between items-center py-16 z-10">
        <button onClick={onCancel} className="w-28 h-28 flex items-center justify-center bg-white/10 rounded-[3rem] text-white active:bg-white/20">
          <svg className="w-14 h-14" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={5} d="M15 19l-7-7 7-7" /></svg>
        </button>
        <div className="flex flex-col items-center">
          <div className="flex items-center gap-4 mb-3">
            <span className={`w-4 h-4 rounded-full animate-ping ${isPaused ? 'bg-amber-500' : 'bg-emerald-500'}`}></span>
            <span className={`text-2xl font-black uppercase tracking-[0.6em] ${isPaused ? 'text-amber-500' : 'text-emerald-500'}`}>{status}</span>
          </div>
          <div className="px-10 py-3 bg-blue-600 text-white rounded-full text-base font-black uppercase tracking-widest shadow-2xl shadow-blue-500/40">{currentSpeaker}</div>
        </div>
        <button onClick={() => setIsDarkMode(!isDarkMode)} className="w-28 h-28 flex items-center justify-center bg-white/10 rounded-[3rem] text-6xl shadow-xl">{isDarkMode ? '🌙' : '☀️'}</button>
      </div>

      <div className="text-center mb-14 z-10">
        <div className="flex justify-center items-end gap-3 h-24 mb-8">
           {freqData.map((val, i) => (
             <div key={i} className={`w-4 rounded-full transition-all duration-75 ${isDarkMode ? 'bg-blue-400 shadow-[0_0_20px_rgba(96,165,250,0.6)]' : 'bg-blue-600 shadow-xl'}`} style={{ height: `${Math.max(15, val)}%` }} />
           ))}
        </div>
        <h2 className="text-[12rem] font-black mono-timer tracking-tight tabular-nums leading-none mb-4">{formatTime(timer)}</h2>
      </div>

      <div ref={scrollContainerRef} className={`flex-1 overflow-y-auto mb-10 rounded-[5rem] p-12 border-4 transition-colors custom-scrollbar ${isDarkMode ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200 shadow-[0_0_80px_rgba(0,0,0,0.15)]'}`}>
        <div className="space-y-20 pb-40">
          {transcription.map((turn, idx) => (
            <div key={idx} className="flex flex-col animate-in fade-in slide-in-from-bottom-12 duration-700">
              <div className="flex items-center gap-5 mb-5 px-4">
                <span className="text-2xl font-black text-blue-500 uppercase tracking-[0.3em]">{turn.speakerLabel}</span>
                <span className="text-base font-black text-slate-500 bg-slate-800/60 px-5 py-2 rounded-2xl">[{turn.timeLabel}]</span>
              </div>
              <div className={`p-12 rounded-[4rem] border-4 text-4xl leading-relaxed font-bold ${isDarkMode ? 'bg-slate-800 border-slate-700/60 text-slate-100 shadow-inner' : 'bg-slate-50 border-slate-200 text-slate-900 shadow-md'}`}>
                {turn.text}
                {turn.translation && (
                  <div className="mt-10 p-10 rounded-[3.5rem] bg-emerald-500/10 border-[6px] border-emerald-500/25 shadow-2xl">
                    <p className="text-emerald-400 font-black italic text-3xl leading-relaxed uppercase text-xs tracking-[0.5em] mb-4 opacity-50">Translation to English</p>
                    <p className="text-emerald-400 font-black italic text-4xl leading-tight">"{turn.translation}"</p>
                  </div>
                )}
              </div>
            </div>
          ))}
          {transcription.length === 0 && (
            <div className="flex flex-col items-center justify-center py-64 opacity-40">
              <div className="w-6 h-6 bg-blue-500 rounded-full animate-bounce mb-10 shadow-[0_0_40px_blue]"></div>
              <p className="font-black uppercase text-3xl tracking-[1em]">Listening...</p>
            </div>
          )}
        </div>
      </div>

      <div className="space-y-10 z-10 flex-shrink-0 safe-pb">
        <div className="flex gap-10">
          <button onClick={() => setIsPaused(!isPaused)} className={`flex-1 h-32 rounded-[3.5rem] font-black text-4xl border-[6px] transition-all ${isPaused ? 'bg-amber-500 text-slate-950 border-amber-400' : 'bg-slate-800 text-white border-slate-700 active:bg-slate-700'}`}>
            {isPaused ? 'RESUME' : 'PAUSE'}
          </button>
          <button onClick={() => setShowTranslationPanel(!showTranslationPanel)} className="w-32 h-32 rounded-[3.5rem] border-[6px] bg-slate-800 text-white border-slate-700 flex items-center justify-center text-7xl active:bg-slate-700 transition-all">
            🌍
          </button>
        </div>
        <button onClick={handleFinish} className="w-full h-36 rounded-[4rem] font-black text-5xl bg-blue-600 text-white shadow-[0_30px_70px_rgba(37,99,235,0.5)] active:scale-[0.98] active:bg-blue-700 transition-all">FINISH RECORDING</button>
      </div>

      {showTranslationPanel && (
        <div className="absolute inset-x-0 bottom-0 h-[88%] bg-slate-950 border-t-[24px] border-slate-800 rounded-t-[6rem] z-50 p-14 flex flex-col animate-in slide-in-from-bottom-full duration-600 shadow-[0_-30px_150px_rgba(0,0,0,1)]">
           <div className="w-40 h-5 bg-slate-800 rounded-full mx-auto mb-14 shadow-inner" onClick={() => setShowTranslationPanel(false)} />
           <h3 className="text-blue-500 font-black tracking-tighter mb-12 uppercase text-2xl tracking-[0.5em] text-center">Translation History</h3>
           <div className="flex-1 overflow-y-auto space-y-14 custom-scrollbar pb-40">
              {translationsOnly.length === 0 ? (
                <div className="text-center py-72 opacity-20">
                  <p className="text-slate-400 text-5xl font-black italic leading-tight">No live translations captured yet.</p>
                </div>
              ) : translationsOnly.map((t, i) => (
                <div key={i} className="p-12 bg-slate-900 border-[6px] border-slate-800 rounded-[4.5rem] shadow-2xl">
                  <div className="flex justify-between items-center mb-6">
                    <p className="text-base text-slate-500 font-black uppercase tracking-widest">{t.speakerLabel}</p>
                    <p className="text-base text-slate-700 font-black px-5 py-2 bg-black rounded-2xl">[{t.timeLabel}]</p>
                  </div>
                  <p className="text-emerald-400 font-black text-4xl leading-tight">"{t.translation}"</p>
                </div>
              ))}
           </div>
        </div>
      )}
    </div>
  );
};

export default RecordingRoom;