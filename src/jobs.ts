import { fold, haystack, matchesProfile, quoteCsv } from './filter';
import type { Filters } from './filter';
import { cityNames } from './i18n';
import type { Lang } from './i18n';
import type { Company, CompanyType } from './types';

export interface Place { city: string; voivodeship: string; lat: number; lng: number }

export interface Offer {
  companyId: string;
  title: string;
  url: string;
  remote: boolean;
  /** YYYY-MM-DD albo null, gdy ogłoszenie nie podaje daty */
  postedAt: string | null;
  expiresAt: string | null;
  /** Miejsca pracy; pusta lista = ogłoszenie ich nie podaje i oferta stoi przy siedzibie firmy. */
  places: Place[];
}

export interface JobsFile {
  collectedAt: string;
  /** Adresy stron z karierą, także firm bez bieżących ofert. */
  careers: Record<string, string>;
  offers: Offer[];
}

/** Punkt na mapie: firma albo oferty jednej firmy w jednym miejscu. */
export interface MapPoint {
  key: string;
  companyId: string;
  name: string;
  type: CompanyType;
  weight: number;
  lat: number;
  lng: number;
}

/** Lokalna data, bo toISOString po północy w Polsce wskazuje jeszcze poprzedni dzień. */
export function isoDay(d: Date): string {
  const two = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

export const activeOffers = (offers: Offer[], today: string): Offer[] =>
  offers.filter((o) => !o.expiresAt || o.expiresAt >= today);

const placesOf = (o: Offer, c: Company): Place[] => (o.places.length ? o.places : [c]);
const pointKey = (companyId: string, p: Place): string => `${companyId}@${p.lat},${p.lng}`;
const inVoivodeship = (f: Filters) => (p: Place): boolean => !f.voivodeship || p.voivodeship === f.voivodeship;

/** Województwo dotyczy miejsca pracy, pozostałe filtry firmy. Szukany tekst może być w ofercie lub w opisie firmy. */
export function filterOffers(offers: Offer[], companies: Map<string, Company>, f: Filters): Offer[] {
  const words = fold(f.query).split(/\s+/).filter(Boolean);
  return offers.filter((o) => {
    const c = companies.get(o.companyId);
    if (!c || !matchesProfile(c, f)) return false;
    const places = placesOf(o, c).filter(inVoivodeship(f));
    if (!places.length) return false;
    if (!words.length) return true;
    const text = `${fold(`${o.title} ${o.remote ? 'zdalnie remote' : ''} ${places.map((p) => cityNames(p.city)).join(' ')}`)} ${haystack(c)}`;
    return words.every((w) => text.includes(w));
  });
}

/** Punkty, przy których stoi oferta po uwzględnieniu filtra województwa. */
export function offerPoints(o: Offer, c: Company, f: Filters): MapPoint[] {
  return placesOf(o, c).filter(inVoivodeship(f)).map((p) => ({
    key: pointKey(c.id, p), companyId: c.id, name: c.name, type: c.type, weight: 1, lat: p.lat, lng: p.lng,
  }));
}

export function jobPoints(offers: Offer[], companies: Map<string, Company>, f: Filters): MapPoint[] {
  const out = new Map<string, MapPoint>();
  for (const o of offers) {
    for (const p of offerPoints(o, companies.get(o.companyId)!, f)) {
      const known = out.get(p.key);
      if (known) known.weight += 1;
      else out.set(p.key, p);
    }
  }
  return [...out.values()];
}

const CSV_HEAD = {
  pl: ['firma', 'stanowisko', 'miejsca', 'zdalnie', 'opublikowano', 'wygasa', 'link'],
  en: ['company', 'title', 'locations', 'remote', 'posted', 'expires', 'link'],
};

export function offersToCsv(offers: Offer[], companies: Map<string, Company>, lang: Lang): string {
  const [yes, no] = lang === 'en' ? ['yes', 'no'] : ['tak', 'nie'];
  const rows = offers.map((o) => [companies.get(o.companyId)?.name, o.title, o.places.map((p) => p.city),
    o.remote ? yes : no, o.postedAt, o.expiresAt, o.url]);
  return [CSV_HEAD[lang], ...rows]
    .map((r) => r.map(quoteCsv).join(',')).join('\r\n');
}
