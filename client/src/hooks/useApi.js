import { useCallback, useEffect, useRef, useState } from 'react';
import { api, errorMessage } from '../lib/api';

/**
 * useApi('/stations', { params }) → { data, loading, error, reload }
 * Re-fetches when the url or serialized params change. reload() keeps old data visible.
 */
export function useApi(url, { params, skip = false } = {}) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(!skip);
  const [error, setError] = useState(null);
  const key = JSON.stringify(params || {});
  const seq = useRef(0);

  const load = useCallback(async () => {
    if (skip || !url) return;
    const id = ++seq.current;
    setLoading(true);
    try {
      const r = await api.get(url, { params: JSON.parse(key) });
      if (id === seq.current) { setData(r.data); setError(null); }
    } catch (e) {
      if (id === seq.current) setError(errorMessage(e));
    } finally {
      if (id === seq.current) setLoading(false);
    }
  }, [url, key, skip]);

  useEffect(() => { load(); }, [load]);
  return { data, loading, error, reload: load, setData };
}
