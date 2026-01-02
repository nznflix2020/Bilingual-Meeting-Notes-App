
import React, { useState, useEffect, useRef } from 'react';
import { Meeting, DiarizedTurn } from '../types';
import { generateMeetingMinutes } from '../services/geminiService';
import { getAudioBlob } from '../services/storageService';

interface MeetingSummaryViewProps {
  meeting: Meeting;
  onBack: () => void;
  onLogout: () => void;
}

const MeetingSummaryView: React.FC<MeetingSummaryViewProps> = ({ meeting, onBack, onLogout }) => {
  const [loading, setLoading] = useState(!meeting.summary);
  const [showShareOptions, setShowShareOptions] = useState(false);
  const [copying, setCopying] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  
  const [data, setData] = useState<{
    summary: string;
    minutes: string[];
    actionItems: string[];
    diarizedTranscript: DiarizedTurn[];
  } | null>(meeting.summary ? {
    summary: meeting.summary,
    minutes: meeting.minutes || [],
    actionItems: meeting.actionItems || [],
    diarizedTranscript: meeting.diarizedTranscript || []
  } : null);

  useEffect(() => {
    if (!meeting.summary) processMeeting();
    loadAudio();
  }, [meeting]);

  const loadAudio = async () => {
    if (meeting.audioStorageKey) {
      const blob = await getAudioBlob(meeting.audioStorageKey);
      if (blob) {
        setAudioUrl(URL.createObjectURL(blob));
      }
    }
  };

  const processMeeting = async () => {
    try {
      setLoading(true);
      const result = await generateMeetingMinutes(meeting.transcription);
      setData(result);
      meeting.summary = result.summary;
      meeting.minutes = result.minutes;
      meeting.actionItems = result.actionItems;
      meeting.diarizedTranscript = result.diarizedTranscript;
    } catch (e) {
      console.error("Processing failed", e);
    } finally {
      setLoading(false);
    }
  };

  const handleTranscriptEdit = (index: number, newText: string) => {
    if (!data) return;
    const updatedTranscript = [...data.diarizedTranscript];
    updatedTranscript[index].text = newText;
    setData({ ...data, diarizedTranscript: updatedTranscript });
    meeting.diarizedTranscript = updatedTranscript;
  };

  const jumpToAudio = (timeStr: string) => {
    if (!audioRef.current || !timeStr) return;
    const [mins, secs] = timeStr.split(':').map(Number);
    const targetSeconds = (mins * 60) + secs;
    audioRef.current.currentTime = targetSeconds;
    audioRef.current.play();
  };

  const shareContent = async (title: string, text: string) => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: title,
          text: text,
        });
      } catch (err) { console.debug('Native share error', err); }
    } else {
      copyToClipboard(text);
    }
    setShowShareOptions(false);
  };

  const handleNativeShare = async () => {
    if (!data) return;
    const shareText = `Meeting Summary: ${meeting.title}\n\n${data.summary}\n\nAction Items:\n- ${data.actionItems.join('\n- ')}`;
    shareContent(meeting.title, shareText);
  };

  const handleShareActionsOnly = () => {
    if (!data) return;
    const text = `Action Items: ${meeting.title}\n\n${data.actionItems.map(a => `• ${a}`).join('\n')}`;
    shareContent('Action Items', text);
  };

  const handleShareMinutesOnly = () => {
    if (!data) return;
    const text = `Meeting Minutes: ${meeting.title}\n\n${data.minutes.map(m => `• ${m}`).join('\n')}`;
    shareContent('Meeting Minutes', text);
  };

  const copyToClipboard = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopying(true);
      setTimeout(() => setCopying(false), 2000);
    } catch (err) {
      alert("Failed to copy to clipboard");
    }
  };

  const handleCopyTranscript = () => {
    if (!data) return;
    const transcriptText = data.diarizedTranscript
      .map(t => `[${t.timeOffset || '--:--'}] ${t.speaker} (${t.role}): ${t.text}`)
      .join('\n\n');
    copyToClipboard(transcriptText);
  };

  const handleSaveFullReport = () => {
    if (!data) return;
    const content = `
MEETING NOTES: ${meeting.title}
Date: ${new Date(meeting.date).toLocaleString()}
Duration: ${Math.floor(meeting.duration / 60)}m ${meeting.duration % 60}s

EXECUTIVE SUMMARY
=================
${data.summary}

MINUTES
=======
${data.minutes.map(m => `• ${m}`).join('\n')}

ACTION ITEMS
============
${data.actionItems.map(a => `[ ] ${a}`).join('\n')}

FULL TRANSCRIPT
===============
${data.diarizedTranscript.map(t => `[${t.timeOffset || '--:--'}] ${t.speaker} (${t.role}): ${t.text}`).join('\n\n')}
    `.trim();

    downloadTxtFile(content, `${meeting.title.replace(/\s+/g, '_')}_Full_Report.txt`);
    setShowShareOptions(false);
  };

  const downloadTxtFile = (content: string, filename: string) => {
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  };

  const formattedDate = new Date(meeting.date).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric'
  });

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-full p-10 text-center bg-slate-50">
        <div className="w-16 h-16 border-4 border-blue-100 border-t-blue-600 rounded-full animate-spin mb-6"></div>
        <h3 className="text-xl font-bold text-slate-800 mb-2">Refining Notes</h3>
        <p className="text-slate-500 text-sm">Processing conversation audio and structure...</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full bg-slate-50 relative">
      <div className="sticky top-0 bg-white/80 backdrop-blur-md z-20 px-6 py-4 border-b border-slate-100 flex items-center justify-between">
        <div className="flex items-center gap-4 overflow-hidden">
          <button onClick={onBack} className="p-2 -ml-2 text-slate-400 hover:text-slate-600">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
          </button>
          <div className="flex flex-col overflow-hidden">
            <h2 className="text-lg font-bold text-slate-800 truncate leading-tight">{meeting.title}</h2>
            <p className="text-[10px] font-medium text-slate-400 uppercase tracking-wider">{formattedDate}</p>
          </div>
        </div>
        <button 
          onClick={onLogout}
          className="p-2 text-slate-400 hover:text-slate-600"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
          </svg>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-6 space-y-8 pb-32">
        <section>
          <h3 className="text-[10px] font-bold text-blue-600 uppercase tracking-widest mb-3">Summary</h3>
          <div className="bg-white p-6 rounded-[2rem] border border-slate-100 shadow-sm leading-relaxed text-slate-600 text-sm">
            {data?.summary}
          </div>
        </section>

        <section>
          <h3 className="text-[10px] font-bold text-blue-600 uppercase tracking-widest mb-3">Action Items</h3>
          <div className="space-y-3">
            {data?.actionItems.map((item, idx) => (
              <div key={idx} className="flex gap-4 bg-blue-50/40 p-5 rounded-3xl border border-blue-100/30">
                <div className="w-6 h-6 rounded-full border-2 border-blue-400 flex-shrink-0" />
                <span className="text-slate-700 text-sm font-semibold">{item}</span>
              </div>
            ))}
          </div>
        </section>

        <section>
          <div className="flex items-center justify-between mb-4">
            <div className="flex flex-col">
              <h3 className="text-[10px] font-bold text-blue-600 uppercase tracking-widest">Full Conversation</h3>
              {audioUrl && <p className="text-[8px] text-slate-400 uppercase tracking-tighter">Tap text to play audio</p>}
            </div>
            <button 
              onClick={handleCopyTranscript}
              className={`text-[10px] font-bold uppercase tracking-widest px-3 py-1.5 rounded-full transition-all ${
                copying ? 'bg-emerald-500 text-white' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
              }`}
            >
              {copying ? 'Copied!' : 'Copy'}
            </button>
          </div>
          <div className="space-y-4">
            {data?.diarizedTranscript.map((turn, idx) => (
              <div key={idx} className="flex flex-col gap-1 group">
                <div className="flex items-center justify-between px-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[9px] font-black text-slate-400 uppercase tracking-tighter">{turn.speaker}</span>
                    <button 
                      onClick={() => jumpToAudio(turn.timeOffset || '00:00')}
                      className="text-[9px] font-bold text-blue-500 hover:underline font-mono px-2 py-0.5 bg-blue-50 rounded"
                    >
                      [{turn.timeOffset || '--:--'}]
                    </button>
                  </div>
                </div>
                <div className="bg-white p-2 rounded-2xl border border-slate-100 shadow-sm transition-all focus-within:ring-2 focus-within:ring-blue-100 active:bg-slate-50 cursor-pointer" onClick={() => jumpToAudio(turn.timeOffset || '00:00')}>
                  <textarea
                    value={turn.text}
                    readOnly
                    className="w-full bg-transparent border-none focus:ring-0 text-sm text-slate-600 leading-relaxed resize-none p-2 cursor-pointer"
                    style={{ height: 'auto', minHeight: '40px' }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {audioUrl && (
        <div className="fixed bottom-0 left-0 right-0 bg-white/95 backdrop-blur-md border-t border-slate-200 p-4 z-30 shadow-[0_-10px_30px_rgba(0,0,0,0.05)]">
          <audio 
            ref={audioRef} 
            src={audioUrl} 
            controls 
            className="w-full h-10"
          />
        </div>
      )}

      <div className="p-6 bg-white border-t border-slate-100 space-y-3 z-40">
        <button 
          onClick={() => setShowShareOptions(true)}
          className="w-full bg-blue-600 text-white py-4 rounded-2xl font-bold shadow-lg shadow-blue-100 flex items-center justify-center gap-2 active:scale-95 transition-all"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" /></svg>
          Share & Export
        </button>
      </div>

      {showShareOptions && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-300">
          <div className="bg-white rounded-[2.5rem] p-6 space-y-3 animate-in slide-in-from-bottom-full duration-300 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4">
              <h4 className="font-bold text-slate-800">Share Options</h4>
              <button onClick={() => setShowShareOptions(false)} className="text-slate-400">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3">
              <button 
                onClick={handleNativeShare}
                className="w-full bg-slate-50 hover:bg-slate-100 p-5 rounded-3xl flex items-center gap-4 transition-colors border border-slate-100"
              >
                <div className="w-10 h-10 bg-blue-500 rounded-2xl flex items-center justify-center text-white">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" /></svg>
                </div>
                <div className="text-left">
                  <p className="font-bold text-slate-800 text-sm">Send Summary to Apps</p>
                  <p className="text-[10px] text-slate-500">WhatsApp, Gmail, etc.</p>
                </div>
              </button>
              
              <button 
                onClick={handleSaveFullReport}
                className="w-full bg-slate-50 hover:bg-slate-100 p-5 rounded-3xl flex items-center gap-4 transition-colors border border-slate-100"
              >
                <div className="w-10 h-10 bg-emerald-500 rounded-2xl flex items-center justify-center text-white">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" /></svg>
                </div>
                <div className="text-left">
                  <p className="font-bold text-slate-800 text-sm">Save Full Report (.txt)</p>
                  <p className="text-[10px] text-slate-500">Summary, Minutes & Transcript</p>
                </div>
              </button>
            </div>
            
            <button 
              onClick={() => setShowShareOptions(false)}
              className="w-full py-4 text-slate-400 font-bold text-sm mt-2"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default MeetingSummaryView;
