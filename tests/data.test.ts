import { expect, it } from 'vitest';
import raw from '../src/data/companies.json';
import english from '../src/data/companies.en.json';
import jobs from '../src/data/jobs.json';
import woj from '../src/data/voivodeships.json';
import { VOIVODESHIPS_EN } from '../src/i18n';
import { OWNERSHIP, SECTORS, TYPES } from '../src/types';
import type { JobsFile } from '../src/jobs';
import type { Company } from '../src/types';

const companies = raw as Company[];
const rings = new Map(woj.features.map((f) => [f.properties.name, f.geometry.coordinates[0]]));

function inside([x, y]: [number, number], ring: number[][]): boolean {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

it('has unique ids', () => expect(new Set(companies.map((c) => c.id)).size).toBe(companies.length));

it.each(companies.map((c) => [c.name, c] as const))('%s is a valid entry', (_, c) => {
  expect(c.name && c.city && c.description).toBeTruthy();
  expect(Object.keys(TYPES)).toContain(c.type);
  expect(Object.keys(SECTORS)).toContain(c.sector);
  expect(Object.keys(OWNERSHIP)).toContain(c.ownership);
  expect(c.sources.length).toBeGreaterThan(0);
  for (const u of [...c.sources, ...(c.website ? [c.website] : [])]) expect(u).toMatch(/^https?:\/\/\S+$/);
  if (c.postalCode) expect(c.postalCode).toMatch(/^\d{2}-\d{3}$/);
  // Granice Natural Earth są uproszczone, stąd margines ok. 5 km.
  const near = [[0, 0], [0.07, 0], [-0.07, 0], [0, 0.045], [0, -0.045]];
  expect(rings.has(c.voivodeship)).toBe(true);
  expect(near.some(([dx, dy]) => inside([c.lng + dx, c.lat + dy], rings.get(c.voivodeship)!))).toBe(true);
});

it('has job offers that point to known companies and real links', () => {
  const ids = new Set(companies.map((c) => c.id));
  for (const o of jobs.offers as JobsFile['offers']) {
    expect(ids, o.title).toContain(o.companyId);
    expect(o.title).toBeTruthy();
    expect(o.url).toMatch(/^https?:\/\/\S+$/);
    for (const d of [o.postedAt, o.expiresAt]) if (d) expect(d).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    for (const p of o.places) expect(rings.has(p.voivodeship), `${o.companyId}: ${p.city}`).toBe(true);
  }
  for (const id of Object.keys(jobs.careers)) expect(ids).toContain(id);
});

it('has a complete English translation', () => {
  const en = english as Record<string, { description: string; products: string[] }>;
  expect(Object.keys(en).sort()).toEqual(companies.map((c) => c.id).sort());
  for (const c of companies) {
    expect(en[c.id].description, c.id).toBeTruthy();
    expect(en[c.id].products.filter(Boolean), c.id).toHaveLength(c.products.length);
  }
  for (const name of rings.keys()) expect(VOIVODESHIPS_EN, name).toHaveProperty(name);
});
