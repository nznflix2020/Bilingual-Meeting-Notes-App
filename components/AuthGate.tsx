
import React, { useState } from 'react';

interface AuthGateProps {
  onUnlock: (key: string) => void;
}

const AuthGate: React.FC<AuthGateProps> = ({ onUnlock }) => {
  const [key, setKey] = useState('');
  const [error, setError] = useState(false);
  const [showKey, setShowKey] = useState(false);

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
            type={showKey ? "text" : "password"}
            value={key}
            onChange={(e) => { setKey(e.target.value); setError(false); }}
            placeholder="Enter Protected Key"
            className={`w-full bg-slate-900 border ${error ? 'border-red-500 shadow-[0_0_15px_rgba(239,68,68,0.2)]' : 'border-slate-800'} text-center py-5 rounded-2xl text-xl font-mono tracking-widest focus:outline-none focus:border-blue-500 transition-all pr-14`}
            autoFocus
          />
          <button
            type="button"
            onClick={() => setShowKey(!showKey)}
            className="absolute right-4 top-1/2 -translate-y-1/2 p-2 text-slate-500 hover:text-slate-300 transition-colors"
            aria-label={showKey ? "Hide key" : "Show key"}
          >
            {showKey ? (
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l18 18" />
              </svg>
            ) : (
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
              </svg>
            )}
          </button>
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
