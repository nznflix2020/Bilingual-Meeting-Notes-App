import React, { useState, useEffect } from 'react';
import { AppView, Meeting } from './types';
import Dashboard from './components/Dashboard';
import RecordingRoom from './components/RecordingRoom';
import MeetingSummaryView from './components/MeetingSummaryView';
import { deleteAudioBlob } from './services/storageService';

const App: React.FC = () => {
  const [view, setView] = useState<AppView>(AppView.DASHBOARD);
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [currentMeeting, setCurrentMeeting] = useState<Meeting | null>(null);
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

  // Load plain data on mount
  useEffect(() => {
    const rawData = localStorage.getItem('majlis_vault_v2');
    if (rawData) {
      try {
        const parsed = JSON.parse(rawData);
        setMeetings(Array.isArray(parsed) ? parsed : []);
      } catch (e) {
        console.error("Failed to parse local storage data:", e);
        setMeetings([]);
      }
    }
    setIsLoaded(true);
  }, []);

  // Save plain data when meetings change
  useEffect(() => {
    if (!isLoaded) return;
    localStorage.setItem('majlis_vault_v2', JSON.stringify(meetings));
  }, [meetings, isLoaded]);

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
      {view === AppView.DASHBOARD && (
        <Dashboard 
          meetings={meetings} 
          onStart={startNewMeeting} 
          onOpenMeeting={openMeeting}
          onDeleteMeeting={handleDeleteMeeting}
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
        />
      )}
      {view === AppView.SUMMARY && currentMeeting && (
        <MeetingSummaryView 
          meeting={currentMeeting} 
          onBack={() => setView(AppView.DASHBOARD)}
          onDelete={() => handleDeleteMeeting(currentMeeting.id)}
        />
      )}
    </div>
  );
};

export default App;