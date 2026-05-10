import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { socket } from '../socket';
import type { Seat } from '../types';

interface ChatMessage {
  seat: Seat;
  name: string;
  text: string;
  ts: number;
}

interface Props {
  mySeat: Seat;
}

const SEAT_COLORS = [
  'text-emerald-300',
  'text-blue-300',
  'text-violet-300',
  'text-orange-300',
];

export default function ChatPanel({ mySeat: _mySeat }: Props) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [unread, setUnread] = useState(0);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function onMsg(msg: ChatMessage) {
      setMessages(prev => [...prev, msg]);
      if (!open) setUnread(n => n + 1);
    }
    socket.on('chat:message', onMsg);
    return () => { socket.off('chat:message', onMsg); };
  }, [open]);

  useEffect(() => {
    if (open) {
      setUnread(0);
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
      inputRef.current?.focus();
    }
  }, [open]);

  useEffect(() => {
    if (open) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages]);

  function send() {
    const text = draft.trim();
    if (!text) return;
    socket.emit('chat:message', { text });
    setDraft('');
    inputRef.current?.focus();
  }

  return (
    <>
      {/* Toggle button — sits just below the score bar so it never overlaps cards */}
      <button
        onClick={() => setOpen(o => !o)}
        className="fixed top-[52px] right-2 z-30 w-10 h-10 rounded-full bg-black/60 text-white flex items-center justify-center shadow-xl active:bg-black/80 transition-colors text-lg"
        aria-label="Toggle chat"
      >
        💬
        {unread > 0 && (
          <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-red-500 text-white text-xs font-bold flex items-center justify-center">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {/* Chat panel — opens downward from the button */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.97 }}
            transition={{ duration: 0.15 }}
            className="fixed top-[96px] right-2 z-30 w-72 rounded-2xl shadow-2xl overflow-hidden flex flex-col"
            style={{ background: 'rgba(10,20,12,0.92)', backdropFilter: 'blur(8px)', border: '1px solid rgba(255,255,255,0.08)' }}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-3 py-2 border-b border-white/10">
              <span className="text-white/80 text-xs font-semibold tracking-wide uppercase">Table Chat</span>
              <button onClick={() => setOpen(false)} className="text-white/40 hover:text-white/80 text-sm leading-none">✕</button>
            </div>

            {/* Messages */}
            <div className="overflow-y-auto max-h-52 px-3 py-2 space-y-1.5 flex flex-col">
              {messages.length === 0 && (
                <p className="text-white/25 text-xs text-center py-6">No messages yet</p>
              )}
              {messages.map((m, i) => (
                <div key={i} className="text-xs leading-snug">
                  <span className={`font-bold ${SEAT_COLORS[m.seat]}`}>{m.name}</span>
                  <span className="text-white/40 mx-0.5">·</span>
                  <span className="text-white/75">{m.text}</span>
                </div>
              ))}
              <div ref={bottomRef} />
            </div>

            {/* Input */}
            <div className="flex gap-1.5 px-2 py-2 border-t border-white/10">
              <input
                ref={inputRef}
                className="flex-1 rounded-lg px-2 py-1.5 bg-white/10 text-white text-xs placeholder-white/25 outline-none focus:bg-white/15 transition-colors"
                placeholder="Say something…"
                value={draft}
                onChange={e => setDraft(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && send()}
                maxLength={200}
              />
              <button
                onClick={send}
                disabled={!draft.trim()}
                className="px-2.5 py-1.5 bg-green-700 text-white text-xs font-semibold rounded-lg hover:bg-green-600 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
              >
                Send
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
