import './style.css';
import data from './data/companies.json';
import { emptyFilters, filterCompanies, filtersFromParams, filtersToParams, toCsv } from './filter';
import type { Filters } from './filter';
import jobsData from './data/jobs.json';
import { activeOffers, filterOffers, isoDay, jobPoints, offerPoints, offersToCsv } from './jobs';
import type { JobsFile, MapPoint, Offer } from './jobs';
import { createMap } from './map';
import type { MapView, Mode } from './map';
import { plural } from './text';
import { OWNERSHIP, SECTORS, TYPES } from './types';
import type { Company, CompanyType, Ownership, Sector } from './types';

const all = (data as Company[]).slice().sort((a, b) => a.name.localeCompare(b.name, 'pl'));
const byId = new Map(all.map((c) => [c.id, c]));
const jobs = jobsData as JobsFile;
const offers = activeOffers(jobs.offers, isoDay(new Date()))
  .sort((a, b) => a.title.localeCompare(b.title, 'pl'));

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
function h(tag: string, cls = '', text = ''): HTMLElement {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text) el.textContent = text;
  return el;
}
function link(url: string, text: string): HTMLElement {
  const a = document.createElement('a');
  if (/^https?:\/\//i.test(url)) a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.textContent = text;
  return a;
}
const hostOf = (url: string): string => {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; }
};
const params = new URLSearchParams(location.search);
let filters: Filters = filtersFromParams(params);
let current: Company | null = byId.get(params.get('firma') ?? '') ?? null;
let group: string[] | null = null;
let mode: Mode = params.get('widok') === 'oferty' ? 'jobs' : 'firms';
let view: MapView | null = null;

const search = $<HTMLInputElement>('search');
const woj = $<HTMLSelectElement>('woj');
const owner = $<HTMLSelectElement>('owner');
const list = $('list');
const detail = $('detail');

for (const name of [...new Set([...all, ...offers.flatMap((o) => o.places)].map((x) => x.voivodeship))].sort((a, b) => a.localeCompare(b, 'pl'))) {
  woj.append(new Option(name, name));
}
for (const [k, label] of Object.entries(OWNERSHIP)) owner.append(new Option(label, k));

for (const [k, label] of [['', 'Wszystkie'], ...Object.entries(TYPES)]) {
  const b = h('button', `type ${k}`) as HTMLButtonElement;
  b.type = 'button';
  b.dataset.type = k;
  b.append(h('span', '', label), h('b'));
  b.addEventListener('click', () => { filters.type = k as CompanyType | ''; update(); });
  $('types').append(b);
}
for (const [k, label] of Object.entries(SECTORS)) {
  const b = h('button', 'chip') as HTMLButtonElement;
  b.type = 'button';
  b.dataset.sector = k;
  b.append(h('span', '', label), h('b'));
  b.addEventListener('click', () => {
    const s = k as Sector;
    filters.sectors = filters.sectors.includes(s) ? filters.sectors.filter((x) => x !== s) : [...filters.sectors, s];
    update();
  });
  $('sectors').append(b);
}

function row(c: Company): HTMLElement {
  const li = h('li');
  const b = h('button', `row ${c.type}`) as HTMLButtonElement;
  b.type = 'button';
  const text = h('span');
  text.append(h('strong', '', c.name), h('small', '', `${c.city} · ${SECTORS[c.sector]}`));
  b.append(h('i'), text);
  b.addEventListener('click', () => select(c));
  li.append(b);
  return li;
}

const cityList = (o: Offer): string => {
  const cities = o.places.map((p) => p.city);
  const shown = cities.length > 3 ? `${cities.slice(0, 3).join(', ')} i ${cities.length - 3} więcej` : cities.join(', ');
  return [shown, o.remote ? 'zdalnie' : ''].filter(Boolean).join(' · ') || 'Miejsce pracy nie podane';
};
const plDate = (iso: string): string => iso.split('-').reverse().join('.');

function offerItem(o: Offer, withCompany: boolean): HTMLElement {
  const c = byId.get(o.companyId)!;
  const li = h('li', 'offer');
  li.append(link(o.url, o.title));
  if (withCompany) {
    const b = h('button', `firm ${c.type}`) as HTMLButtonElement;
    b.type = 'button';
    b.append(h('i'), h('span', '', c.name));
    b.addEventListener('click', () => {
      const p = offerPoints(o, c, filters)[0];
      select(c, [p.lng, p.lat]);
    });
    li.append(b);
  }
  li.append(h('small', '', [cityList(o), o.postedAt && `dodano ${plDate(o.postedAt)}`, o.expiresAt && `do ${plDate(o.expiresAt)}`].filter(Boolean).join(' · ')));
  return li;
}

function showDetail(c: Company): void {
  const back = h('button', 'back', mode === 'jobs' ? '← Lista ofert' : '← Lista firm') as HTMLButtonElement;
  back.type = 'button';
  back.addEventListener('click', () => select(null));
  const kind = h('p', `kind ${c.type}`);
  kind.append(h('i'), h('span', '', `${TYPES[c.type]} · ${SECTORS[c.sector]}`));

  const facts = h('dl');
  const fact = (k: string, v: string | HTMLElement): void => {
    const dd = h('dd');
    dd.append(v);
    facts.append(h('dt', '', k), dd);
  };
  fact('Siedziba', [c.address, [c.postalCode, c.city].filter(Boolean).join(' ')].filter(Boolean).join(', '));
  fact('Województwo', c.voivodeship);
  if (c.legalName) fact('Nazwa prawna', c.legalName);
  if (c.founded) fact('Rok założenia', String(c.founded));
  fact('Własność', OWNERSHIP[c.ownership]);
  if (c.website) fact('Strona', link(c.website, hostOf(c.website)));

  const careers = jobs.careers[c.id];
  if (careers) fact('Kariera', link(careers, hostOf(careers)));

  const products = h('ul', 'products');
  c.products.forEach((p) => products.append(h('li', '', p)));
  const sources = h('ul', 'sources');
  c.sources.forEach((s) => { const li = h('li'); li.append(link(s, hostOf(s))); sources.append(li); });

  detail.replaceChildren(back, kind, h('h2', '', c.name), h('p', '', c.description));
  const own = offers.filter((o) => o.companyId === c.id);
  if (own.length) {
    const ul = h('ul', 'offers');
    ul.append(...own.map((o) => offerItem(o, false)));
    detail.append(h('h3', '', `Oferty pracy (${own.length})`), ul, h('p', 'stamp', `Stan na ${plDate(jobs.collectedAt)}`));
  }
  if (c.products.length) detail.append(h('h3', '', 'Produkty i kompetencje'), products);
  detail.append(facts);
  if (c.precision === 'city') detail.append(h('p', 'note', 'Położenie przybliżone: punkt wskazuje miejscowość, nie adres.'));
  if (!c.verified) detail.append(h('p', 'note', 'Wpis nie został potwierdzony w drugim sprawdzeniu.'));
  detail.append(h('h3', '', 'Źródła'), sources);
}

const countFor = (f: Filters): number =>
  (mode === 'jobs' ? filterOffers(offers, byId, f) : filterCompanies(all, f)).length;

function points(): MapPoint[] {
  if (mode === 'jobs') return jobPoints(filterOffers(offers, byId, filters), byId, filters);
  return filterCompanies(all, filters).map((c) => ({
    key: c.id, companyId: c.id, name: c.name, type: c.type, weight: 1, lat: c.lat, lng: c.lng,
  }));
}

function listItems(): HTMLElement[] {
  const inGroup = (keys: string[]): boolean => !group || keys.some((k) => group!.includes(k));
  if (mode === 'jobs') {
    return filterOffers(offers, byId, filters)
      .filter((o) => inGroup(offerPoints(o, byId.get(o.companyId)!, filters).map((p) => p.key)))
      .map((o) => offerItem(o, true));
  }
  return filterCompanies(all, filters).filter((c) => inGroup([c.id])).map(row);
}

function render(): void {
  document.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.dataset.mode === mode));
  });
  document.querySelectorAll<HTMLButtonElement>('[data-type]').forEach((b) => {
    const type = b.dataset.type as CompanyType | '';
    b.setAttribute('aria-pressed', String(filters.type === type));
    b.querySelector('b')!.textContent = String(countFor({ ...filters, type }));
  });
  document.querySelectorAll<HTMLButtonElement>('[data-sector]').forEach((b) => {
    const s = b.dataset.sector as Sector;
    const n = countFor({ ...filters, sectors: [s] });
    b.setAttribute('aria-pressed', String(filters.sectors.includes(s)));
    b.disabled = n === 0 && !filters.sectors.includes(s);
    b.querySelector('b')!.textContent = String(n);
  });
  if (search.value !== filters.query) search.value = filters.query;
  search.placeholder = mode === 'jobs' ? 'Stanowisko, firma, miasto' : 'Nazwa, miasto, produkt';
  woj.value = filters.voivodeship;
  owner.value = filters.ownership;

  const items = listItems();
  $('count').textContent = `${items.length} ${plural(items.length, mode)}${group ? ' w tym miejscu' : ''}`;
  $('clear').hidden = !group && filtersToParams(filters).size === 0;
  list.replaceChildren(...items);
  if (!items.length) {
    list.append(h('li', 'empty', `Brak ${plural(0, mode)} dla tych filtrów. Usuń część z nich albo wyczyść wszystkie.`));
  }
  $('jobs-note').hidden = mode !== 'jobs';

  $('browse').hidden = !!current;
  detail.hidden = !current;
  if (current) showDetail(current);

  const p = filtersToParams(filters, current?.id);
  if (mode === 'jobs') p.set('widok', 'oferty');
  const qs = p.toString();
  history.replaceState(null, '', qs ? `?${qs}` : location.pathname);
}

function update(): void {
  group = null;
  render();
  view?.setPoints(points(), mode);
}
function select(c: Company | null, at?: [number, number]): void {
  current = c;
  render();
  view?.select(c?.id ?? '');
  if (!c) return;
  view?.flyTo(at ?? [c.lng, c.lat], !at && c.precision === 'address');
  $('panel').scrollTop = 0;
}

document.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((b) => {
  b.querySelector('b')!.textContent = String(b.dataset.mode === 'jobs' ? offers.length : all.length);
  b.addEventListener('click', () => {
    mode = b.dataset.mode as Mode;
    current = null;
    view?.select('');
    update();
  });
});
$('jobs-note').textContent = `Oferty zebrane ${plDate(jobs.collectedAt)} ze stron firm i serwisów z ogłoszeniami. Punkt wskazuje miasto pracy. Aktualność sprawdź w ogłoszeniu.`;

search.addEventListener('input', () => { filters.query = search.value; update(); });
woj.addEventListener('change', () => {
  filters.voivodeship = woj.value;
  update();
  view?.highlightVoivodeship(woj.value);
  if (!woj.value) view?.reset();
});
owner.addEventListener('change', () => { filters.ownership = owner.value as Ownership | ''; update(); });
$('clear').addEventListener('click', () => {
  filters = emptyFilters();
  update();
  view?.highlightVoivodeship('');
  view?.reset();
});
$('csv').addEventListener('click', () => {
  // BOM, żeby Excel poprawnie odczytał polskie znaki.
  const url = URL.createObjectURL(new Blob(['\ufeff', mode === 'jobs'
    ? offersToCsv(filterOffers(offers, byId, filters), byId)
    : toCsv(filterCompanies(all, filters))], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = mode === 'jobs' ? 'oferty-pracy.csv' : 'firmy-defense-dual-use.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && current) select(null); });

render();
createMap($('map'), {
  onSelect: (id, at) => select(byId.get(id) ?? null, mode === 'jobs' ? at : undefined),
  onGroup: (keys) => { group = keys; current = null; render(); },
}).then((v) => {
  view = v;
  v.setPoints(points(), mode);
  if (filters.voivodeship) v.highlightVoivodeship(filters.voivodeship);
  if (current) select(current);
}).catch((err: unknown) => {
  console.error(err);
  $('map').append(h('p', 'map-error', 'Nie udało się uruchomić mapy (wymaga WebGL). Lista firm działa bez niej.'));
});
