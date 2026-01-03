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
      console.error("Analysis failed", e);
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
      <div className="flex flex-col items-center justify-center h-full p-16 text-center bg-slate-50">
        <div className="w-28 h-28 border-[14px] border-blue-100 border-t-blue-600 rounded-full animate-spin mb-10 shadow-lg"></div>
        <h3 className="text-5xl font-black text-slate-900 mb-4 tracking-tighter">AI Analysis</h3>
        <p className="text-slate-500 text-2xl font-bold leading-relaxed">Processing your session insights...</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full bg-slate-50 relative">
      <div className="sticky top-0 bg-white/95 backdrop-blur-2xl z-30 px-8 pt-16 pb-8 border-b-2 border-slate-100 flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-6 overflow-hidden">
          <button onClick={onBack} className="w-20 h-20 flex items-center justify-center bg-slate-100 rounded-3xl text-slate-500 active:bg-slate-200">
            <svg className="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3.5} d="M15 19l-7-7 7-7" /></svg>
          </button>
          <div className="flex flex-col overflow-hidden">
            <h2 className="text-3xl font-black text-slate-900 truncate leading-tight tracking-tight">{meeting.title}</h2>
            <p className="text-xs font-black text-blue-600 uppercase tracking-[0.3em] mt-1">{formattedDate}</p>
          </div>
        </div>
        <div className="flex gap-2">
          {onDelete && (
            <button onClick={onDelete} className="w-16 h-16 flex items-center justify-center text-red-500 bg-red-50 rounded-2xl border border-red-100">
              <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-8 space-y-16 pb-48 custom-scrollbar">
        <section>
          <h3 className="text-xs font-black text-slate-400 uppercase tracking-[0.4em] mb-6 px-2">Executive Summary</h3>
          <div className="bg-white p-10 rounded-[3rem] border-4 border-slate-100 shadow-xl leading-relaxed text-slate-800 text-2xl font-bold">
            {data?.summary}
          </div>
        </section>

        <section>
          <h3 className="text-xs font-black text-slate-400 uppercase tracking-[0.4em] mb-6 px-2">Action Items</h3>
          <div className="space-y-6">
            {data?.actionItems.map((item, idx) => (
              <div key={idx} className="flex gap-6 bg-blue-600 p-8 rounded-[2.5rem] items-center shadow-lg shadow-blue-500/30">
                <div className="w-10 h-10 rounded-full border-[6px] border-white/40 flex-shrink-0" />
                <span className="text-white text-2xl font-black tracking-tight leading-tight">{item}</span>
              </div>
            ))}
          </div>
        </section>

        <section>
          <div className="flex items-center justify-between mb-8 px-2">
            <h3 className="text-xs font-black text-slate-400 uppercase tracking-[0.4em]">Transcript</h3>
            <button onClick={() => {
              if (data) copyToClipboard(data.diarizedTranscript.map(t => `[${t.timeOffset}] ${t.speaker}: ${t.text}`).join('\n'));
            }} className="text-xs font-black uppercase bg-slate-900 px-6 py-3 rounded-full text-white active:bg-slate-700">
              {copying ? 'COPIED' : 'COPY ALL'}
            </button>
          </div>
          <div className="space-y-10">
            {data?.diarizedTranscript.map((turn, idx) => (
              <div key={idx} className="flex flex-col gap-3">
                <div className="flex items-center justify-between px-2">
                  <div className="flex items-center gap-4">
                    <span className="text-sm font-black text-slate-900 uppercase tracking-widest">{turn.speaker}</span>
                    <span className="text-xs font-black text-blue-600 bg-blue-50 px-4 py-1.5 rounded-xl">[{turn.timeOffset}]</span>
                  </div>
                </div>
                <div className="bg-white p-8 rounded-[2.5rem] border-2 border-slate-100 shadow-sm text-xl text-slate-600 leading-relaxed font-bold">
                  {turn.text}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <div className="fixed bottom-0 left-0 right-0 p-8 bg-gradient-to-t from-white via-white/95 backdrop-blur-lg z-40 safe-pb border-t-2 border-slate-100">
        <button onClick={() => setShowShareOptions(true)} className="w-full bg-blue-600 text-white h-24 rounded-[2.5rem] text-2xl font-black shadow-2xl active:bg-blue-700">
          Share Insights
        </button>
      </div>

      {showShareOptions && (
        <div className="fixed inset-0 z-[100] flex flex-col justify-end bg-black/80 backdrop-blur-lg p-6">
          <div className="bg-white rounded-[4rem] p-10 space-y-6 safe-pb animate-in slide-in-from-bottom-full duration-300">
            <h4 className="text-4xl font-black text-slate-900 text-center mb-6 tracking-tighter">Export</h4>
            <button onClick={() => {
              const text = `Summary: ${data?.summary}\n\nAction Items:\n${data?.actionItems.join('\n')}`;
              shareContent('Meeting Summary', text);
            }} className="w-full bg-slate-50 p-8 rounded-[2rem] text-left border-4 border-slate-100 active:bg-blue-50 active:border-blue-200">
              <p className="font-black text-2xl text-slate-900">Summary & Actions</p>
              <p className="text-slate-500 text-lg mt-1">Condensed highlights.</p>
            </button>
            <button onClick={() => {
              const text = data?.diarizedTranscript.map(t => `[${t.timeOffset}] ${t.speaker}: ${t.text}`).join('\n');
              shareContent('Full Transcript', text || '');
            }} className="w-full bg-slate-50 p-8 rounded-[2rem] text-left border-4 border-slate-100 active:bg-blue-50 active:border-blue-200">
              <p className="font-black text-2xl text-slate-900">Verbatim Transcript</p>
              <p className="text-slate-500 text-lg mt-1">The complete record.</p>
            </button>
            <button onClick={() => setShowShareOptions(false)} className="w-full h-20 text-slate-400 font-black text-xl uppercase tracking-widest mt-4">Dismiss</button>
          </div>
        </div>
      )}
    </div>
  );
};

export default MeetingSummaryView;