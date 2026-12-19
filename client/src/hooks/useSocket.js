import { useEffect, useRef } from 'react';
import { getSocket } from '../lib/socket';

/** Subscribe to one or more socket events for the lifetime of the component. */
export function useSocketEvent(events, handler) {
  const ref = useRef(handler);
  useEffect(() => { ref.current = handler; });
  const key = [].concat(events).join('|');
  useEffect(() => {
    const s = getSocket();
    const list = key.split('|');
    const fn = (payload) => ref.current(payload);
    list.forEach((e) => s.on(e, fn));
    return () => list.forEach((e) => s.off(e, fn));
  }, [key]);
}

/** Join the station:<id> room while mounted */
export function useStationRoom(stationId) {
  useEffect(() => {
    if (!stationId) return undefined;
    const s = getSocket();
    const join = () => s.emit('station:subscribe', stationId);
    join();
    s.on('connect', join);
    return () => { s.off('connect', join); s.emit('station:unsubscribe', stationId); };
  }, [stationId]);
}
