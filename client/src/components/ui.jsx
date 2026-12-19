import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Loader2, Star, X, AlertTriangle, FlaskConical, Inbox } from 'lucide-react';

export function Spinner({ className = 'h-5 w-5' }) {
  return <Loader2 className={`animate-spin ${className}`} />;
}

export function LoadingBlock({ label = 'Loading…' }) {
  return (
    <div className="flex items-center justify-center gap-3 py-16 text-slate-500">
      <Spinner /> <span className="text-sm">{label}</span>
    </div>
  );
}

export function ErrorBlock({ message, onRetry }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-red-200 bg-red-50 px-6 py-10 text-center">
      <AlertTriangle className="h-8 w-8 text-red-500" />
      <p className="text-sm font-medium text-red-700">{message}</p>
      {onRetry && <button className="btn-outline btn-sm" onClick={onRetry}>Try again</button>}
    </div>
  );
}

export function EmptyState({ icon: Icon = Inbox, title, text, action }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
      <span className="grid h-12 w-12 place-items-center rounded-2xl bg-slate-100 text-slate-500"><Icon className="h-6 w-6" /></span>
      <h3 className="text-base font-semibold text-navy-900">{title}</h3>
      {text && <p className="max-w-sm text-sm text-slate-500">{text}</p>}
      {action}
    </div>
  );
}

const STATUS_STYLES = {
  available: 'bg-volt-100 text-volt-800 ring-volt-300',
  reserved: 'bg-sky-100 text-sky-800 ring-sky-300',
  occupied: 'bg-amber-100 text-amber-800 ring-amber-300',
  maintenance: 'bg-orange-100 text-orange-800 ring-orange-300',
  offline: 'bg-slate-200 text-slate-700 ring-slate-300',
  confirmed: 'bg-sky-100 text-sky-800 ring-sky-300',
  completed: 'bg-volt-100 text-volt-800 ring-volt-300',
  cancelled: 'bg-red-100 text-red-700 ring-red-200',
  no_show: 'bg-slate-200 text-slate-700 ring-slate-300',
  active: 'bg-volt-100 text-volt-800 ring-volt-300',
  inactive: 'bg-slate-200 text-slate-700 ring-slate-300',
  suspended: 'bg-red-100 text-red-700 ring-red-200',
  pending: 'bg-amber-100 text-amber-800 ring-amber-300',
  approved: 'bg-volt-100 text-volt-800 ring-volt-300',
  rejected: 'bg-red-100 text-red-700 ring-red-200',
  new: 'bg-sky-100 text-sky-800 ring-sky-300',
  read: 'bg-slate-200 text-slate-700 ring-slate-300',
  resolved: 'bg-volt-100 text-volt-800 ring-volt-300',
  driver: 'bg-sky-100 text-sky-800 ring-sky-300',
  operator: 'bg-violet-100 text-violet-800 ring-violet-300',
  admin: 'bg-navy-100 text-navy-800 ring-navy-300',
  'DC Fast': 'bg-navy-900 text-volt-300 ring-navy-700',
  'Level 2': 'bg-sky-50 text-sky-800 ring-sky-200',
};

export function StatusBadge({ status, className = '' }) {
  const label = String(status).replace('_', '-');
  return (
    <span className={`badge ring-1 ring-inset capitalize ${STATUS_STYLES[status] || 'bg-slate-100 text-slate-700 ring-slate-200'} ${className}`}>
      {['available', 'reserved', 'occupied'].includes(status) && <span className="h-1.5 w-1.5 rounded-full bg-current" />}
      {label}
    </span>
  );
}

export function SampleBadge({ className = '' }) {
  return (
    <span title="Demonstration data for the Final Year Project – not a real charging facility"
      className={`badge bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-300 ${className}`}>
      <FlaskConical className="h-3 w-3" /> Sample data
    </span>
  );
}

export function StarRating({ value = 0, size = 'h-4 w-4', onChange, className = '' }) {
  return (
    <div className={`inline-flex items-center gap-0.5 ${className}`} role={onChange ? 'radiogroup' : undefined} aria-label={`Rating ${value} of 5`}>
      {[1, 2, 3, 4, 5].map((n) => {
        const filled = value >= n - 0.25;
        const star = <Star className={`${size} ${filled ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`} />;
        return onChange ? (
          <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n} star${n > 1 ? 's' : ''}`}
            onClick={() => onChange(n)} className="rounded p-0.5 transition hover:scale-110">{star}</button>
        ) : <span key={n}>{star}</span>;
      })}
    </div>
  );
}

export function StatCard({ icon: Icon, label, value, hint, tone = 'volt' }) {
  const tones = {
    volt: 'bg-volt-100 text-volt-700', sky: 'bg-sky-100 text-sky-700', amber: 'bg-amber-100 text-amber-700',
    violet: 'bg-violet-100 text-violet-700', navy: 'bg-navy-100 text-navy-700', red: 'bg-red-100 text-red-700',
  };
  return (
    <div className="card p-5 animate-fade-up">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-slate-500">{label}</p>
          <p className="mt-1.5 font-display text-2xl font-bold text-navy-900">{value}</p>
          {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
        </div>
        {Icon && <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${tones[tone]}`}><Icon className="h-5 w-5" /></span>}
      </div>
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-2xl font-bold text-navy-900 sm:text-[28px]">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Modal({ open, onClose, title, children, footer, size = 'max-w-lg' }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[1000] flex items-end justify-center p-0 sm:items-center sm:p-4">
      <div className="absolute inset-0 bg-navy-950/60 backdrop-blur-sm" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-label={title}
        className={`relative max-h-[92vh] w-full ${size} overflow-y-auto rounded-t-2xl bg-white shadow-2xl animate-fade-up sm:rounded-2xl`}>
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 bg-white px-5 py-4">
          <h2 className="text-lg font-bold">{title}</h2>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" aria-label="Close"><X className="h-5 w-5" /></button>
        </div>
        <div className="px-5 py-5">{children}</div>
        {footer && <div className="sticky bottom-0 flex justify-end gap-2 border-t border-slate-100 bg-white px-5 py-4">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}

export function ConfirmDialog({ open, title, message, confirmLabel = 'Confirm', danger, busy, onConfirm, onClose, children }) {
  return (
    <Modal open={open} onClose={onClose} title={title} size="max-w-md"
      footer={<>
        <button className="btn-outline" onClick={onClose} disabled={busy}>Back</button>
        <button className={danger ? 'btn-danger' : 'btn-primary'} onClick={onConfirm} disabled={busy}>
          {busy && <Spinner className="h-4 w-4" />} {confirmLabel}
        </button>
      </>}>
      <p className="text-sm text-slate-600">{message}</p>
      {children}
    </Modal>
  );
}

export function Field({ label, error, children, hint, htmlFor }) {
  return (
    <div>
      {label && <label className="label" htmlFor={htmlFor}>{label}</label>}
      {children}
      {error ? <p className="field-error">{error}</p> : hint ? <p className="mt-1 text-xs text-slate-500">{hint}</p> : null}
    </div>
  );
}

export function Tabs({ tabs, value, onChange }) {
  return (
    <div className="inline-flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1">
      {tabs.map((t) => (
        <button key={t.value} onClick={() => onChange(t.value)}
          className={`rounded-lg px-3.5 py-1.5 text-sm font-semibold transition ${value === t.value ? 'bg-white text-navy-900 shadow-sm' : 'text-slate-500 hover:text-navy-800'}`}>
          {t.label}{t.count !== undefined && <span className="ml-1.5 text-xs text-slate-400">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}
