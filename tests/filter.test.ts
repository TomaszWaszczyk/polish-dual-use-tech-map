import { describe, expect, it } from 'vitest';
import { emptyFilters, filterCompanies, filtersFromParams, filtersToParams, toCsv } from '../src/filter';
import type { Company } from '../src/types';

const make = (o: Partial<Company>): Company => ({
  id: 'x', name: 'X', legalName: '', type: 'defense', sector: 'drony', city: 'Łódź', address: '', postalCode: '',
  voivodeship: 'łódzkie', founded: null, website: '', ownership: 'private', description: '', products: [],
  sources: [], lat: 51, lng: 19, precision: 'city', verified: true, ...o,
});
const a = make({ id: 'a', name: 'Żubr', products: ['Radar pasywny'] });
const b = make({ id: 'b', name: 'Orbita', type: 'dual-use', sector: 'kosmos', city: 'Gdynia', voivodeship: 'pomorskie' });
const ids = (l: Company[]) => l.map((c) => c.id);

describe('filterCompanies', () => {
  it('returns everything without filters', () => expect(ids(filterCompanies([a, b], emptyFilters()))).toEqual(['a', 'b']));
  it('ignores case and Polish diacritics', () => {
    expect(ids(filterCompanies([a, b], { ...emptyFilters(), query: 'zubr LODZ' }))).toEqual(['a']);
  });
  it('requires every word to match', () => {
    expect(filterCompanies([a, b], { ...emptyFilters(), query: 'radar gdynia' })).toEqual([]);
  });
  it('combines type, sector and voivodeship', () => {
    expect(ids(filterCompanies([a, b], { ...emptyFilters(), type: 'dual-use', sectors: ['kosmos', 'cyber'], voivodeship: 'pomorskie' }))).toEqual(['b']);
    expect(filterCompanies([a, b], { ...emptyFilters(), type: 'defense', sectors: ['kosmos'] })).toEqual([]);
  });
});

describe('URL state', () => {
  it('round-trips', () => {
    const f = { query: 'łódź', type: 'dual-use' as const, sectors: ['kosmos' as const, 'cyber' as const], voivodeship: 'śląskie', ownership: 'state' as const };
    expect(filtersFromParams(new URLSearchParams(filtersToParams(f, 'a').toString()))).toEqual(f);
  });
  it('drops unknown values', () => {
    expect(filtersFromParams(new URLSearchParams('typ=toString&sektor=nope,kosmos&wlasnosc=zzz'))).toEqual({ ...emptyFilters(), sectors: ['kosmos'] });
  });
});

it('escapes quotes in CSV', () => {
  expect(toCsv([make({ name: 'A "B", C' })]).split('\r\n')[1]).toMatch(/^"A ""B"", C",/);
});
