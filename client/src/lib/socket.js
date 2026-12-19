import { io } from 'socket.io-client';
import { API_BASE, tokenStore } from './api';

let socket = null;

/** Single shared Socket.io connection; re-created when the auth token changes. */
export function getSocket() {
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
