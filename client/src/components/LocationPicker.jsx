import { MapContainer, TileLayer, Marker, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { FAISALABAD } from '../lib/constants';

const TILE_URL = import.meta.env.VITE_MAP_TILE_URL || 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const pin = L.divIcon({ className: 'cf-marker', html: '<div class="cf-pin available selected"><span>⚡</span></div>', iconSize: [36, 36], iconAnchor: [18, 36] });

function ClickHandler({ onChange }) {
  useMapEvents({ click: (e) => onChange({ lat: +e.latlng.lat.toFixed(6), lng: +e.latlng.lng.toFixed(6) }) });
  return null;
}

/** Operators click (or drag the pin) to set a station's coordinates. */
export default function LocationPicker({ value, onChange, className = 'h-64 w-full rounded-xl' }) {
  const has = value && Number.isFinite(value.lat) && Number.isFinite(value.lng);
  const center = has ? value : FAISALABAD;
  return (
    <MapContainer center={[center.lat, center.lng]} zoom={13} className={className}>
      <TileLayer url={TILE_URL} attribution="&copy; OpenStreetMap contributors" />
      <ClickHandler onChange={onChange} />
      {has && (
        <Marker position={[value.lat, value.lng]} icon={pin} draggable
          eventHandlers={{ dragend: (e) => { const p = e.target.getLatLng(); onChange({ lat: +p.lat.toFixed(6), lng: +p.lng.toFixed(6) }); } }} />
      )}
    </MapContainer>
  );
}
