import React, { useState, useEffect } from 'react';
import { Meeting } from '../types';

interface DashboardProps {
  meetings: Meeting[];
  onStart: (title: string, stream: MediaStream, audioCtx: AudioContext) => void;
  onOpenMeeting: (m: Meeting) => void;
  onDeleteMeeting: (id: string) => void;
  targetLanguage: string;
  setTargetLanguage: (lang: string) => void;
}

const LANGUAGES = ['English', 'French', 'Spanish', 'German', 'Chinese', 'Urdu', 'Hindi'];

const Dashboard: React.FC<DashboardProps> = ({ 
  meetings, onStart, onOpenMeeting, onDeleteMeeting, 
  targetLanguage, setTargetLanguage 
}) => {
  const [showTitlePrompt, setShowTitlePrompt] = useState(false);
  const [meetingTitle, setMeetingTitle] = useState('');
  const [isRequestingPermission, setIsRequestingPermission] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [canInstall, setCanInstall] = useState(!!(window as any).deferredInstallPrompt);

  useEffect(() => {
    const handlePrompt = () => setCanInstall(true);
    window.addEventListener('beforeinstallprompt', handlePrompt);
    return () => window.removeEventListener('beforeinstallprompt', handlePrompt);
  }, []);

  const handleConfirmStart = async () => {
    setIsRequestingPermission(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        audio: { 
          echoCancellation: true, 
          noiseSuppression: true, 
          autoGainControl: true 
        } 
      });

      const AudioCtxClass = window.AudioContext || (window as any).webkitAudioContext;
      const audioCtx = new AudioCtxClass({ sampleRate: 16000 });
      
      if (audioCtx.state === 'suspended') {
        await audioCtx.resume();
      }

      onStart(meetingTitle, stream, audioCtx);
      setShowTitlePrompt(false);
      setMeetingTitle('');
    } catch (err) {
      console.error("Permission request failed:", err);
      alert("Microphone Access Required: Please allow microphone access in your browser settings and try again.");
    } finally {
      setIsRequestingPermission(false);
    }
  };

  return (
    <div className="flex flex-col h-full bg-slate-50 overflow-hidden">
      <header className="px-6 pt-10 pb-4 flex justify-between items-start flex-shrink-0">
        <div>
          <h1 className="text-4xl font-black text-slate-900 tracking-tighter">Sessions</h1>
          <p className="text-slate-500 text-base font-semibold">AI Multilingual Notes</p>
        </div>
        <div className="flex gap-3">
          {canInstall && (
            <button onClick={() => (window as any).deferredInstallPrompt?.prompt()} className="w-12 h-12 flex items-center justify-center bg-blue-100 rounded-2xl text-blue-700 animate-pulse">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>
            </button>
          )}
          <button onClick={() => setShowSettings(true)} className="w-12 h-12 flex items-center justify-center bg-white rounded-2xl shadow-sm border border-slate-200 text-slate-600">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
          </button>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-6 space-y-4 pb-36 custom-scrollbar">
        <h2 className="text-xs font-black text-slate-400 uppercase tracking-widest px-1">Recent Sessions</h2>
        {meetings.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center bg-white rounded-[2.5rem] border-2 border-dashed border-slate-200 shadow-inner">
            <div className="w-20 h-20 bg-slate-50 rounded-full flex items-center justify-center mb-6">
              <svg className="w-10 h-10 text-slate-300" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" /></svg>
            </div>
            <p className="text-slate-500 text-lg px-8 font-medium italic">No recordings yet.</p>
            <p className="text-slate-400 text-sm mt-2">Tap the button below to start.</p>
          </div>
        ) : (
          meetings.map((meeting) => (
            <div key={meeting.id} className="relative group active:scale-[0.98] transition-transform">
              <div onClick={() => onOpenMeeting(meeting)} className="w-full text-left bg-white p-6 rounded-[2.2rem] shadow-sm border border-slate-200 flex items-center justify-between gap-4">
                <div className="overflow-hidden flex-1">
                  <h3 className="text-lg font-bold text-slate-900 truncate leading-tight mb-1">{meeting.title}</h3>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-400 uppercase">{new Date(meeting.date).toLocaleDateString()}</span>
                    <span className="w-1 h-1 bg-slate-300 rounded-full"></span>
                    <span className="text-xs font-bold text-blue-500 uppercase">{Math.floor(meeting.duration / 60)}m {meeting.duration % 60}s</span>
                  </div>
                </div>
                <button onClick={(e) => { e.stopPropagation(); onDeleteMeeting(meeting.id); }} className="w-12 h-12 flex items-center justify-center text-red-500 bg-red-50 rounded-2xl border border-red-100">
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="absolute bottom-0 left-0 right-0 p-6 bg-gradient-to-t from-slate-50 via-slate-50/90 safe-pb z-20">
        <button onClick={() => setShowTitlePrompt(true)} className="w-full bg-blue-600 text-white py-6 rounded-[2.2rem] text-xl font-black shadow-2xl shadow-blue-500/40 flex items-center justify-center gap-3">
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3.5} d="M12 4v16m8-8H4" /></svg>
          Record Now
        </button>
      </div>

      {showTitlePrompt && (
        <div className="fixed inset-0 z-[100] flex flex-col justify-end bg-black/70 backdrop-blur-md p-4">
          <div className="bg-white rounded-[2.5rem] p-8 space-y-6 animate-in slide-in-from-bottom-full duration-300 safe-pb">
            <div className="text-center">
              <h3 className="text-2xl font-black text-slate-900 tracking-tight">New Recording</h3>
              <p className="text-slate-500 text-sm font-bold uppercase tracking-widest mt-2">Target: {targetLanguage}</p>
            </div>
            <input
              type="text"
              value={meetingTitle}
              onChange={(e) => setMeetingTitle(e.target.value)}
              placeholder="Give it a name..."
              className="w-full bg-slate-50 border-2 border-slate-100 p-6 rounded-2xl text-center font-bold focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100 transition-all text-xl"
              autoFocus
              onKeyDown={(e) => e.key === 'Enter' && handleConfirmStart()}
            />
            <div className="flex flex-col gap-4">
              <button
                onClick={handleConfirmStart}
                disabled={isRequestingPermission}
                className="w-full bg-blue-600 disabled:bg-blue-400 text-white py-6 rounded-[1.8rem] text-lg font-black shadow-lg"
              >
                {isRequestingPermission ? 'Requesting Mic...' : 'Confirm & Start'}
              </button>
              <button onClick={() => setShowTitlePrompt(false)} className="py-4 text-slate-400 font-black text-sm uppercase tracking-widest">Nevermind</button>
            </div>
          </div>
        </div>
      )}

      {showSettings && (
        <div className="fixed inset-0 z-[100] flex flex-col justify-end bg-black/70 backdrop-blur-md p-4">
          <div className="bg-white rounded-[2.5rem] p-8 space-y-6 safe-pb">
            <h3 className="text-2xl font-black text-slate-900 text-center tracking-tight">App Settings</h3>
            <div className="space-y-2">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-2">Primary Language</label>
              <div className="grid grid-cols-2 gap-3 max-h-64 overflow-y-auto pr-1 custom-scrollbar">
                {LANGUAGES.map(lang => (
                  <button key={lang} onClick={() => setTargetLanguage(lang)} className={`py-5 rounded-2xl border-2 font-black text-base transition-all ${targetLanguage === lang ? 'bg-blue-50 border-blue-500 text-blue-700' : 'bg-slate-50 border-slate-100 text-slate-500'}`}>
                    {lang}
                  </button>
                ))}
              </div>
            </div>
            <button onClick={() => setShowSettings(false)} className="w-full bg-slate-900 text-white py-6 rounded-[1.8rem] text-lg font-black shadow-xl">Save Changes</button>
          </div>
        </div>
      )}
    </div>
  );
};

export default Dashboard;