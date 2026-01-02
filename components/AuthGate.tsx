
import React, { useState } from 'react';

interface AuthGateProps {
  onUnlock: (key: string) => void;
}

const AuthGate: React.FC<AuthGateProps> = ({ onUnlock }) => {
  const [key, setKey] = useState('');
  const [error, setError] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (key.length < 4) {
      setError(true);
      return;
    }
    onUnlock(key);
  };

  return (
    <div className="h-full w-full bg-slate-950 flex flex-col items-center justify-center p-8 text-white">
      <div className="mb-12 text-center">
        <div className="w-20 h-20 bg-blue-600/20 rounded-full flex items-center justify-center mx-auto mb-6 border border-blue-500/30 shadow-[0_0_50px_rgba(37,99,235,0.2)]">
          <svg className="w-10 h-10 text-blue-500 animate-pulse" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
          </svg>
        </div>
        <h1 className="text-2xl font-black tracking-tight mb-2">Meeting Notes</h1>
        <p className="text-slate-500 text-xs uppercase tracking-[0.2em]">Authorized Access Only</p>
      </div>

      <form onSubmit={handleSubmit} className="w-full space-y-6">
        <div className="relative">
          <input
            type="password"
            value={key}
            onChange={(e) => { setKey(e.target.value); setError(false); }}
            placeholder="Enter Protected Key"
            className={`w-full bg-slate-900 border ${error ? 'border-red-500 shadow-[0_0_15px_rgba(239,68,68,0.2)]' : 'border-slate-800'} text-center py-5 rounded-2xl text-xl font-mono tracking-widest focus:outline-none focus:border-blue-500 transition-all`}
            autoFocus
          />
          {error && <p className="text-red-500 text-[10px] text-center mt-2 font-bold uppercase tracking-wider">Invalid Key Access Denied</p>}
        </div>

        <button
          type="submit"
          className="w-full bg-blue-600 hover:bg-blue-500 text-white py-5 rounded-2xl font-bold shadow-2xl shadow-blue-900/20 active:scale-95 transition-all"
        >
          Unlock Workspace
        </button>
      </form>

      <footer className="mt-20 text-[10px] text-slate-700 font-mono text-center leading-relaxed">
        ENCRYPTION: AES-256-GCM<br/>
        OWNER STATUS: PROTECTED<br/>
        SESSION: ZERO-KNOWLEDGE
      </footer>
    </div>
  );
};

export default AuthGate;
