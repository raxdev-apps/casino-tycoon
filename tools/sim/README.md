# Simulator za uravnoteženje (v5.4)

Samodejni igralec igra **s pravo kodo igre** v brskalniku brez izrisa in meri, koliko
**pravega časa pri hitrosti 1×** potrebuje do vsake ravni in lokacije
(1 igralna ura = 15 s pravega časa, 1 igralni dan = 6 min).

```
pip install playwright && playwright install chromium
node build.mjs
python3 tools/sim/run_sim.py index.html povprecen 200 900
```

Argumenti: `slog` (`varcen`, `povprecen`, `agresiven`), največ igralnih dni, omejitev pravega časa v sekundah.

Poročilo (JSON): `marks` (pravi čas v urah do ravni 2–5 in do vsake lokacije, `_cash` = ko je bilo dovolj denarja),
`log` (nakupi, cone, nadgradnje, zaposlitve, najdaljše obdobje brez nakupa v igralnih urah), `curve` (gotovina,
ugled, naprave, gostje in dnevni rezultat vsakih 5 dni) in `gameOver`/`lastLog` ob bankrotu.

Samodejni igralec: vsako igralno uro zaposli manjkajoče osebje, kupi storitve po razmerju (WC, bar, blagajna, dekor),
najdražjo dosegljivo igralno napravo v deležu gotovine (po slogu), cono, ko je prostora premalo ali je zasedenost visoka;
ko ni prostora, nadgrajuje, zamenja poceni naprave z dražjimi in polaga boljša tla. Drži rezervo (dnevni stroški po slogu
in 60 % največjega možnega dobitka) in odplačuje dolg. Ko lahko, kupi naslednjo lokacijo in nadaljuje tam.

Igralec je namenoma preprost (ne gradi hotela, arene, odra) — pravi igralci so običajno hitrejši.
