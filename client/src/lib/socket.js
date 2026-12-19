import { io } from 'socket.io-client';
import { API_BASE, tokenStore } from './api';

let socket = null;

/** Single shared Socket.io connection; re-created when the auth token changes. */
// Hosts without WebSockets (e.g. Vercel serverless) build with VITE_REALTIME=false:
// live updates are skipped and pages still load their data over the REST API.
const noopSocket = { on() {}, off() {}, emit() {}, connect() {}, disconnect() {} };

export function getSocket() {
  if (import.meta.env.VITE_REALTIME === 'false') return noopSocket;
  if (!socket) {
    socket = io(API_BASE || undefined, {
      auth: (cb) => cb({ token: tokenStore.get() }),
      transports: ['websocket', 'polling'],
      reconnectionDelay: 1500,
    });
  }
  return socket;
}

export function reconnectSocket() {
  if (socket) {
    socket.disconnect();
    socket.connect();
  }
}
