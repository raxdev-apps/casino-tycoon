# Casino Tycoon

Zgradi svoj igralniški imperij – od male igralnice do Las Vegas resorta.
Brezplačna igra v brskalniku, deluje na telefonu in računalniku ter se da namestiti kot aplikacija (PWA).

**Igraj:** `https://<uporabnik>.github.io/casino-tycoon/`

## Verzija 4.9
- Popravljeno zatikanje in sesuvanje pri obračanju kamere v velikih resortih (Las Vegas z veliko napravami).
- Rišejo se samo naprave, gosti in osebje, ki so na zaslonu.
- Slike naprav in tal se ob obratu gradijo postopoma; pomnilnik za platna je omejen in se sproti sprošča.
- Dodana namestitev kot aplikacija (manifest, ikone) in delovanje brez povezave.

## Objava na GitHub Pages
1. Ustvari repozitorij (npr. `casino-tycoon`) in naloži vse datoteke iz te mape.
2. **Settings → Pages → Build and deployment**: Source *Deploy from a branch*, branch `main`, mapa `/ (root)`.
3. Čez minuto ali dve je igra na `https://<uporabnik>.github.io/casino-tycoon/`.

## Posodabljanje
Ob novi verziji zamenjaj `index.html` in v `sw.js` povečaj `VERSION` (npr. `ct-v5.0`).
Shranjeni napredek igralcev ostane (shranjen je v brskalniku).

## Datoteke
| Datoteka | Namen |
|---|---|
| `index.html` | celotna igra |
| `manifest.webmanifest` | podatki za namestitev kot aplikacija |
| `sw.js` | delovanje brez povezave in posodobitve |
| `icons/` | ikone aplikacije |
| `.nojekyll` | GitHub Pages naj datotek ne obdeluje |

© RAXDEV
