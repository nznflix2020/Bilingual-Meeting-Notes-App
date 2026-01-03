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
  const [targetLanguage, setTargetLanguage] = useState<string>(() => {
    return localStorage.getItem('majlis_target_lang') || 'English';
  });

  useEffect(() => {
    localStorage.setItem('majlis_target_lang', targetLanguage);
  }, [targetLanguage]);

  // Load and decrypt meetings when masterKey is set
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
          console.error("Decryption failed", e);
          setMasterKey(null);
          setView(AppView.AUTH);
          alert("Decryption failed. Please ensure your access key is correct.");
        }
      } else {
        setMeetings([]);
        setIsLoaded(true);
      }
    };

    loadData();
  }, [masterKey]);

  // Sync state to LocalStorage (Encrypted)
  useEffect(() => {
    if (!masterKey || !isLoaded) return;

    const saveData = async () => {
      try {
        const encrypted = await encryptData(JSON.stringify(meetings), masterKey);
        localStorage.setItem('majlis_vault_v2', encrypted);
      } catch (e) {
        console.error("Failed to persist vault:", e);
      }
    };

    saveData();
  }, [meetings, masterKey, isLoaded]);

  const handleUnlock = (key: string) => {
    setMasterKey(key);
    setView(AppView.DASHBOARD);
  };

  const startNewMeeting = (title?: string) => {
    const newId = Date.now().toString();
    const newMeeting: Meeting = {
      id: newId,
      title: title?.trim() || `Meeting ${new Date().toLocaleDateString()}`,
      date: new Date().toISOString(),
      transcription: "",
      duration: 0,
      targetLanguage: targetLanguage
    };
    setCurrentMeeting(newMeeting);
    setView(AppView.RECORDING);
  };

  const handleFinishMeeting = (finalMeeting: Meeting) => {
    setMeetings(prev => {
      const filtered = prev.filter(m => m.id !== finalMeeting.id);
      return [finalMeeting, ...filtered];
    });
    setCurrentMeeting(finalMeeting);
    setView(AppView.SUMMARY);
  };

  const handleDeleteMeeting = async (id: string) => {
    if (window.confirm("Delete this meeting permanently? This action cannot be undone.")) {
      // 1. Remove from state (which triggers storage save via useEffect)
      setMeetings(prev => prev.filter(m => m.id !== id));
      
      // 2. Clean up IndexedDB
      try {
        await deleteAudioBlob(id);
      } catch (e) {
        console.error("Audio cleanup failed:", e);
      }

      // 3. Navigate back if we were viewing it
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

  const handleLogout = () => {
    setMasterKey(null);
    setIsLoaded(false);
    setView(AppView.AUTH);
  };

  return (
    <div className="h-[100dvh] w-full bg-slate-50 flex flex-col relative safe-pt safe-pb overflow-hidden">
      {view === AppView.AUTH && (
        <AuthGate onUnlock={handleUnlock} />
      )}

      {view === AppView.DASHBOARD && (
        <Dashboard 
          meetings={meetings} 
          onStart={startNewMeeting} 
          onOpenMeeting={openMeeting}
          onDeleteMeeting={handleDeleteMeeting}
          onLogout={handleLogout}
          targetLanguage={targetLanguage}
          setTargetLanguage={setTargetLanguage}
        />
      )}
      
      {view === AppView.RECORDING && currentMeeting && (
        <RecordingRoom 
          meeting={currentMeeting} 
          onFinish={handleFinishMeeting} 
          onCancel={() => setView(AppView.DASHBOARD)}
          onLogout={handleLogout}
        />
      )}

      {view === AppView.SUMMARY && currentMeeting && (
        <MeetingSummaryView 
          meeting={currentMeeting} 
          onBack={() => setView(AppView.DASHBOARD)}
          onLogout={handleLogout}
          onDelete={() => handleDeleteMeeting(currentMeeting.id)}
        />
      )}
    </div>
  );
};

export default App;