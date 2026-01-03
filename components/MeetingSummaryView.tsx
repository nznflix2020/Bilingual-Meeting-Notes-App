import React, { useState, useEffect } from 'react';
import { Meeting, DiarizedTurn } from '../types';
import { generateMeetingMinutes } from '../services/geminiService';

interface MeetingSummaryViewProps {
  meeting: Meeting;
  onBack: () => void;
  onDelete?: () => void;
}

const MeetingSummaryView: React.FC<MeetingSummaryViewProps> = ({ meeting, onBack, onDelete }) => {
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
    month: 'short', day: 'numeric', year: 'numeric'
  });

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-full p-12 text-center bg-slate-50">
        <div className="w-20 h-20 border-8 border-blue-100 border-t-blue-600 rounded-full animate-spin mb-8"></div>
        <h3 className="text-3xl font-black text-slate-900 mb-3 tracking-tighter">AI Analysis</h3>
        <p className="text-slate-500 text-lg font-medium">Extracting highlights and actions...</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full bg-slate-50 relative">
      <div className="sticky top-0 bg-white/90 backdrop-blur-xl z-30 px-6 pt-10 pb-6 border-b border-slate-200 flex items-center justify-between">
        <div className="flex items-center gap-5 overflow-hidden">
          <button onClick={onBack} className="w-12 h-12 flex items-center justify-center bg-slate-100 rounded-2xl text-slate-500">
            <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M15 19l-7-7 7-7" /></svg>
          </button>
          <div className="flex flex-col overflow-hidden">
            <h2 className="text-xl font-black text-slate-900 truncate leading-tight tracking-tight">{meeting.title}</h2>
            <p className="text-[11px] font-black text-blue-500 uppercase tracking-widest">{formattedDate}</p>
          </div>
        </div>
        <div className="flex gap-2">
          {onDelete && (
            <button onClick={onDelete} className="w-12 h-12 flex items-center justify-center text-red-500 bg-red-50 rounded-2xl border border-red-100">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6 space-y-12 pb-44 custom-scrollbar">
        <section>
          <h3 className="text-[11px] font-black text-slate-400 uppercase tracking-widest mb-4 px-2">Executive Summary</h3>
          <div className="bg-white p-7 rounded-[2.5rem] border-2 border-slate-100 shadow-xl shadow-slate-200/40 leading-relaxed text-slate-700 text-lg">
            {data?.summary}
          </div>
        </section>

        <section>
          <h3 className="text-[11px] font-black text-slate-400 uppercase tracking-widest mb-4 px-2">Action Items</h3>
          <div className="space-y-4">
            {data?.actionItems.map((item, idx) => (
              <div key={idx} className="flex gap-5 bg-blue-50 p-6 rounded-[2rem] border-2 border-blue-100/50 items-center">
                <div className="w-8 h-8 rounded-full border-4 border-blue-400 flex-shrink-0 shadow-inner" />
                <span className="text-slate-800 text-lg font-black tracking-tight">{item}</span>
              </div>
            ))}
            {data?.actionItems.length === 0 && <p className="text-slate-400 text-center italic py-4">No specific actions identified.</p>}
          </div>
        </section>

        <section>
          <div className="flex items-center justify-between mb-5 px-2">
            <h3 className="text-[11px] font-black text-slate-400 uppercase tracking-widest">Transcript</h3>
            <button onClick={() => {
              if (data) copyToClipboard(data.diarizedTranscript.map(t => `[${t.timeOffset}] ${t.speaker}: ${t.text}`).join('\n'));
            }} className="text-[10px] font-black uppercase bg-blue-600 px-4 py-2 rounded-full text-white shadow-lg shadow-blue-500/20">
              {copying ? 'COPIED' : 'COPY ALL'}
            </button>
          </div>
          <div className="space-y-6">
            {data?.diarizedTranscript.map((turn, idx) => (
              <div key={idx} className="flex flex-col gap-2">
                <div className="flex items-center justify-between px-2">
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-black text-slate-900 uppercase tracking-tighter">{turn.speaker}</span>
                    <span className="text-[10px] font-black text-blue-500 font-mono px-3 py-1 bg-blue-100 rounded-full tracking-tighter">[{turn.timeOffset}]</span>
                  </div>
                </div>
                <div className="bg-white p-6 rounded-[2.2rem] border-2 border-slate-50 shadow-sm text-lg text-slate-700 leading-relaxed">
                  {turn.text}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <div className="fixed bottom-0 left-0 right-0 p-6 bg-gradient-to-t from-white via-white/95 backdrop-blur-md z-40 safe-pb border-t border-slate-100">
        <button onClick={() => setShowShareOptions(true)} className="w-full bg-blue-600 text-white py-6 rounded-[2.2rem] text-xl font-black shadow-2xl shadow-blue-500/40">
          Share Insights
        </button>
      </div>

      {showShareOptions && (
        <div className="fixed inset-0 z-[100] flex flex-col justify-end bg-black/70 backdrop-blur-md p-4">
          <div className="bg-white rounded-[3rem] p-8 space-y-4 animate-in slide-in-from-bottom-full duration-300 safe-pb">
            <h4 className="text-2xl font-black text-slate-900 text-center mb-4 tracking-tight">Export Session</h4>
            <button onClick={() => {
              const text = `Summary: ${data?.summary}\n\nAction Items:\n${data?.actionItems.join('\n')}`;
              shareContent('Meeting Summary', text);
            }} className="w-full bg-slate-50 p-6 rounded-3xl text-left border-2 border-slate-100 active:bg-blue-50 active:border-blue-200">
              <p className="font-black text-lg text-slate-900">Summary & Actions</p>
              <p className="text-slate-500 text-sm mt-1">Perfect for email or chat.</p>
            </button>
            <button onClick={() => {
              const text = data?.diarizedTranscript.map(t => `[${t.timeOffset}] ${t.speaker}: ${t.text}`).join('\n');
              shareContent('Full Transcript', text || '');
            }} className="w-full bg-slate-50 p-6 rounded-3xl text-left border-2 border-slate-100 active:bg-blue-50 active:border-blue-200">
              <p className="font-black text-lg text-slate-900">Verbatim Transcript</p>
              <p className="text-slate-500 text-sm mt-1">The full recording record.</p>
            </button>
            <button onClick={() => setShowShareOptions(false)} className="w-full py-5 text-slate-400 font-black text-base uppercase tracking-widest mt-2">Dismiss</button>
          </div>
        </div>
      )}
    </div>
  );
};

export default MeetingSummaryView;