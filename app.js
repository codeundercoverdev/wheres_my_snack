/**
 * Where's My Snack? — Find vending machines nearby
 * Uses Leaflet + OpenStreetMap + Overpass API
 */

const OVERPASS_URL = 'https://overpass-api.de/api/interpreter';
const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search';

// Default center (Austin, TX)
const DEFAULT_LAT = 30.2672;
const DEFAULT_LON = -97.7431;
const DEFAULT_ZOOM = 12;

let map;
let userMarker;
let resultMarkers = [];
let lastCenter = { lat: DEFAULT_LAT, lon: DEFAULT_LON };

function showStatus(message, type = '') {
  const el = document.getElementById('status');
  el.textContent = message;
  el.className = 'status visible ' + type;
  if (message) {
    clearTimeout(el._hide);
    el._hide = setTimeout(() => {
      el.classList.remove('visible');
    }, 4000);
  }
}

function getRadius() {
  return Number(document.getElementById('radius').value) || 1000;
}

function initMap() {
  map = L.map('map', {
    center: [DEFAULT_LAT, DEFAULT_LON],
    zoom: DEFAULT_ZOOM,
    zoomControl: false
  });
  L.control.zoom({ position: 'topright' }).addTo(map);

  L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/">CARTO</a>',
    subdomains: 'abcd',
    maxZoom: 20
  }).addTo(map);
}

function setUserMarker(lat, lon) {
  if (userMarker) map.removeLayer(userMarker);
  userMarker = L.circleMarker([lat, lon], {
    radius: 10,
    fillColor: '#d4af37',
    color: '#1a0f12',
    weight: 2,
    opacity: 1,
    fillOpacity: 0.9
  }).addTo(map);
  userMarker.bindTooltip('You', { permanent: false, direction: 'top' });
}

function clearResultMarkers() {
  resultMarkers.forEach(m => map.removeLayer(m));
  resultMarkers = [];
}

function addResultMarker(feature, lat, lon) {
  const props = feature.properties || feature.tags || {};
  const name = props.name || 'Vending machine';
  const vending = props.vending ? ` (${props.vending})` : '';
  const popup = `<strong>${escapeHtml(name)}</strong>${vending ? `<br><span class="detail">${escapeHtml(props.vending)}</span>` : ''}`;

  const marker = L.circleMarker([lat, lon], {
    radius: 8,
    fillColor: '#e91e8c',
    color: '#1a0f12',
    weight: 2,
    opacity: 1,
    fillOpacity: 0.9
  }).addTo(map);

  marker.bindPopup(popup);
  marker._feature = feature;
  marker._lat = lat;
  marker._lon = lon;
  resultMarkers.push(marker);
}

function escapeHtml(s) {
  const div = document.createElement('div');
  div.textContent = s;
  return div.innerHTML;
}

function getCenter(feature) {
  if (feature.lat != null && feature.lon != null) return { lat: feature.lat, lon: feature.lon };
  const c = feature.center;
  if (c) return { lat: c.lat, lon: c.lon };
  const g = feature.geometry;
  if (g && g.type === 'Point') return { lat: g.coordinates[1], lon: g.coordinates[0] };
  const b = feature.bounds;
  if (b) return { lat: (b.minlat + b.maxlat) / 2, lon: (b.minlon + b.maxlon) / 2 };
  return null;
}

function haversine(lat1, lon1, lat2, lon2) {
  const R = 6371e3;
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δφ = ((lat2 - lat1) * Math.PI) / 180;
  const Δλ = ((lon2 - lon1) * Math.PI) / 180;
  const a = Math.sin(Δφ / 2) ** 2 + Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function formatDistance(m) {
  if (m < 1000) return Math.round(m) + ' m';
  return (m / 1000).toFixed(1) + ' km';
}

async function fetchVendingMachines(lat, lon, radius) {
  const query = `
    [out:json][timeout:25];
    (
      node["amenity"="vending_machine"](around:${radius},${lat},${lon});
      way["amenity"="vending_machine"](around:${radius},${lat},${lon});
    );
    out center;
  `;
  const res = await fetch(OVERPASS_URL, {
    method: 'POST',
    body: 'data=' + encodeURIComponent(query),
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
  });
  if (!res.ok) throw new Error('Could not load vending machines');
  const data = await res.json();
  return data.elements || [];
}

function elementsToFeatures(elements, centerLat, centerLon) {
  return elements.map(el => {
    let lat, lon;
    if (el.lat != null && el.lon != null) {
      lat = el.lat;
      lon = el.lon;
    } else if (el.center) {
      lat = el.center.lat;
      lon = el.center.lon;
    } else return null;
    const tags = el.tags || {};
    const dist = haversine(centerLat, centerLon, lat, lon);
    return {
      type: 'Feature',
      properties: { ...tags, distance: dist },
      lat,
      lon,
      center: { lat, lon }
    };
  }).filter(Boolean).sort((a, b) => a.properties.distance - b.properties.distance);
}

function renderResults(features, centerLat, centerLon) {
  const container = document.getElementById('results');
  const countEl = document.getElementById('resultCount');

  countEl.textContent = features.length;
  container.innerHTML = '';
  clearResultMarkers();

  if (features.length === 0) {
    const p = document.createElement('p');
    p.className = 'placeholder';
    p.textContent = 'No vending machines found in this area. Try a larger radius or another location.';
    container.appendChild(p);
    return;
  }

  features.forEach((feature, i) => {
    const props = feature.properties || {};
    const name = props.name || 'Vending machine';
    const detail = props.vending || props.operator || '';
    const dist = formatDistance(props.distance);

    addResultMarker(feature, feature.lat, feature.lon);

    const card = document.createElement('div');
    card.className = 'result-card';
    card.innerHTML = `
      <div class="name">${escapeHtml(name)}</div>
      ${detail ? `<div class="detail">${escapeHtml(detail)}</div>` : ''}
      <div class="distance">${dist} away</div>
    `;
    card.addEventListener('click', () => {
      map.setView([feature.lat, feature.lon], Math.max(map.getZoom(), 17));
      const marker = resultMarkers[i];
      if (marker) marker.openPopup();
    });
    container.appendChild(card);
  });
}

async function searchAt(lat, lon) {
  lastCenter = { lat, lon };
  setUserMarker(lat, lon);
  map.setView([lat, lon], map.getZoom() || DEFAULT_ZOOM);

  const radius = getRadius();
  showStatus('Finding vending machines…', 'loading');

  try {
    const elements = await fetchVendingMachines(lat, lon, radius);
    const features = elementsToFeatures(elements, lat, lon);
    renderResults(features, lat, lon);
    showStatus(`Found ${features.length} vending machine${features.length !== 1 ? 's' : ''}`, 'success');
  } catch (e) {
    console.error(e);
    showStatus('Could not load results. Try again.', 'error');
    renderResults([], lat, lon);
  }
}

function useLocation() {
  const btn = document.getElementById('useLocation');
  btn.disabled = true;
  showStatus('Getting your location…', 'loading');

  if (!navigator.geolocation) {
    showStatus('Geolocation is not supported by your browser.', 'error');
    btn.disabled = false;
    return;
  }

  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const { latitude, longitude } = pos.coords;
      searchAt(latitude, longitude);
      btn.disabled = false;
    },
    (err) => {
      btn.disabled = false;
      const msg = err.code === 1 ? 'Location permission denied.' : 'Could not get your location.';
      showStatus(msg, 'error');
    },
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
  );
}

async function geocode(query) {
  const params = new URLSearchParams({
    q: query,
    format: 'json',
    limit: '1'
  });
  const res = await fetch(NOMINATIM_URL + '?' + params, {
    headers: { 'Accept': 'application/json' }
  });
  if (!res.ok) throw new Error('Geocoding failed');
  const data = await res.json();
  if (!data.length) throw new Error('Address not found');
  const { lat, lon } = data[0];
  return { lat: parseFloat(lat), lon: parseFloat(lon) };
}

async function doSearch() {
  const input = document.getElementById('searchInput');
  const q = input.value.trim();
  if (!q) return;

  showStatus('Searching…', 'loading');
  try {
    const { lat, lon } = await geocode(q);
    await searchAt(lat, lon);
  } catch (e) {
    showStatus(e.message || 'Search failed.', 'error');
  }
}

function init() {
  initMap();
  document.getElementById('useLocation').addEventListener('click', useLocation);
  document.getElementById('searchBtn').addEventListener('click', doSearch);
  document.getElementById('searchInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') doSearch();
  });
  document.getElementById('radius').addEventListener('change', () => {
    if (lastCenter.lat != null) searchAt(lastCenter.lat, lastCenter.lon);
  });
}

init();
