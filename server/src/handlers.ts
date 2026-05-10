/**
 * All Socket.io event handlers. Each handler:
 *  1. Validates the action
 *  2. Applies it to game state (via engine)
 *  3. Persists
 *  4. Broadcasts scoped views to all clients in the room
 *  5. Schedules any bot follow-up turns
 */

import type { Server, Socket } from 'socket.io';
import type { Seat } from '../../src/engine/types.js';
import {
  actionBid, actionPass, actionNameTrump,
  actionPartnerSend, actionWinnerReturn,
  actionPlayCard, actionStartTricks,
} from '../../src/engine/game.js';
import { getMeldCards } from '../../src/engine/meld.js';
import { PinochleError } from '../../src/engine/types.js';
import {
  createRoom, joinRoom, fillBots, startGame,
  getRoom, getSession, allSessions,
  handleDisconnect, handleReconnect,
  replaceSeatWithBot, reclaimSeat,
  initMeldPhase, declareMeld,
  RECONNECT_TIMEOUT_MS,
} from './rooms.js';
import { persistRoom } from './db.js';
import { buildScopedView, buildLobbyView } from './scopedState.js';
import { scheduleBotTurn, cancelBotTimer } from './botRunner.js';
import type {
  BidPayload, FillBotsPayload, JoinPayload, MeldPayload, PassPayload,
  PlayPayload, Room, Session, StartGamePayload, TrumpPayload,
} from './types.js';

// ─── Setup ────────────────────────────────────────────────────────────────────

export function registerHandlers(io: Server, socket: Socket): void {
  socket.on('lobby:create', onLobbyCreate);
  socket.on('lobby:join',   onLobbyJoin);
  socket.on('lobby:fill_bots', onFillBots);
  socket.on('lobby:start', onStartGame);
  socket.on('bid:place',   onBidPlace);
  socket.on('bid:pass',    onBidPass);
  socket.on('trump:name',  onTrumpName);
  socket.on('pass:send',   onPassSend);
  socket.on('meld:declare', onMeldDeclare);
  socket.on('trick:play',  onTrickPlay);
  socket.on('chat:message', onChatMessage);
  socket.on('disconnect',  onDisconnect);

  // ── Handlers ──────────────────────────────────────────────────────────────

  function onLobbyCreate(payload: { name: string; winningScore?: number }) {
    const { room, session } = createRoom(payload.name, payload.winningScore);
    session.socketId = socket.id;
    session.connected = true;
    socket.data.sessionId = session.id;
    socket.join(room.code);
    socket.emit('lobby:joined', { sessionToken: session.id, seat: session.seat, roomCode: room.code });
    broadcastLobby(io, room, session.id);
  }

  function onLobbyJoin(payload: JoinPayload) {
    // Reconnect path: existing session token
    if (payload.sessionToken) {
      const session = getSession(payload.sessionToken);
      if (session) {
        const reconnected = handleReconnect(payload.sessionToken, socket.id);
        if (reconnected) {
          socket.data.sessionId = session.id;
          socket.join(session.roomCode);
          const room = getRoom(session.roomCode);
          if (!room) { socket.emit('error', { message: 'Room not found' }); return; }

          socket.emit('lobby:joined', {
            sessionToken: session.id,
            seat: session.seat,
            roomCode: session.roomCode,
          });

          // If a bot was substituted, try to reclaim the seat
          const occupant = room.seats[session.seat];
          if (occupant?.type === 'bot' && room.status === 'playing') {
            reclaimSeat(room.code, session.seat, session.id, session.name);
            io.to(room.code).emit('player:reconnected', { seat: session.seat, name: session.name });
          }

          if (room.status === 'lobby') {
            broadcastLobby(io, room, session.id);
          } else {
            broadcastGame(io, room);
          }
          return;
        }
      }
    }

    // Fresh join
    const result = joinRoom(payload.name, payload.roomCode.toUpperCase());
    if ('error' in result) { socket.emit('error', { message: result.error }); return; }

    const { room, session } = result;
    session.socketId = socket.id;
    session.connected = true;
    socket.data.sessionId = session.id;
    socket.join(room.code);
    socket.emit('lobby:joined', { sessionToken: session.id, seat: session.seat, roomCode: room.code });
    broadcastLobby(io, room, session.id);
  }

  function onFillBots(payload: FillBotsPayload) {
    const session = requireSession(socket);
    if (!session) return;
    const room = getRoom(session.roomCode);
    if (!room || room.hostSessionId !== session.id) {
      socket.emit('error', { message: 'Only the host can fill seats with bots' });
      return;
    }
    const updated = fillBots(room.code, payload.difficulty ?? 'medium');
    if (!updated) return;
    broadcastLobby(io, updated, session.id);
  }

  function onStartGame(payload: StartGamePayload) {
    const session = requireSession(socket);
    if (!session) return;
    const room = getRoom(session.roomCode);
    if (!room || room.hostSessionId !== session.id) {
      socket.emit('error', { message: 'Only the host can start the game' });
      return;
    }
    if (payload.winningScore) room.winningScore = payload.winningScore;
    const result = startGame(room.code);
    if ('error' in result) { socket.emit('error', { message: result.error }); return; }

    broadcastGame(io, result);
    scheduleBotTurn(room.code, r => broadcastGame(io, r));
  }

  function onBidPlace(payload: BidPayload) {
    withGameAction(socket, io, (gs, seat) => actionBid(gs, seat, payload.amount));
  }

  function onBidPass(_: unknown) {
    withGameAction(socket, io, (gs, seat) => actionPass(gs, seat));
  }

  function onTrumpName(payload: TrumpPayload) {
    withGameAction(socket, io, (gs, seat) => actionNameTrump(gs, seat, payload.suit));
  }

  function onPassSend(payload: PassPayload) {
    withGameAction(socket, io, (gs, seat) => {
      // Determine whether this seat is sending as partner or returning as winner
      const hand = gs.currentHand!;
      if (gs.phase === 'partner_passing') {
        return actionPartnerSend(gs, seat, payload.cardIds);
      }
      return actionWinnerReturn(gs, seat, payload.cardIds);
    });
  }

  function onMeldDeclare(payload: MeldPayload) {
    const session = requireSession(socket);
    if (!session) return;
    const room = getRoom(session.roomCode);
    if (!room || !room.gameState || room.gameState.phase !== 'meld') {
      console.warn(`[meld] declare rejected for seat ${session?.seat} — phase=${room?.gameState?.phase ?? 'no game'}`);
      return;
    }

    console.log(`[meld] seat ${session.seat} declaring ${payload.cardIds.length} cards`);
    cancelBotTimer(room.code);

    const hand = room.gameState.currentHand!;
    // Resolve the declared card IDs to actual Card objects from this seat's hand
    const idSet = new Set(payload.cardIds);
    const displayCards = hand.hands[session.seat].filter(c => idSet.has(c.id));
    const allDone = declareMeld(room.code, session.seat, displayCards);

    if (allDone) {
      room.gameState = actionStartTricks(room.gameState);
    }

    persistRoom(room);
    broadcastGame(io, room);
    scheduleBotTurn(room.code, r => broadcastGame(io, r));
  }

  function onTrickPlay(payload: PlayPayload) {
    withGameAction(socket, io, (gs, seat) => actionPlayCard(gs, seat, payload.cardId));
  }

  function onDisconnect() {
    const session = requireSession(socket);
    if (!session) return;
    const room = getRoom(session.roomCode);
    if (!room) return;

    handleDisconnect(session.id, (sessionId) => {
      // Reconnect window elapsed — substitute a bot
      const s = getSession(sessionId);
      if (!s) return;
      const r = getRoom(s.roomCode);
      if (!r || r.status !== 'playing') return;
      replaceSeatWithBot(r.code, s.seat, r.botDifficulty);
      io.to(r.code).emit('player:disconnected', { seat: s.seat, name: s.name, botSubstituted: true });
      scheduleBotTurn(r.code, updated => broadcastGame(io, updated));
    });

    if (room.status === 'playing') {
      io.to(room.code).emit('player:disconnected', { seat: session.seat, name: session.name, botSubstituted: false });
    } else {
      broadcastLobby(io, room, session.id);
    }
  }

  function onChatMessage(payload: { text: string }) {
    const session = requireSession(socket);
    if (!session) return;
    const room = getRoom(session.roomCode);
    if (!room) return;
    const text = String(payload.text ?? '').trim().slice(0, 200);
    if (!text) return;
    io.to(room.code).emit('chat:message', {
      seat: session.seat,
      name: session.name,
      text,
      ts: Date.now(),
    });
  }
}

// ─── Action helper ────────────────────────────────────────────────────────────

type GameActionFn = (gs: ReturnType<typeof actionBid>, seat: Seat) => ReturnType<typeof actionBid>;

function withGameAction(
  socket: Socket,
  io: Server,
  fn: (gs: any, seat: Seat) => any,
): void {
  const session = requireSession(socket);
  if (!session) return;
  const room = getRoom(session.roomCode);
  if (!room || !room.gameState) { socket.emit('error', { message: 'No active game' }); return; }

  cancelBotTimer(room.code);

  try {
    const prevPhase = room.gameState.phase;
    // Pre-initialize meld tracking BEFORE applying the action so stale
    // meldDeclaredBy from the previous hand never leaks into the new hand.
    if (prevPhase === 'winner_returning') {
      initMeldPhase(room.code);
    }
    room.gameState = fn(room.gameState, session.seat);
    persistRoom(room);
    broadcastGame(io, room);
    scheduleBotTurn(room.code, r => broadcastGame(io, r));
  } catch (err) {
    const msg = err instanceof PinochleError ? err.message : 'Invalid action';
    socket.emit('error', { message: msg });
    // Re-schedule bots in case a human sent an invalid action mid-bot-sequence
    scheduleBotTurn(room.code, r => broadcastGame(io, r));
  }
}

// ─── Broadcast helpers ────────────────────────────────────────────────────────

function broadcastGame(io: Server, room: Room): void {
  // Send each connected human their scoped view
  const humanSessions = allSessions().filter(s => s.roomCode === room.code && s.socketId);
  for (const session of humanSessions) {
    const view = buildScopedView(room, session.seat);
    // Patch seat connection status from live sessions
    patchConnectionStatus(view, room);
    io.to(session.socketId!).emit('game:state', view);
  }
}

function broadcastLobby(io: Server, room: Room, fromSessionId: string): void {
  const humanSessions = allSessions().filter(s => s.roomCode === room.code && s.socketId);
  for (const session of humanSessions) {
    const view = buildLobbyView(room, session.id);
    io.to(session.socketId!).emit('lobby:state', view);
  }
}

function patchConnectionStatus(view: any, room: Room): void {
  const allS = allSessions();
  for (const seatInfo of view.seats) {
    const occupant = room.seats[seatInfo.seat];
    if (occupant?.type === 'human') {
      const s = allS.find(
        (se: Session) => se.roomCode === room.code && se.seat === seatInfo.seat,
      );
      seatInfo.connected = s?.connected ?? false;
    }
  }
}

function requireSession(socket: Socket): Session | null {
  const id = socket.data.sessionId as string | undefined;
  if (!id) { socket.emit('error', { message: 'Not in a room' }); return null; }
  const session = getSession(id);
  if (!session) { socket.emit('error', { message: 'Session not found' }); return null; }
  return session;
}
