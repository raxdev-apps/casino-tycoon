# Casino Tycoon · v5.0 (beta)

Zgradi svoj igralniški imperij – od male igralnice do Las Vegas resorta.
Build your casino empire – from a small gaming room to a Las Vegas resort.

Brezplačna igra v brskalniku za telefon in računalnik, z možnostjo namestitve kot aplikacija (PWA).
**Testna (beta) verzija.**

**Igraj / Play:** `https://<uporabnik>.github.io/casino-tycoon/`

## Novo v v5.0
- **Angleščina in slovenščina** – izbira na predstrani (SL / EN) in v Nastavitvah; prvi zagon izbere jezik po napravi.
- **Denarnica** – klik na gotovino odpre celozaslonsko okno: gotovina, dolg, kreditni limit, posojila, prihodki in stroški danes in včeraj, zadnjih 30 dni.
- **Dnevnik dogodkov na celi strani** – z delitvijo na dobitke, opozorila, izgube in obvestila (gumb ⤢ v dnevniku).
- **Logo Casino Tycoon** odpre domačo stran (igra se prej shrani).
- **Zvoki** – privzeto je vključena samo glasba v ozadju (Lounge Jazz); v Nastavitvah: vključi vse / samo glasba / izključi vse.
- **Zanesljivejše shranjevanje** – rezervna kopija ob vsakem shranjevanju; če je glavni zapis poškodovan, se naloži rezerva.
- **Stabilnost** – napaka v zanki ali risbi ene naprave ne ustavi igre; na telefonu ločljivost največ 2×; ob skritem zavihku se pomnilnik sprosti.
- **Hitrost v velikih resortih** (iz v4.9) – risanje samo vidnega, omejen pomnilnik slik, postopna gradnja ob obratu kamere.
- **Sodobnejša okna** in oznaka BETA.

## Objava na GitHub Pages
1. Ustvari repozitorij (npr. `casino-tycoon`) in naloži **vse datoteke iz te mape v koren** repozitorija.
2. **Settings → Pages**: *Deploy from a branch*, veja `main`, mapa `/ (root)`.
3. Čez minuto ali dve je igra na `https://<uporabnik>.github.io/casino-tycoon/`.

## Posodabljanje
Zamenjaj `index.html` in v `sw.js` povečaj `VERSION` (npr. `ct-v5.1`), da se igralcem posodobi.
Shranjene igre ostanejo (shranjene so v brskalniku igralca).

## Datoteke
| Datoteka | Namen |
|---|---|
| `index.html` | celotna igra |
| `manifest.webmanifest` | namestitev kot aplikacija |
| `sw.js` | delovanje brez povezave in posodobitve |
| `icons/` | ikone aplikacije |
| `.nojekyll` | GitHub Pages naj datotek ne obdeluje |

© RAXDEV
