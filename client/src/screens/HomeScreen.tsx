import { useState } from 'react';
import { socket, connect } from '../socket';

export default function HomeScreen() {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [tab, setTab] = useState<'create' | 'join'>('create');

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    connect();
    socket.emit('lobby:create', { name: name.trim() });
  }

  function handleJoin(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || code.length < 3) return;
    connect();
    socket.emit('lobby:join', { name: name.trim(), roomCode: code });
  }

  return (
    <div className="flex flex-col items-center justify-center h-full gap-8 px-4">
      <div className="text-center">
        <h1 className="text-5xl font-bold text-white tracking-tight">Pinochle</h1>
      </div>

      <div className="bg-white/10 backdrop-blur rounded-2xl p-6 w-full max-w-sm shadow-xl">
        {/* Tab */}
        <div className="flex rounded-lg overflow-hidden mb-5 border border-white/20">
          {(['create', 'join'] as const).map(t => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`flex-1 py-2 text-sm font-medium transition-colors ${
                tab === t ? 'bg-white text-green-900' : 'text-white hover:bg-white/10'
              }`}
            >
              {t === 'create' ? 'Create Game' : 'Join Game'}
            </button>
          ))}
        </div>

        <form onSubmit={tab === 'create' ? handleCreate : handleJoin} className="flex flex-col gap-3">
          <input
            className="w-full rounded-lg px-3 py-2 bg-white/20 text-white placeholder-white/50 border border-white/30 focus:outline-none focus:border-white text-sm"
            placeholder="Your name"
            value={name}
            onChange={e => setName(e.target.value)}
            maxLength={20}
            autoFocus
          />

          {tab === 'join' && (
            <input
              className="w-full rounded-lg px-3 py-2 bg-white/20 text-white placeholder-white/50 border border-white/30 focus:outline-none focus:border-white text-sm tracking-widest text-center"
              placeholder="Room code (3 digits)"
              value={code}
              onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 3))}
              maxLength={3}
              inputMode="numeric"
              pattern="[0-9]*"
            />
          )}

          <button
            type="submit"
            disabled={!name.trim() || (tab === 'join' && code.length < 3)}
            className="w-full py-2.5 rounded-lg bg-white text-green-900 font-semibold text-sm hover:bg-green-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            {tab === 'create' ? 'Create Room' : 'Join Room'}
          </button>
        </form>
      </div>
    </div>
  );
}
