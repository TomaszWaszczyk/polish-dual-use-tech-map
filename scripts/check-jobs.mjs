// Usuwa z src/data/jobs.json oferty wygasłe i takie, których strona już nie istnieje (404/410).
// Innych błędów (blokada botów, chwilowa awaria) nie traktuje jako końca oferty, tylko je wypisuje.
import { Resolver } from 'node:dns/promises';
import { readFile, writeFile } from 'node:fs/promises';
import http from 'node:http';
import https from 'node:https';

const FILE = new URL('../src/data/jobs.json', import.meta.url);
const data = JSON.parse(await readFile(FILE, 'utf8'));
const today = new Date().toLocaleDateString('sv-SE');

const status = new Map();
// Po jednym adresie z każdego serwisu na zmianę, żeby nie zasypać zapytaniami jednego serwera.
const byHost = Object.values(Object.groupBy(new Set(data.offers.map((o) => o.url)), (u) => new URL(u).hostname));
const queue = [];
for (let i = 0; byHost.some((urls) => i < urls.length); i++) for (const urls of byHost) if (urls[i]) queue.push(urls[i]);

// Jedno zapytanie DNS na host: setki równoległych zapytań zatykają lokalny resolver.
const resolver = new Resolver({ timeout: 2000, tries: 3 });
const addresses = new Map();
function lookup(host, options, done) {
  if (!addresses.has(host)) addresses.set(host, resolver.resolve4(host));
  addresses.get(host).then(
    ([address]) => (options.all ? done(null, [{ address, family: 4 }]) : done(null, address, 4)),
    (e) => done(e),
  );
}

/** Zwraca kod odpowiedzi po przekierowaniach albo nazwę błędu. Czyta tylko nagłówki. */
function probe(url, hops = 5) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => { resolve('timeout'); req.destroy(); }, 8000);
    const finish = (value) => { clearTimeout(timer); resolve(value); req.destroy(); };
    const client = url.startsWith('https:') ? https : http;
    const req = client.get(url, { lookup, headers: { 'user-agent': 'Mozilla/5.0', accept: 'text/html,*/*' } }, (res) => {
      const { statusCode, headers } = res;
      if (statusCode >= 300 && statusCode < 400 && headers.location && hops > 0) {
        finish(probe(new URL(headers.location, url).href, hops - 1));
      } else finish(statusCode);
    });
    req.on('error', (e) => finish(e.code ?? e.name));
  });
}
async function worker() {
  for (let url = queue.shift(); url; url = queue.shift()) status.set(url, await probe(url));
}
await Promise.all(Array.from({ length: 32 }, worker));

const kept = data.offers.filter((o) => {
  const s = status.get(o.url);
  const gone = s === 404 || s === 410 || (o.expiresAt && o.expiresAt < today);
  if (gone) console.log(`usunięto (${s}): ${o.companyId} – ${o.title} ${o.url}`);
  else if (s !== 200) console.log(`niepewne (${s}): ${o.companyId} – ${o.title} ${o.url}`);
  return !gone;
});
console.log(`${data.offers.length} ofert, zostaje ${kept.length}`);
data.offers = kept;
await writeFile(FILE, `${JSON.stringify(data, null, 2)}\n`);
process.exit(0); // nie czekaj na niedomknięte połączenia
