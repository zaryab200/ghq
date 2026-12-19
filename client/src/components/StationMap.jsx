import { useEffect, useMemo } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Circle, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Link } from 'react-router-dom';
import { FAISALABAD } from '../lib/constants';
import { currency } from '../lib/format';

const TILE_URL = import.meta.env.VITE_MAP_TILE_URL || 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTRIBUTION = import.meta.env.VITE_MAP_ATTRIBUTION || '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

const pinState = (s) => (s.available_slots > 0 ? 'available' : s.total_slots > 0 ? 'busy' : 'offline');

const iconCache = new Map();
function stationIcon(s, selected) {
  const key = `${pinState(s)}-${s.available_slots}-${selected}`;
  if (!iconCache.has(key)) {
    iconCache.set(key, L.divIcon({
      className: 'cf-marker',
      html: `<div class="cf-pin ${pinState(s)} ${selected ? 'selected' : ''}"><span>${s.available_slots}</span></div>`,
      iconSize: [36, 36], iconAnchor: [18, 36], popupAnchor: [0, -34],
    }));
  }
  return iconCache.get(key);
}
const userIcon = L.divIcon({ className: 'cf-marker', html: '<div class="cf-user-dot"></div>', iconSize: [18, 18], iconAnchor: [9, 9] });

function FlyTo({ center, zoom }) {
  const map = useMap();
  useEffect(() => { if (center) map.flyTo([center.lat, center.lng], zoom ?? map.getZoom(), { duration: 0.8 }); }, [center?.lat, center?.lng, zoom, map]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

function FitBounds({ stations, enabled }) {
  const map = useMap();
  const key = stations.map((s) => s.id).join(',');
  useEffect(() => {
    if (!enabled || stations.length < 2) return;
    map.fitBounds(L.latLngBounds(stations.map((s) => [s.lat, s.lng])), { padding: [40, 40], maxZoom: 14 });
  }, [key, enabled]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

function InvalidateOnResize() {
  const map = useMap();
  useEffect(() => {
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(map.getContainer());
    return () => ro.disconnect();
  }, [map]);
  return null;
}

/**
 * Interactive Leaflet + OpenStreetMap map of charging stations.
 * Pin colour: green = free chargers, amber = all busy, grey = none bookable. Number = free chargers now.
 */
export default function StationMap({
  stations = [], selectedId, onSelect, userLocation, radiusKm, flyTo, className = 'h-full w-full', fitToStations = false, scrollWheelZoom = true,
}) {
  const center = useMemo(() => userLocation || FAISALABAD, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <MapContainer center={[center.lat, center.lng]} zoom={13} className={className} scrollWheelZoom={scrollWheelZoom}>
      <TileLayer url={TILE_URL} attribution={ATTRIBUTION} maxZoom={19} />
      <InvalidateOnResize />
      <FitBounds stations={stations} enabled={fitToStations} />
      {flyTo && <FlyTo center={flyTo} zoom={flyTo.zoom} />}
      {userLocation && (
        <>
          <Marker position={[userLocation.lat, userLocation.lng]} icon={userIcon} />
          {radiusKm && <Circle center={[userLocation.lat, userLocation.lng]} radius={radiusKm * 1000}
            pathOptions={{ color: '#22e58b', weight: 1.5, fillColor: '#22e58b', fillOpacity: 0.06 }} />}
        </>
      )}
      {stations.map((s) => (
        <Marker key={s.id} position={[s.lat, s.lng]} icon={stationIcon(s, s.id === selectedId)}
          eventHandlers={{ click: () => onSelect?.(s) }}>
          <Popup>
            <div className="w-56">
              <p className="font-display text-sm font-bold text-navy-900">{s.name}</p>
              <p className="mt-0.5 text-xs text-slate-500">{s.address}</p>
              <div className="mt-2 flex flex-wrap gap-1">
                {s.connector_types?.map((c) => <span key={c} className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">{c}</span>)}
              </div>
              <p className="mt-2 text-xs"><b className="text-volt-700">{s.available_slots}</b> of {s.total_slots} chargers free · from {currency(s.min_price)}/kWh</p>
              {s.is_sample && <p className="mt-1 text-[10px] font-semibold uppercase tracking-wide text-amber-700">Sample data</p>}
              <Link to={`/stations/${s.id}`} className="mt-2 inline-block text-xs font-bold text-volt-700 hover:underline">View details & reserve →</Link>
            </div>
          </Popup>
        </Marker>
      ))}
    </MapContainer>
  );
}
