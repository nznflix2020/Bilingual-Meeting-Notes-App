import React, { useState, useEffect } from 'react';
import { AppView, Meeting } from './types';
import Dashboard from './components/Dashboard';
import RecordingRoom from './components/RecordingRoom';
import MeetingSummaryView from './components/MeetingSummaryView';
import AuthGate from './components/AuthGate';
import { encryptData, decryptData } from './utils/crypto';
import { deleteAudioBlob } from './services/storageService';

const App: React.FC = () => {
  const [view, setView] = useState<AppView>(AppView.AUTH);
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [currentMeeting, setCurrentMeeting] = useState<Meeting | null>(null);
  const [masterKey, setMasterKey] = useState<string | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);
  
  // Mobile Audio Compatibility State
  const [activeStream, setActiveStream] = useState<MediaStream | null>(null);
  const [activeAudioContext, setActiveAudioContext] = useState<AudioContext | null>(null);

  const [targetLanguage, setTargetLanguage] = useState<string>(() => {
    return localStorage.getItem('majlis_target_lang') || 'English';
  });

  useEffect(() => {
    localStorage.setItem('majlis_target_lang', targetLanguage);
  }, [targetLanguage]);

  useEffect(() => {
    if (!masterKey) return;
    const loadData = async () => {
      const encrypted = localStorage.getItem('majlis_vault_v2');
      if (encrypted) {
        try {
          const decrypted = await decryptData(encrypted, masterKey);
          const parsed = JSON.parse(decrypted);
          setMeetings(Array.isArray(parsed) ? parsed : []);
          setIsLoaded(true);
        } catch (e) {
          setMasterKey(null);
          setView(AppView.AUTH);
        }
      } else {
        setMeetings([]);
        setIsLoaded(true);
      }
    };
    loadData();
  }, [masterKey]);

  useEffect(() => {
    if (!masterKey || !isLoaded) return;
    const saveData = async () => {
      try {
        const encrypted = await encryptData(JSON.stringify(meetings), masterKey);
        localStorage.setItem('majlis_vault_v2', encrypted);
      } catch (e) {}
    };
    saveData();
  }, [meetings, masterKey, isLoaded]);

  const handleUnlock = (key: string) => {
    setMasterKey(key);
    setView(AppView.DASHBOARD);
  };

  const startNewMeeting = (title: string, stream: MediaStream, audioCtx: AudioContext) => {
    const newId = Date.now().toString();
    const newMeeting: Meeting = {
      id: newId,
      title: title?.trim() || `Meeting ${new Date().toLocaleDateString()}`,
      date: new Date().toISOString(),
      transcription: "",
      duration: 0,
      targetLanguage: targetLanguage
    };
    setActiveStream(stream);
    setActiveAudioContext(audioCtx);
    setCurrentMeeting(newMeeting);
    setView(AppView.RECORDING);
  };

  const handleFinishMeeting = (finalMeeting: Meeting) => {
    setMeetings(prev => [finalMeeting, ...prev.filter(m => m.id !== finalMeeting.id)]);
    setCurrentMeeting(finalMeeting);
    // Cleanup audio resources
    activeStream?.getTracks().forEach(t => t.stop());
    activeAudioContext?.close();
    setActiveStream(null);
    setActiveAudioContext(null);
    setView(AppView.SUMMARY);
  };

  const handleCancelMeeting = () => {
    activeStream?.getTracks().forEach(t => t.stop());
    activeAudioContext?.close();
    setActiveStream(null);
    setActiveAudioContext(null);
    setView(AppView.DASHBOARD);
  };

  const handleDeleteMeeting = async (id: string) => {
    if (window.confirm("Delete this meeting permanently?")) {
      setMeetings(prev => prev.filter(m => m.id !== id));
      try { await deleteAudioBlob(id); } catch (e) {}
      if (currentMeeting?.id === id) {
        setCurrentMeeting(null);
        setView(AppView.DASHBOARD);
      }
    }
  };

  const openMeeting = (meeting: Meeting) => {
    setCurrentMeeting(meeting);
    setView(AppView.SUMMARY);
  };

  return (
    <div className="h-[100dvh] w-full bg-slate-50 flex flex-col relative safe-pt safe-pb overflow-hidden">
      {view === AppView.AUTH && <AuthGate onUnlock={handleUnlock} />}
      {view === AppView.DASHBOARD && (
        <Dashboard 
          meetings={meetings} 
          onStart={startNewMeeting} 
          onOpenMeeting={openMeeting}
          onDeleteMeeting={handleDeleteMeeting}
          onLogout={() => { setMasterKey(null); setView(AppView.AUTH); }}
          targetLanguage={targetLanguage}
          setTargetLanguage={setTargetLanguage}
        />
      )}
      {view === AppView.RECORDING && currentMeeting && (
        <RecordingRoom 
          meeting={currentMeeting} 
          preppedStream={activeStream!}
          preppedAudioContext={activeAudioContext!}
          onFinish={handleFinishMeeting} 
          onCancel={handleCancelMeeting}
          onLogout={() => { setMasterKey(null); setView(AppView.AUTH); }}
        />
      )}
      {view === AppView.SUMMARY && currentMeeting && (
        <MeetingSummaryView 
          meeting={currentMeeting} 
          onBack={() => setView(AppView.DASHBOARD)}
          onLogout={() => { setMasterKey(null); setView(AppView.AUTH); }}
          onDelete={() => handleDeleteMeeting(currentMeeting.id)}
        />
      )}
    </div>
  );
};

export default App;