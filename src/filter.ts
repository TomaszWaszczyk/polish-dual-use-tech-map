import { OWNERSHIP, SECTORS, TYPES } from './types';
import type { Company, CompanyType, Ownership, Sector } from './types';

export interface Filters {
  query: string;
  type: CompanyType | '';
  sectors: Sector[];
  voivodeship: string;
  ownership: Ownership | '';
}

export const emptyFilters = (): Filters => ({
  query: '', type: '', sectors: [], voivodeship: '', ownership: '',
});

/** Wyszukiwanie bez względu na wielkość liter i polskie znaki. */
export const fold = (s: string): string =>
  s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l');

export const haystack = (c: Company): string =>
  fold([c.name, c.legalName, c.city, c.voivodeship, c.description, SECTORS[c.sector], ...c.products].join(' '));

/** Filtry opisujące samą firmę, bez miejsca i wyszukiwanego tekstu. */
export const matchesProfile = (c: Company, f: Filters): boolean =>
  (!f.type || c.type === f.type) &&
  (!f.sectors.length || f.sectors.includes(c.sector)) &&
  (!f.ownership || c.ownership === f.ownership);

export function filterCompanies(all: Company[], f: Filters): Company[] {
  const words = fold(f.query).split(/\s+/).filter(Boolean);
  return all.filter((c) => {
    if (!matchesProfile(c, f)) return false;
    if (f.voivodeship && c.voivodeship !== f.voivodeship) return false;
    if (!words.length) return true;
    const text = haystack(c);
    return words.every((w) => text.includes(w));
  });
}

export function filtersToParams(f: Filters, companyId = ''): URLSearchParams {
  const p = new URLSearchParams();
  if (f.query) p.set('q', f.query);
  if (f.type) p.set('typ', f.type);
  if (f.sectors.length) p.set('sektor', f.sectors.join(','));
  if (f.voivodeship) p.set('woj', f.voivodeship);
  if (f.ownership) p.set('wlasnosc', f.ownership);
  if (companyId) p.set('firma', companyId);
  return p;
}

export function filtersFromParams(p: URLSearchParams): Filters {
  const type = p.get('typ') ?? '';
  const ownership = p.get('wlasnosc') ?? '';
  return {
    query: p.get('q') ?? '',
    type: Object.hasOwn(TYPES, type) ? (type as CompanyType) : '',
    sectors: (p.get('sektor') ?? '').split(',').filter((s): s is Sector => Object.hasOwn(SECTORS, s)),
    voivodeship: p.get('woj') ?? '',
    ownership: Object.hasOwn(OWNERSHIP, ownership) ? (ownership as Ownership) : '',
  };
}

export const quoteCsv = (v: unknown): string =>
  `"${String(Array.isArray(v) ? v.join(' | ') : v ?? '').replace(/"/g, '""')}"`;

export function toCsv(list: Company[]): string {
  const cols = ['name', 'legalName', 'type', 'sector', 'city', 'address', 'postalCode', 'voivodeship', 'founded',
    'website', 'ownership', 'description', 'products', 'sources', 'lat', 'lng', 'precision', 'verified'] as const;
  return [cols.join(','), ...list.map((c) => cols.map((k) => quoteCsv(c[k])).join(','))].join('\r\n');
}
