import { expect, it } from 'vitest';
import { emptyFilters, filterCompanies } from '../src/filter';
import { pickLang, TEXTS } from '../src/i18n';
import type { Company } from '../src/types';

it('prefers the URL, then the saved choice, then Polish', () => {
  expect(pickLang('en', 'pl')).toBe('en');
  expect(pickLang('xx', 'en')).toBe('en');
  expect(pickLang(null, null)).toBe('pl');
});
it('formats counts and dates in English', () => {
  expect([TEXTS.en.count(1, 'firms'), TEXTS.en.count(2, 'jobs')]).toEqual(['1 company', '2 jobs']);
  expect(TEXTS.en.until('2027-01-05')).toBe('until 5 Jan 2027');
  expect(TEXTS.pl.until('2027-01-05')).toBe('do 05.01.2027');
});
it('finds a company by Polish and English words', () => {
  const c = { id: 'a', name: 'X', legalName: '', type: 'defense', sector: 'drony', city: 'Warszawa', voivodeship: 'mazowieckie', description: 'Radary',
    products: [], ownership: 'private', en: { description: 'Passive radars', products: ['Jammer'] } } as unknown as Company;
  for (const query of ['warsaw drones', 'warszawa drony', 'masovian jammer']) {
    expect(filterCompanies([c], { ...emptyFilters(), query }), query).toHaveLength(1);
  }
});
