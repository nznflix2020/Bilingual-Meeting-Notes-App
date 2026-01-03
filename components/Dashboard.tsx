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
      // 1. Initialize AudioContext IMMEDIATELY on click event (CRITICAL)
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

      // 3. Resume context - must happen in this click stack
      await audioCtx.resume();

      if (audioCtx.state !== 'running') {
        throw new Error("Hardware failed to start. Please check your microphone and try again.");
      }

      onStart(meetingTitle, stream, audioCtx);
      setShowTitlePrompt(false);
      setMeetingTitle('');
    } catch (err: any) {
      console.error("Audio Hardware Error:", err);
      alert(err.message || "Microphone Required: Please check browser permissions and refresh.");
    } finally {
      setIsRequestingPermission(false);
    }
  };

  return (
    <div className="flex flex-col h-full bg-slate-50 overflow-hidden">
      <header className="px-6 pt-12 pb-6 flex justify-between items-end flex-shrink-0">
        <div>
          <h1 className="text-3xl font-black text-slate-900 tracking-tight leading-tight">AI Notes Taking</h1>
          <p className="text-blue-600 text-sm font-bold uppercase tracking-wider">Professional Intelligence</p>
        </div>
        <button 
          onClick={() => setShowSettings(true)} 
          className="w-12 h-12 flex items-center justify-center bg-white rounded-2xl shadow-sm border border-slate-200 text-slate-600 active:bg-slate-50"
        >
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
        </button>
      </header>

      <div className="flex-1 overflow-y-auto px-6 space-y-6 pb-40 custom-scrollbar">
        <h2 className="text-xs font-black text-slate-400 uppercase tracking-widest px-1">Recent Sessions</h2>
        {meetings.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center bg-white rounded-3xl border border-slate-200">
            <div className="w-16 h-16 bg-blue-50 rounded-full flex items-center justify-center mb-4 text-blue-200">
              <svg className="w-8 h-8" fill="currentColor" viewBox="0 0 24 24"><path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3z"/><path d="M17 11c0 2.76-2.24 5-5 5s-5-2.24-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-3.08c3.39-.49 6-3.39 6-6.92h-2z"/></svg>
            </div>
            <p className="text-slate-400 text-sm font-bold">No sessions yet</p>
          </div>
        ) : (
          meetings.map((meeting) => (
            <div key={meeting.id} className="active:scale-[0.98] transition-all">
              <div onClick={() => onOpenMeeting(meeting)} className="w-full text-left bg-white p-6 rounded-2xl shadow-sm border border-slate-100 flex items-center justify-between gap-4">
                <div className="overflow-hidden flex-1">
                  <h3 className="text-lg font-bold text-slate-900 truncate mb-1">{meeting.title}</h3>
                  <div className="flex items-center gap-3">
                    <span className="px-2 py-0.5 bg-slate-100 rounded text-[10px] font-bold text-slate-500 uppercase">{new Date(meeting.date).toLocaleDateString()}</span>
                    <span className="px-2 py-0.5 bg-blue-50 rounded text-[10px] font-bold text-blue-600 uppercase">{Math.floor(meeting.duration / 60)}m {meeting.duration % 60}s</span>
                  </div>
                </div>
                <button onClick={(e) => { e.stopPropagation(); onDeleteMeeting(meeting.id); }} className="w-10 h-10 flex items-center justify-center text-red-400 bg-red-50 rounded-xl active:bg-red-100">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="absolute bottom-0 left-0 right-0 p-6 bg-gradient-to-t from-slate-50 via-slate-50/90 safe-pb z-20">
        <button onClick={() => setShowTitlePrompt(true)} className="w-full bg-blue-600 text-white h-16 rounded-2xl text-lg font-bold shadow-lg shadow-blue-500/30 flex items-center justify-center gap-3 active:bg-blue-700 transition-all">
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M12 4v16m8-8H4" /></svg>
          Record Session
        </button>
      </div>

      {showTitlePrompt && (
        <div className="fixed inset-0 z-[100] flex flex-col justify-end bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-[2.5rem] p-8 space-y-6 animate-in slide-in-from-bottom-full duration-300 safe-pb">
            <div className="text-center">
              <h3 className="text-2xl font-black text-slate-900">New Session</h3>
              <p className="text-blue-600 text-xs font-bold uppercase tracking-widest mt-1">Target: {targetLanguage}</p>
            </div>
            <input
              type="text"
              value={meetingTitle}
              onChange={(e) => setMeetingTitle(e.target.value)}
              placeholder="Session title..."
              className="w-full bg-slate-50 border-2 border-slate-100 h-16 rounded-xl text-center font-bold focus:outline-none focus:border-blue-500 text-xl"
              autoFocus
              onKeyDown={(e) => e.key === 'Enter' && handleConfirmStart()}
            />
            <div className="flex flex-col gap-3">
              <button
                onClick={handleConfirmStart}
                disabled={isRequestingPermission}
                className="w-full bg-blue-600 disabled:bg-slate-300 text-white h-16 rounded-xl text-lg font-bold shadow-md"
              >
                {isRequestingPermission ? 'Connecting Hardware...' : 'Start Now'}
              </button>
              <button onClick={() => setShowTitlePrompt(false)} className="h-12 text-slate-400 font-bold text-sm uppercase tracking-widest">Cancel</button>
            </div>
          </div>
        </div>
      )}

      {showSettings && (
        <div className="fixed inset-0 z-[100] flex flex-col justify-end bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-[2.5rem] p-8 space-y-6 safe-pb">
            <h3 className="text-xl font-black text-slate-900 text-center uppercase tracking-tight">Translation Target</h3>
            <div className="grid grid-cols-2 gap-3 max-h-[40vh] overflow-y-auto pr-2 custom-scrollbar">
              {LANGUAGES.map(lang => (
                <button 
                  key={lang} 
                  onClick={() => setTargetLanguage(lang)} 
                  className={`h-14 rounded-xl border-2 font-bold text-sm transition-all ${targetLanguage === lang ? 'bg-blue-600 border-blue-600 text-white shadow-md' : 'bg-slate-50 border-slate-100 text-slate-500'}`}
                >
                  {lang}
                </button>
              ))}
            </div>
            <button onClick={() => setShowSettings(false)} className="w-full bg-slate-900 text-white h-16 rounded-xl text-lg font-bold">Close</button>
          </div>
        </div>
      )}
    </div>
  );
};

export default Dashboard;