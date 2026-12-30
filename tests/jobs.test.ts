import { expect, it } from 'vitest';
import { emptyFilters } from '../src/filter';
import { activeOffers, filterOffers, isoDay, jobPoints } from '../src/jobs';
import type { Offer } from '../src/jobs';
import { plural } from '../src/text';
import type { Company } from '../src/types';

const firm = { id: 'a', name: 'Żubr', legalName: '', type: 'defense', sector: 'drony', city: 'Warszawa', voivodeship: 'mazowieckie',
  description: '', products: [], ownership: 'private', lat: 52, lng: 21 } as unknown as Company;
const firms = new Map([['a', firm]]);
const gdynia = { city: 'Gdynia', voivodeship: 'pomorskie', lat: 54.5, lng: 18.5 };
const waw = { city: 'Warszawa', voivodeship: 'mazowieckie', lat: 52, lng: 21 };
const offer = (o: Partial<Offer>): Offer => ({ companyId: 'a', title: 'Inżynier', url: 'https://x.pl', remote: false, postedAt: null, expiresAt: null, places: [], ...o });
const f = emptyFilters();

it('hides offers after their expiry date, not on it', () => {
  const list = [offer({ expiresAt: '2026-12-29' }), offer({ expiresAt: '2026-12-30' }), offer({})];
  expect(activeOffers(list, '2026-12-30')).toHaveLength(2);
});
it('formats the local date', () => expect(isoDay(new Date(2027, 0, 5, 0, 30))).toBe('2027-01-05'));
it('filters voivodeship by workplace, not by headquarters', () => {
  const o = offer({ places: [gdynia] });
  expect(filterOffers([o], firms, { ...f, voivodeship: 'pomorskie' })).toEqual([o]);
  expect(filterOffers([o], firms, { ...f, voivodeship: 'mazowieckie' })).toEqual([]);
});
it('searches title, workplace and company', () => {
  expect(filterOffers([offer({ places: [gdynia] })], firms, { ...f, query: 'inzynier gdynia zubr' })).toHaveLength(1);
  expect(filterOffers([offer({})], firms, { ...f, query: 'spawacz' })).toHaveLength(0);
});
it('groups offers by company and place, falling back to headquarters', () => {
  const pts = jobPoints([offer({}), offer({ places: [waw, gdynia] })], firms, f);
  expect(pts.map((p) => [p.lat, p.weight])).toEqual([[52, 2], [54.5, 1]]);
  expect(jobPoints([offer({ places: [waw, gdynia] })], firms, { ...f, voivodeship: 'pomorskie' })).toHaveLength(1);
});
it('declines Polish nouns', () => expect([1, 3, 12, 22, 25].map((n) => plural(n, 'jobs'))).toEqual(['oferta', 'oferty', 'ofert', 'oferty', 'ofert']));
