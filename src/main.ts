import './style.css';
import data from './data/companies.json';
import english from './data/companies.en.json';
import { emptyFilters, filterCompanies, filtersFromParams, filtersToParams, toCsv } from './filter';
import type { Filters } from './filter';
import jobsData from './data/jobs.json';
import { pickLang, TEXTS } from './i18n';
import type { TextKey } from './i18n';
import { activeOffers, filterOffers, isoDay, jobPoints, offerPoints, offersToCsv } from './jobs';
import type { JobsFile, MapPoint, Offer } from './jobs';
import { createMap } from './map';
import type { Camera, MapView, Mode } from './map';
import type { Company, CompanyType, Ownership, Sector, Translation } from './types';

const params = new URLSearchParams(location.search);
const LANG_KEY = 'lang';
function savedLang(): string | null {
  try { return localStorage.getItem(LANG_KEY); } catch { return null; }
}
const lang = pickLang(params.get('lang'), savedLang());
const t = TEXTS[lang];

const translations = english as Record<string, Translation>;
const all = (data as Company[]).map((c) => ({ ...c, en: translations[c.id] }))
 .sort((a, b) => a.name.localeCompare(b.name, 'pl'));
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
/** Opis i produkty w języku strony; bez tłumaczenia zostaje polski oryginał. */
const local = (c: Company): Translation => (lang === 'en' && c.en) || c;

document.documentElement.lang = lang;
document.title = t.title;
document.querySelectorAll<HTMLElement>('[data-t]').forEach((el) => { el.textContent = t[el.dataset.t as TextKey]; });
document.querySelectorAll<HTMLElement>('[data-t-label]').forEach((el) => {
  el.setAttribute('aria-label', t[el.dataset.tLabel as TextKey]);
});
const CAMERA_KEY = 'camera';
const langLinks = document.querySelectorAll<HTMLAnchorElement>('#lang a');
langLinks.forEach((a) => {
  if (a.dataset.lang === lang) a.setAttribute('aria-current', 'true');
  a.addEventListener('click', (e) => {
    if (a.dataset.lang === lang) { e.preventDefault(); return; }
    // Otwarcie w nowej karcie nie zmienia wyboru w bieżącej.
    if (e.ctrlKey || e.metaKey || e.shiftKey) return;
    try {
      localStorage.setItem(LANG_KEY, a.dataset.lang!);
      if (view) sessionStorage.setItem(CAMERA_KEY, JSON.stringify(view.camera()));
    } catch { /* wybór zostaje tylko w adresie */ }
  });
});
/** Widok mapy sprzed zmiany języka; używany raz. */
function takeCamera(): Camera | null {
  try {
    const raw = sessionStorage.getItem(CAMERA_KEY);
    sessionStorage.removeItem(CAMERA_KEY);
    return raw ? (JSON.parse(raw) as Camera) : null;
  } catch { return null; }
}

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

for (const name of [...new Set([...all, ...offers.flatMap((o) => o.places)].map((x) => x.voivodeship))].sort((a, b) => t.region(a).localeCompare(t.region(b), lang))) {
  woj.append(new Option(t.region(name), name));
}
for (const [k, label] of Object.entries(t.ownerships)) owner.append(new Option(label, k));

for (const [k, label] of [['', t.all], ...Object.entries(t.types)]) {
  const b = h('button', `type ${k}`) as HTMLButtonElement;
  b.type = 'button';
  b.dataset.type = k;
  b.append(h('span', '', label), h('b'));
  b.addEventListener('click', () => { filters.type = k as CompanyType | ''; update(); });
  $('types').append(b);
}
for (const [k, label] of Object.entries(t.sectors)) {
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
  text.append(h('strong', '', c.name), h('small', '', `${t.city(c.city)} · ${t.sectors[c.sector]}`));
  b.append(h('i'), text);
  b.addEventListener('click', () => select(c));
  li.append(b);
  return li;
}

const cityList = (o: Offer): string => {
  const cities = o.places.map((p) => t.city(p.city));
  const shown = cities.length > 3 ? `${cities.slice(0, 3).join(', ')} ${t.more(cities.length - 3)}` : cities.join(', ');
  return [shown, o.remote ? t.remote : ''].filter(Boolean).join(' · ') || t.noPlace;
};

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
  li.append(h('small', '', [cityList(o), o.postedAt && t.posted(o.postedAt), o.expiresAt && t.until(o.expiresAt)].filter(Boolean).join(' · ')));
  return li;
}

function showDetail(c: Company): void {
  const back = h('button', 'back', mode === 'jobs' ? t.backJobs : t.backFirms) as HTMLButtonElement;
  back.type = 'button';
  back.addEventListener('click', () => select(null));
  const kind = h('p', `kind ${c.type}`);
  kind.append(h('i'), h('span', '', `${t.types[c.type]} · ${t.sectors[c.sector]}`));

  const facts = h('dl');
  const fact = (k: string, v: string | HTMLElement): void => {
    const dd = h('dd');
    dd.append(v);
    facts.append(h('dt', '', k), dd);
  };
  fact(t.headquarters, [c.address, [c.postalCode, c.city].filter(Boolean).join(' ')].filter(Boolean).join(', '));
  fact(t.voivodeship, t.region(c.voivodeship));
  if (c.legalName) fact(t.legalName, c.legalName);
  if (c.founded) fact(t.founded, String(c.founded));
  fact(t.ownership, t.ownerships[c.ownership]);
  if (c.website) fact(t.website, link(c.website, hostOf(c.website)));

  const careers = jobs.careers[c.id];
  if (careers) fact(t.careers, link(careers, hostOf(careers)));

  const products = h('ul', 'products');
  const { description, products: productNames } = local(c);
  productNames.forEach((p) => products.append(h('li', '', p)));
  const sources = h('ul', 'sources');
  c.sources.forEach((s) => { const li = h('li'); li.append(link(s, hostOf(s))); sources.append(li); });

  detail.replaceChildren(back, kind, h('h2', '', c.name), h('p', '', description));
  const own = offers.filter((o) => o.companyId === c.id);
  if (own.length) {
    const ul = h('ul', 'offers');
    ul.append(...own.map((o) => offerItem(o, false)));
    detail.append(h('h3', '', `${t.jobs} (${own.length})`), ul, h('p', 'stamp', t.asOf(jobs.collectedAt)));
  }
  if (productNames.length) detail.append(h('h3', '', t.products), products);
  detail.append(facts);
  if (c.precision === 'city') detail.append(h('p', 'note', t.approximate));
  if (!c.verified) detail.append(h('p', 'note', t.unverified));
  detail.append(h('h3', '', t.sources), sources);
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
  search.placeholder = mode === 'jobs' ? t.searchJobs : t.searchFirms;
  woj.value = filters.voivodeship;
  owner.value = filters.ownership;

  const items = listItems();
  $('count').textContent = group ? t.here(items.length, mode) : t.count(items.length, mode);
  $('clear').hidden = !group && filtersToParams(filters).size === 0;
  list.replaceChildren(...items);
  if (!items.length) {
    list.append(h('li', 'empty', t.empty(mode)));
  }
  $('jobs-note').hidden = mode !== 'jobs';

  $('browse').hidden = !!current;
  detail.hidden = !current;
  if (current) showDetail(current);

  const p = filtersToParams(filters, current?.id);
  if (mode === 'jobs') p.set('widok', 'oferty');
  langLinks.forEach((a) => {
    const target = new URLSearchParams(p);
    target.set('lang', a.dataset.lang!);
    a.href = `?${target}`;
  });
  if (lang !== 'pl') p.set('lang', lang);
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
$('jobs-note').textContent = t.jobsNote(jobs.collectedAt);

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
    ? offersToCsv(filterOffers(offers, byId, filters), byId, lang)
    : toCsv(filterCompanies(all, filters).map((c) => ({ ...c, ...local(c) })))], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = mode === 'jobs' ? t.csvJobs : t.csvFirms;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && current) select(null); });

render();
const camera = takeCamera();
createMap($('map'), lang, t, camera, {
  onSelect: (id, at) => select(byId.get(id) ?? null, mode === 'jobs' ? at : undefined),
  onGroup: (keys) => { group = keys; current = null; render(); },
}).then((v) => {
  view = v;
  v.setPoints(points(), mode);
  if (filters.voivodeship) v.highlightVoivodeship(filters.voivodeship, !camera);
  if (current && camera) v.select(current.id);
  else if (current) select(current);
}).catch((err: unknown) => {
  console.error(err);
  $('map').append(h('p', 'map-error', t.mapError));
});
