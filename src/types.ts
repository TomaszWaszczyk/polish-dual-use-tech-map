export const SECTORS = {
  drony: 'Drony i anty-drony',
  kosmos: 'Kosmos',
  cyber: 'Cyber i kryptografia',
  elektronika: 'Radary i elektronika',
  'ai-software': 'AI i oprogramowanie',
  iot: 'IoT i sieci czujników',
  ladowe: 'Uzbrojenie i systemy lądowe',
  'lotnictwo-morskie': 'Lotnictwo i morze',
  'materialy-robotyka': 'Materiały, robotyka, wyposażenie',
} as const;

export const TYPES = { defense: 'Defense tech', 'dual-use': 'Dual use' } as const;

export const OWNERSHIP = {
  state: 'Państwowa',
  private: 'Prywatna',
  listed: 'Notowana na giełdzie',
  foreign: 'Kapitał zagraniczny',
  unknown: 'Nie ustalono',
} as const;

export type Sector = keyof typeof SECTORS;
export type CompanyType = keyof typeof TYPES;
export type Ownership = keyof typeof OWNERSHIP;

export interface Translation {
  description: string;
  products: string[];
}

export interface Company {
  id: string;
  name: string;
  legalName: string;
  type: CompanyType;
  sector: Sector;
  city: string;
  address: string;
  postalCode: string;
  voivodeship: string;
  founded: number | null;
  website: string;
  ownership: Ownership;
  description: string;
  products: string[];
  sources: string[];
  lat: number;
  lng: number;
  /** "city" = nie znaleziono adresu, punkt wskazuje środek miejscowości */
  precision: 'address' | 'city';
  /** true = wpis potwierdzony w drugim, niezależnym sprawdzeniu */
  verified: boolean;
  /** Tłumaczenie z companies.en.json, dołączane przy starcie aplikacji. */
  en?: Translation;
}
