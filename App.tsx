
import React, { useState, useEffect } from 'react';
import { AppView, Meeting } from './types';
import Dashboard from './components/Dashboard';
import RecordingRoom from './components/RecordingRoom';
import MeetingSummaryView from './components/MeetingSummaryView';
import AuthGate from './components/AuthGate';
import { encryptData, decryptData } from './utils/crypto';

const App: React.FC = () => {
  const [view, setView] = useState<AppView>(AppView.AUTH);
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [currentMeeting, setCurrentMeeting] = useState<Meeting | null>(null);
  const [masterKey, setMasterKey] = useState<string | null>(null);

  // Load and decrypt meetings when masterKey is set
  useEffect(() => {
    if (!masterKey) return;

    const loadData = async () => {
      const encrypted = localStorage.getItem('majlis_vault_v2');
      if (encrypted) {
        try {
          const decrypted = await decryptData(encrypted, masterKey);
          setMeetings(JSON.parse(decrypted));
        } catch (e) {
          console.error("Decryption failed", e);
          setMasterKey(null);
          setView(AppView.AUTH);
          alert("Invalid Access Key. Data remains protected.");
        }
      }
    };

    loadData();
  }, [masterKey]);

  // Encrypt and save meetings whenever they change
  useEffect(() => {
    if (!masterKey || meetings.length === 0) return;

    const saveData = async () => {
      try {
        const encrypted = await encryptData(JSON.stringify(meetings), masterKey);
        localStorage.setItem('majlis_vault_v2', encrypted);
      } catch (e) {
        console.error("Encryption failed during save", e);
      }
    };

    saveData();
  }, [meetings, masterKey]);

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
      duration: 0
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

  const openMeeting = (meeting: Meeting) => {
    setCurrentMeeting(meeting);
    setView(AppView.SUMMARY);
  };

  const handleLogout = () => {
    setMasterKey(null);
    setView(AppView.AUTH);
  };

  return (
    <div className="h-screen w-full bg-slate-50 flex flex-col max-w-md mx-auto relative shadow-2xl safe-pt safe-pb overflow-hidden">
      {view === AppView.AUTH && (
        <AuthGate onUnlock={handleUnlock} />
      )}

      {view === AppView.DASHBOARD && (
        <Dashboard 
          meetings={meetings} 
          onStart={startNewMeeting} 
          onOpenMeeting={openMeeting}
          onLogout={handleLogout}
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
        />
      )}
    </div>
  );
};

export default App;
