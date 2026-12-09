# Changelog

## v5.4.2 (beta) – 2026-12-09 – fix: ✕ while placing on phones
- **Phones:** tapping ✕ while placing a machine now really cancels and returns to the build menu. Before, the browser's delayed "click" from the same tap landed on the machine card that reappeared under the finger and started placing again. The same guard also stops ✓ Place from accidentally picking a new machine right after placing

## v5.4.1 (beta) – 2026-12-08 – bigger home resort, slots by stars, clearer build menu
- **Bigger home resort (30 zones instead of 21):**
  - new **4th floor · Sky Casino**: Sky foyer with lifts, Sky Casino hall, Penthouse apartments, High-limit salon and Millionaires' private club ($450k–$2.6M)
  - the empty wings are filled: Cigar & whisky club (1st floor), Poolside cabanas and Rooftop sky bar (roof terrace), E-sports arena (3rd floor)
- **A next stage after level 5:** Sky Casino zones open with reputation (900 / 1,100 / 1,400 / 1,700 / 2,000). Las Vegas now costs $30M and needs reputation 1,800, so the home resort is finished before the first jump
- New challenge *Sky Casino* (open the 4th floor); *Whole resort* now pays $1M and +20 reputation
- Simulator (average style, real hours at 1×): level 5 at ~1.8–1.9 h, the home resort keeps having something to buy until ~4.4 h (before: ~2.3 h), Las Vegas at ~3.8–6 h depending on luck (before: ~3.5–4.4 h)
- **Slots by stars:** filter chips ★★ Classic, ★★★ Better, ★★★★ Newer, ★★★★★ Newest (or All with a section per class). Each section shows its price range, cards are sorted by level and price, and the stars show on every slot card
- **Search in the build menu:** searches all tabs by name, brand and class, in Slovenian and English (`/` or Ctrl+F to focus, Enter picks the first result, Esc clears). Tabs show how many machines they hold
- **Clearly bordered cards and windows:** stronger borders, a coloured class strip (bronze, silver, gold, diamond), the whole card is clickable (not only *Buy*), bigger buttons; the menu header stays visible while scrolling on desktop; the desktop menu is wider (430 px) on big screens; on phones the tabs are one swipeable row and the long tab notes are hidden
- Missing English translations for the Roulettes, Services, Decor and Floors tabs

## v5.4 (beta) – 2026-12-08 – economy, finance and simulator
- **Finance as the main sector** (click on cash): tabs *Overview*, *Monthly report*, *Jackpots*, *Reserve*
  - monthly totals are summed live at each day close by group (slots, ultra, ETG, live casino, food & drinks, hotel, suites, wellness & sport, events, other locations) and cost type (jackpots separately, network, wages, hiring, maintenance, repairs, rent, interest, incidents, artist fees); "Other" reconciles so the month profit always equals the till
  - chart of the last 12 months (stacked by group, costs below zero, profit line); click a month for details: revenue, costs, profit, change vs the previous month (the current month is compared pro rata), groups, costs, top 5 and bottom 5 machines; filter by resort or all; older than 24 months are merged by year (small save)
  - *Jackpots*: all house progressive pools with seed/now/odds, total liability and cash coverage, Titan Network pool, recent big jackpots with photos
  - *Reserve*: cash reserve (none / 1 / 3 / 7 / 14 days of costs); purchases below the reserve ask for confirmation; low-cash warning (below reserve or below 2 days of costs); loans
- **Director's report** at every month end: the game pauses and opens a letter with revenue, costs, profit, change vs last month, groups, machine of the month, weakest machine and a mentor comment; can be turned off
- **Goals and achievements** (🏆 in the dock, mobile *More*): 33 goals in growth, guests, money, jackpots and levels plus challenges per resort (home resort, Las Vegas, Macau, Dubai); rewards in permanent prestige (counts toward level) and cash
- **First 10 minutes**: guided start for new games with 5 tasks and cash rewards (buy a slot, place a bar, 8 machines, 40 guests a day, a day in profit); collapsible, skippable; existing saves don't get it
- **Undo** (↶ in navigation or Ctrl+Z): purchase and upgrade within 2 game hours (full refund), sale, move/rotate and bulk actions among the last 20 actions
- **Bulk actions** in the machine window: *Upgrade all* of the same type and level, *Replace all* with another machine of the same group and size (one undoable action)
- **Manager** for the late game (from level 4, $150/h, in the Staff menu): preventive service of the most worn machines, hires missing dealers/cooks/receptionists/cashiers/technicians, books the best show for Friday and Saturday; respects the cash reserve; log of actions
- **Balancing simulator** (`tools/sim/`): an automatic player plays with the real game code headless and reports real time at 1× to each level and location, money curve and idle periods; three styles (thrifty, average, aggressive)
- **New location ladder** from the simulator: Las Vegas $15M + prestige 700, Macau $350M + prestige 9,000, Dubai $1.2B + prestige 15,000 (locations you already own stay yours; only future prices change)
- Simulator results (average style, real hours at 1×): level 5 at ~1.8–2.1 h, Las Vegas (new price) at ~3.5–4.4 h; in Vegas the bot earns ~2.5–4.5M/day, so Macau at $350M is ~9–10 h of Vegas play for a player who fills the floor (the bot is space-limited); the base resort has ~1 h with nothing sensible to buy before Vegas — more base content (or the new starting resort) is needed to reach the 8–12 h target for the first jump
- Compact amounts show billions ($1.20 B / $1,20 mrd.)
- **Fairer emergency loan**: covers up to 2× the credit limit — the simulator showed that one big early win too often meant bankruptcy within 24 h
- Fix: guests reset while riding the elevator could crash the simulation (found by the simulator)
- Test release under `/beta/` uses a separate save key, so it never overwrites the main game

## v5.3.2 (beta) – 2026-12-08 – lit screens in the build menu
- Fix: machine pictures in the build menu had completely black screens. When a menu with many machines opened, the per-frame limit for new screen images ran out and the icons were cached with empty screens. Icons are now drawn like baked images (no per-frame limit), so every machine shows its reels and screen art in the menu, the same as on the floor

## v5.3.1 (beta) – 2026-12-08 – last pick, baked platforms, new machines
- **Build menus remember the last pick:** after placing, the menu reopens on the same tab and at the same scroll position, the last picked machine is highlighted (*last picked*), a *⟲ Again* row sits at the top of the Machines and Resort menus, and the window of a placed machine has a *➕ One more* button. Works for all menus with machines and devices (also remembered after reload)
- **Upgrade platforms baked:** the L2 carpet/gold plinth and L3 glass platform are baked once per look instead of drawn every frame; L3 now has a chrome plinth and a real glass top (depth gradient, reflections) instead of the flat white slab
- **Materials everywhere:** boxes without an explicit material get one from their colour (metal, gold, wood, lacquer), so every machine, table, bar and decor piece has consistent lighting and sheen
- **13 new machines and devices:** slots Alpenmatic Lucky Clover, Liberty Bell 1899, Aurora Pearl Lagoon, Aurora Golden Lotus, Imperial Carnevale, Vertex Galaxy 49, Vertex Lotus Curve 65, Aurora Ocean Curve ×4 (in-house jackpot); VIP tables VIP roulette Monte Carlo and High Limit blackjack (VIP lounge only); decor marble pillar with silver, ice statue, coral aquarium. New reel themes with their own symbols and screen art: luck, ocean, space, carnival, lotus (fictional brand Aurora Games)
- Zone names on the floor are translated in both languages (added the missing English names: Apartments, Arena foyer, Lounge promenade, Skybar promenade)
- Measured (headless Chromium, full Vegas): draw time per frame desktop ~91 → ~52 ms, phone ~100 → ~67 ms (baked platforms); camera rotation worst frame desktop ~208 ms, phone ~163 ms

## v5.3 (beta) – 2026-12-08 – graphics top and interface
- **Floors:** code-drawn textures applied in tile space (rotate with the camera, no seams): casino carpet with medallions (gaming), black marble with gold inlay (VIP), basket-weave parquet (dining), damask carpet (hotel), slate tiles (lounge), teak deck (wellness); all purchasable floors (carpets, marble, parquet, deck, mosaic) use the same richer textures
- **Walls:** wood wainscoting with panels, dado rail, wallpaper stripes, gold crown moulding, brass wall sconces with warm glow on the wall and a light pool on the floor; soft shadow along the base of walls
- **Light and materials** (baked once per look, free during play): one consistent light source – brighter tops, sides darker towards the floor, glossy front edges; materials lacquer, brushed metal, chrome, gold, wood grain, felt (velvet), marble, leather, glass; rounded highlights on cylinders (pillars, bars); soft layered shadows under machines in a fixed screen direction
- Applied to slot cabinets (all HD brands), roulette terminals, live tables (wooden/lacquered rim + felt), bars (wood + marble counter); guests and staff get shoulder light and a face highlight
- Rooftop terrace: stars and moon at night
- **Zone names on the floor** (woven into the carpet along the zone edge), setting *Settings → Zones*
- **Map overlays** (👁 button in navigation or key **O**): crowding, satisfaction, profit per machine (green–red footprint + amount, last ~24 h), breakdowns (everything dimmed, broken machines and warnings highlighted); legend with summary (best/worst machine, unhappy guests …)
- **Calendar:** day markers 💥 jackpot, 🎤 show (chosen act for upcoming Fri/Sat), ⚽ matches, 🏁 end of month; upcoming days and next month visible; *End of month* box: days left, month income, costs, wages this month, wages per day now, month result forecast; legend
- **Jackpot photo:** at a progressive jackpot of $10,000,000 or more (Titan Millions) the camera flies to the machine and a photo opens – the machine with the jackpot sign, the guest with a big cheque, camera flashes and confetti; saved to the **Achievement album** (Settings → 🏆 Album) and downloadable as PNG. Only data is stored (save stays small), the picture is redrawn from it
- **Windows:** unified gold corner ornaments and header line on all windows, gold frame on side panels
- Performance: richer shading only while baking; Standard quality skips it; bake budget per frame lowered (20 ms desktop / 12 ms phone while frames are slow) and floor tiles built on a time budget, so camera rotation stays at the v5.2 level
- Save: per-machine yesterday net (`stats.yNet`), day jackpot count and show in day history, `stats.album`; older saves load unchanged
- Measured (headless Chromium, software rendering, full Vegas): draw time per frame desktop ~86 → ~91 ms, phone ~100 → ~100 ms (within noise); camera rotation worst frame desktop ~175–200 → ~195–212 ms, phone ~200 → ~175–238 ms; baked image memory ~20 → ~22 MB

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
