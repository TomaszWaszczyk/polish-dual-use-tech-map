import { expect, it } from 'vitest';
import raw from '../src/data/companies.json';
import woj from '../src/data/voivodeships.json';
import { OWNERSHIP, SECTORS, TYPES } from '../src/types';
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
