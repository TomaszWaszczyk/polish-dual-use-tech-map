import './style.css';
import data from './data/companies.json';
import { emptyFilters, filterCompanies, filtersFromParams, filtersToParams, toCsv } from './filter';
import type { Filters } from './filter';
import { createMap } from './map';
import type { MapView } from './map';
import { OWNERSHIP, SECTORS, TYPES } from './types';
import type { Company, CompanyType, Ownership, Sector } from './types';

const all = (data as Company[]).slice().sort((a, b) => a.name.localeCompare(b.name, 'pl'));
const byId = new Map(all.map((c) => [c.id, c]));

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
function plural(n: number): string {
  if (n === 1) return 'firma';
  const d = n % 10, t = n % 100;
  return d >= 2 && d <= 4 && (t < 12 || t > 14) ? 'firmy' : 'firm';
}

const params = new URLSearchParams(location.search);
let filters: Filters = filtersFromParams(params);
let current: Company | null = byId.get(params.get('firma') ?? '') ?? null;
let group: string[] | null = null;
let view: MapView | null = null;

const search = $<HTMLInputElement>('search');
const woj = $<HTMLSelectElement>('woj');
const owner = $<HTMLSelectElement>('owner');
const list = $('list');
const detail = $('detail');

for (const name of [...new Set(all.map((c) => c.voivodeship))].sort((a, b) => a.localeCompare(b, 'pl'))) {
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

function showDetail(c: Company): void {
  const back = h('button', 'back', '← Lista firm') as HTMLButtonElement;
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

  const products = h('ul', 'products');
  c.products.forEach((p) => products.append(h('li', '', p)));
  const sources = h('ul', 'sources');
  c.sources.forEach((s) => { const li = h('li'); li.append(link(s, hostOf(s))); sources.append(li); });

  detail.replaceChildren(back, kind, h('h2', '', c.name), h('p', '', c.description));
  if (c.products.length) detail.append(h('h3', '', 'Produkty i kompetencje'), products);
  detail.append(facts);
  if (c.precision === 'city') detail.append(h('p', 'note', 'Położenie przybliżone: punkt wskazuje miejscowość, nie adres.'));
  if (!c.verified) detail.append(h('p', 'note', 'Wpis nie został potwierdzony w drugim sprawdzeniu.'));
  detail.append(h('h3', '', 'Źródła'), sources);
}

function render(): Company[] {
  const shown = filterCompanies(all, filters);
  const listed = group ? shown.filter((c) => group!.includes(c.id)) : shown;

  document.querySelectorAll<HTMLButtonElement>('[data-type]').forEach((b) => {
    const type = b.dataset.type as CompanyType | '';
    b.setAttribute('aria-pressed', String(filters.type === type));
    b.querySelector('b')!.textContent = String(filterCompanies(all, { ...filters, type }).length);
  });
  document.querySelectorAll<HTMLButtonElement>('[data-sector]').forEach((b) => {
    const s = b.dataset.sector as Sector;
    const n = filterCompanies(all, { ...filters, sectors: [s] }).length;
    b.setAttribute('aria-pressed', String(filters.sectors.includes(s)));
    b.disabled = n === 0 && !filters.sectors.includes(s);
    b.querySelector('b')!.textContent = String(n);
  });
  if (search.value !== filters.query) search.value = filters.query;
  woj.value = filters.voivodeship;
  owner.value = filters.ownership;

  $('count').textContent = group
    ? `${listed.length} ${plural(listed.length)} w tym miejscu`
    : `${listed.length} ${plural(listed.length)}`;
  $('clear').hidden = !group && filtersToParams(filters).size === 0;
  list.replaceChildren(...listed.map(row));
  if (!listed.length) list.append(h('li', 'empty', 'Brak firm dla tych filtrów. Usuń część z nich albo wyczyść wszystkie.'));

  $('browse').hidden = !!current;
  detail.hidden = !current;
  if (current) showDetail(current);

  const qs = filtersToParams(filters, current?.id).toString();
  history.replaceState(null, '', qs ? `?${qs}` : location.pathname);
  return shown;
}

function update(): void {
  group = null;
  view?.setCompanies(render());
}
function select(c: Company | null): void {
  current = c;
  render();
  view?.select(c);
  if (c) $('panel').scrollTop = 0;
}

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
  const url = URL.createObjectURL(new Blob(['\ufeff', toCsv(filterCompanies(all, filters))], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'firmy-defense-dual-use.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && current) select(null); });

const shown = render();
createMap($('map'), shown, {
  onSelect: (id) => select(byId.get(id) ?? null),
  onGroup: (ids) => { group = ids; current = null; render(); },
}).then((v) => {
  view = v;
  v.setCompanies(filterCompanies(all, filters));
  if (filters.voivodeship) v.highlightVoivodeship(filters.voivodeship);
  if (current) v.select(current);
}).catch((err: unknown) => {
  console.error(err);
  $('map').append(h('p', 'map-error', 'Nie udało się uruchomić mapy (wymaga WebGL). Lista firm działa bez niej.'));
});
