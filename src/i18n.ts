import { plural } from './text';
import { OWNERSHIP, SECTORS, TYPES } from './types';
import type { CompanyType, Ownership, Sector } from './types';

export type Lang = 'pl' | 'en';

export const SECTORS_EN: Record<Sector, string> = {
  drony: 'Drones and counter-drone',
  kosmos: 'Space',
  cyber: 'Cyber and cryptography',
  elektronika: 'Radars and electronics',
  'ai-software': 'AI and software',
  iot: 'IoT and sensor networks',
  ladowe: 'Weapons and land systems',
  'lotnictwo-morskie': 'Aviation and naval',
  'materialy-robotyka': 'Materials, robotics, equipment',
};

const TYPES_EN: Record<CompanyType, string> = { defense: 'Defense tech', 'dual-use': 'Dual use' };

const OWNERSHIP_EN: Record<Ownership, string> = {
  state: 'State-owned',
  private: 'Private',
  listed: 'Publicly listed',
  foreign: 'Foreign-owned',
  unknown: 'Not established',
};

export const VOIVODESHIPS_EN: Record<string, string> = {
  dolnośląskie: 'Lower Silesian',
  'kujawsko-pomorskie': 'Kuyavian-Pomeranian',
  lubelskie: 'Lublin',
  lubuskie: 'Lubusz',
  łódzkie: 'Łódź',
  małopolskie: 'Lesser Poland',
  mazowieckie: 'Masovian',
  opolskie: 'Opole',
  podkarpackie: 'Subcarpathian',
  podlaskie: 'Podlaskie',
  pomorskie: 'Pomeranian',
  śląskie: 'Silesian',
  świętokrzyskie: 'Świętokrzyskie',
  'warmińsko-mazurskie': 'Warmian-Masurian',
  wielkopolskie: 'Greater Poland',
  zachodniopomorskie: 'West Pomeranian',
};

/** Jedyne miasto na mapie z utrwaloną nazwą angielską. */
const cityEn = (city: string): string => (city === 'Warszawa' ? 'Warsaw' : city);
/** Do wyszukiwania: nazwa w obu językach. */
export const cityNames = (city: string): string => (city === cityEn(city) ? city : `${city} ${cityEn(city)}`);

const pl = {
  title: 'Mapa polskich firm defense tech i dual use',
  heading: 'Polskie firmy defense tech i dual use',
  search: 'Szukaj',
  searchFirms: 'Nazwa, miasto, produkt',
  searchJobs: 'Stanowisko, firma, miasto',
  typeGroup: 'Rodzaj firmy',
  sectorGroup: 'Sektor',
  voivodeship: 'Województwo',
  allPoland: 'Cała Polska',
  ownership: 'Własność',
  anyOwnership: 'Dowolna',
  all: 'Wszystkie',
  clear: 'Wyczyść filtry',
  csv: 'Pobierz CSV',
  about: 'Defense tech: główna działalność dla wojska i służb. Dual use: technologia cywilna z udokumentowanym zastosowaniem wojskowym. Dane z publicznych źródeł, stan na grudzień 2026. Lista nie jest kompletna.',
  modeGroup: 'Co pokazuje mapa',
  firms: 'Firmy',
  jobs: 'Oferty pracy',
  map: 'Mapa',
  remote: 'zdalnie',
  noPlace: 'Miejsce pracy nie podane',
  backFirms: '← Lista firm',
  backJobs: '← Lista ofert',
  headquarters: 'Siedziba',
  legalName: 'Nazwa prawna',
  founded: 'Rok założenia',
  website: 'Strona',
  careers: 'Kariera',
  products: 'Produkty i kompetencje',
  sources: 'Źródła',
  approximate: 'Położenie przybliżone: punkt wskazuje miejscowość, nie adres.',
  unverified: 'Wpis nie został potwierdzony w drugim sprawdzeniu.',
  zoomIn: 'Przybliż',
  zoomOut: 'Oddal',
  mapError: 'Nie udało się uruchomić mapy (wymaga WebGL). Lista firm działa bez niej.',
  csvFirms: 'firmy-defense-dual-use.csv',
  csvJobs: 'oferty-pracy.csv',
};

const en: typeof pl = {
  title: 'Map of Polish defense tech and dual-use companies',
  heading: 'Polish defense tech and dual\u2011use companies',
  search: 'Search',
  searchFirms: 'Name, city, product',
  searchJobs: 'Job title, company, city',
  typeGroup: 'Company type',
  sectorGroup: 'Sector',
  voivodeship: 'Voivodeship',
  allPoland: 'All of Poland',
  ownership: 'Ownership',
  anyOwnership: 'Any',
  all: 'All',
  clear: 'Clear filters',
  csv: 'Download CSV',
  about: 'Defense tech: the main business serves the armed forces and security services. Dual use: civilian technology with documented military use. Data from public sources, as of December 2026. The list is not complete.',
  modeGroup: 'What the map shows',
  firms: 'Companies',
  jobs: 'Jobs',
  map: 'Map',
  remote: 'remote',
  noPlace: 'Workplace not stated',
  backFirms: '← All companies',
  backJobs: '← All jobs',
  headquarters: 'Headquarters',
  legalName: 'Legal name',
  founded: 'Founded',
  website: 'Website',
  careers: 'Careers',
  products: 'Products and capabilities',
  sources: 'Sources',
  approximate: 'Approximate location: the point marks the town, not the address.',
  unverified: 'This entry was not confirmed in the second check.',
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  mapError: 'The map could not start (it needs WebGL). The company list works without it.',
  csvFirms: 'polish-defense-dual-use-companies.csv',
  csvJobs: 'jobs.csv',
};

export type TextKey = keyof typeof pl;

type Noun = 'firms' | 'jobs';
const NOUNS_EN = { firms: ['company', 'companies'], jobs: ['job', 'jobs'] } as const;

function polish() {
  const count = (n: number, noun: Noun): string => `${n} ${plural(n, noun)}`;
  const date = (iso: string): string => iso.split('-').reverse().join('.');
  return {
    ...pl,
    sectors: SECTORS as Record<Sector, string>,
    types: TYPES as Record<CompanyType, string>,
    ownerships: OWNERSHIP as Record<Ownership, string>,
    city: (c: string): string => c,
    region: (v: string): string => v,
    count,
    here: (n: number, noun: Noun): string => `${count(n, noun)} w tym miejscu`,
    empty: (noun: Noun): string => `Brak ${plural(0, noun)} dla tych filtrów. Usuń część z nich albo wyczyść wszystkie.`,
    more: (n: number): string => `i ${n} więcej`,
    posted: (iso: string): string => `dodano ${date(iso)}`,
    until: (iso: string): string => `do ${date(iso)}`,
    asOf: (iso: string): string => `Stan na ${date(iso)}`,
    jobsNote: (iso: string): string =>
      `Oferty zebrane ${date(iso)} ze stron firm i serwisów z ogłoszeniami. Punkt wskazuje miasto pracy. Aktualność sprawdź w ogłoszeniu.`,
    cluster: (n: number, defense: number, noun: Noun): string => `${count(n, noun)}, w tym defense tech: ${defense}. Przybliż`,
  };
}

function english(): ReturnType<typeof polish> {
  const count = (n: number, noun: Noun): string => `${n} ${NOUNS_EN[noun][n === 1 ? 0 : 1]}`;
  const date = (iso: string): string =>
    new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  return {
    ...en,
    sectors: SECTORS_EN,
    types: TYPES_EN,
    ownerships: OWNERSHIP_EN,
    city: cityEn,
    region: (v) => VOIVODESHIPS_EN[v] ?? v,
    count,
    here: (n, noun) => `${count(n, noun)} at this location`,
    empty: (noun) => `No ${NOUNS_EN[noun][1]} match these filters. Remove some or clear them all.`,
    more: (n) => `and ${n} more`,
    posted: (iso) => `posted ${date(iso)}`,
    until: (iso) => `until ${date(iso)}`,
    asOf: (iso) => `As of ${date(iso)}`,
    jobsNote: (iso) =>
      `Jobs collected on ${date(iso)} from company websites and job boards, with titles in their original language. Each point marks the city of work. Check the posting to see whether it is still open.`,
    cluster: (n, defense, noun) => `${count(n, noun)}, of which defense tech: ${defense}. Zoom in`,
  };
}

export type Texts = ReturnType<typeof polish>;
export const TEXTS: Record<Lang, Texts> = { pl: polish(), en: english() };

/** Adres URL ma pierwszeństwo przed zapamiętanym wyborem; domyślnie polski. */
export function pickLang(param: string | null, saved: string | null): Lang {
  const known = [param, saved].find((v) => v === 'pl' || v === 'en');
  return (known as Lang | undefined) ?? 'pl';
}
