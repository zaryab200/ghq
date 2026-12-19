import { useState } from 'react';
import toast from 'react-hot-toast';
import { Mail, MapPin, Phone, Send, CheckCircle2, Clock } from 'lucide-react';
import { api, errorMessage, fieldErrors } from '../lib/api';
import { Field, Spinner } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useMeta } from '../hooks/useMeta';

export default function Contact() {
  const { settings } = useMeta();
  const { user } = useAuth();
  const [form, setForm] = useState({ name: user?.full_name || '', email: user?.email || '', subject: '', message: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    const v = {};
    if (form.name.trim().length < 2) v.name = 'Enter your name';
    if (!/^\S+@\S+\.\S+$/.test(form.email)) v.email = 'Enter a valid e-mail';
    if (form.subject.trim().length < 3) v.subject = 'Enter a subject';
    if (form.message.trim().length < 10) v.message = 'Message must be at least 10 characters';
    setErrors(v);
    if (Object.keys(v).length) return;
    setBusy(true);
    try {
      await api.post('/contact', form);
      setSent(true);
      toast.success('Message sent. We will get back to you soon.');
    } catch (err) {
      setErrors(fieldErrors(err));
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <section className="bg-navy-950 py-16 text-white">
        <div className="container-page">
          <p className="text-sm font-bold uppercase tracking-wider text-volt-400">Contact</p>
          <h1 className="mt-2 text-4xl font-extrabold">We'd love to hear from you</h1>
          <p className="mt-3 max-w-2xl text-slate-300">Questions about a station, listing your chargers or the project itself? Send a message and it goes straight to the administrator console.</p>
        </div>
      </section>
      <section className="container-page grid gap-8 py-14 lg:grid-cols-[1fr_1.6fr]">
        <div className="space-y-4">
          {[[MapPin, 'Address', 'Faisalabad, Punjab, Pakistan'], [Mail, 'E-mail', settings.support_email], [Phone, 'Phone', settings.support_phone], [Clock, 'Support hours', settings.support_hours]].map(([I, t, v]) => (
            <div key={t} className="card flex items-center gap-4 p-5">
              <span className="grid h-11 w-11 place-items-center rounded-xl bg-volt-100 text-volt-700"><I className="h-5 w-5" /></span>
              <div><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t}</p><p className="font-semibold">{v}</p></div>
            </div>
          ))}
        </div>
        <div className="card p-6 sm:p-8">
          {sent ? (
            <div className="flex flex-col items-center py-12 text-center">
              <CheckCircle2 className="h-14 w-14 text-volt-500" />
              <h2 className="mt-4 text-2xl font-bold">Thank you!</h2>
              <p className="mt-2 text-slate-500">Your message has been saved and the team has been notified.</p>
              <button className="btn-outline mt-6" onClick={() => { setSent(false); setForm({ ...form, subject: '', message: '' }); }}>Send another message</button>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4" noValidate>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Your name" error={errors.name} htmlFor="name"><input id="name" className="input" value={form.name} onChange={set('name')} /></Field>
                <Field label="E-mail" error={errors.email} htmlFor="email"><input id="email" type="email" className="input" value={form.email} onChange={set('email')} /></Field>
              </div>
              <Field label="Subject" error={errors.subject} htmlFor="subject"><input id="subject" className="input" value={form.subject} onChange={set('subject')} /></Field>
              <Field label="Message" error={errors.message} htmlFor="message"><textarea id="message" rows={6} className="input" value={form.message} onChange={set('message')} /></Field>
              <button className="btn-primary" disabled={busy}>{busy ? <Spinner className="h-4 w-4" /> : <Send className="h-4 w-4" />} Send message</button>
            </form>
          )}
        </div>
      </section>
    </div>
  );
}
