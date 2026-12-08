# Casino Tycoon · v5.4.1 (beta)

Zgradi svoj igralniški imperij – od male igralnice do Las Vegas resorta.
Build your casino empire – from a small gaming room to a Las Vegas resort.

Brezplačna igra v brskalniku za telefon in računalnik, z možnostjo namestitve kot aplikacija (PWA).
**Testna (beta) verzija.**

**Igraj / Play:** `https://<uporabnik>.github.io/casino-tycoon/`

## Novo v v5.4.1
- **Večji matični resort** – novo **4. nadstropje · Sky Casino** (Sky foaje, Sky Casino dvorana, Penthouse apartmaji, High-limit salon, Zasebni klub milijonarjev) in zapolnjena prazna krila: Cigar & whisky klub (1.), Kabane ob bazenu in Sky bar (strešna terasa), E-šport arena (3.). Skupaj 30 con namesto 21.
- **Naslednja stopnja po ravni 5**: cone Sky Casina se odpirajo z ugledom (900 → 2.000), Las Vegas zdaj stane $30M in zahteva ugled 1.800.
- **Avtomati po zvezdicah**: ★★ Klasični, ★★★ Boljši, ★★★★ Novejši, ★★★★★ Najnovejši (ali vsi s sekcijami).
- **Iskalnik naprav** čez vse zavihke (tipka `/`, Enter izbere prvi zadetek), števec naprav na zavihkih.
- **Jasno obrobljene kartice in okna**: barvni pas razreda, cela kartica je klikljiva, večji gumbi; na telefonu zavihki v eni vrstici.

## Novo v v5.4
- **Finance kot glavni sektor** (klik na gotovino) – zavihki Pregled, Mesečno poročilo (12 mesecev po skupinah, podrobnosti meseca, 5 najboljših in najslabših naprav, izbira resorta), Jackpoti (hišni skladi in Titan) in Rezerva (rezerva blagajne, opozorila, posojila).
- **Poročilo direktorju** ob koncu vsakega meseca (igra se ustavi; izklop v Finance → Rezerva).
- **Cilji in dosežki** (🏆) – 33 ciljev in izzivov po resortih z nagradami v ugledu in gotovini.
- **Prvih 10 minut** – voden začetek s 5 nalogami za nove igre.
- **Razveljavi** (↶ ali Ctrl+Z) in **množične akcije** (nadgradi vse, zamenjaj vse).
- **Upravnik** za pozno igro (od ravni 4): servis, zaposlovanje, naročanje nastopov.
- **Nova lestvica lokacij** po simulatorju: Las Vegas $15M (ugled 700), Macau $350M (ugled 9.000), Dubaj $1,2 mrd. (ugled 15.000). Lokacije, ki jih že imaš, ostanejo.
- **Simulator za uravnoteženje** v `tools/sim/` (glej `tools/sim/README.md`).

## Testna izdaja pod /beta/
Za preizkuševalce objavi to verzijo ločeno od glavne: v repozitoriju z GitHub Pages ustvari mapo `beta/` in vanjo skopiraj
`index.html`, `sw.js`, `manifest.webmanifest` in `icons/`. Povezava za preizkuševalce je `https://<uporabnik>.github.io/<repo>/beta/`.
Beta ima svojo shranjeno igro (ključ `casinoTycoon.save.v1.beta`), zato glavne igre ne prepiše.

## Novo v v5.3.2
- Avtomati v meniju za nakup imajo prižgane zaslone (prej črni).

## Novo v v5.3.1
- **Meni si zapomni zadnjo izbiro** – po postavitvi se meni odpre na istem mestu, zadnja naprava je označena, gumba »⟲ Še enkrat« in »➕ Še ena taka«.
- **13 novih naprav** – 8 avtomatov s petimi novimi temami (detelja, ocean, vesolje, karneval, lotos), 2 VIP mizi, 3 kosi dekorja.
- **Steklene ploščadi nadgradenj** so pečene in imajo pravi videz stekla in kroma; poln Vegas se riše opazno hitreje.
- **Materiali na vseh napravah** in imena con na tleh v obeh jezikih.

## Novo v v5.3
- **Grafika top** – tla s teksturami (kazino tepih, marmor z zlatom, parket, damast, terasa), stene z lesenim opažem in stenskimi svetilkami, dosledna svetloba in materiali (lak, kovina, krom, les, žamet, marmor) na napravah, mehke sence.
- **Imena con na tleh** – vtkana v tepih (Nastavitve → Cone).
- **Prikazi na zemljevidu** (👁 ali tipka O) – gneča, zadovoljstvo, dobiček na napravo, okvare.
- **Lepši koledar** – oznake jackpotov, nastopov, tekem in konca meseca, okvir »Konec meseca« s plačami in napovedjo.
- **Fotografija ob jackpotu 10M+** – kamera se približa, gost z velikim čekom, album dosežkov s shranjevanjem slike.
- **Enotni okvirji oken** z zlatimi vogali.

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
| `src/cfg/` | podatki in nastavitve: cone, naprave, lokacije, ravni (`config.js`, `items2.js`, `items3.js`) |
| `src/i18n/` | jeziki SL / EN (`i18n.js`) |
| `src/sim/` | simulacija: mreža, stanje, gostje, osebje, vzdrževanje, vrste, arena, prizorišča, lokacije, verjetnosti |
| `src/econ/` | ekonomija: nakupi, prodaja, posojila, urni in dnevni obračun (`economy.js`), mesečni seštevki (`finance.js`) |
| `src/sprites/` | risbe naprav in oseb (`sprites.js`, `hd.js`, `extra.js`, `upgrades.js`) in peka (`bake.js`) |
| `src/render/` | izris sveta, kamera, obrat pogleda (`renderer.js`), teksture tal (`textures.js`), prikazi na zemljevidu (`overlay.js`) |
| `src/ui/` | vmesnik, okna, predstran, mobilni prikaz, v5.3 prikazi/album (`v53.js`), zadnja izbira v menijih (`v531.js`); `css/` slogi |
| `src/audio/` | zvoki in glasba |
| `src/save/` | shranjevanje, rezervna kopija, izvoz in uvoz kode (`save.js`) |
| `src/game/` | skupni imenski prostor (`util.js`, `core.js`) in glavna zanka z vnosom (`main.js`) |

## Posodabljanje
1. Uredi module v `src/` in zaženi `node build.mjs`.
2. V `sw.js` povečaj `VERSION` (npr. `ct-v5.4`), da se igralcem posodobi.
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
