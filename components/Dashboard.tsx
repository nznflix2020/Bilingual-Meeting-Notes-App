
import React, { useState, useEffect } from 'react';
import { Meeting } from '../types';

interface DashboardProps {
  meetings: Meeting[];
  onStart: (title?: string) => void;
  onOpenMeeting: (m: Meeting) => void;
  onLogout: () => void;
}

const Dashboard: React.FC<DashboardProps> = ({ meetings, onStart, onOpenMeeting, onLogout }) => {
  const [showTitlePrompt, setShowTitlePrompt] = useState(false);
  const [showInstallHelp, setShowInstallHelp] = useState(false);
  const [meetingTitle, setMeetingTitle] = useState('');
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [isStandalone, setIsStandalone] = useState(false);

  useEffect(() => {
    if (window.matchMedia('(display-mode: standalone)').matches || (window.navigator as any).standalone) {
      setIsStandalone(true);
    }

    const handleBeforeInstallPrompt = (e: any) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', () => {
      setDeferredPrompt(null);
      setIsStandalone(true);
    });

    return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) {
      setShowInstallHelp(true);
      return;
    }
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setDeferredPrompt(null);
    }
  };

  const handleShareApp = async () => {
    const appUrl = window.location.origin;
    const shareData = {
      title: 'Meeting Notes',
      text: 'Download Meeting Notes - High Fidelity Bilingual AI Transcription.',
      url: appUrl,
    };

    if (navigator.share) {
      try { await navigator.share(shareData); } catch (err) { console.debug('Share failed', err); }
    } else {
      window.open(`https://wa.me/?text=${encodeURIComponent(shareData.text + " " + shareData.url)}`, '_blank');
    }
  };

  const handleConfirmStart = () => {
    onStart(meetingTitle);
    setShowTitlePrompt(false);
    setMeetingTitle('');
  };

  return (
    <div className="flex flex-col h-full p-6 relative">
      <header className="mb-6 flex justify-between items-start">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 tracking-tight">Meeting Notes</h1>
          <p className="text-slate-500 text-sm">Bilingual AI Transcription</p>
        </div>
        <div className="flex gap-2">
          <button 
            onClick={handleShareApp}
            className="p-3 bg-white rounded-2xl shadow-sm border border-slate-100 text-blue-600 active:scale-90 transition-transform"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" /></svg>
          </button>
          <button onClick={onLogout} className="p-3 bg-white rounded-2xl shadow-sm border border-slate-100 text-slate-400">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" /></svg>
          </button>
        </div>
      </header>

      {/* PWA Install Guide if not standalone */}
      {!isStandalone && (
        <div className="mb-6 bg-slate-900 rounded-[2rem] p-5 text-white shadow-xl flex items-center justify-between animate-in fade-in slide-in-from-top-4">
          <div className="flex items-center gap-3">
            <div className="bg-blue-500 p-2 rounded-xl">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>
            </div>
            <div>
              <p className="font-bold text-xs">Run as Mobile App</p>
              <p className="text-[9px] opacity-60">Install for best experience</p>
            </div>
          </div>
          <button 
            onClick={handleInstallClick}
            className="bg-blue-600 px-4 py-2 rounded-xl font-bold text-[10px] active:scale-95 transition-all"
          >
            {deferredPrompt ? 'Install Now' : 'How to Install?'}
          </button>
        </div>
      )}

      <div className="flex-1 overflow-y-auto space-y-4">
        <h2 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Recent Meetings</h2>
        {meetings.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center bg-white/50 rounded-[2.5rem] border border-dashed border-slate-200">
            <svg className="w-10 h-10 text-slate-200 mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" /></svg>
            <p className="text-slate-400 text-xs px-8">No meetings yet.</p>
          </div>
        ) : (
          meetings.map((meeting) => (
            <button key={meeting.id} onClick={() => onOpenMeeting(meeting)} className="w-full text-left bg-white p-5 rounded-[2rem] shadow-sm border border-slate-100 hover:border-blue-200 active:scale-[0.98] transition-all">
              <div className="flex justify-between items-center">
                <div className="overflow-hidden">
                  <h3 className="font-bold text-slate-800 truncate">{meeting.title}</h3>
                  <p className="text-[10px] text-slate-400 mt-1">{new Date(meeting.date).toLocaleDateString()} • {Math.floor(meeting.duration / 60)}m {meeting.duration % 60}s</p>
                </div>
                <div className="bg-slate-50 p-2 rounded-xl text-slate-300">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M9 5l7 7-7 7" /></svg>
                </div>
              </div>
            </button>
          ))
        )}
      </div>

      <div className="mt-6">
        <button onClick={() => setShowTitlePrompt(true)} className="w-full bg-blue-600 text-white py-5 rounded-[2rem] font-bold shadow-xl shadow-blue-100 hover:bg-blue-700 active:scale-95 transition-all">
          New Meeting
        </button>
      </div>

      {/* Title Prompt Modal */}
      {showTitlePrompt && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-[2.5rem] p-8 space-y-6 animate-in slide-in-from-bottom-full duration-300">
            <h3 className="text-center text-xl font-black text-slate-800">Meeting Title</h3>
            <input type="text" value={meetingTitle} onChange={(e) => setMeetingTitle(e.target.value)} placeholder="Topic name..." className="w-full bg-slate-50 border border-slate-200 p-5 rounded-2xl text-center font-semibold outline-none" autoFocus />
            <div className="flex flex-col gap-3">
              <button onClick={handleConfirmStart} className="w-full bg-blue-600 text-white py-5 rounded-2xl font-bold shadow-lg">Start Meeting</button>
              <button onClick={() => setShowTitlePrompt(false)} className="w-full py-4 text-slate-400 font-bold text-sm">Cancel</button>
            </div>
          </div>
        </div>
      )}

      {/* Troubleshooting Install Modal */}
      {showInstallHelp && (
        <div className="fixed inset-0 z-[60] flex flex-col justify-center bg-black/80 backdrop-blur-md p-6 overflow-y-auto">
          <div className="bg-white rounded-[3rem] p-8 space-y-6">
            <div className="text-center">
              <div className="w-16 h-16 bg-blue-50 rounded-full flex items-center justify-center mx-auto mb-4">
                <svg className="w-8 h-8 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
              </div>
              <h3 className="text-xl font-black text-slate-900">Installation Guide</h3>
              <p className="text-slate-500 text-sm mt-2">If the 'Install' button is missing, follow these steps:</p>
            </div>

            <div className="space-y-4">
              <div className="flex gap-4">
                <div className="w-6 h-6 bg-slate-100 rounded-full flex items-center justify-center flex-shrink-0 text-xs font-bold text-slate-600">1</div>
                <p className="text-xs text-slate-600">Ensure the link starts with <span className="font-mono font-bold text-blue-600">https://</span>. Private local IPs (http) block installation.</p>
              </div>
              <div className="flex gap-4">
                <div className="w-6 h-6 bg-slate-100 rounded-full flex items-center justify-center flex-shrink-0 text-xs font-bold text-slate-600">2</div>
                <p className="text-xs text-slate-600">Copy the link and <b>manually</b> paste it into the <b>Chrome App</b>. Do not use the email's internal browser.</p>
              </div>
              <div className="flex gap-4">
                <div className="w-6 h-6 bg-slate-100 rounded-full flex items-center justify-center flex-shrink-0 text-xs font-bold text-slate-600">3</div>
                <p className="text-xs text-slate-600">Tap the <b>three dots (⋮)</b> in Chrome and select <b>"Install app"</b> or <b>"Add to Home Screen"</b>.</p>
              </div>
            </div>

            <button onClick={() => setShowInstallHelp(false)} className="w-full bg-slate-900 text-white py-4 rounded-2xl font-bold">Got it</button>
          </div>
        </div>
      )}
    </div>
  );
};

export default Dashboard;
