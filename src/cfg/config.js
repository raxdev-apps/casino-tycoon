/* =========================================================================
 * CASINO TYCOON — podatkovni model: cone, naprave, profili gostov, osebje
 * Vse številke na enem mestu, da je ekonomijo enostavno uravnotežiti.
 * Čas: 1 realna sekunda pri hitrosti 1x = 4 igralne minute (dan ≈ 6 min).
 * Stroški (upkeep, najem, plače) so izraženi na igralno uro.
 * ========================================================================= */
(function (CT) {
  'use strict';

  const CFG = {
    TILE_W: 64,
    TILE_H: 32,
    MAP_W: 27,
    MAP_H: 10,
    GAME_MIN_PER_SEC: 4,
    START_CASH: 30000,
    START_HOUR: 17,
    START_REPUTATION: 55,
    ENTRANCE: { x: 7, y: 9 },
    ELEVATOR: { x: 16, y: 9 }, // isto polje v vseh nadstropjih
    LOAN_RATE_H: 0.004, // 0,4 % na igralno uro (posojilo v sili je drago)
    LOAN_STEP: 5000,
    BANKRUPT_HOURS: 24,
    BIGWIN_LOG_MIN: 1000,
    BANNER_MIN: 10000,
    MAX_UPGRADE: 3,
    // v5.4: testna izdaja pod /beta/ ima ločeno shranjeno igro (ne prepiše glavne)
    SAVE_KEY: 'casinoTycoon.save.v1' + (typeof location !== 'undefined' && /\/beta\//.test(location.pathname) ? '.beta' : ''),
    START_DATE: [2027, 0, 1], // otvoritev: petek, 1. januar 2027
    HISTORY_DAYS: 400,
    SOUND_LEVELS: [
      { name: 'Izklop', icon: '🔇', vol: 0 },
      { name: 'Tiho', icon: '🔈', vol: 0.3 },
      { name: 'Srednje', icon: '🔉', vol: 0.6 },
      { name: 'Glasno', icon: '🔊', vol: 1 },
    ],
  };

  // Obisk po dnevih v tednu (0 = nedelja … 6 = sobota): petek in sobota sta najmočnejša
  CFG.WEEKDAY_TRAFFIC = [1.1, 0.82, 0.85, 0.9, 0.95, 1.2, 1.3];

  // Promet po urah dneva (večer in noč sta vrhunec)
  CFG.TRAFFIC = [1.0, 0.95, 0.85, 0.7, 0.5, 0.35, 0.25, 0.25, 0.3, 0.4, 0.5, 0.6,
    0.65, 0.7, 0.75, 0.8, 0.9, 1.0, 1.1, 1.2, 1.3, 1.35, 1.3, 1.15];

  // Nadstropja resorta
  CFG.FLOORS = [
    { id: 0, name: 'Pritličje', short: 'P', theme: 'casino' },
    { id: 1, name: '1. nadstropje · hotel in privé', short: '1', theme: 'hotel' },
    { id: 2, name: 'Strešna terasa · bazen in wellness', short: '2', theme: 'roof' },
    { id: 3, name: '3. nadstropje · Športna arena', short: '3', theme: 'arena' },
    { id: 4, name: '4. nadstropje · Sky Casino', short: '4', theme: 'sky' },
  ];

  // Parcele/cone tlorisa. kind določa, kaj je dovoljeno postaviti.
  // requires = cona, ki mora biti zakupljena (za vertikalno povezavo prek dvigala).
  CFG.ZONES = [
    { id: 'main', name: 'Glavna dvorana', x: 5, y: 5, w: 6, h: 5, cost: 0, rent: 20, level: 1, kind: 'gaming' },
    { id: 'east', name: 'Vzhodno krilo', x: 11, y: 5, w: 5, h: 5, cost: 14000, rent: 16, level: 1, kind: 'gaming' },
    { id: 'west', name: 'Zahodno krilo', x: 0, y: 5, w: 5, h: 5, cost: 18000, rent: 16, level: 1, kind: 'gaming' },
    { id: 'north', name: 'Severno krilo', x: 5, y: 0, w: 6, h: 5, cost: 32000, rent: 24, level: 2, kind: 'gaming' },
    { id: 'dining', name: 'Restavracijski atrij', x: 0, y: 0, w: 5, h: 5, cost: 45000, rent: 26, level: 2, kind: 'dining' },
    { id: 'vip', name: 'VIP salon', x: 11, y: 0, w: 5, h: 5, cost: 85000, rent: 45, level: 3, kind: 'vip' },
    { id: 'hotel', name: 'Hotelska avla z dvigali', x: 16, y: 0, w: 5, h: 10, cost: 150000, rent: 70, level: 3, kind: 'hotel' },
    { id: 'grand', name: 'Velika dvorana', x: 21, y: 0, w: 6, h: 10, cost: 220000, rent: 90, level: 4, kind: 'gaming' },
    // 1. nadstropje
    { id: 'f1lobby', floor: 1, name: 'Hodnik z dvigali', x: 16, y: 5, w: 5, h: 5, cost: 60000, rent: 25, level: 3, kind: 'lounge', requires: 'hotel' },
    { id: 'f1rooms', floor: 1, name: 'Hotelske sobe', x: 16, y: 0, w: 5, h: 5, cost: 90000, rent: 40, level: 3, kind: 'hotel' },
    { id: 'f1lounge', floor: 1, name: 'Lounge in bar', x: 10, y: 0, w: 6, h: 10, cost: 85000, rent: 38, level: 3, kind: 'lounge' },
    { id: 'f1prive', floor: 1, name: 'Privé salon', x: 4, y: 0, w: 6, h: 10, cost: 160000, rent: 70, level: 4, kind: 'vip' },
    { id: 'f1suites', floor: 1, name: 'Apartmaji', x: 21, y: 0, w: 6, h: 10, cost: 190000, rent: 80, level: 4, kind: 'hotel' },
    // 2. nadstropje: strešna terasa
    { id: 'f2lobby', floor: 2, name: 'Terasa pri dvigalih', x: 16, y: 5, w: 5, h: 5, cost: 70000, rent: 25, level: 4, kind: 'wellness', requires: 'f1lobby' },
    { id: 'f2pool', floor: 2, name: 'Bazenska terasa', x: 9, y: 0, w: 7, h: 10, cost: 180000, rent: 75, level: 4, kind: 'wellness' },
    { id: 'f2sun', floor: 2, name: 'Sončna terasa', x: 16, y: 0, w: 5, h: 5, cost: 90000, rent: 35, level: 4, kind: 'wellness' },
    { id: 'f2spa', floor: 2, name: 'Wellness in spa', x: 21, y: 0, w: 6, h: 10, cost: 210000, rent: 85, level: 5, kind: 'wellness' },
    // 3. nadstropje: športna arena (nekdanja kinodvorana z velikim platnom)
    { id: 'f3lobby', floor: 3, name: 'Foaje arene', x: 16, y: 5, w: 5, h: 5, cost: 80000, rent: 28, level: 4, kind: 'arena', requires: 'f1lobby' },
    { id: 'f3arena', floor: 3, name: 'Arena z velikim platnom', x: 4, y: 0, w: 12, h: 10, cost: 260000, rent: 95, level: 4, kind: 'arena' },
    { id: 'f3bar', floor: 3, name: 'Športni bar', x: 16, y: 0, w: 5, h: 5, cost: 90000, rent: 34, level: 4, kind: 'arena' },
    { id: 'f3box', floor: 3, name: 'Skybox lože', x: 21, y: 0, w: 6, h: 10, cost: 190000, rent: 72, level: 5, kind: 'arena' },
    // v5.4.1: dopolnitev praznih kril (1.–3. nadstropje) in 4. nadstropje Sky Casino
    { id: 'f1cigar', floor: 1, name: 'Cigar & whisky klub', x: 0, y: 0, w: 4, h: 10, cost: 240000, rent: 85, level: 5, kind: 'vip' },
    { id: 'f2cabana', floor: 2, name: 'Kabane ob bazenu', x: 4, y: 0, w: 5, h: 10, cost: 260000, rent: 90, level: 5, kind: 'wellness' },
    { id: 'f2skybar', floor: 2, name: 'Sky bar na strehi', x: 0, y: 0, w: 4, h: 10, cost: 320000, rent: 110, level: 5, kind: 'lounge' },
    { id: 'f3esport', floor: 3, name: 'E-šport arena', x: 0, y: 0, w: 4, h: 10, cost: 380000, rent: 120, level: 5, kind: 'arena' },
    { id: 'f4lobby', floor: 4, name: 'Sky foaje z dvigali', x: 16, y: 5, w: 5, h: 5, cost: 450000, rent: 140, level: 5, minPrestige: 900, kind: 'gaming', requires: 'f1lobby' },
    { id: 'f4hall', floor: 4, name: 'Sky Casino dvorana', x: 10, y: 0, w: 6, h: 10, cost: 900000, rent: 260, level: 5, minPrestige: 1100, kind: 'gaming' },
    { id: 'f4pent', floor: 4, name: 'Penthouse apartmaji', x: 16, y: 0, w: 5, h: 5, cost: 1200000, rent: 320, level: 5, minPrestige: 1400, kind: 'hotel' },
    { id: 'f4high', floor: 4, name: 'High-limit salon', x: 21, y: 0, w: 6, h: 10, cost: 1800000, rent: 480, level: 5, minPrestige: 1700, kind: 'vip' },
    { id: 'f4club', floor: 4, name: 'Zasebni klub milijonarjev', x: 0, y: 0, w: 10, h: 10, cost: 2600000, rent: 650, level: 5, minPrestige: 2000, kind: 'vip' },
  ];


  /* ------------------------- Lokacije (v3.7) -------------------------
   * Matični resort (5 nadstropij) + velike enonadstropne lokacije v svetu.
   * Vsaka lokacija ima svoj tloris, cone, vhod; aktivna se vpiše v CFG.ZONES/FLOORS. */
  CFG.SITE_BASE = {
    id: 'base', name: 'Matični resort', short: 'Resort', icon: '🏔️', flag: '🇸🇮',
    map: { w: 27, h: 10 }, entrance: { x: 7, y: 9 }, elevator: { x: 16, y: 9 },
    floors: CFG.FLOORS.slice(), zones: CFG.ZONES.slice(),
  };

  // Veliko nadstropje: 56 × 48 polj = 2688 polj (10× večji tloris od enega nadstropja resorta)
  function bigZones() {
    const z = (id, name, x, y, w, h, cost, rent, kind) => ({ id, name, x, y, w, h, cost, rent, level: 1, kind });
    return [
      z('b_main', 'Glavna dvorana', 16, 36, 24, 12, 0, 60, 'gaming'),
      z('b_west', 'Zahodno krilo', 0, 36, 16, 12, 400000, 45, 'gaming'),
      z('b_east', 'Vzhodno krilo', 40, 36, 16, 12, 400000, 45, 'gaming'),
      z('b_dine', 'Gostinski trg', 0, 24, 16, 12, 600000, 60, 'dining'),
      z('b_grand', 'Velika dvorana', 16, 24, 24, 12, 900000, 90, 'gaming'),
      z('b_lounge', 'Lounge promenada', 40, 24, 16, 12, 600000, 55, 'lounge'),
      z('b_vip1', 'VIP salon', 0, 12, 16, 12, 1200000, 110, 'vip'),
      z('b_palace', 'Palača High Rollerjev', 16, 12, 24, 12, 1800000, 160, 'vip'),
      z('b_hotel', 'Hotelski stolp', 40, 12, 16, 12, 1400000, 120, 'hotel'),
      z('b_spa', 'Wellness in spa', 0, 0, 16, 12, 1100000, 100, 'wellness'),
      z('b_arena', 'Športna arena', 16, 0, 24, 12, 1600000, 140, 'arena'),
      z('b_sky', 'Skybar promenada', 40, 0, 16, 12, 1000000, 90, 'lounge'),
    ];
  }
  const bigSite = (o) => Object.assign({
    map: { w: 56, h: 48 }, entrance: { x: 27, y: 47 }, elevator: { x: -9, y: -9 }, big: true,
    floors: [{ id: 0, name: o.short + ' · velika etaža', short: 'P', theme: 'casino' }],
    zones: bigZones(),
  }, o);
  CFG.SITE_DEFS = {
    vegas: bigSite({
      id: 'vegas', name: 'Las Vegas · The Strip', short: 'Las Vegas', icon: '🎰', flag: '🇺🇸', price: 30000000, minPrestige: 1800,
      traffic: 1.0, vip: 1.0, whale: 1.0, bank: 1.0,
      blurb: 'Neonski bulevar, nepregledne množice turistov. Najcenejša selitev — primerna za prvo širitev.',
    }),
    macau: bigSite({
      id: 'macau', name: 'Macau · Cotai', short: 'Macau', icon: '🐉', flag: '🇲🇴', price: 350000000, minPrestige: 9000,
      traffic: 1.1, vip: 1.6, whale: 1.8, bank: 1.25,
      blurb: 'Svetovna prestolnica bakarata. Več High Rollerjev in kitov, višji žepi gostov.',
    }),
    dubai: bigSite({
      id: 'dubai', name: 'Dubaj · Palm Jumeirah', short: 'Dubaj', icon: '🏝️', flag: '🇦🇪', price: 1200000000, minPrestige: 15000,
      traffic: 0.95, vip: 1.8, whale: 3.0, bank: 1.6,
      blurb: 'Najbogatejši gostje na svetu. Manj obiskovalcev, a ogromne stave in veliko kitov.',
    }),
  };
  CFG.SITE_MIN_LEVEL = 5;
  CFG.SITE_PASSIVE = 0.6; // delež donosa, ki ga neaktivna lokacija še prinaša
  CFG.SITE_MANAGER_WAGE = 900; // upravnik lokacije na uro

  CFG.ZONE_KIND_NAMES = { gaming: 'Igralna cona', vip: 'VIP igralna cona', dining: 'Gostinska cona', hotel: 'Hotelska cona', lounge: 'Lounge cona', wellness: 'Wellness cona', arena: 'Športna arena' };

  // Raven kazinoja glede na prestiž
  CFG.LEVELS = [
    { lvl: 1, name: 'Lokalna igralnica', prestige: 0 },
    { lvl: 2, name: 'Mestni kazino', prestige: 40 },
    { lvl: 3, name: 'Regionalni resort', prestige: 120 },
    { lvl: 4, name: 'Las Vegas razred', prestige: 270 },
    { lvl: 5, name: 'Legenda Monte Carla', prestige: 520 },
  ];

  // Izplačilne tabele avtomatov: m = bruto večkratnik stave, p = verjetnost.
  // Postavka "filler" dobi verjetnost, ki natančno doseže ciljni RTP.
  CFG.PAYTABLES = {
    low: [
      { m: 2, filler: true, label: 'Mali dobitek' },
      { m: 5, p: 0.04, label: 'Dobitek' },
      { m: 20, p: 0.006, label: 'Big Win', big: true },
      { m: 100, p: 0.0006, label: 'Mega Win', big: true },
      { m: 500, p: 0.00004, label: 'Super Mega Win', big: true },
    ],
    mid: [
      { m: 1.5, filler: true, label: 'Mali dobitek' },
      { m: 4, p: 0.05, label: 'Dobitek' },
      { m: 15, p: 0.012, label: 'Big Win', big: true },
      { m: 60, p: 0.002, label: 'Mega Win', big: true },
      { m: 300, p: 0.0003, label: 'Super Mega Win', big: true },
      { m: 1500, p: 0.00002, label: 'Epski dobitek', big: true },
    ],
    high: [
      { m: 2, filler: true, label: 'Mali dobitek' },
      { m: 8, p: 0.02, label: 'Dobitek' },
      { m: 40, p: 0.005, label: 'Big Win', big: true },
      { m: 200, p: 0.0008, label: 'Mega Win', big: true },
      { m: 1000, p: 0.00008, label: 'Super Mega Win', big: true },
      { m: 5000, p: 0.000006, label: 'Epski dobitek', big: true },
    ],
  };

  const GAMING_ZONES = ['gaming', 'vip', 'arena'];
  const SERVICE_ZONES = ['gaming', 'vip', 'dining', 'lounge', 'hotel', 'wellness'];
  const PUBLIC_ZONES = ['gaming', 'vip', 'dining', 'lounge', 'wellness', 'arena'];

  /* Katalog naprav. cat je kategorija preference gostov, group je zavihek menija.
     seats = igralna mesta, layout = razporeditev sedežev (front / frontBack / frontSides).
     roundSec = trajanje ene igre v igralnih sekundah. */
  CFG.ITEMS = {
    // ---------- Avtomati (5 proizvajalcev, od osnovnega do vrhunskega) ----------
    // tier 1 Starline · tier 2 Aurelia · tier 3 Danubia · tier 4 Silverline · tier 5 Titan Millions (mreža)
    // breakMul = pogostost okvar glede na povprečje (manj = zanesljivejši).
    retro: {
      name: 'Starline Fruit Burst', brand: 'Starline Gaming', tier: 1, breakMul: 1.5,
      group: 'slots', cat: 'slot1', tierName: 'Starline · osnovni', size: [1, 1], cost: 1800, upkeep: 1.5,
      seats: 1, layout: 'front', level: 1, game: 'slot', paytable: 'low', rtp: 0.92, minBet: 0.5, maxBet: 5, roundSec: 6, maxWin: 2500,
      appeal: 1.0, prestige: 1, style: 'cabStar', color: '#c0392b', accent: '#ffd166', zones: GAMING_ZONES, theme: 'fruit',
      desc: 'Preprost plastičen kabinet z enim zaslonom in sadnimi simboli. Poceni in povsod enak — a pogosteje odpove.',
    },
    lucky7: {
      name: 'Starline Hot Sevens', brand: 'Starline Gaming', tier: 1, breakMul: 1.45,
      group: 'slots', cat: 'slot1', tierName: 'Starline · osnovni', size: [1, 1], cost: 2600, upkeep: 2,
      seats: 1, layout: 'front', level: 1, game: 'slot', paytable: 'low', rtp: 0.93, minBet: 1, maxBet: 10, roundSec: 6, maxWin: 5000,
      appeal: 1.15, prestige: 1.5, style: 'cabStar', color: '#1f5fbf', accent: '#ff5a5a', zones: GAMING_ZONES, theme: 'sevens',
      desc: 'Vroče sedmice in zvezde na modrem ohišju z lučmi jackpot kart na vrhu. Nekoliko višje stave.',
    },
    neon: {
      name: 'Aurelia Neon Riches', brand: 'Aurelia Gaming', tier: 2, breakMul: 1.2,
      group: 'slots', cat: 'slot2', tierName: 'Aurelia · srednji', size: [1, 1], cost: 6000, upkeep: 3.5,
      seats: 1, layout: 'front', level: 1, game: 'slot', paytable: 'mid', rtp: 0.94, minBet: 1, maxBet: 25, roundSec: 6, maxWin: 37500,
      appeal: 1.5, prestige: 3, style: 'cabAurelia', color: '#5b2a9e', accent: '#00f5d4', zones: GAMING_ZONES, theme: 'neon',
      desc: 'Dva zaslona, ukrivljen ločni vrh in svetleči stranski trakovi. Ljubitelji avtomatov ga obožujejo.',
    },
    prairie: {
      name: 'Aurelia Wild Prairie', brand: 'Aurelia Gaming', tier: 2, breakMul: 1.15,
      group: 'slots', cat: 'slot2', tierName: 'Aurelia · srednji', size: [1, 1], cost: 8500, upkeep: 4,
      seats: 1, layout: 'front', level: 1, game: 'slot', paytable: 'mid', rtp: 0.945, minBet: 1, maxBet: 30, roundSec: 6, maxWin: 45000,
      appeal: 1.65, prestige: 3.5, style: 'cabAurelia', color: '#8a4b14', accent: '#ffb300', zones: GAMING_ZONES, theme: 'sunset',
      desc: 'Divja prerija ob sončnem zahodu, 5 valjev in free spini. Malo boljši RTP od sosedov.',
    },
    golden: {
      name: 'Danubia Golden Dragon', brand: 'Danubia Interactive', tier: 3, breakMul: 0.95,
      group: 'slots', cat: 'slot3', tierName: 'Danubia · premium', size: [2, 1], cost: 16000, upkeep: 7,
      seats: 2, layout: 'front', level: 2, game: 'slot', paytable: 'high', rtp: 0.95, minBet: 5, maxBet: 150, roundSec: 7, maxWin: 100000,
      appeal: 2.2, prestige: 8, style: 'cabDanubia', color: '#14161c', accent: '#ff3b3b', zones: GAMING_ZONES, theme: 'dragon',
      desc: 'Elegantna črna kabineta z dvema 27" zaslonoma in kromiranimi LED stranicami. Zanesljiv nemški inženiring.',
    },
    pharaoh: {
      name: "Danubia Pharaoh's Gold", brand: 'Danubia Interactive', tier: 3, breakMul: 0.9,
      group: 'slots', cat: 'slot3', tierName: 'Danubia · premium', size: [2, 1], cost: 26000, upkeep: 9,
      seats: 2, layout: 'front', level: 2, game: 'slot', paytable: 'high', rtp: 0.955, minBet: 10, maxBet: 300, roundSec: 7, maxWin: 150000,
      appeal: 2.6, prestige: 11, style: 'cabDanubia', color: '#10202a', accent: '#f9d71c', zones: GAMING_ZONES, theme: 'egypt',
      desc: 'Zlato Egipta na dveh velikih zaslonih z razširitvenimi simboli. Privabi High Rollerje.',
    },
    crown: {
      name: 'Silverline Crown Diamonds', brand: 'Silverline Games', tier: 4, breakMul: 0.75,
      group: 'slots', cat: 'slot3', tierName: 'Silverline · vrhunski', size: [2, 1], cost: 38000, upkeep: 11,
      seats: 2, layout: 'front', level: 3, game: 'slot', paytable: 'high', rtp: 0.96, minBet: 10, maxBet: 500, roundSec: 7, maxWin: 200000,
      appeal: 3.1, prestige: 15, style: 'cabSilver', color: '#1b2233', accent: '#7fd8ff', zones: GAMING_ZONES, theme: 'diamond',
      desc: 'Ukrivljen 49" portretni zaslon, LED halo in brušen aluminij. Najboljši avtomati na svetu — redko odpovejo.',
    },
    megafortune: {
      name: 'Silverline Diamond Vault', brand: 'Silverline Games', tier: 4, breakMul: 0.75,
      group: 'slots', cat: 'ultra', tierName: 'Silverline · progresivni', size: [3, 1], cost: 48000, upkeep: 16,
      seats: 3, layout: 'front', level: 3, game: 'slot', paytable: 'high', rtp: 0.955, minBet: 2, maxBet: 100, roundSec: 7, maxWin: 100000,
      jackpot: { seed: 25000, contrib: 0.015, odds: 1 / 60000 },
      appeal: 3.2, prestige: 16, style: 'cabSilverBank', color: '#2a1838', accent: '#fdcb6e', zones: GAMING_ZONES, theme: 'vault',
      desc: 'Banka treh ukrivljenih Silverline kabinetov s skupnim hišnim progresivnim jackpotom.',
    },
    titan: {
      name: 'Titan Millions', brand: 'Titan Network', tier: 5, breakMul: 0.6,
      group: 'slots', cat: 'ultra', tierName: 'Mrežni jackpot 10 mio+', size: [3, 1], cost: 95000, upkeep: 28,
      seats: 3, layout: 'front', level: 4, game: 'slot', paytable: 'high', rtp: 0.9, minBet: 3, maxBet: 300, roundSec: 7, maxWin: 250000,
      jackpot: { network: true, seed: 10000000, contrib: 0.05, odds: 1 / 25000000 },
      appeal: 4.6, prestige: 28, style: 'cabTitan', color: '#0b2d6b', accent: '#ffd34d', zones: GAMING_ZONES, theme: 'titan',
      desc: 'Mrežni progresivni avtomat, povezan s kazinoji po vsej Evropi. Jackpot od $10.000.000 navzgor izplača mreža; hiša plača 5 % provizije od vložkov. Zadetek v tvoji hiši je svetovna novica.',
    },

    // ---------- Elektronske igre (ETG, brez delivca) ----------
    etgBlackjack: {
      name: 'Virtual Blackjack Pod', group: 'etg', cat: 'etg', tierName: 'ETG terminal', size: [2, 1], cost: 12000, upkeep: 5,
      seats: 2, layout: 'front', level: 1, game: 'blackjack', minBet: 1, maxBet: 100, roundSec: 40,
      appeal: 1.6, prestige: 4, style: 'etgPod', color: '#22303f', accent: '#4cd137', zones: GAMING_ZONES,
      desc: 'Elektronski blackjack brez delivca. Nizka hišna prednost, stabilen prihodek.',
    },
    etgSicbo: {
      name: 'Sic Bo Dice Arena', group: 'etg', cat: 'etg', tierName: 'Elektronske kocke', size: [3, 2], cost: 30000, upkeep: 11,
      seats: 6, layout: 'frontBack', level: 2, game: 'sicbo', minBet: 1, maxBet: 250, roundSec: 45,
      appeal: 2.4, prestige: 8, style: 'etgDice', color: '#7b1f1f', accent: '#ffd166', zones: GAMING_ZONES,
      desc: 'Tri kocke pod stekleno kupolo, 6 terminalov. Vse gre na kocke!',
    },

    // ---------- Avtomatske rulete (5 razredov) ----------
    rlGold: {
      name: 'GoldSpin Classic', brand: 'GoldSpin', tier: 1, breakMul: 1.9,
      group: 'roulette', cat: 'etg', tierName: 'Ruleta · osnovna', size: [2, 2], cost: 16000, upkeep: 6,
      seats: 4, layout: 'frontBack', level: 1, game: 'roulette', minBet: 0.5, maxBet: 50, roundSec: 55,
      appeal: 1.7, prestige: 5, style: 'rlGold', color: '#3a3f48', accent: '#ff4d4d', zones: GAMING_ZONES,
      desc: 'Najcenejša avtomatska ruleta: plastika, majhno kolo, 4 terminali. Pogosto se kaj zatakne.',
    },
    etgRoulette: {
      name: 'Zoomline Aurora', brand: 'Zoomline', tier: 2, breakMul: 1.4,
      group: 'roulette', cat: 'etg', tierName: 'Ruleta · srednja', size: [3, 2], cost: 34000, upkeep: 12,
      seats: 6, layout: 'frontBack', level: 2, game: 'roulette', minBet: 1, maxBet: 200, roundSec: 50,
      appeal: 2.6, prestige: 9, style: 'rlZoom', color: '#0e4f55', accent: '#00e5ff', zones: GAMING_ZONES,
      desc: 'Avtomatska evropska ruleta s 6 terminali pod stekleno kupolo. Malo boljša izdelava.',
    },
    rlSpin: {
      name: 'SpinMaster Pro', brand: 'SpinMaster', tier: 3, breakMul: 1.0,
      group: 'roulette', cat: 'etg', tierName: 'Ruleta · boljša', size: [3, 2], cost: 52000, upkeep: 14,
      seats: 6, layout: 'frontBack', level: 2, game: 'roulette', minBet: 1, maxBet: 400, roundSec: 48,
      appeal: 3.2, prestige: 12, style: 'rlSpin', color: '#121620', accent: '#3d8bff', zones: GAMING_ZONES,
      desc: 'Črna lakirana ruleta z modrim LED obročem in zaslonom statistike (vroče/hladne številke).',
    },
    rlLux: {
      name: 'Intalux Grand Star', brand: 'Intalux', tier: 4, breakMul: 0.65,
      group: 'roulette', cat: 'etg', tierName: 'Ruleta · luksuzna', size: [4, 2], cost: 88000, upkeep: 20,
      seats: 8, layout: 'frontBack', level: 3, game: 'roulette', minBet: 2, maxBet: 1000, roundSec: 45,
      appeal: 4.0, prestige: 20, style: 'rlLux', color: '#eef0f4', accent: '#d4af37', zones: GAMING_ZONES,
      desc: 'Luksuzna bela-zlata naprava z 8 ukrivljenimi terminali, visoko kupolo in dvojnim zaslonom nad kolesom.',
    },
    rlRoyal: {
      name: 'Royal Oak Ruletta', brand: 'Royal Oak', tier: 5, breakMul: 0.35, love: 6,
      group: 'roulette', cat: 'etg', tierName: 'Ruleta · leseni vrh', size: [4, 2], cost: 150000, upkeep: 24,
      seats: 8, layout: 'frontBack', level: 4, game: 'roulette', minBet: 5, maxBet: 2500, roundSec: 50,
      appeal: 5.2, prestige: 32, style: 'rlRoyal', color: '#5a2d12', accent: '#e8c46a', zones: GAMING_ZONES,
      desc: 'Najboljša na svetu: ročno izdelano leseno kolo, medenina in usnje. Skoraj nikoli ne odpove, igralci jo obožujejo (+ razpoloženje).',
    },

    // ---------- Live mize (zahtevajo delivca) ----------
    liveRoulette: {
      name: 'Live ruleta', group: 'live', cat: 'live', tierName: 'Live miza', size: [3, 2], cost: 42000, upkeep: 6,
      seats: 5, layout: 'frontSides', level: 2, game: 'roulette', minBet: 5, maxBet: 2500, roundSec: 80, needsDealer: true,
      appeal: 3.4, prestige: 14, style: 'liveRoulette', color: '#0f5d3a', accent: '#d4af37', zones: GAMING_ZONES,
      desc: 'Prava ruleta z delivcem. Prestiž in višji limiti — a brez delivca ne deluje.',
    },
    liveBlackjack: {
      name: 'Live blackjack', group: 'live', cat: 'live', tierName: 'Live miza', size: [3, 2], cost: 58000, upkeep: 6,
      seats: 5, layout: 'frontSides', level: 3, game: 'blackjack', minBet: 10, maxBet: 5000, roundSec: 70, needsDealer: true,
      appeal: 3.8, prestige: 18, style: 'liveBlackjack', color: '#0b4f3c', accent: '#d4af37', zones: GAMING_ZONES,
      desc: 'Klasika za High Rollerje. Majhna prednost, velike stave, dramatične serije.',
    },
    liveBaccarat: {
      name: 'Live baccarat Punto Banco', group: 'live', cat: 'live', tierName: 'Live miza', size: [3, 2], cost: 95000, upkeep: 8,
      seats: 5, layout: 'frontSides', level: 4, game: 'baccarat', minBet: 50, maxBet: 25000, roundSec: 60, needsDealer: true,
      appeal: 4.6, prestige: 30, style: 'liveBaccarat', color: '#5a0f1f', accent: '#f5d17a', zones: GAMING_ZONES,
      desc: 'Najprestižnejša miza v hiši. Stave do $25.000 — kiti jo obožujejo.',
    },

    // ---------- Restavracija ----------
    kitchen: {
      name: 'Kuhinja', group: 'dining', cat: 'facility', tierName: 'Restavracija', size: [2, 2], cost: 22000, upkeep: 9,
      seats: 0, level: 2, staffRole: 'cook', prestige: 3, style: 'kitchen', color: '#9aa3ad', accent: '#ff8c42', zones: ['dining'],
      desc: 'Brez kuhinje in kuharja restavracijske mize ne strežejo obrokov.',
    },
    diningTable: {
      name: 'Restavracijska miza', group: 'dining', cat: 'dining', tierName: 'Restavracija', size: [2, 1], cost: 5000, upkeep: 1.5,
      seats: 4, layout: 'frontBack', level: 2, service: 'meal', needsKitchen: true, spend: [30, 90], dur: 45, costRatio: 0.35, prestige: 2,
      style: 'diningTable', color: '#f4efe6', accent: '#e3b04b', zones: ['dining'],
      desc: 'Obrok zniža lakoto, dvigne razpoloženje in podaljša obisk gostov.',
    },
    bar: {
      name: 'Koktajl bar', group: 'service', cat: 'dining', tierName: 'Restavracija', size: [3, 1], cost: 14000, upkeep: 5,
      seats: 3, layout: 'front', level: 1, service: 'drink', spend: [12, 35], dur: 20, costRatio: 0.25, prestige: 4,
      style: 'bar', color: '#3b2414', accent: '#ff4fa3', zones: PUBLIC_ZONES, waiterBase: true,
      desc: 'Pijača za goste in baza za natakarje, ki strežejo goste pri avtomatih. Deluje brez kuhinje.',
    },

    // ---------- Hotel ----------
    reception: {
      name: 'Recepcija', group: 'hotel', cat: 'facility', tierName: 'Hotel', size: [2, 1], cost: 18000, upkeep: 6,
      seats: 0, level: 3, staffRole: 'receptionist', prestige: 6, style: 'reception', color: '#2a1f14', accent: '#d4af37', zones: ['hotel'],
      desc: 'Srce hotela. Brez recepcije in receptorja sobe ne sprejemajo gostov.',
    },
    room: {
      name: 'Hotelska soba', group: 'hotel', cat: 'room', tierName: 'Hotel', size: [2, 2], cost: 32000, upkeep: 7,
      seats: 1, layout: 'front', level: 3, nightly: 160, prestige: 8, style: 'room', color: '#3a4a7a', accent: '#f5c56b', zones: ['hotel'],
      desc: 'Privabi High Rollerje z večjim bankrollom; gostje prespijo in igrajo dalje.',
    },
    suite: {
      name: 'VIP suite', group: 'hotel', cat: 'suite', tierName: 'Hotel', size: [3, 2], cost: 90000, upkeep: 22,
      seats: 1, layout: 'front', level: 4, nightly: 900, prestige: 24, style: 'suite', color: '#4a2a5a', accent: '#ffd700', zones: ['hotel'],
      desc: 'Razkošen apartma z masažnim bazenom. Bistveno poveča obisk VIP kitov.',
    },

    // ---------- Storitve ----------
    bistro: {
      name: 'Bistro pult', group: 'service', cat: 'dining', tierName: 'Mala restavracija', size: [3, 1], cost: 7500, upkeep: 3,
      seats: 3, layout: 'front', level: 1, service: 'meal', spend: [12, 35], dur: 30, costRatio: 0.4, prestige: 2,
      style: 'bistro', color: '#6b3f1f', accent: '#ffb347', zones: PUBLIC_ZONES,
      desc: 'Mala restavracija za začetek: sendviči, testenine in kava. Lačni gostje ostanejo dlje.',
    },
    lounge: {
      name: 'Lounge kotiček', group: 'service', cat: 'lounge', tierName: 'Lounge', size: [2, 2], cost: 6500, upkeep: 1.5,
      seats: 4, layout: 'inside', level: 1, service: 'rest', dur: 35, prestige: 3, mood: 1,
      style: 'loungeSofa', color: '#4b2d6b', accent: '#c39bd3', zones: SERVICE_ZONES,
      desc: 'Udobne zofe: utrujeni gostje si odpočijejo in igrajo dalje, namesto da gredo domov.',
    },
    toilet: {
      name: 'Toaletni prostori', group: 'service', cat: 'wc', tierName: 'WC', size: [2, 2], cost: 4500, upkeep: 2.5,
      seats: 2, layout: 'inside', level: 1, service: 'wc', dur: 6, prestige: 0.5,
      style: 'toilet', color: '#dfe6ea', accent: '#4fc3f7', zones: SERVICE_ZONES,
      desc: 'Brez toalet so gostje vse slabše volje in odidejo prej. Vsaj ena je obvezna.',
    },
    atm: {
      name: 'Bankomat', group: 'service', cat: 'cash', tierName: 'Denar', size: [1, 1], cost: 3500, upkeep: 1,
      seats: 1, layout: 'front', level: 1, service: 'cash', dur: 3, fee: [3, 0.02], prestige: 0.5,
      style: 'atm', color: '#1d3557', accent: '#2ecc71', zones: PUBLIC_ZONES,
      desc: 'Gostje, ki jim zmanjka gotovine, dvignejo denar in igrajo naprej. Provizija gre hiši.',
    },
    cashier: {
      name: 'Blagajna (cashier)', group: 'service', cat: 'cash', tierName: 'Denar', size: [2, 1], cost: 12000, upkeep: 3,
      seats: 1, layout: 'front', level: 2, service: 'cash', dur: 4, staffRole: 'cashier', prestige: 4,
      style: 'cashier', color: '#2a1f14', accent: '#d4af37', zones: GAMING_ZONES,
      desc: 'High Rollerji in kiti tu menjajo večje zneske in odprejo kreditno linijo. Potrebuje blagajnika.',
    },

    // ---------- Wellness (strešna terasa) ----------
    pool: {
      name: 'Bazen', group: 'wellness', cat: 'wellness', tierName: 'Wellness', size: [4, 3], cost: 65000, upkeep: 14,
      seats: 6, layout: 'inside', level: 4, service: 'swim', spend: [20, 45], dur: 55, prestige: 18, mood: 2,
      style: 'pool', color: '#1e90c8', accent: '#7fdcff', zones: ['wellness'],
      desc: 'Bazen na strehi. Hotelski gostje in kiti se osvežijo in ostanejo dlje — močno dvigne prestiž.',
    },
    sunbed: {
      name: 'Ležalnik', group: 'wellness', cat: 'wellness', tierName: 'Wellness', size: [1, 2], cost: 2500, upkeep: 0.4,
      seats: 1, layout: 'inside', level: 4, service: 'sun', spend: [5, 12], dur: 50, prestige: 1, mood: 0.4,
      style: 'sunbed', color: '#f4efe6', accent: '#2a9d8f', zones: ['wellness'],
      desc: 'Počitek ob bazenu. Poceni in priljubljen.',
    },
    spa: {
      name: 'Spa in masaže', group: 'wellness', cat: 'wellness', tierName: 'Wellness', size: [3, 2], cost: 85000, upkeep: 18,
      seats: 3, layout: 'front', level: 5, service: 'spa', spend: [80, 220], dur: 70, prestige: 22, mood: 2,
      style: 'spa', color: '#6d8a6b', accent: '#e9d8a6', zones: ['wellness'],
      desc: 'Savna, masaže in aromaterapija. Kiti se vračajo spočiti in z večjim apetitom.',
    },

    // ---------- Dekor ----------
    plant: {
      name: 'Palma', group: 'decor', cat: 'decor', tierName: 'Dekor', size: [1, 1], cost: 450, upkeep: 0.2, seats: 0, level: 1,
      prestige: 0.6, mood: 0.6, style: 'plant', color: '#2e8b57', accent: '#c0703a', zones: null,
      desc: 'Malo zelenja za boljše razpoloženje gostov v coni.',
    },
    // ---------- Športna arena ----------
    bigScreen: {
      name: 'Veliko LED platno', group: 'arena', cat: 'decor', tierName: 'Arena · platno', size: [6, 1], cost: 120000, upkeep: 18, seats: 0, level: 4,
      prestige: 24, mood: 2, screen: true, style: 'bigScreen', color: '#0b0f1a', accent: '#2f8cff', zones: ['arena'],
      desc: 'Kino platno 6 polj za prenose tekem v živo. Med tekmo so športni terminali v areni veliko bolj obiskani, ob golu gostje ponorijo. Postavi ga ob zadnjo steno, terminale pa obrni proti njemu.',
    },
    betTerminal: {
      name: 'Arena Sportsbook terminal', brand: 'Arena Sportsbook', tier: 3, breakMul: 0.85,
      group: 'arena', cat: 'sport', tierName: 'Športne stave', size: [1, 1], cost: 9500, upkeep: 4, badgeZ: 70,
      seats: 1, layout: 'front', level: 4, game: 'slot', paytable: 'low', rtp: 0.925, minBet: 2, maxBet: 100, roundSec: 8, maxWin: 20000,
      appeal: 1.8, prestige: 4, style: 'betTerminal', color: '#0d1b2e', accent: '#39d353', zones: ['arena'], theme: 'sport',
      desc: 'Terminal za stave v živo (1 X 2, kvote, kombinacije). Igralec sedi in gleda tekmo na velikem platnu. Ob prenosu tekme ×2,2 obiska.',
    },
    betRecliner: {
      name: 'Skybox VIP fotelj', brand: 'Arena Sportsbook', tier: 4, breakMul: 0.6,
      group: 'arena', cat: 'sport', tierName: 'Športne stave · VIP', size: [1, 1], cost: 26000, upkeep: 7, badgeZ: 40,
      seats: 1, layout: 'front', level: 5, game: 'slot', paytable: 'mid', rtp: 0.935, minBet: 10, maxBet: 1000, roundSec: 9, maxWin: 100000,
      appeal: 2.6, prestige: 10, style: 'betRecliner', color: '#2a1a12', accent: '#ffb300', zones: ['arena'], theme: 'sport',
      desc: 'Usnjen fotelj z vgrajenim zaslonom na roki. Nizek, zato ne zakriva platna. Visoki limiti za High Rollerje in kite, ki stavijo med tekmo.',
    },

    fountain: {
      name: 'Fontana', group: 'decor', cat: 'decor', tierName: 'Dekor', size: [2, 2], cost: 16000, upkeep: 3, seats: 0, level: 2,
      prestige: 7, mood: 3, style: 'fountain', color: '#cfd8dc', accent: '#4fc3f7', zones: null,
      desc: 'Marmorna fontana. Prestiž in občutno boljše razpoloženje.',
    },
    statue: {
      name: 'Zlati kip', group: 'decor', cat: 'decor', tierName: 'Dekor', size: [1, 1], cost: 9000, upkeep: 0.5, seats: 0, level: 3,
      prestige: 5, mood: 1.5, style: 'statue', color: '#e8e2d6', accent: '#ffd700', zones: null,
      desc: 'Simbol uspeha. Visok prestiž na majhnem prostoru.',
    },
  };

  CFG.GROUPS = [
    { id: 'slots', name: 'Avtomati' },
    { id: 'roulette', name: 'Rulete' },
    { id: 'etg', name: 'ETG' },
    { id: 'live', name: 'Live mize' },
    { id: 'service', name: 'Storitve' },
    { id: 'decor', name: 'Dekor' },
    { id: 'arena', name: 'Arena' },
    { id: 'tiles', name: 'Tla' },
  ];

  CFG.CAT_NAMES = {
    slot1: 'Mali avtomati', slot2: 'Srednji avtomati', slot3: 'High-limit avtomati', ultra: 'Progresivni avtomati',
    etg: 'Elektronske igre', live: 'Live mize',
  };

  /* Profili gostov. prefs = privlačnost kategorij, risk = delež bankrolla na stavo,
     winGoal = pri katerem večkratniku začetnega bankrolla razmišlja o odhodu z dobitkom. */
  CFG.PROFILES = {
    tourist: {
      name: 'Turist', color: '#5dade2', bankroll: [60, 320], risk: [0.012, 0.03], maxBet: 10, stay: [90, 240],
      prefs: { slot1: 5, slot2: 3, slot3: 0.4, ultra: 0.6, etg: 2, live: 1, sport: 3 }, winGoal: 1.7, spendMul: 1, hungerRate: 11, energyRate: 10, patience: 30,
    },
    enthusiast: {
      name: 'Ljubitelj avtomatov', color: '#b47ae0', bankroll: [200, 1400], risk: [0.008, 0.02], maxBet: 50, stay: [180, 420],
      prefs: { slot1: 2, slot2: 5, slot3: 4, ultra: 5, etg: 1, live: 0.3, sport: 2.5 }, winGoal: 2.2, spendMul: 1.2, hungerRate: 12, energyRate: 9, patience: 40,
    },
    highroller: {
      name: 'High Roller', color: '#f5b041', bankroll: [3000, 22000], risk: [0.01, 0.035], maxBet: 1000, stay: [150, 360],
      prefs: { slot1: 0, slot2: 0.4, slot3: 4, ultra: 4, etg: 1.5, live: 7, sport: 3.5 }, winGoal: 1.8, spendMul: 3, hungerRate: 12, energyRate: 9, patience: 25,
    },
    whale: {
      name: 'VIP Whale', color: '#fff0a8', bankroll: [40000, 250000], risk: [0.008, 0.04], maxBet: 25000, stay: [240, 600],
      prefs: { slot1: 0, slot2: 0, slot3: 1, ultra: 3, etg: 0.4, live: 9, sport: 2 }, winGoal: 1.5, spendMul: 8, hungerRate: 12, energyRate: 8, patience: 20,
    },
  };

  CFG.STAFF = {
    dealer: {
      name: 'Delivec',
      tiers: [
        { name: 'Junior', wage: 22, hire: 500, speed: 1.0, fatigue: 1.2 },
        { name: 'Senior', wage: 38, hire: 1500, speed: 1.2, fatigue: 0.9 },
        { name: 'Elite', wage: 65, hire: 4000, speed: 1.4, fatigue: 0.7 },
      ],
    },
    cook: { name: 'Kuhar', tiers: [{ name: 'Kuhar', wage: 28, hire: 800, speed: 1, fatigue: 0 }] },
    receptionist: { name: 'Receptor', tiers: [{ name: 'Receptor', wage: 24, hire: 600, speed: 1, fatigue: 0 }] },
    waiter: { name: 'Natakar', tiers: [{ name: 'Natakar', wage: 18, hire: 400, speed: 1, fatigue: 0 }] },
    technician: { name: 'Serviser', tiers: [{ name: 'Hišni serviser', wage: 32, hire: 2500, speed: 1, fatigue: 0 }] },
    cashier: { name: 'Blagajnik', tiers: [{ name: 'Blagajnik', wage: 22, hire: 500, speed: 1, fatigue: 0 }] },
  };

  CFG.STAFF_NAMES = ['Maja', 'Luka', 'Nina', 'Žiga', 'Eva', 'Tadej', 'Ana', 'Jan', 'Sara', 'Matic', 'Lara', 'Rok',
    'Tina', 'Blaž', 'Katja', 'Nejc', 'Urška', 'Gal', 'Petra', 'Miha', 'Zala', 'Aljaž', 'Teja', 'Domen'];

  CFG.LEDGER = {
    bets: 'Vložki gostov',
    payouts: 'Izplačila dobitkov',
    jackpot: 'Jackpot izplačila',
    network: 'Provizija jackpot mreže',
    food: 'Restavracija',
    foodCost: 'Surovine',
    hotel: 'Hotel (nočitve)',
    wellness: 'Wellness in bazen',
    drinks: 'Strežba natakarjev',
    atm: 'Provizije bankomata',
    rent: 'Najem prostora',
    upkeep: 'Vzdrževanje in elektrika',
    repairs: 'Popravila in servis',
    wages: 'Plače osebja',
    hire: 'Zaposlovanje',
    interest: 'Obresti posojila',
    capex: 'Naložbe (nakupi)',
    sales: 'Prodaja opreme',
    passive: 'Pasivni dohodek lokacij',
  };
  CFG.CAPEX_CATS = ['capex', 'sales'];

  CT.CFG = CFG;
})(window.CT);

