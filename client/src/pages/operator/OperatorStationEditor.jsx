import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowLeft, Save, Plus, Pencil, Trash2, MapPin, PlugZap, Eye } from 'lucide-react';
import { api, errorMessage, fieldErrors } from '../../lib/api';
import { useSocketEvent } from '../../hooks/useSocket';
import LocationPicker from '../../components/LocationPicker';
import { PageHeader, LoadingBlock, ErrorBlock, Field, Spinner, StatusBadge, Modal, ConfirmDialog, EmptyState } from '../../components/ui';
import { AMENITIES, CONNECTOR_TYPES, CHARGER_LEVELS, DEFAULT_LEVEL, SLOT_STATUSES, FAISALABAD } from '../../lib/constants';
import { currency, relative } from '../../lib/format';

const emptyStation = {
  name: '', description: '', address: '', city: 'Faisalabad', lat: FAISALABAD.lat, lng: FAISALABAD.lng,
  is_24_hours: true, opening_time: '08:00', closing_time: '22:00', amenities: [], contact_phone: '', image_url: '', status: 'active',
};
const emptySlot = { label: '', connector_type: 'Type 2', charger_level: 'Level 2', power_kw: 22, price_per_kwh: 70, status: 'available' };

function SlotForm({ initial, onSubmit, onCancel, busy, errors }) {
  const [f, setF] = useState(initial);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSubmit(f); }} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Label" error={errors.label} hint="e.g. DC-1, AC-2"><input className="input" value={f.label} onChange={set('label')} required /></Field>
        <Field label="Status"><select className="input capitalize" value={f.status} onChange={set('status')}>{SLOT_STATUSES.map((s) => <option key={s}>{s}</option>)}</select></Field>
        <Field label="Connector type">
          <select className="input" value={f.connector_type} onChange={(e) => setF({ ...f, connector_type: e.target.value, charger_level: DEFAULT_LEVEL[e.target.value] })}>
            {CONNECTOR_TYPES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </Field>
        <Field label="Charger level"><select className="input" value={f.charger_level} onChange={set('charger_level')}>{CHARGER_LEVELS.map((c) => <option key={c}>{c}</option>)}</select></Field>
        <Field label="Power output (kW)" error={errors.power_kw}><input type="number" min="1" max="400" step="0.1" className="input" value={f.power_kw} onChange={set('power_kw')} required /></Field>
        <Field label="Rate (PKR per kWh)" error={errors.price_per_kwh}><input type="number" min="0" step="0.5" className="input" value={f.price_per_kwh} onChange={set('price_per_kwh')} required /></Field>
      </div>
      <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
        Equivalent hourly rate at 85% of rated power: <b>{currency(Math.round((+f.power_kw || 0) * 0.85 * (+f.price_per_kwh || 0)))}</b> / hour
      </p>
      <div className="flex justify-end gap-2">
        <button type="button" className="btn-outline" onClick={onCancel}>Cancel</button>
        <button className="btn-primary" disabled={busy}>{busy && <Spinner className="h-4 w-4" />} Save charger</button>
      </div>
    </form>
  );
}

export default function OperatorStationEditor() {
  const { id } = useParams();
  const isNew = !id;
  const navigate = useNavigate();
  const [form, setForm] = useState(emptyStation);
  const [slots, setSlots] = useState([]);
  const [loading, setLoading] = useState(!isNew);
  const [loadError, setLoadError] = useState(null);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [slotModal, setSlotModal] = useState(null); // {mode, slot}
  const [slotErrors, setSlotErrors] = useState({});
  const [slotBusy, setSlotBusy] = useState(false);
  const [delSlot, setDelSlot] = useState(null);

  const load = async () => {
    try {
      const r = await api.get(`/operator/stations/${id}`);
      const s = r.data.station;
      setForm({
        name: s.name, description: s.description || '', address: s.address, city: s.city, lat: s.lat, lng: s.lng,
        is_24_hours: s.is_24_hours, opening_time: s.opening_time, closing_time: s.closing_time, amenities: s.amenities,
        contact_phone: s.contact_phone || '', image_url: s.image_url || '', status: s.status,
      });
      setSlots(s.slots);
    } catch (err) { setLoadError(errorMessage(err)); } finally { setLoading(false); }
  };
  useEffect(() => { if (!isNew) load(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  useSocketEvent('availability:changed', (p) => { if (!isNew && Number(p.stationId) === Number(id)) load(); });

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const toggleAmenity = (a) => setForm({ ...form, amenities: form.amenities.includes(a) ? form.amenities.filter((x) => x !== a) : [...form.amenities, a] });

  const save = async (e) => {
    e.preventDefault();
    setBusy(true); setErrors({});
    const payload = { ...form, lat: Number(form.lat), lng: Number(form.lng), is_24_hours: !!form.is_24_hours };
    if (payload.is_24_hours) { payload.opening_time = '00:00'; payload.closing_time = '23:59'; }
    try {
      if (isNew) {
        const r = await api.post('/operator/stations', payload);
        toast.success('Station created. Now add its chargers.');
        navigate(`/operator/stations/${r.data.station.id}`, { replace: true });
      } else {
        await api.put(`/operator/stations/${id}`, payload);
        toast.success('Station saved');
      }
    } catch (err) {
      setErrors(fieldErrors(err)); toast.error(errorMessage(err));
    } finally { setBusy(false); }
  };

  const saveSlot = async (f) => {
    setSlotBusy(true); setSlotErrors({});
    const payload = { ...f, power_kw: Number(f.power_kw), price_per_kwh: Number(f.price_per_kwh) };
    try {
      if (slotModal.mode === 'new') await api.post(`/operator/stations/${id}/slots`, payload);
      else await api.put(`/operator/slots/${slotModal.slot.id}`, payload);
      toast.success('Charger saved');
      setSlotModal(null); load();
    } catch (err) { setSlotErrors(fieldErrors(err)); toast.error(errorMessage(err)); } finally { setSlotBusy(false); }
  };

  const quickStatus = async (slot, status) => {
    try {
      await api.patch(`/operator/slots/${slot.id}/status`, { status });
      toast.success(`${slot.label} is now ${status}. Drivers see this instantly.`);
      load();
    } catch (err) { toast.error(errorMessage(err)); }
  };

  const removeSlot = async () => {
    setSlotBusy(true);
    try { await api.delete(`/operator/slots/${delSlot.id}`); toast.success('Charger removed'); setDelSlot(null); load(); }
    catch (err) { toast.error(errorMessage(err)); } finally { setSlotBusy(false); }
  };

  if (loading) return <LoadingBlock />;
  if (loadError) return <ErrorBlock message={loadError} />;

  return (
    <div>
      <Link to="/operator/stations" className="mb-3 inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-navy-900"><ArrowLeft className="h-4 w-4" /> All stations</Link>
      <PageHeader title={isNew ? 'Add a charging station' : form.name} subtitle={isNew ? 'Details and map location. You can add chargers after saving.' : 'Edit station information, chargers, rates and availability'}
        actions={!isNew && <Link to={`/stations/${id}`} className="btn-outline"><Eye className="h-4 w-4" /> Public page</Link>} />

      <div className="grid gap-6 xl:grid-cols-[1.2fr_1fr]">
        <form onSubmit={save} className="card space-y-4 p-6" noValidate>
          <h2 className="font-bold">Station information</h2>
          <Field label="Station name" error={errors.name}><input className="input" value={form.name} onChange={set('name')} placeholder="e.g. Canal Road Supercharge Point" /></Field>
          <Field label="Description" error={errors.description}><textarea rows={3} className="input" value={form.description} onChange={set('description')} /></Field>
          <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
            <Field label="Address" error={errors.address}><input className="input" value={form.address} onChange={set('address')} /></Field>
            <Field label="City" error={errors.city}><input className="input" value={form.city} onChange={set('city')} /></Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Contact phone"><input className="input" value={form.contact_phone} onChange={set('contact_phone')} /></Field>
            <Field label="Status">
              <select className="input" value={form.status} onChange={set('status')}>
                <option value="active">Active (visible)</option><option value="maintenance">Maintenance</option><option value="inactive">Inactive (hidden)</option>
              </select>
            </Field>
            <Field label="Image URL (optional)" error={errors.image_url}><input className="input" value={form.image_url} onChange={set('image_url')} placeholder="https://…" /></Field>
          </div>
          <div className="rounded-2xl border border-slate-200 p-4">
            <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
              <input type="checkbox" checked={form.is_24_hours} onChange={(e) => setForm({ ...form, is_24_hours: e.target.checked })} className="h-4 w-4 accent-volt-500" /> Open 24 hours
            </label>
            {!form.is_24_hours && (
              <div className="mt-3 grid grid-cols-2 gap-4">
                <Field label="Opens" error={errors.opening_time}><input type="time" className="input" value={form.opening_time} onChange={set('opening_time')} /></Field>
                <Field label="Closes" error={errors.closing_time}><input type="time" className="input" value={form.closing_time} onChange={set('closing_time')} /></Field>
              </div>
            )}
          </div>
          <div>
            <p className="label">Amenities</p>
            <div className="flex flex-wrap gap-1.5">
              {AMENITIES.map((a) => (
                <button type="button" key={a} onClick={() => toggleAmenity(a)} aria-pressed={form.amenities.includes(a)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold ring-1 ${form.amenities.includes(a) ? 'bg-navy-900 text-white ring-navy-900' : 'bg-white text-slate-600 ring-slate-200'}`}>{a}</button>
              ))}
            </div>
          </div>
          <div>
            <p className="label flex items-center gap-1.5"><MapPin className="h-4 w-4 text-volt-600" /> Location: click the map or drag the pin</p>
            <LocationPicker value={{ lat: Number(form.lat), lng: Number(form.lng) }} onChange={(p) => setForm({ ...form, ...p })} />
            <div className="mt-3 grid grid-cols-2 gap-4">
              <Field label="Latitude" error={errors.lat}><input type="number" step="0.000001" className="input" value={form.lat} onChange={set('lat')} /></Field>
              <Field label="Longitude" error={errors.lng}><input type="number" step="0.000001" className="input" value={form.lng} onChange={set('lng')} /></Field>
            </div>
          </div>
          <button className="btn-primary" disabled={busy}>{busy ? <Spinner className="h-4 w-4" /> : <Save className="h-4 w-4" />} {isNew ? 'Create station' : 'Save station'}</button>
        </form>

        <div className="card h-fit p-6">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-bold"><PlugZap className="h-4 w-4 text-volt-600" /> Chargers</h2>
            {!isNew && <button className="btn-primary btn-sm" onClick={() => setSlotModal({ mode: 'new', slot: { ...emptySlot, label: `C-${slots.length + 1}` } })}><Plus className="h-3.5 w-3.5" /> Add charger</button>}
          </div>
          {isNew ? <p className="mt-4 text-sm text-slate-500">Save the station first, then add chargers here.</p>
            : slots.length === 0 ? <div className="mt-4"><EmptyState icon={PlugZap} title="No chargers yet" text="Add at least one charger so drivers can book this station." /></div>
              : (
                <div className="mt-4 space-y-3">
                  {slots.map((s) => (
                    <div key={s.id} className="rounded-2xl border border-slate-200 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-display font-bold">{s.label} <span className="ml-1 text-xs font-normal text-slate-500">{s.connector_type} · {s.charger_level}</span></p>
                          <p className="text-xs text-slate-600">{s.power_kw} kW · {currency(s.price_per_kwh)}/kWh</p>
                          {s.next_reservation_at && <p className="text-xs text-sky-700">Next booking {relative(s.next_reservation_at)}</p>}
                        </div>
                        <StatusBadge status={s.live_status} />
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-1.5">
                        <span className="text-xs text-slate-500">Set status:</span>
                        {SLOT_STATUSES.map((st) => (
                          <button key={st} onClick={() => quickStatus(s, st)} disabled={s.status === st}
                            className={`rounded-md px-2 py-0.5 text-[11px] font-semibold capitalize ring-1 ${s.status === st ? 'bg-navy-900 text-white ring-navy-900' : 'bg-white text-slate-600 ring-slate-200 hover:ring-slate-400'}`}>{st}</button>
                        ))}
                        <span className="flex-1" />
                        <button onClick={() => setSlotModal({ mode: 'edit', slot: s })} className="btn-ghost btn-sm" aria-label="Edit charger"><Pencil className="h-3.5 w-3.5" /></button>
                        <button onClick={() => setDelSlot(s)} className="btn-ghost btn-sm text-red-600" aria-label="Delete charger"><Trash2 className="h-3.5 w-3.5" /></button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
        </div>
      </div>

      <Modal open={!!slotModal} onClose={() => setSlotModal(null)} title={slotModal?.mode === 'new' ? 'Add charger' : `Edit ${slotModal?.slot.label}`}>
        {slotModal && <SlotForm key={slotModal.slot.id || 'new'} initial={{ ...emptySlot, ...slotModal.slot }} onSubmit={saveSlot}
          onCancel={() => setSlotModal(null)} busy={slotBusy} errors={slotErrors} />}
      </Modal>
      <ConfirmDialog open={!!delSlot} onClose={() => setDelSlot(null)} onConfirm={removeSlot} busy={slotBusy} danger confirmLabel="Remove charger"
        title="Remove charger?" message={`${delSlot?.label} will be removed. Chargers with upcoming bookings cannot be removed; set them offline instead.`} />
    </div>
  );
}
