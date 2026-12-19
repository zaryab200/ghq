import axios from 'axios';

export const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
const TOKEN_KEY = 'cf_token';

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

export const api = axios.create({ baseURL: `${API_BASE}/api`, timeout: 20000 });

api.interceptors.request.use((cfg) => {
  const t = tokenStore.get();
  if (t) cfg.headers.Authorization = `Bearer ${t}`;
  return cfg;
});

let onUnauthorized = null;
export const setUnauthorizedHandler = (fn) => { onUnauthorized = fn; };

/**
 * If the frontend is hosted on its own (Netlify, Vercel…) without VITE_API_URL, requests to /api
 * reach the static host, which answers with index.html instead of JSON. Turn that into a clear error.
 */
export const API_NOT_CONFIGURED = 'Cannot reach the ChargeFinder API. If this site is hosted on Netlify/Vercel, set VITE_API_URL to your backend URL and redeploy.';

api.interceptors.response.use(
  (r) => {
    const type = String(r.headers?.['content-type'] || '');
    if (r.config.responseType !== 'blob' && typeof r.data === 'string' && /text\/html/.test(type)) {
      const err = new Error(API_NOT_CONFIGURED);
      err.code = 'API_NOT_CONFIGURED';
      err.config = r.config;
      return Promise.reject(err);
    }
    return r;
  },
  (err) => {
    if (err.response?.status === 401 && tokenStore.get() && !err.config.url.includes('/auth/login')) {
      onUnauthorized?.();
    }
    return Promise.reject(err);
  }
);

/** Human-readable message from an axios error */
export function errorMessage(err, fallback = 'Something went wrong. Please try again.') {
  if (err?.response?.data?.error) return err.response.data.error;
  if (err?.code === 'API_NOT_CONFIGURED') return API_NOT_CONFIGURED;
  if (err?.response?.status === 404 && typeof err.response.data === 'string') return API_NOT_CONFIGURED;
  if (err?.code === 'ECONNABORTED') return 'The server took too long to respond.';
  if (err?.message === 'Network Error') return API_BASE ? `Cannot reach the ChargeFinder API at ${API_BASE}. Is the backend running, and does its CLIENT_ORIGIN include this site?` : 'Cannot reach the ChargeFinder server. Is the backend running?';
  return fallback;
}

/** Field → message map from a validation error response */
export function fieldErrors(err) {
  const out = {};
  for (const d of err?.response?.data?.details || []) if (d.field && !out[d.field]) out[d.field] = d.message;
  return out;
}
