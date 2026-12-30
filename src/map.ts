import * as maplibregl from 'maplibre-gl';
import type { GeoJSONSource, Map as MlMap, Marker, StyleSpecification } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import mask from './data/mask.json';
import voivodeships from './data/voivodeships.json';
import type { MapPoint } from './jobs';
import type { Lang, Texts } from './i18n';

// MapLibre 6 ładuje worker z osobnego modułu; Vite musi podać jego adres po zbudowaniu.
maplibregl.setWorkerUrl(workerUrl);

const STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';
const BOUNDS: [[number, number], [number, number]] = [[14.0, 48.9], [24.3, 54.95]];
// U góry miejsce na przełącznik widoku, który na wąskim ekranie zasłaniałby Pomorze.
const padding = () => ({ top: innerWidth <= 760 ? 64 : 24, right: 24, bottom: 24, left: 24 });
const SPRUCE = '#12332b';

const FALLBACK: StyleSpecification = {
  version: 8,
  sources: {},
  layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#eef2ec' } }],
};

/** Bez podkładu z sieci mapa nadal pokazuje województwa i firmy. */
async function loadStyle(lang: Lang): Promise<StyleSpecification> {
  try {
    const res = await fetch(STYLE_URL, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(String(res.status));
    const style = (await res.json()) as StyleSpecification;
    // Nazwy w języku strony; etykiety państw i województw tylko przeszkadzałyby w czytaniu mapy.
    style.layers = style.layers.filter((l) => !/^(label|place)_(state|country)/.test(l.id));
    for (const l of style.layers) {
      if (l.type === 'symbol' && ['place', 'water_name', 'waterway'].includes(l['source-layer'] ?? '')) {
        // Angielskie nazwy wsi i dzielnic w OSM bywają dosłownymi tłumaczeniami, więc zostają tylko dla miast i wód.
        const key = l['source-layer'] === 'place' && !l.id.startsWith('label_city') ? 'name:pl' : `name:${lang}`;
        l.layout = { ...l.layout, 'text-field': ['coalesce', ['get', key], ['get', 'name']] };
      }
    }
    return style;
  } catch {
    return FALLBACK;
  }
}

const toGeo = (list: MapPoint[]): GeoJSON.FeatureCollection => ({
  type: 'FeatureCollection',
  features: list.map((p) => ({
    type: 'Feature',
    properties: { key: p.key, id: p.companyId, name: p.name, type: p.type, weight: p.weight },
    geometry: { type: 'Point', coordinates: [p.lng, p.lat] },
  })),
});

export type Mode = 'firms' | 'jobs';

export interface MapHandlers {
  onSelect(companyId: string, at: [number, number]): void;
  /** Klaster, którego nie da się rozdzielić zbliżeniem (kilka punktów w tym samym miejscu). */
  onGroup(keys: string[]): void;
}

export interface Camera { center: [number, number]; zoom: number }

export interface MapView {
  camera(): Camera;
  setPoints(list: MapPoint[], mode: Mode): void;
  select(companyId: string): void;
  flyTo(at: [number, number], exact: boolean): void;
  highlightVoivodeship(name: string, fit?: boolean): void;
  reset(): void;
}

export async function createMap(container: HTMLElement, lang: Lang, t: Texts, camera: Camera | null, on: MapHandlers): Promise<MapView> {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const map: MlMap = new maplibregl.Map({
    container,
    style: await loadStyle(lang),
    ...(camera ?? { bounds: BOUNDS, fitBoundsOptions: { padding: padding() } }),
    minZoom: 4,
    maxZoom: 17,
    dragRotate: false,
    pitchWithRotate: false,
    attributionControl: { compact: true },
    locale: { 'NavigationControl.ZoomIn': t.zoomIn, 'NavigationControl.ZoomOut': t.zoomOut },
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
    attribution: 'Natural Earth',
  });
  map.addLayer({ id: 'woj-active', type: 'fill', source: 'woj', filter: ['==', ['get', 'name'], ''],
    paint: { 'fill-color': '#e9b93f', 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 6, 0.4, 11, 0.08] } });
  map.addLayer({ id: 'woj-line', type: 'line', source: 'woj',
    paint: { 'line-color': SPRUCE, 'line-opacity': 0.45, 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 0.8, 10, 2] } });
  map.addLayer({ id: 'mask', type: 'fill', source: 'mask',
    paint: { 'fill-color': SPRUCE, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 7, 0.94, 11, 0.5] } });

  map.addSource('firms', {
    type: 'geojson', data: toGeo([]), cluster: true, clusterRadius: 44, clusterMaxZoom: 16,
    clusterProperties: {
      weight: ['+', ['get', 'weight']],
      defense: ['+', ['case', ['==', ['get', 'type'], 'defense'], ['get', 'weight'], 0]],
    },
  });
  // Niewidoczna warstwa: źródło musi być użyte, żeby querySourceFeatures zwracało dane.
  map.addLayer({ id: 'firms', type: 'circle', source: 'firms', paint: { 'circle-opacity': 0, 'circle-radius': 1 } });
  const source = map.getSource('firms') as GeoJSONSource;

  const markers = new Map<string, Marker>();
  let selected = '';
  let mode: Mode = 'firms';

  function clusterEl(clusterId: number, count: number, defense: number, at: [number, number]): HTMLElement {
    const el = document.createElement('button');
    const size = Math.min(76, Math.round(30 + Math.sqrt(count) * 5));
    el.className = 'cluster';
    el.style.width = el.style.height = `${size}px`;
    el.style.setProperty('--share', `${(defense / count) * 100}%`);
    el.setAttribute('aria-label', t.cluster(count, defense, mode));
    const n = document.createElement('span');
    n.textContent = String(count);
    el.append(n);
    el.addEventListener('click', async (e) => {
      e.stopPropagation();
      const zoom = await source.getClusterExpansionZoom(clusterId);
      if (zoom > 16) {
        const leaves = await source.getClusterLeaves(clusterId, 500, 0);
        on.onGroup(leaves.map((l) => String(l.properties?.key)));
      }
      map.easeTo({ center: at, zoom: Math.min(zoom + 0.3, 16), animate: !reduced });
    });
    return el;
  }

  function pinEl(id: string, name: string, type: string, weight: number, at: [number, number]): HTMLElement {
    const el = document.createElement('button');
    el.className = `pin ${type}`;
    const text = mode === 'jobs' ? `${name}: ${t.count(weight, mode)}` : name;
    el.setAttribute('aria-label', text);
    const label = document.createElement('span');
    label.textContent = text;
    const shape = document.createElement('i');
    if (mode === 'jobs') {
      const n = document.createElement('b');
      n.textContent = String(weight);
      shape.append(n);
    }
    el.append(shape, label);
    el.addEventListener('click', (e) => { e.stopPropagation(); on.onSelect(id, at); });
    return el;
  }

  function draw(): void {
    const seen = new Set<string>();
    for (const f of map.querySourceFeatures('firms')) {
      const p = f.properties;
      const at = (f.geometry as GeoJSON.Point).coordinates as [number, number];
      // ID klastra powtarza się po podmianie danych, więc klucz zawiera też jego skład.
      const key = p.cluster ? `k${mode}:${p.cluster_id}:${p.weight}:${p.defense}:${at.join()}` : `p${mode}:${p.key}:${p.weight}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (!markers.has(key)) {
        const element = p.cluster
          ? clusterEl(p.cluster_id, p.weight, p.defense, at)
          : pinEl(p.id, p.name, p.type, p.weight, at);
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
    setPoints(list, next) {
      mode = next;
      container.classList.toggle('jobs', mode === 'jobs');
      source.setData(toGeo(list));
    },
    select(companyId) {
      selected = companyId;
      map.triggerRepaint();
    },
    flyTo(at, exact) {
      map.flyTo({ center: at, zoom: Math.max(map.getZoom(), exact ? 14 : 11), animate: !reduced, duration: 1400 });
    },
    camera() {
      const { lng, lat } = map.getCenter();
      return { center: [lng, lat], zoom: map.getZoom() };
    },
    highlightVoivodeship(name, fit = true) {
      map.setFilter('woj-active', ['==', ['get', 'name'], name]);
      const f = (voivodeships as GeoJSON.FeatureCollection).features.find((x) => x.properties?.name === name);
      if (!f || !fit) return;
      const b = new maplibregl.LngLatBounds();
      (f.geometry as GeoJSON.Polygon).coordinates[0].forEach((p) => b.extend(p as [number, number]));
      map.fitBounds(b, { padding: 40, animate: !reduced });
    },
    reset() { map.fitBounds(BOUNDS, { padding: padding(), animate: !reduced }); },
  };
}
