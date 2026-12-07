# Changelog

## v5.2 (beta) – 2026-12-07 – baked machines and people
- **Fix (v5.0.1 port):** round cocktail bar was not drawn in one camera direction (negative ellipse radius in `rxOf`); camera-independent radius now
- **Baking:** every machine look (type × level × camera direction × rotation × state × zoom step) is drawn once into an image and then only copied to the screen; one image serves all machines of the same type
- `S.drawMode` = all / static / dynamic; moving parts (reels, screens, lights, LED chases, wheels, dice, cards, chips at occupied seats, steam, fish, plants swaying …) are marked with `S.dyn` and drawn live on top
- Static content between moving parts is baked into separate layers and interleaved in the original order (e.g. dealer chips over the wheel of fortune, plates next to guests)
- Dealer state, busy kitchen and sleeping guest are part of the bake key (drawn behind/inside the machine); additive glows (roulette underglow) stay live
- Zoom steps 0.5 / 1 / 2 × screen resolution (max 2.5 ×); when the zoom rests for 0.4 s, visible machines are re-baked at the exact screen scale and copied pixel-to-pixel (sharper, cheaper)
- Small zoom (overview): fine animations pause, the whole machine is one image
- Broken machines: baked grayscale version instead of the slow `ctx.filter`
- Guests and staff baked per outfit × skin × hair/look × pose × 4 walking phases (figures have no facing direction)
- Baking is lazy, max 4 new looks and ~6 ms per frame (up to 12 / 30 ms while frames are already slow); unbaked machines are drawn the old way meanwhile
- Shared memory limit for baked images and screen cache (phone 48 MB, desktop 128 MB, low quality 40 MB), least-recently-used images evicted first; baked images are immutable ImageBitmaps
- Measured (headless Chromium, no GPU, full Vegas 588 machines): phone frame ~173 → ~72 ms, desktop ~299 → ~216 ms, camera rotation worst frame 183–250 → 167–217 ms, canvas + baked image memory 91 → 88 MB, save ~180 KB unchanged

## v5.1 (in progress) – part 1: modules – 2026-12-07
- Source split into `src/` modules (cfg, i18n, sim, econ, sprites, render, ui, audio, save, game) plus `src/index.html` page shell
- `build.mjs`: dependency-free Node build that assembles the single `index.html`, checks syntax per script and reports module + line on error; `--check` mode
- GitHub Actions workflow verifies that the committed `index.html` is built from the current sources
- No gameplay changes: the built game is line-for-line identical to v5.0 (only source-path comments differ); in-game version label stayed v5.0

## v5.0 (beta) – 2026-12-07
- English + Slovenian (landing page and Settings), number and date formats per language
- Wallet window (cash, debt, credit limit, loans, income/costs today and yesterday, last 30 days)
- Full-screen event log with filters
- Casino Tycoon logo opens the home page
- Default sound: background music only (Lounge Jazz); all-on / music-only / all-off buttons
- Save backup slot and automatic recovery; larger event log history
- Stability guards (main loop, per-machine drawing), mobile resolution cap, memory release when hidden
- Modernised windows, BETA badge

## v4.9 – 2026-12-07
- Fix: lag and crashes when rotating the camera in big resorts (view culling, image cache limits, gradual floor rebuild)
