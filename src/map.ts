import * as maplibregl from 'maplibre-gl';
import type { GeoJSONSource, Map as MlMap, Marker, StyleSpecification } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import mask from './data/mask.json';
import voivodeships from './data/voivodeships.json';
import type { Company } from './types';

// MapLibre 6 ładuje worker z osobnego modułu; Vite musi podać jego adres po zbudowaniu.
maplibregl.setWorkerUrl(workerUrl);

const STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';
const BOUNDS: [[number, number], [number, number]] = [[14.0, 48.9], [24.3, 54.95]];
const SPRUCE = '#12332b';

const FALLBACK: StyleSpecification = {
  version: 8,
  sources: {},
  layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#eef2ec' } }],
};

/** Bez podkładu z sieci mapa nadal pokazuje województwa i firmy. */
async function loadStyle(): Promise<StyleSpecification> {
  try {
    const res = await fetch(STYLE_URL, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(String(res.status));
    const style = (await res.json()) as StyleSpecification;
    // Nazwy po polsku; etykiety państw i województw tylko przeszkadzałyby w czytaniu mapy.
    style.layers = style.layers.filter((l) => !/^(label|place)_(state|country)/.test(l.id));
    for (const l of style.layers) {
      if (l.type === 'symbol' && ['place', 'water_name', 'waterway'].includes(l['source-layer'] ?? '')) {
        l.layout = { ...l.layout, 'text-field': ['coalesce', ['get', 'name:pl'], ['get', 'name']] };
      }
    }
    return style;
  } catch {
    return FALLBACK;
  }
}

const toGeo = (list: Company[]): GeoJSON.FeatureCollection => ({
  type: 'FeatureCollection',
  features: list.map((c) => ({
    type: 'Feature',
    properties: { id: c.id, name: c.name, type: c.type },
    geometry: { type: 'Point', coordinates: [c.lng, c.lat] },
  })),
});

export interface MapHandlers {
  onSelect(id: string): void;
  /** Klaster, którego nie da się rozdzielić zbliżeniem (firmy w tym samym punkcie). */
  onGroup(ids: string[]): void;
}

export interface MapView {
  setCompanies(list: Company[]): void;
  select(c: Company | null): void;
  highlightVoivodeship(name: string): void;
  reset(): void;
}

export async function createMap(container: HTMLElement, initial: Company[], on: MapHandlers): Promise<MapView> {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const map: MlMap = new maplibregl.Map({
    container,
    style: await loadStyle(),
    bounds: BOUNDS,
    fitBoundsOptions: { padding: 24 },
    minZoom: 4,
    maxZoom: 17,
    dragRotate: false,
    pitchWithRotate: false,
    attributionControl: { compact: true },
    locale: { 'NavigationControl.ZoomIn': 'Przybliż', 'NavigationControl.ZoomOut': 'Oddal' },
  });
  if (matchMedia('(max-width: 760px)').matches) {
    map.once('load', () => container.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'));
  }
  map.touchZoomRotate.disableRotation();
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
  await new Promise<void>((resolve) => { map.once('style.load', () => resolve()); });

  map.addSource('mask', { type: 'geojson', data: mask as GeoJSON.Feature });
  map.addSource('woj', {
    type: 'geojson',
    data: voivodeships as GeoJSON.FeatureCollection,
    attribution: 'Granice: Natural Earth',
  });
  map.addLayer({ id: 'woj-active', type: 'fill', source: 'woj', filter: ['==', ['get', 'name'], ''],
    paint: { 'fill-color': '#e9b93f', 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 6, 0.4, 11, 0.08] } });
  map.addLayer({ id: 'woj-line', type: 'line', source: 'woj',
    paint: { 'line-color': SPRUCE, 'line-opacity': 0.45, 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 0.8, 10, 2] } });
  map.addLayer({ id: 'mask', type: 'fill', source: 'mask',
    paint: { 'fill-color': SPRUCE, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 7, 0.94, 11, 0.5] } });

  map.addSource('firms', {
    type: 'geojson', data: toGeo(initial), cluster: true, clusterRadius: 44, clusterMaxZoom: 16,
    clusterProperties: { defense: ['+', ['case', ['==', ['get', 'type'], 'defense'], 1, 0]] },
  });
  // Niewidoczna warstwa: źródło musi być użyte, żeby querySourceFeatures zwracało dane.
  map.addLayer({ id: 'firms', type: 'circle', source: 'firms', paint: { 'circle-opacity': 0, 'circle-radius': 1 } });
  const source = map.getSource('firms') as GeoJSONSource;

  const markers = new Map<string, Marker>();
  let selected = '';

  function clusterEl(clusterId: number, count: number, defense: number, at: [number, number]): HTMLElement {
    const el = document.createElement('button');
    const size = Math.round(30 + Math.sqrt(count) * 5);
    el.className = 'cluster';
    el.style.width = el.style.height = `${size}px`;
    el.style.setProperty('--share', `${(defense / count) * 100}%`);
    el.setAttribute('aria-label', `${count} firm, w tym defense tech: ${defense}. Przybliż`);
    const n = document.createElement('span');
    n.textContent = String(count);
    el.append(n);
    el.addEventListener('click', async (e) => {
      e.stopPropagation();
      const zoom = await source.getClusterExpansionZoom(clusterId);
      if (zoom > 16) {
        const leaves = await source.getClusterLeaves(clusterId, 500, 0);
        on.onGroup(leaves.map((l) => String(l.properties?.id)));
      }
      map.easeTo({ center: at, zoom: Math.min(zoom + 0.3, 16), animate: !reduced });
    });
    return el;
  }

  function pinEl(id: string, name: string, type: string): HTMLElement {
    const el = document.createElement('button');
    el.className = `pin ${type}`;
    el.setAttribute('aria-label', name);
    const label = document.createElement('span');
    label.textContent = name;
    el.append(document.createElement('i'), label);
    el.addEventListener('click', (e) => { e.stopPropagation(); on.onSelect(id); });
    return el;
  }

  function draw(): void {
    const seen = new Set<string>();
    for (const f of map.querySourceFeatures('firms')) {
      const p = f.properties;
      const at = (f.geometry as GeoJSON.Point).coordinates as [number, number];
      // ID klastra powtarza się po podmianie danych, więc klucz zawiera też jego skład.
      const key = p.cluster ? `k${p.cluster_id}:${p.point_count}:${p.defense}:${at.join()}` : `f${p.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (!markers.has(key)) {
        const element = p.cluster
          ? clusterEl(p.cluster_id, p.point_count, p.defense, at)
          : pinEl(p.id, p.name, p.type);
        markers.set(key, new maplibregl.Marker({ element }).setLngLat(at).addTo(map));
      }
      if (!p.cluster) markers.get(key)!.getElement().classList.toggle('selected', p.id === selected);
    }
    for (const [key, m] of markers) if (!seen.has(key)) { m.remove(); markers.delete(key); }
    container.classList.toggle('labels', map.getZoom() >= 11);
  }
  map.on('render', () => { if (map.isSourceLoaded('firms')) draw(); });

  new ResizeObserver(() => map.resize()).observe(container);

  return {
    setCompanies(list) { source.setData(toGeo(list)); },
    select(c) {
      selected = c?.id ?? '';
      if (c) {
        const zoom = Math.max(map.getZoom(), c.precision === 'address' ? 14 : 11);
        map.flyTo({ center: [c.lng, c.lat], zoom, animate: !reduced, duration: 1400 });
      }
      map.triggerRepaint();
    },
    highlightVoivodeship(name) {
      map.setFilter('woj-active', ['==', ['get', 'name'], name]);
      const f = (voivodeships as GeoJSON.FeatureCollection).features.find((x) => x.properties?.name === name);
      if (!f) return;
      const b = new maplibregl.LngLatBounds();
      (f.geometry as GeoJSON.Polygon).coordinates[0].forEach((p) => b.extend(p as [number, number]));
      map.fitBounds(b, { padding: 40, animate: !reduced });
    },
    reset() { map.fitBounds(BOUNDS, { padding: 24, animate: !reduced }); },
  };
}
