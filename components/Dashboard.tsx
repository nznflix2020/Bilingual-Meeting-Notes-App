import React, { useState } from 'react';
import { Meeting } from '../types';

interface DashboardProps {
  meetings: Meeting[];
  onStart: (title: string, stream: MediaStream, audioCtx: AudioContext) => void;
  onOpenMeeting: (m: Meeting) => void;
  onDeleteMeeting: (id: string) => void;
  targetLanguage: string;
  setTargetLanguage: (lang: string) => void;
}

const LANGUAGES = ['English', 'Arabic', 'Hindi', 'Urdu'];

const Dashboard: React.FC<DashboardProps> = ({ 
  meetings, onStart, onOpenMeeting, onDeleteMeeting, 
  targetLanguage, setTargetLanguage 
}) => {
  const [showTitlePrompt, setShowTitlePrompt] = useState(false);
  const [meetingTitle, setMeetingTitle] = useState('');
  const [isRequestingPermission, setIsRequestingPermission] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  const handleConfirmStart = async () => {
    if (isRequestingPermission) return;
    setIsRequestingPermission(true);
    
    try {
      // 1. Initialize AudioContext on User Gesture (CRITICAL FOR MOBILE)
      const AudioCtxClass = window.AudioContext || (window as any).webkitAudioContext;
      const audioCtx = new AudioCtxClass({ sampleRate: 16000 });
      
      // 2. Request Mic Stream
      const stream = await navigator.mediaDevices.getUserMedia({ 
        audio: { 
          echoCancellation: true, 
          noiseSuppression: true, 
          autoGainControl: true
        } 
      });

      // 3. Resume context immediately
      if (audioCtx.state === 'suspended') {
        await audioCtx.resume();
      }

      // 4. Validate context state
      if (audioCtx.state !== 'running') {
        throw new Error("Hardware Error: Audio engine could not start. Please try again.");
      }

      onStart(meetingTitle, stream, audioCtx);
      setShowTitlePrompt(false);
      setMeetingTitle('');
    } catch (err: any) {
      console.error("Mic/Hardware Error:", err);
      alert(err.message || "Microphone Access Required. Please enable permissions in your browser settings.");
    } finally {
      setIsRequestingPermission(false);
    }
  };

  return (
    <div className="flex flex-col h-full bg-slate-50 overflow-hidden">
      <header className="px-8 pt-16 pb-8 flex justify-between items-end flex-shrink-0">
        <div>
          <h1 className="text-5xl font-black text-slate-900 tracking-tighter leading-tight mb-2">AI Notes Taking</h1>
          <p className="text-blue-600 text-xl font-bold tracking-tight">English Summaries Powered by AI</p>
        </div>
        <button 
          onClick={() => setShowSettings(true)} 
          className="w-24 h-24 flex items-center justify-center bg-white rounded-[2rem] shadow-xl border-4 border-slate-100 text-slate-600 active:bg-slate-100 transition-all"
        >
          <svg className="w-12 h-12" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
        </button>
      </header>

      <div className="flex-1 overflow-y-auto px-8 space-y-10 pb-56 custom-scrollbar">
        <h2 className="text-lg font-black text-slate-400 uppercase tracking-[0.4em] px-2">Saved Sessions</h2>
        {meetings.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-32 text-center bg-white rounded-[4rem] border-4 border-dashed border-slate-100 shadow-inner">
            <div className="w-32 h-32 bg-blue-50 rounded-full flex items-center justify-center mb-10 text-blue-200">
              <svg className="w-16 h-16" fill="currentColor" viewBox="0 0 24 24"><path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3z"/><path d="M17 11c0 2.76-2.24 5-5 5s-5-2.24-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-3.08c3.39-.49 6-3.39 6-6.92h-2z"/></svg>
            </div>
            <p className="text-slate-400 text-3xl font-black px-12 leading-tight">Start your first note taking session.</p>
          </div>
        ) : (
          meetings.map((meeting) => (
            <div key={meeting.id} className="active:scale-[0.98] transition-all">
              <div onClick={() => onOpenMeeting(meeting)} className="w-full text-left bg-white p-12 rounded-[3.5rem] shadow-xl border-2 border-slate-50 flex items-center justify-between gap-10">
                <div className="overflow-hidden flex-1">
                  <h3 className="text-4xl font-black text-slate-900 truncate mb-4 tracking-tight">{meeting.title}</h3>
                  <div className="flex items-center gap-5">
                    <span className="px-5 py-2 bg-slate-100 rounded-2xl text-base font-black text-slate-500 uppercase">{new Date(meeting.date).toLocaleDateString()}</span>
                    <span className="px-5 py-2 bg-blue-600 rounded-2xl text-base font-black text-white uppercase">{Math.floor(meeting.duration / 60)}m {meeting.duration % 60}s</span>
                  </div>
                </div>
                <button onClick={(e) => { e.stopPropagation(); onDeleteMeeting(meeting.id); }} className="w-24 h-24 flex items-center justify-center text-red-500 bg-red-50 rounded-[2.5rem] border-4 border-red-100 active:bg-red-100 transition-colors">
                  <svg className="w-12 h-12" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={4} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="absolute bottom-0 left-0 right-0 p-8 bg-gradient-to-t from-slate-50 via-slate-50/98 safe-pb z-20">
        <button onClick={() => setShowTitlePrompt(true)} className="w-full bg-blue-600 text-white h-32 rounded-[3.5rem] text-4xl font-black shadow-[0_25px_60px_-15px_rgba(37,99,235,0.6)] flex items-center justify-center gap-6 active:bg-blue-700 active:scale-[0.98] transition-all">
          <svg className="w-12 h-12" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={5} d="M12 4v16m8-8H4" /></svg>
          Record Now
        </button>
      </div>

      {showTitlePrompt && (
        <div className="fixed inset-0 z-[100] flex flex-col justify-end bg-black/85 backdrop-blur-2xl p-6">
          <div className="bg-white rounded-[5rem] p-12 space-y-12 animate-in slide-in-from-bottom-full duration-300 safe-pb shadow-[0_-20px_100px_rgba(0,0,0,0.5)]">
            <div className="text-center">
              <h3 className="text-6xl font-black text-slate-900 tracking-tighter mb-4">New Session</h3>
              <p className="text-blue-600 text-2xl font-black uppercase tracking-[0.3em]">English Summaries</p>
            </div>
            <input
              type="text"
              value={meetingTitle}
              onChange={(e) => setMeetingTitle(e.target.value)}
              placeholder="Recording Name..."
              className="w-full bg-slate-50 border-4 border-slate-100 h-32 rounded-[3rem] text-center font-black focus:outline-none focus:border-blue-500 focus:ring-8 focus:ring-blue-100 transition-all text-5xl placeholder:text-slate-300"
              autoFocus
              onKeyDown={(e) => e.key === 'Enter' && handleConfirmStart()}
            />
            <div className="flex flex-col gap-6">
              <button
                onClick={handleConfirmStart}
                disabled={isRequestingPermission}
                className="w-full bg-blue-600 disabled:bg-slate-300 text-white h-32 rounded-[3rem] text-4xl font-black shadow-2xl transition-all active:scale-[0.98]"
              >
                {isRequestingPermission ? 'Connecting...' : 'Go Live'}
              </button>
              <button onClick={() => setShowTitlePrompt(false)} className="h-24 text-slate-400 font-black text-2xl uppercase tracking-widest active:text-slate-600">Cancel</button>
            </div>
          </div>
        </div>
      )}

      {showSettings && (
        <div className="fixed inset-0 z-[100] flex flex-col justify-end bg-black/85 backdrop-blur-2xl p-6">
          <div className="bg-white rounded-[5rem] p-12 space-y-12 safe-pb shadow-[0_-20px_100px_rgba(0,0,0,0.5)]">
            <h3 className="text-5xl font-black text-slate-900 text-center tracking-tighter">Translation Target</h3>
            <div className="grid grid-cols-2 gap-6 max-h-[50vh] overflow-y-auto pr-4 custom-scrollbar">
              {LANGUAGES.map(lang => (
                <button 
                  key={lang} 
                  onClick={() => setTargetLanguage(lang)} 
                  className={`h-28 rounded-[2.5rem] border-4 font-black text-3xl transition-all ${targetLanguage === lang ? 'bg-blue-600 border-blue-600 text-white shadow-2xl scale-105' : 'bg-slate-50 border-slate-100 text-slate-500'}`}
                >
                  {lang}
                </button>
              ))}
            </div>
            <button onClick={() => setShowSettings(false)} className="w-full bg-slate-900 text-white h-32 rounded-[3rem] text-4xl font-black shadow-2xl active:bg-slate-800">Done</button>
          </div>
        </div>
      )}
    </div>
  );
};

export default Dashboard;