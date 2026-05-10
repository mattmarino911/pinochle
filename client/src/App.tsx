import { useEffect, useReducer, useRef } from 'react';
import { socket, connect } from './socket';
import type { LobbyView, ScopedGameView } from './types';
import HomeScreen from './screens/HomeScreen';
import LobbyScreen from './screens/LobbyScreen';
import GameScreen from './screens/GameScreen';

type AppPhase = 'home' | 'lobby' | 'game';

interface AppState {
  phase: AppPhase;
  sessionToken: string | null;
  mySeat: number | null;
  roomCode: string | null;
  lobbyView: LobbyView | null;
  gameView: ScopedGameView | null;
  error: string | null;
}

type Action =
  | { type: 'JOINED'; sessionToken: string; seat: number; roomCode: string }
  | { type: 'LOBBY_STATE'; view: LobbyView }
  | { type: 'GAME_STATE'; view: ScopedGameView }
  | { type: 'ERROR'; message: string }
  | { type: 'CLEAR_ERROR' }
  | { type: 'RESET' };

function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'JOINED':
      return { ...state, phase: 'lobby', sessionToken: action.sessionToken, mySeat: action.seat, roomCode: action.roomCode, error: null };
    case 'LOBBY_STATE':
      return { ...state, phase: 'lobby', lobbyView: action.view, error: null };
    case 'GAME_STATE':
      return { ...state, phase: 'game', gameView: action.view, error: null };
    case 'ERROR':
      return { ...state, error: action.message };
    case 'CLEAR_ERROR':
      return { ...state, error: null };
    case 'RESET':
      return { phase: 'home', sessionToken: null, mySeat: null, roomCode: null, lobbyView: null, gameView: null, error: null };
    default:
      return state;
  }
}

export default function App() {
  const [state, dispatch] = useReducer(reducer, {
    phase: 'home', sessionToken: null, mySeat: null, roomCode: null,
    lobbyView: null, gameView: null, error: null,
  });
  const errorTimer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    // Try to restore session from localStorage
    const token = localStorage.getItem('pinochle_session');
    const roomCode = localStorage.getItem('pinochle_room');
    if (token && roomCode) {
      connect();
      socket.emit('lobby:join', { name: '', roomCode, sessionToken: token });
    }

    socket.on('lobby:joined', ({ sessionToken, seat, roomCode }: any) => {
      localStorage.setItem('pinochle_session', sessionToken);
      localStorage.setItem('pinochle_room', roomCode);
      dispatch({ type: 'JOINED', sessionToken, seat, roomCode });
    });
    socket.on('lobby:state', (view: LobbyView) => dispatch({ type: 'LOBBY_STATE', view }));
    socket.on('game:state', (view: ScopedGameView) => dispatch({ type: 'GAME_STATE', view }));
    socket.on('error', ({ message }: { message: string }) => {
      dispatch({ type: 'ERROR', message });
      clearTimeout(errorTimer.current);
      errorTimer.current = setTimeout(() => dispatch({ type: 'CLEAR_ERROR' }), 4000);
    });
    socket.on('player:disconnected', ({ name, botSubstituted }: any) => {
      if (botSubstituted) showError(`${name} disconnected — bot substituted`);
    });
    socket.on('player:reconnected', ({ name }: any) => showError(`${name} rejoined`));

    return () => {
      socket.off('lobby:joined');
      socket.off('lobby:state');
      socket.off('game:state');
      socket.off('error');
      socket.off('player:disconnected');
      socket.off('player:reconnected');
    };
  }, []);

  function showError(msg: string) {
    dispatch({ type: 'ERROR', message: msg });
    clearTimeout(errorTimer.current);
    errorTimer.current = setTimeout(() => dispatch({ type: 'CLEAR_ERROR' }), 4000);
  }

  function handleLeave() {
    localStorage.removeItem('pinochle_session');
    localStorage.removeItem('pinochle_room');
    socket.disconnect();
    dispatch({ type: 'RESET' });
  }

  return (
    <div className="relative w-full h-dvh overflow-hidden" style={{ background: 'radial-gradient(ellipse at 50% 40%, #3a8a44 0%, #256830 50%, #174d20 100%)' }}>
      {state.error && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 z-50 bg-red-700 text-white px-4 py-2 rounded-lg shadow-lg text-sm max-w-xs text-center">
          {state.error}
        </div>
      )}
      {state.phase === 'home' && <HomeScreen />}
      {state.phase === 'lobby' && state.lobbyView && (
        <LobbyScreen view={state.lobbyView} mySeat={state.mySeat!} onLeave={handleLeave} />
      )}
      {state.phase === 'game' && state.gameView && (
        <GameScreen view={state.gameView} onLeave={handleLeave} />
      )}
    </div>
  );
}
