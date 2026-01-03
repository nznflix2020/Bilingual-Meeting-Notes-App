import React, { useState, useEffect } from 'react';
import { Meeting } from '../types';

interface DashboardProps {
  meetings: Meeting[];
  onStart: (title?: string) => void;
  onOpenMeeting: (m: Meeting) => void;
  onDeleteMeeting: (id: string) => void;
  onLogout: () => void;
  targetLanguage: string;
  setTargetLanguage: (lang: string) => void;
}

const LANGUAGES = ['English', 'French', 'Spanish', 'German', 'Chinese', 'Urdu', 'Hindi'];

const Dashboard: React.FC<DashboardProps> = ({ 
  meetings, onStart, onOpenMeeting, onDeleteMeeting, onLogout, 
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

  const handleInstallClick = async () => {
    const promptEvent = (window as any).deferredInstallPrompt;
    if (!promptEvent) return;
    
    promptEvent.prompt();
    const { outcome } = await promptEvent.userChoice;
    if (outcome === 'accepted') {
      (window as any).deferredInstallPrompt = null;
      setCanInstall(false);
    }
  };

  const handleConfirmStart = async () => {
    // CRITICAL: Request microphone immediately in the click handler to satisfy mobile browser security.
    setIsRequestingPermission(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      
      // Permission successfully obtained. Pass control to the recording room.
      // We do not stop the tracks here because we want to maintain the "active" state 
      // as we transition to the RecordingRoom component.
      
      onStart(meetingTitle);
      setShowTitlePrompt(false);
      setMeetingTitle('');
    } catch (err) {
      console.error("Permission request failed:", err);
      alert("Microphone Access Required: To record meetings, please allow microphone access in your browser settings.");
    } finally {
      setIsRequestingPermission(false);
    }
  };

  return (
    <div className="flex flex-col h-full p-6 relative bg-slate-50 overflow-hidden">
      <header className="mb-6 flex justify-between items-start flex-shrink-0">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 tracking-tight">Meeting Notes</h1>
          <p className="text-slate-500 text-sm font-medium">Professional AI Companion</p>
        </div>
        <div className="flex gap-2">
          {canInstall && (
            <button 
              onClick={handleInstallClick}
              className="p-3 bg-blue-100 rounded-2xl shadow-sm border border-blue-200 text-blue-700 animate-pulse active:scale-90 transition-transform"
              title="Install App"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
              </svg>
            </button>
          )}
          <button 
            onClick={() => setShowSettings(true)}
            className="p-3 bg-white rounded-2xl shadow-sm border border-slate-100 text-slate-600 active:scale-90 transition-transform"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
          </button>
          <button 
            onClick={onLogout}
            className="p-3 bg-white rounded-2xl shadow-sm border border-slate-100 text-slate-400 active:scale-90 transition-transform"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
            </svg>
          </button>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto space-y-4 pb-32 custom-scrollbar">
        <h2 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest px-1">Meeting History</h2>
        {meetings.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center bg-white/50 rounded-[2.5rem] border border-dashed border-slate-200">
            <p className="text-slate-400 text-sm px-8 font-medium italic">Your vault is empty.</p>
          </div>
        ) : (
          meetings.map((meeting) => (
            <div key={meeting.id} className="relative group">
              <div
                onClick={() => onOpenMeeting(meeting)}
                className="w-full text-left bg-white p-5 rounded-[2rem] shadow-sm border border-slate-100 hover:border-blue-200 transition-all active:scale-[0.98] flex items-center justify-between gap-4 cursor-pointer"
              >
                <div className="overflow-hidden flex-1">
                  <h3 className="font-bold text-slate-800 truncate leading-tight">{meeting.title}</h3>
                  <p className="text-[10px] font-medium text-slate-400 mt-1">
                    {new Date(meeting.date).toLocaleDateString()} • {Math.floor(meeting.duration / 60)}m {meeting.duration % 60}s
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={(e) => { 
                      e.stopPropagation(); 
                      onDeleteMeeting(meeting.id); 
                    }}
                    className="p-3 text-red-400 bg-red-50/50 rounded-xl hover:bg-red-100 transition-colors active:scale-90"
                    aria-label="Delete Meeting"
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="absolute bottom-0 left-0 right-0 p-6 bg-gradient-to-t from-slate-50 via-slate-50/90 flex-shrink-0 safe-pb">
        <button
          onClick={() => setShowTitlePrompt(true)}
          className="w-full bg-blue-600 text-white py-5 rounded-[2rem] font-bold shadow-2xl shadow-blue-500/30 active:scale-95 transition-all flex items-center justify-center gap-3"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M12 4v16m8-8H4" />
          </svg>
          New Meeting
        </button>
      </div>

      {showTitlePrompt && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-[2.5rem] p-8 space-y-6 animate-in slide-in-from-bottom-full duration-300 safe-pb">
            <div className="text-center">
              <h3 className="text-xl font-black text-slate-800">New Session</h3>
              <p className="text-slate-500 text-xs mt-1">Translating to: {targetLanguage}</p>
            </div>
            <input
              type="text"
              value={meetingTitle}
              onChange={(e) => setMeetingTitle(e.target.value)}
              placeholder="Session Title"
              className="w-full bg-slate-50 border border-slate-200 p-5 rounded-2xl text-center font-semibold focus:outline-none focus:border-blue-500 transition-all text-lg"
              autoFocus
              onKeyDown={(e) => e.key === 'Enter' && handleConfirmStart()}
            />
            <div className="flex flex-col gap-3">
              <button
                onClick={handleConfirmStart}
                disabled={isRequestingPermission}
                className="w-full bg-blue-600 disabled:bg-blue-400 text-white py-5 rounded-2xl font-bold shadow-lg active:scale-95 transition-all"
              >
                {isRequestingPermission ? 'Connecting Mic...' : 'Confirm & Start'}
              </button>
              <button onClick={() => setShowTitlePrompt(false)} className="py-2 text-slate-400 font-bold text-sm">Cancel</button>
            </div>
          </div>
        </div>
      )}

      {showSettings && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-[2.5rem] p-8 space-y-6 animate-in slide-in-from-bottom-full duration-300 safe-pb">
            <h3 className="text-xl font-black text-slate-800 text-center">Settings</h3>
            <div>
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-2">Target Language</label>
              <div className="grid grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-2 custom-scrollbar">
                {LANGUAGES.map(lang => (
                  <button
                    key={lang}
                    onClick={() => setTargetLanguage(lang)}
                    className={`p-4 rounded-xl border font-bold text-sm transition-all ${
                      targetLanguage === lang 
                      ? 'bg-blue-50 border-blue-500 text-blue-600' 
                      : 'bg-white border-slate-100 text-slate-600'
                    }`}
                  >
                    {lang}
                  </button>
                ))}
              </div>
            </div>
            <button onClick={() => setShowSettings(false)} className="w-full bg-slate-900 text-white py-4 rounded-2xl font-bold">Done</button>
          </div>
        </div>
      )}
    </div>
  );
};

export default Dashboard;