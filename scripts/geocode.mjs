// Uzupełnia współrzędne w src/data/companies.json przez publiczną usługę UUG (GUGiK).
// Przetwarza tylko wpisy bez lat/lng; aby przeliczyć firmę po zmianie adresu, usuń jej lat i lng.
import { readFile, writeFile } from 'node:fs/promises';

const FILE = new URL('../src/data/companies.json', import.meta.url);
const API = 'https://services.gugik.gov.pl/uug/';

async function lookup(address) {
  const url = `${API}?${new URLSearchParams({ request: 'GetAddress', address, srid: '4326' })}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`UUG ${res.status}: ${address}`);
  await new Promise((r) => setTimeout(r, 250));
  const body = await res.text();
  // Na zapytania, których nie rozumie, UUG odpowiada zwykłym tekstem ze statusem 200.
  if (!body.startsWith('{')) { console.warn(`UUG odrzucił zapytanie: ${address}`); return []; }
  return Object.values(JSON.parse(body).results ?? {});
}

const point = (r, precision) => ({ lng: +(+r.x).toFixed(6), lat: +(+r.y).toFixed(6), precision });
const fold = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l');
// "jednostka" ma postać {Polska,województwo,powiat,gmina}.
const units = (r) => (r.jednostka ?? '').replace(/[{}"]/g, '').split(',').map((u) => u.toLowerCase());

/** "ul. Puławska 45b/3" -> { street: "Puławska", numbers: ["45B", "45B/3"] } */
function parse(address) {
  const m = address
    .replace(/^(ul|al|pl|os)\.\s*|^(ulica|aleja|aleje|plac|osiedle)\s+/i, '')
    .match(/^(.*?)\s+(\d+)\s?([a-z](?![a-z]))?(?=$|[\s/,\-–])/i);
  if (!m) return null;
  const base = `${m[2]}${m[3] ?? ''}`.toUpperCase();
  const second = address.match(/\d\s?[a-z]?\s?[/–-]\s?(\d+[a-z]?)/i)?.[1]?.toUpperCase();
  const numbers = second ? [base, `${base}/${second}`] : [base];
  // "96/98" to sąsiednie budynki, "28/6" to budynek i lokal.
  const step = parseInt(second, 10) - parseInt(base, 10);
  if (step > 0 && step <= 10) numbers.push(second);
  return { street: m[1], numbers };
}

async function locate(c) {
  const a = parse(c.address);
  if (a) {
    const words = a.street.split(/\s+/);
    const last = words.at(-1);
    // UUG dopasowuje ulice w przybliżeniu ("Ogrodowa" ~ "Ogrody"), więc nazwę sprawdzamy sami.
    const tries = a.numbers.flatMap((number) => [...new Set([a.street, last])].map((street) => ({ street, number })));
    for (const { street, number } of tries) {
      const hits = (await lookup(`${c.city}, ${street} ${number}`)).filter((r) =>
        units(r)[1] === c.voivodeship && fold(r.city) === fold(c.city) &&
        (r.number ?? '').toUpperCase() === number &&
        fold(r.street ?? '').split(/\s+/).at(-1) === fold(last));
      const hit = hits.find((r) => r.code === c.postalCode) ?? hits[0];
      if (hit) return point(hit, 'address');
    }
  }
  const towns = (await lookup(c.city)).filter((r) => units(r)[1] === c.voivodeship && fold(r.city) === fold(c.city));
  // Przy kilku miejscowościach o tej samej nazwie wygrywa ta, która jest siedzibą gminy.
  const town = towns.find((r) => units(r)[3] === c.city.toLowerCase()) ?? (towns.length === 1 ? towns[0] : null);
  return town ? point(town, 'city') : null;
}

const companies = JSON.parse(await readFile(FILE, 'utf8'));
const queue = companies.filter((c) => !Number.isFinite(c.lat) || !Number.isFinite(c.lng));
async function worker() {
  for (let c = queue.shift(); c; c = queue.shift()) await update(c);
}
async function update(c) {
  const p = await locate(c);
  if (!p) { console.error(`BRAK: ${c.name} (${c.address}, ${c.city}, ${c.voivodeship})`); process.exitCode = 1; return; }
  Object.assign(c, p);
  if (p.precision === 'city') console.log(`tylko miejscowość: ${c.name} (${c.address || 'brak adresu'}, ${c.city})`);
}
await Promise.all([worker(), worker(), worker()]);
await writeFile(FILE, `${JSON.stringify(companies, null, 2)}\n`);
