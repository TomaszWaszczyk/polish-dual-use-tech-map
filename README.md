# Mapa polskich firm defense tech i dual use

**[Otwórz mapę](https://tomaszwaszczyk.github.io/polish-dual-use-tech-map/)** · **[Open the map in English](https://tomaszwaszczyk.github.io/polish-dual-use-tech-map/?lang=en)**

Interaktywna mapa firm z siedzibą w Polsce, które pracują dla obronności albo rozwijają technologie podwójnego zastosowania. Każdy wpis ma źródła.

## Co potrafi

- filtry: defense tech / dual use, 9 sektorów (w tym IoT), województwo, własność
- wyszukiwanie po nazwie, mieście i produkcie, także bez polskich znaków
- przełącznik **Firmy / Oferty pracy**: oferty stoją na mapie w mieście pracy i prowadzą do ogłoszenia
- karta firmy: opis, produkty, siedziba, źródła
- wersja polska i angielska (`?lang=en`), wyszukiwarka rozumie oba języki
- link do aktualnego widoku (filtry i wybrana firma są w adresie URL)
- eksport wyników do CSV

## Uruchomienie

```bash
npm install
npm run dev      # serwer deweloperski
npm test         # testy filtrów i poprawności danych
npm run build    # wersja produkcyjna w dist/
```

To statyczna strona: Vite, TypeScript i MapLibre GL, bez backendu i kluczy API.

## Publikacja

Push do `master` uruchamia `.github/workflows/pages.yml`. Wcześniej trzeba raz ustawić w repozytorium **Settings → Pages → Source: GitHub Actions**.

## Dane

Wszystkie firmy są w `src/data/companies.json`. Definicja pól: `src/types.ts`.

Kryteria:

- **defense tech**: główna działalność to produkty dla wojska lub służb,
- **dual use**: technologia cywilna z udokumentowanym zastosowaniem wojskowym lub w bezpieczeństwie (kontrakt, program DIANA/EDF/MON, oferta obronna).

Dane zebrano z publicznych źródeł w grudniu 2026 przy pomocy agentów AI. Każdy wpis sprawdzał drugi, niezależny agent. `verified: false` oznacza, że nie udało się go potwierdzić. Lista nie jest kompletna i może zawierać błędy.

### Dodanie lub poprawienie firmy

1. Dopisz angielski opis i produkty pod tym samym `id` do `src/data/companies.en.json`, a wpis do `src/data/companies.json`, bez `lat`, `lng` i `precision`, z co najmniej jednym źródłem.
2. Uruchom `npm run geocode`. Skrypt uzupełni współrzędne z usługi UUG (GUGiK). Gdy nie znajdzie adresu, wstawi środek miejscowości i `precision: "city"`.
3. Uruchom `npm test`. Test sprawdza m.in. źródła i to, czy punkt leży we właściwym województwie.

### Wersje językowe

Teksty interfejsu są w `src/i18n.ts`, a angielskie opisy firm w `src/data/companies.en.json`. Tytuły ofert pracy zostają w języku ogłoszenia.

### Oferty pracy

Oferty są w `src/data/jobs.json` i nie odświeżają się same: `collectedAt` to data zebrania. Mapa ukrywa oferty po dacie `expiresAt`. Polecenie `npm run check-jobs` usuwa z pliku oferty wygasłe i takie, których strona już nie istnieje (404/410). Pominięto ogłoszenia opublikowane przed 2026 r. Z jednej firmy jest najwyżej 15 ofert. Pusta lista `places` oznacza, że ogłoszenie nie podaje miasta albo praca jest zdalna, więc oferta stoi przy siedzibie firmy.

## Źródła map

Podkład: [OpenFreeMap](https://openfreemap.org), © OpenMapTiles, dane © OpenStreetMap. Granice województw: Natural Earth. Geokodowanie: GUGiK.
