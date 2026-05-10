import { useState } from 'react';
import { socket } from '../socket';
import type { LobbyView } from '../types';

interface Props {
  view: LobbyView;
  mySeat: number;
  onLeave: () => void;
}

const SEAT_LABELS = ['South', 'East', 'North', 'West'];

export default function LobbyScreen({ view, mySeat, onLeave }: Props) {
  const [difficulty, setDifficulty] = useState<'easy' | 'medium' | 'hard'>(view.botDifficulty as any);
  const allFilled = view.seats.every(s => s.type !== 'empty');

  function fillBots() {
    socket.emit('lobby:fill_bots', { difficulty });
  }

  function startGame() {
    socket.emit('lobby:start', {});
  }

  return (
    <div className="flex flex-col items-center justify-center h-full gap-6 px-4">
      <div className="text-center">
        <p className="text-green-200 text-xs uppercase tracking-widest mb-1">Room Code</p>
        <h2 className="text-4xl font-bold text-white tracking-widest">{view.roomCode}</h2>
        <p className="text-green-300 text-xs mt-1">Share this code with friends</p>
      </div>

      {/* Seats */}
      <div className="bg-white/10 rounded-2xl p-5 w-full max-w-sm">
        <p className="text-white/60 text-xs uppercase tracking-wider mb-3">Players</p>
        <div className="flex flex-col gap-2">
          {view.seats.map((seat, i) => (
            <div
              key={i}
              className={`flex items-center gap-3 rounded-lg px-3 py-2 ${
                i === mySeat ? 'bg-white/20' : 'bg-white/5'
              }`}
            >
              <span className="text-white/40 text-xs w-12">{SEAT_LABELS[i]}</span>
              {seat.type === 'empty' ? (
                <span className="text-white/30 text-sm italic">Empty</span>
              ) : (
                <>
                  <span className={`text-sm font-medium ${seat.type === 'bot' ? 'text-yellow-300' : 'text-white'}`}>
                    {seat.name}
                  </span>
                  {seat.type === 'bot' && (
                    <span className="text-yellow-400/60 text-xs ml-auto">Bot</span>
                  )}
                  {i === mySeat && (
                    <span className="text-green-300 text-xs ml-auto">You</span>
                  )}
                </>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Host controls */}
      {view.isHost && (
        <div className="w-full max-w-sm flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <label className="text-white/60 text-xs flex-1">Bot difficulty</label>
            <select
              value={difficulty}
              onChange={e => setDifficulty(e.target.value as any)}
              className="bg-white/20 text-white text-xs rounded-lg px-2 py-1 border border-white/30 focus:outline-none"
            >
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
          </div>

          <button
            onClick={fillBots}
            disabled={allFilled}
            className="w-full py-2 rounded-lg bg-yellow-500/80 text-yellow-900 font-medium text-sm hover:bg-yellow-400 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
          >
            Fill Empty Seats with Bots
          </button>

          <button
            onClick={startGame}
            disabled={!allFilled}
            className="w-full py-2.5 rounded-lg bg-white text-green-900 font-semibold text-sm hover:bg-green-50 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
          >
            Start Game
          </button>
        </div>
      )}

      {!view.isHost && (
        <p className="text-white/40 text-sm">Waiting for host to start the game…</p>
      )}

      <button onClick={onLeave} className="text-white/30 text-xs hover:text-white/60 transition-colors">
        Leave room
      </button>
    </div>
  );
}
