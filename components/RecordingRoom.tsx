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
  const [status, setStatus] = useState("Initializing...");
  const [freqData, setFreqData] = useState<number[]>(new Array(30).fill(0));
  const [showTranslationPanel, setShowTranslationPanel] = useState(false);
  const [currentSpeaker, setCurrentSpeaker] = useState<string>("Speaker 1");
  
  const timerRef = useRef<any>(null);
  const sessionPromiseRef = useRef<Promise<any> | null>(null);
  const transcriptionRef = useRef<string>("");
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const scriptProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const startTimeRef = useRef<number>(Date.now());
  const activeSpeakerRef = useRef<string>("Speaker 1");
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
      scrollContainerRef.current.scrollTo({ top: scrollContainerRef.current.scrollHeight, behavior: 'smooth' });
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
      setStatus("Authenticating...");
      
      const audioCtx = preppedAudioContext;
      const stream = preppedStream;

      if (audioCtx.state === 'suspended') {
        await audioCtx.resume();
      }

      setSessionInitialized(true);
      
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      analyserRef.current = analyser;
      const dataArray = new Uint8Array(analyser.frequencyBinCount);

      const updateLevel = () => {
        if (!analyserRef.current) return;
        analyserRef.current.getByteFrequencyData(dataArray);
        const bins = 30;
        const newFreqData = [];
        const step = Math.floor(dataArray.length / bins);
        for (let i = 0; i < bins; i++) {
          let sum = 0;
          for (let j = 0; j < step; j++) sum += dataArray[i * step + j];
          newFreqData.push(Math.min(100, (sum / step) * 2.5));
        }
        setFreqData(newFreqData);
        if (!isPaused) requestAnimationFrame(updateLevel);
      };

      const sessionPromise = ai.live.connect({
        model: 'gemini-2.5-flash-native-audio-preview-09-2025',
        callbacks: {
          onopen: () => {
            setStatus("Live Transcribing");
            setIsRecording(true);
            startTimeRef.current = Date.now();
            startTimer();
            requestAnimationFrame(updateLevel);
            
            const source = audioCtx.createMediaStreamSource(stream);
            // Buffer size increased for mobile stability
            const scriptProcessor = audioCtx.createScriptProcessor(4096, 1, 1);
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
            console.error("Live Hub Error:", e);
            setStatus("Stream Interrupted");
          },
          onclose: () => setStatus("Session Ended")
        },
        config: {
          responseModalities: [Modality.AUDIO],
          inputAudioTranscription: { }, 
          outputAudioTranscription: { },
          systemInstruction: `You are a high-fidelity translator and transcriber. 
          1. Detect the speaker's language (English or Arabic/Dialects). 
          2. Transcribe verbatim. 
          3. Diarize between different speakers if possible (Label as Speaker 1, 2, etc).
          4. If the language is not ${meeting.targetLanguage}, provide a professional translation into ${meeting.targetLanguage} using the format: "[Translation | ${meeting.targetLanguage}]: [Text]".
          5. Update speaker labels if a new voice is detected: "SPEAKER: [Label]".`
        }
      });
      sessionPromiseRef.current = sessionPromise;
    } catch (err) {
      console.error("Critical Start Error:", err);
      setStatus("Hardware Error");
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
      if (last && last.speakerLabel === currentLabel && (now - lastTranscriptUpdateRef.current < 3000)) {
        const updated = [...prev];
        updated[updated.length - 1].text += (updated[updated.length - 1].text.endsWith(' ') ? '' : ' ') + text;
        lastTranscriptUpdateRef.current = now;
        return updated;
      }
      lastTranscriptUpdateRef.current = now;
      return [...prev, { speaker, text, timestamp: now, speakerLabel: currentLabel, timeLabel }];
    });
    
    transcriptionRef.current += ` [${timeLabel}] ${currentLabel}: ${text}\n`;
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
      const translationMatch = enrichmentText.match(/\[Translation\s*\|\s*([^\]]+)\]:\s*(.*)/i);
      if (translationMatch) {
        lastTurn.translation = (lastTurn.translation || "") + " " + translationMatch[2].trim();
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
      <div className={`flex flex-col h-full items-center justify-center p-12 text-center ${isDarkMode ? 'bg-slate-950 text-white' : 'bg-slate-50 text-slate-900'}`}>
        <div className="w-20 h-20 border-8 border-blue-500/10 border-t-blue-500 rounded-full animate-spin mb-8" />
        <h2 className="text-3xl font-black mb-4 tracking-tighter">Preparing Stream</h2>
        <p className="text-slate-500 text-lg mb-10">Starting AI engine...</p>
        <button onClick={onCancel} className="w-full max-w-xs py-5 bg-slate-800 rounded-3xl font-black text-white">Abort</button>
      </div>
    );
  }

  return (
    <div className={`flex flex-col h-full transition-colors duration-500 p-6 relative overflow-hidden ${isDarkMode ? 'bg-slate-950 text-white' : 'bg-slate-50 text-slate-900'}`}>
      <div className="flex justify-between items-center mb-4 z-10 pt-4">
        <button onClick={onCancel} className="w-12 h-12 flex items-center justify-center bg-slate-800/50 rounded-2xl text-white">
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M15 19l-7-7 7-7" /></svg>
        </button>
        <div className="flex flex-col items-center">
          <span className={`text-[11px] font-black uppercase tracking-[0.4em] ${isPaused ? 'text-amber-500' : 'text-emerald-500'}`}>{status}</span>
          <div className="mt-1 px-4 py-1.5 bg-blue-600 text-white rounded-full text-[10px] font-black uppercase tracking-widest shadow-lg shadow-blue-900/40">{currentSpeaker}</div>
        </div>
        <button onClick={() => setIsDarkMode(!isDarkMode)} className="w-12 h-12 flex items-center justify-center bg-slate-800/50 rounded-2xl text-xl">{isDarkMode ? '🌙' : '☀️'}</button>
      </div>

      <div className="text-center mb-4 z-10">
        <div className="flex justify-center items-end gap-[3px] h-12 mb-3">
           {freqData.map((val, i) => (
             <div key={i} className={`w-1.5 rounded-full transition-all duration-75 ${isDarkMode ? 'bg-blue-400' : 'bg-blue-600'}`} style={{ height: `${Math.max(6, val)}%` }} />
           ))}
        </div>
        <h2 className="text-6xl font-black font-mono tracking-tighter tabular-nums">{formatTime(timer)}</h2>
      </div>

      <div ref={scrollContainerRef} className={`flex-1 overflow-y-auto mb-6 rounded-[2.5rem] p-6 border-2 transition-colors custom-scrollbar ${isDarkMode ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-100 shadow-xl'}`}>
        <div className="space-y-8">
          {transcription.map((turn, idx) => (
            <div key={idx} className="flex flex-col animate-in fade-in duration-500">
              <div className="flex items-center gap-2 mb-2 px-1">
                <span className="text-[11px] font-black text-blue-500 uppercase tracking-widest">{turn.speakerLabel}</span>
                <span className="text-[10px] font-mono text-slate-500 bg-slate-800/50 px-2 py-0.5 rounded">[{turn.timeLabel}]</span>
              </div>
              <div className={`p-5 rounded-[1.8rem] border-2 text-lg leading-relaxed ${isDarkMode ? 'bg-slate-800 border-slate-700/50 text-slate-100' : 'bg-slate-50 border-slate-100 text-slate-900'}`}>
                {turn.text}
                {turn.translation && (
                  <div className="mt-4 p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20">
                    <p className="text-emerald-400 font-bold italic text-base">"{turn.translation}"</p>
                  </div>
                )}
              </div>
            </div>
          ))}
          {transcription.length === 0 && (
            <div className="flex flex-col items-center justify-center py-20 text-slate-600">
              <div className="animate-pulse flex flex-col items-center">
                <div className="w-1.5 h-1.5 bg-blue-500 rounded-full mb-2"></div>
                <p className="font-black uppercase text-[10px] tracking-[0.5em]">Listening Now</p>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="space-y-4 z-10 flex-shrink-0 safe-pb">
        <div className="flex gap-4">
          <button onClick={() => setIsPaused(!isPaused)} className={`flex-1 py-6 rounded-3xl font-black text-lg border-2 transition-all ${isPaused ? 'bg-amber-500 text-slate-950 border-amber-400' : 'bg-slate-800 text-white border-slate-700'}`}>
            {isPaused ? 'RESUME' : 'PAUSE'}
          </button>
          <button onClick={() => setShowTranslationPanel(!showTranslationPanel)} className="w-20 rounded-3xl border-2 bg-slate-800 text-white border-slate-700 flex items-center justify-center text-3xl">
            🌍
          </button>
        </div>
        <button onClick={handleFinish} className="w-full py-6 rounded-[2.2rem] font-black text-xl bg-blue-600 text-white shadow-2xl shadow-blue-500/40">FINISH SESSION</button>
      </div>

      {showTranslationPanel && (
        <div className="absolute inset-x-0 bottom-0 h-[75%] bg-slate-950 border-t-4 border-slate-800 rounded-t-[3.5rem] z-50 p-8 flex flex-col animate-in slide-in-from-bottom-full duration-300">
           <div className="w-16 h-2 bg-slate-800 rounded-full mx-auto mb-8 shadow-inner" onClick={() => setShowTranslationPanel(false)} />
           <h3 className="text-blue-500 font-black tracking-tighter mb-6 uppercase text-xs tracking-[0.2em] text-center">AI Live Stream ({meeting.targetLanguage})</h3>
           <div className="flex-1 overflow-y-auto space-y-6 custom-scrollbar pb-10">
              {translationsOnly.length === 0 ? (
                <div className="text-center py-20">
                  <p className="text-slate-600 text-lg font-bold italic">No translations captured yet...</p>
                </div>
              ) : translationsOnly.map((t, i) => (
                <div key={i} className="p-6 bg-slate-900 border-2 border-slate-800 rounded-[2rem] shadow-lg">
                  <div className="flex justify-between items-center mb-2">
                    <p className="text-[11px] text-slate-500 font-black uppercase tracking-widest">{t.speakerLabel}</p>
                    <p className="text-[10px] text-slate-700 font-mono">[{t.timeLabel}]</p>
                  </div>
                  <p className="text-emerald-400 font-black text-lg leading-relaxed">{t.translation}</p>
                </div>
              ))}
           </div>
        </div>
      )}
    </div>
  );
};

export default RecordingRoom;