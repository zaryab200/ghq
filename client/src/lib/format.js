export const currency = (v) =>
  v === null || v === undefined ? '—' : `PKR ${Number(v).toLocaleString('en-PK', { maximumFractionDigits: 2 })}`;

export const number = (v, digits = 0) =>
  Number(v ?? 0).toLocaleString('en-PK', { maximumFractionDigits: digits });

export const dateTime = (v) =>
  v ? new Date(v).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';

export const dateOnly = (v) =>
  v ? new Date(v).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

export const timeOnly = (v) =>
  v ? new Date(v).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '—';

export const timeRange = (a, b) => `${timeOnly(a)} – ${timeOnly(b)}`;

export const durationMins = (a, b) => Math.round((new Date(b) - new Date(a)) / 60000);

export const relative = (v) => {
  const diff = (new Date(v) - Date.now()) / 1000;
  const abs = Math.abs(diff);
  const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
  if (abs < 60) return rtf.format(Math.round(diff), 'second');
  if (abs < 3600) return rtf.format(Math.round(diff / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), 'hour');
  return rtf.format(Math.round(diff / 86400), 'day');
};

/** yyyy-mm-dd in the browser's local time zone */
export const localDateKey = (d = new Date()) => {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
};

export const directionsUrl = (lat, lng) =>
  `https://www.openstreetmap.org/directions?route=%3B${lat}%2C${lng}#map=15/${lat}/${lng}`;

export const initials = (name = '') =>
  name.split(' ').filter(Boolean).slice(0, 2).map((s) => s[0].toUpperCase()).join('');
