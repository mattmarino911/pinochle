import { io, Socket } from 'socket.io-client';

// Dev (Vite HMR on :5173): connect explicitly to the game server on :3001.
// Production (Express serves the built bundle): connect to whatever origin served the page —
// this means any device on the LAN just opens http://<mac-ip>:3001 and it works.
const SERVER_URL = import.meta.env.VITE_SERVER_URL
  ?? (import.meta.env.PROD ? window.location.origin : 'http://localhost:3001');

export const socket: Socket = io(SERVER_URL, {
  autoConnect: false,
  withCredentials: true,
});

export function connect() {
  if (!socket.connected) socket.connect();
}
