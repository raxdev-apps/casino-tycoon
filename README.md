# Casino Tycoon · v5.2 (beta)

Zgradi svoj igralniški imperij – od male igralnice do Las Vegas resorta.
Build your casino empire – from a small gaming room to a Las Vegas resort.

Brezplačna igra v brskalniku za telefon in računalnik, z možnostjo namestitve kot aplikacija (PWA).
**Testna (beta) verzija.**

**Igraj / Play:** `https://<uporabnik>.github.io/casino-tycoon/`

## Novo v v5.2
- **Pečena grafika** – vsaka naprava se nariše enkrat v sliko, med igro se samo kopira; premični deli (valji, zasloni, lučke, kolesa) se rišejo sproti čez. Poln Vegas na telefonu ~2× hitrejši.
- **Ostrina** – ko povečava miruje, se naprave prepečejo točno na merilo zaslona.
- **Gostje in osebje** – pečeni po obleki, videzu in fazi hoje.
- **Popravek** – okrogel koktajl bar se zdaj nariše v vseh smereh kamere (v5.0.1).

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

## Razvoj: moduli in gradnja
Koda je v mapi `src/`, razdeljena po področjih. `index.html` v korenu je **zgrajena datoteka** – ne urejaj je ročno.

```
node build.mjs           # zgradi index.html iz src/
node build.mjs --check   # preveri, da je index.html zgrajen iz trenutnih modulov
```

Potreben je samo Node 18+ (brez `npm install`). Skript preveri tudi sintakso vsakega skripta in ob napaki pove modul in vrstico.
Ob vsakem pushu GitHub Actions (`.github/workflows/build.yml`) požene `node build.mjs --check`; če pozabiš zgraditi, je gradnja rdeča.

| Mapa | Vsebina |
|---|---|
| `src/index.html` | ogrodje strani; vrstice `<!-- @js pot -->` in `<!-- @css pot -->` določajo, kaj se vstavi in v katerem vrstnem redu |
| `src/cfg/` | podatki in nastavitve: cone, naprave, lokacije, ravni (`config.js`, `items2.js`) |
| `src/i18n/` | jeziki SL / EN (`i18n.js`) |
| `src/sim/` | simulacija: mreža, stanje, gostje, osebje, vzdrževanje, vrste, arena, prizorišča, lokacije, verjetnosti |
| `src/econ/` | ekonomija: nakupi, prodaja, posojila, urni in dnevni obračun (`economy.js`) |
| `src/sprites/` | risbe naprav in oseb (`sprites.js`, `hd.js`, `extra.js`, `upgrades.js`) in peka (`bake.js`) |
| `src/render/` | izris sveta, kamera, obrat pogleda (`renderer.js`) |
| `src/ui/` | vmesnik, okna, predstran, mobilni prikaz; `css/` sloga |
| `src/audio/` | zvoki in glasba |
| `src/save/` | shranjevanje, rezervna kopija, izvoz in uvoz kode (`save.js`) |
| `src/game/` | skupni imenski prostor (`util.js`, `core.js`) in glavna zanka z vnosom (`main.js`) |

## Posodabljanje
1. Uredi module v `src/` in zaženi `node build.mjs`.
2. V `sw.js` povečaj `VERSION` (npr. `ct-v5.3`), da se igralcem posodobi.
3. Commitaj `src/` in zgrajeni `index.html` skupaj.

Shranjene igre ostanejo (shranjene so v brskalniku igralca).

## Datoteke
| Datoteka | Namen |
|---|---|
| `index.html` | celotna igra (zgrajena iz `src/`) |
| `src/` | izvorna koda po modulih |
| `build.mjs` | gradnja `index.html` |
| `manifest.webmanifest` | namestitev kot aplikacija |
| `sw.js` | delovanje brez povezave in posodobitve |
| `icons/` | ikone aplikacije |
| `.github/workflows/` | samodejno preverjanje gradnje |
| `.nojekyll` | GitHub Pages naj datotek ne obdeluje |

© RAXDEV

## Peka (v5.2) – za razvoj
- Premični del naprave označi s `S.dyn(ctx, (ctx) => { … })`; vse ostalo se speče. Pogoj (npr. `v.occ[i]`) daj **znotraj** `S.dyn`, da je število klicev vedno enako.
- Kar je odvisno od redkih stanj (delivec, zasedena kuhinja, spanje), je v ključu peke (`bake.js`).
- Aditivno mešanje (`lighter`) ne sme v pečeno plast – daj ga v `S.dyn`.
- `CT.Sprites.Bake.stats()` v konzoli pokaže število slik in pomnilnik; `CT.Sprites.Bake.on = false` izklopi peko za primerjavo.
