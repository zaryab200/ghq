import { Server } from 'socket.io';
import { userFromToken } from '../middleware/auth.js';

let io = null;

/**
 * Rooms:
 *   station:<id>    -> anyone viewing a station page / the map subscribes
 *   stations        -> global map feed (all slot status changes)
 *   operator:<id>   -> an operator's private feed (new bookings, cancellations)
 *   admins          -> administrators
 *   user:<id>       -> a driver's private feed (operator cancelled my booking, etc.)
 */
export function initSocket(httpServer, origins) {
  io = new Server(httpServer, { cors: { origin: origins, credentials: true } });

  io.use(async (socket, next) => {
    const token = socket.handshake.auth?.token;
    if (token) {
      try {
        const user = await userFromToken(token);
        if (user && user.status === 'active') socket.data.user = user;
      } catch { /* anonymous */ }
    }
    next();
  });

  io.on('connection', (socket) => {
    const user = socket.data.user;
    socket.join('stations');
    if (user) {
      socket.join(`user:${user.id}`);
      if (user.role === 'operator') socket.join(`operator:${user.id}`);
      if (user.role === 'admin') socket.join('admins');
    }
    socket.on('station:subscribe', (id) => {
      const n = Number(id);
      if (Number.isInteger(n) && n > 0) socket.join(`station:${n}`);
    });
    socket.on('station:unsubscribe', (id) => socket.leave(`station:${Number(id)}`));
  });
  return io;
}

export function getIO() {
  return io;
}

/** Fire-and-forget emitter that is a no-op when sockets are not initialised (tests). */
export function emit(rooms, event, payload) {
  if (!io) return;
  let target = io;
  for (const r of [].concat(rooms)) target = target.to(r);
  target.emit(event, payload);
}

/** Broadcast the full slot+availability change for a station to every relevant room. */
export function broadcastStationChange(stationId, operatorId, event, payload) {
  emit(['stations', `station:${stationId}`], event, { stationId, ...payload });
  if (operatorId) emit([`operator:${operatorId}`, 'admins'], event, { stationId, ...payload });
}
