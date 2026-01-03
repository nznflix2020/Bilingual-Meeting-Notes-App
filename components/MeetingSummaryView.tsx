import React, { useState, useEffect } from 'react';
import { Meeting, DiarizedTurn } from '../types';
import { generateMeetingMinutes } from '../services/geminiService';

interface MeetingSummaryViewProps {
  meeting: Meeting;
  onBack: () => void;
  onLogout: () => void;
  onDelete?: () => void;
}

const MeetingSummaryView: React.FC<MeetingSummaryViewProps> = ({ meeting, onBack, onLogout, onDelete }) => {
  const [loading, setLoading] = useState(!meeting.summary);
  const [showShareOptions, setShowShareOptions] = useState(false);
  const [copying, setCopying] = useState(false);
  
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
  }, [meeting]);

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

  const shareContent = async (title: string, text: string) => {
    if (navigator.share) {
      try {
        await navigator.share({ title, text });
      } catch (err) { console.debug('Native share error', err); }
    } else {
      copyToClipboard(text);
    }
    setShowShareOptions(false);
  };

  const copyToClipboard = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopying(true);
      setTimeout(() => setCopying(false), 2000);
    } catch (err) {
      alert("Failed to copy");
    }
  };

  const formattedDate = new Date(meeting.date).toLocaleDateString('en-US', {
    month: 'long', day: 'numeric', year: 'numeric'
  });

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-full p-10 text-center bg-slate-50">
        <div className="w-16 h-16 border-4 border-blue-100 border-t-blue-600 rounded-full animate-spin mb-6"></div>
        <h3 className="text-xl font-bold text-slate-800 mb-2">Analyzing Session</h3>
        <p className="text-slate-500 text-sm">Organizing notes and translations...</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full bg-slate-50 relative">
      <div className="sticky top-0 bg-white/80 backdrop-blur-md z-20 px-6 py-4 border-b border-slate-100 flex items-center justify-between">
        <div className="flex items-center gap-4 overflow-hidden">
          <button onClick={onBack} className="p-2 -ml-2 text-slate-400">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
          </button>
          <div className="flex flex-col overflow-hidden">
            <h2 className="text-lg font-bold text-slate-800 truncate leading-tight">{meeting.title}</h2>
            <p className="text-[10px] font-medium text-slate-400 uppercase">{formattedDate}</p>
          </div>
        </div>
        <div className="flex gap-1">
          {onDelete && (
            <button onClick={onDelete} className="p-2 text-red-300 hover:text-red-500">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
            </button>
          )}
          <button onClick={onLogout} className="p-2 text-slate-400">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" /></svg>
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6 space-y-8 pb-40">
        <section>
          <h3 className="text-[10px] font-bold text-blue-600 uppercase tracking-widest mb-3">Executive Summary</h3>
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
            <h3 className="text-[10px] font-bold text-blue-600 uppercase tracking-widest">Verbatim Highlights</h3>
            <button onClick={() => {
              if (data) copyToClipboard(data.diarizedTranscript.map(t => `[${t.timeOffset}] ${t.speaker}: ${t.text}`).join('\n'));
            }} className="text-[10px] font-bold uppercase bg-slate-100 px-3 py-1.5 rounded-full text-slate-500">
              {copying ? 'Copied' : 'Copy All'}
            </button>
          </div>
          <div className="space-y-4">
            {data?.diarizedTranscript.map((turn, idx) => (
              <div key={idx} className="flex flex-col gap-1">
                <div className="flex items-center justify-between px-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[9px] font-black text-slate-400 uppercase tracking-tighter">{turn.speaker}</span>
                    <span className="text-[9px] font-bold text-blue-500 font-mono px-2 py-0.5 bg-blue-50 rounded">[{turn.timeOffset}]</span>
                  </div>
                  {turn.confidence !== undefined && (
                    <div className="flex items-center gap-1 opacity-60">
                      <div className="w-8 h-1 bg-slate-200 rounded-full overflow-hidden">
                        <div className={`h-full ${turn.confidence > 0.8 ? 'bg-emerald-500' : 'bg-amber-500'}`} style={{ width: `${turn.confidence * 100}%` }} />
                      </div>
                      <span className="text-[8px] font-bold text-slate-400">{(turn.confidence * 100).toFixed(0)}%</span>
                    </div>
                  )}
                </div>
                {turn.voiceProfile && (
                  <p className="text-[8px] italic text-slate-400 px-1 mb-1">{turn.voiceProfile}</p>
                )}
                <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm text-sm text-slate-600">
                  {turn.text}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <div className="fixed bottom-0 left-0 right-0 p-4 bg-white/95 backdrop-blur-md border-t border-slate-200 z-30 safe-pb">
        <button onClick={() => setShowShareOptions(true)} className="w-full bg-blue-600 text-white py-4 rounded-2xl font-bold shadow-lg">
          Share & Export
        </button>
      </div>

      {showShareOptions && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-300">
          <div className="bg-white rounded-[2.5rem] p-6 space-y-3 animate-in slide-in-from-bottom-full duration-300 safe-pb">
            <h4 className="font-black text-slate-800 text-center mb-2">Export Session</h4>
            <button onClick={() => {
              const text = `Summary: ${data?.summary}\n\nAction Items:\n${data?.actionItems.join('\n')}`;
              shareContent('Meeting Summary', text);
            }} className="w-full bg-slate-50 p-4 rounded-3xl text-left border border-slate-100">
              <p className="font-bold text-sm">Summary & Actions</p>
            </button>
            <button onClick={() => {
              const text = data?.diarizedTranscript.map(t => `[${t.timeOffset}] ${t.speaker}: ${t.text}`).join('\n');
              shareContent('Full Transcript', text || '');
            }} className="w-full bg-slate-50 p-4 rounded-3xl text-left border border-slate-100">
              <p className="font-bold text-sm">Full Transcript</p>
            </button>
            <button onClick={() => setShowShareOptions(false)} className="w-full py-4 text-slate-400 font-bold text-sm">Close</button>
          </div>
        </div>
      )}
    </div>
  );
};

export default MeetingSummaryView;