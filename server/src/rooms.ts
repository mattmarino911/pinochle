import { v4 as uuidv4 } from 'uuid';
import type { Seat } from '../../src/engine/types.js';
import { createGame } from '../../src/engine/game.js';
import { persistRoom, persistSession } from './db.js';
import type { BotDifficulty, Room, Session, SeatOccupant } from './types.js';

// ─── In-memory state ──────────────────────────────────────────────────────────

const rooms = new Map<string, Room>();
const sessions = new Map<string, Session>();

export function getRoom(code: string): Room | undefined {
  return rooms.get(code.toUpperCase());
}

export function getSession(id: string): Session | undefined {
  return sessions.get(id);
}

export function allSessions(): Session[] {
  return [...sessions.values()];
}

// ─── Room lifecycle ───────────────────────────────────────────────────────────

export function createRoom(hostName: string, winningScore = 150): { room: Room; session: Session } {
  const code = generateCode();
  const session = makeSession(hostName, code, 0);

  const room: Room = {
    code,
    hostSessionId: session.id,
    seats: [
      { type: 'human', sessionId: session.id, name: hostName },
      null,
      null,
      null,
    ],
    status: 'lobby',
    botDifficulty: 'medium',
    winningScore,
    gameState: null,
    createdAt: Date.now(),
  };

  rooms.set(code, room);
  sessions.set(session.id, session);
  persistRoom(room);
  persistSession(session);
  return { room, session };
}

export function joinRoom(
  name: string,
  code: string,
): { room: Room; session: Session } | { error: string } {
  const room = rooms.get(code.toUpperCase());
  if (!room) return { error: 'Room not found' };
  if (room.status !== 'lobby') return { error: 'Game already in progress' };

  const emptySeat = room.seats.findIndex(s => s === null) as Seat | -1;
  if (emptySeat === -1) return { error: 'Room is full' };

  const session = makeSession(name, room.code, emptySeat as Seat);
  room.seats[emptySeat] = { type: 'human', sessionId: session.id, name };

  sessions.set(session.id, session);
  persistRoom(room);
  persistSession(session);
  return { room, session };
}

const BOT_NAMES = ['Smaug', 'Frog', 'Hog', 'Dog', 'Blog'];

function pickBotName(room: Room): string {
  const used = new Set(room.seats.filter(Boolean).map(s => s!.name));
  const available = BOT_NAMES.filter(n => !used.has(n));
  const pool = available.length > 0 ? available : BOT_NAMES;
  return pool[Math.floor(Math.random() * pool.length)]!;
}

// Fill all empty seats with bots at the given difficulty.
export function fillBots(code: string, difficulty: BotDifficulty): Room | null {
  const room = rooms.get(code);
  if (!room || room.status !== 'lobby') return null;
  room.botDifficulty = difficulty;
  for (let i = 0; i < 4; i++) {
    if (room.seats[i] === null) {
      room.seats[i] = { type: 'bot', difficulty, name: pickBotName(room) };
    }
  }
  persistRoom(room);
  return room;
}

// Start the game. All 4 seats must be filled.
export function startGame(code: string): Room | { error: string } {
  const room = rooms.get(code);
  if (!room) return { error: 'Room not found' };
  if (room.status !== 'lobby') return { error: 'Game already started' };
  if (room.seats.some(s => s === null)) return { error: 'Not all seats are filled' };

  const players = room.seats.map((seat, i) => ({
    seat: i as Seat,
    name: seat!.name,
    isBot: seat!.type === 'bot',
    botDifficulty: seat!.type === 'bot' ? seat!.difficulty : undefined,
  })) as ReturnType<typeof createGame>['players'];

  room.gameState = createGame(code, players, 0, Date.now());
  room.status = 'playing';
  persistRoom(room);
  return room;
}

// ─── Reconnect handling ───────────────────────────────────────────────────────

export const RECONNECT_TIMEOUT_MS = 60_000;

// Mark a human as disconnected. Returns the timer handle so caller can cancel it.
export function handleDisconnect(
  sessionId: string,
  onTimeout: (sessionId: string) => void,
): void {
  const session = sessions.get(sessionId);
  if (!session) return;

  session.connected = false;
  session.socketId = null;

  // Cancel any existing timer
  if (session.reconnectTimer) clearTimeout(session.reconnectTimer);

  session.reconnectTimer = setTimeout(() => {
    onTimeout(sessionId);
  }, RECONNECT_TIMEOUT_MS);
}

// Called when a player reconnects (with same session token).
export function handleReconnect(sessionId: string, newSocketId: string): Session | null {
  const session = sessions.get(sessionId);
  if (!session) return null;

  if (session.reconnectTimer) {
    clearTimeout(session.reconnectTimer);
    session.reconnectTimer = null;
  }

  session.connected = true;
  session.socketId = newSocketId;
  return session;
}

// Replace a human seat with a bot (called after reconnect timeout).
export function replaceSeatWithBot(code: string, seat: Seat, difficulty: BotDifficulty): Room | null {
  const room = rooms.get(code);
  if (!room) return null;
  room.seats[seat] = { type: 'bot', difficulty, name: pickBotName(room) };
  persistRoom(room);
  return room;
}

// Replace a bot seat with a human (player reclaims seat).
export function reclaimSeat(code: string, seat: Seat, sessionId: string, name: string): Room | null {
  const room = rooms.get(code);
  if (!room) return null;
  const occupant = room.seats[seat];
  if (!occupant || occupant.type !== 'bot') return null;
  room.seats[seat] = { type: 'human', sessionId, name };
  persistRoom(room);
  return room;
}

// ─── Meld declaration ─────────────────────────────────────────────────────────

import type { Card } from '../../src/engine/types.js';

export function initMeldPhase(code: string): void {
  const room = rooms.get(code);
  if (!room) return;
  room.meldDeclaredBy = [false, false, false, false];
  room.meldDisplayCards = [[], [], [], []];
}

// Record a seat's declared meld cards. Returns true when all 4 seats have declared.
export function declareMeld(code: string, seat: Seat, cards: Card[]): boolean {
  const room = rooms.get(code);
  if (!room) return false;
  if (!room.meldDeclaredBy) room.meldDeclaredBy = [false, false, false, false];
  if (!room.meldDisplayCards) room.meldDisplayCards = [[], [], [], []];
  room.meldDeclaredBy[seat] = true;
  room.meldDisplayCards[seat] = cards;
  return (room.meldDeclaredBy as boolean[]).every(Boolean);
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function generateCode(): string {
  // 3-digit numeric code (000–999). Retry on collision.
  for (let attempt = 0; attempt < 100; attempt++) {
    const code = String(Math.floor(Math.random() * 1000)).padStart(3, '0');
    if (!rooms.has(code)) return code;
  }
  // Fallback: just use any code (shouldn't happen unless rooms are almost full)
  return String(Math.floor(Math.random() * 1000)).padStart(3, '0');
}

function makeSession(name: string, roomCode: string, seat: Seat): Session {
  return {
    id: uuidv4(),
    name,
    roomCode,
    seat,
    socketId: null,
    connected: false,
    reconnectTimer: null,
  };
}
