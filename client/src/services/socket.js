// ═══════════════════════════════════════════════════════════════
// Socket.IO client service for real-time multiplayer
// ═══════════════════════════════════════════════════════════════
import { io } from 'socket.io-client';

const SOCKET_URL = import.meta.env.VITE_BACKEND_ORIGIN || window.location.origin;

let socket = null;

export function getSocket() {
  if (!socket) {
    socket = io(`${SOCKET_URL}/lyrics-typing`, {
      transports: ['websocket', 'polling'],
      autoConnect: false,
    });
  }
  return socket;
}

export function connectSocket() {
  const s = getSocket();
  if (!s.connected) s.connect();
  return s;
}
