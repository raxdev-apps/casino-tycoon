/* =========================================================================
 * CASINO TYCOON v4.0 — razširjen katalog: več avtomatov (stil Novomatic/IGT, mehanski
 * na ročko), poker in kolo sreče, več dekorja, Pulse arena z video wallom, varnostniki,
 * varnostna pisarna in oder za koncerte in gala večerje.
 * Proizvajalci so izmišljeni (Alpenmatic, Imperial Gaming, Vintage Works).
 * ========================================================================= */
(function (CT) {
  'use strict';
  const CFG = CT.CFG;
  const GAMING = ['gaming', 'vip', 'arena'];
  const PUBLIC = ['gaming', 'vip', 'dining', 'lounge', 'wellness', 'arena'];
  const STAGE_ZONES = ['gaming', 'vip', 'dining', 'lounge', 'arena'];
  const I = CFG.ITEMS;

  Object.assign(I, {
    /* ---------- Avtomati: Alpenmatic (stil Novomatic), Imperial (stil IGT), mehanski ---------- */
    alpenFruit: {
      name: 'Alpenmatic Classic Fruits', brand: 'Alpenmatic', tier: 1, breakMul: 1.3,
      group: 'slots', cat: 'slot1', tierName: 'Alpenmatic · osnovni', size: [1, 1], cost: 2200, upkeep: 1.8,
      seats: 1, layout: 'front', level: 1, game: 'slot', paytable: 'low', rtp: 0.925, minBet: 0.5, maxBet: 8, roundSec: 6, maxWin: 4000,
      appeal: 1.1, prestige: 1.2, style: 'cabStar', color: '#1e7a3c', accent: '#ffe066', zones: GAMING, theme: 'fruit',
      desc: 'Klasični avstrijski sadni avtomat z zelenim ohišjem. Zanesljiv, preprost in poceni.',
    },
    alpenBook: {
      name: 'Alpenmatic Book of Sun', brand: 'Alpenmatic', tier: 2, breakMul: 1.1,
      group: 'slots', cat: 'slot2', tierName: 'Alpenmatic · srednji', size: [1, 1], cost: 7200, upkeep: 3.6,
      seats: 1, layout: 'front', level: 1, game: 'slot', paytable: 'mid', rtp: 0.945, minBet: 1, maxBet: 25, roundSec: 6, maxWin: 40000,
      appeal: 1.7, prestige: 3.2, style: 'cabAurelia', color: '#7a4a12', accent: '#ffd23f', zones: GAMING, theme: 'egypt',
      desc: 'Slavna »knjiga« z razširitvenimi simboli in free spini. Ljubitelji avtomatov se pri njej radi zadržijo.',
    },
    alpenSlant: {
      name: 'Alpenmatic Premium Slant', brand: 'Alpenmatic', tier: 3, breakMul: 0.9,
      group: 'slots', cat: 'slot3', tierName: 'Alpenmatic · premium', size: [2, 1], cost: 21000, upkeep: 8,
      seats: 2, layout: 'front', level: 2, game: 'slot', paytable: 'high', rtp: 0.95, minBet: 5, maxBet: 200, roundSec: 7, maxWin: 120000,
      appeal: 2.4, prestige: 9, style: 'cabDanubia', color: '#161a22', accent: '#33d17a', zones: GAMING, theme: 'diamond',
      desc: 'Dvojna kabina z nagnjenima zaslonoma in LED trakovi. Alpenmatic v najboljši formi.',
    },
    imperialDouble: {
      name: 'Imperial Double Diamond', brand: 'Imperial Gaming', tier: 3, breakMul: 0.85,
      group: 'slots', cat: 'slot3', tierName: 'Imperial · premium', size: [2, 1], cost: 30000, upkeep: 9.5,
      seats: 2, layout: 'front', level: 2, game: 'slot', paytable: 'high', rtp: 0.952, minBet: 5, maxBet: 250, roundSec: 7, maxWin: 140000,
      appeal: 2.7, prestige: 11, style: 'cabDanubia', color: '#3a0d14', accent: '#7fd8ff', zones: GAMING, theme: 'diamond',
      desc: 'Ameriški klasik: dva ukrivljena zaslona, rdeče ohišje in diamanti. Stalnica v vsakem velikem kazinoju.',
    },
    imperialVideoPoker: {
      name: 'Imperial Video Poker', brand: 'Imperial Gaming', tier: 2, breakMul: 1.0,
      group: 'slots', cat: 'slot2', tierName: 'Imperial · srednji', size: [1, 1], cost: 9000, upkeep: 3.2,
      seats: 1, layout: 'front', level: 2, game: 'slot', paytable: 'low', rtp: 0.965, minBet: 1, maxBet: 50, roundSec: 7, maxWin: 20000,
      appeal: 1.5, prestige: 3, style: 'cabAurelia', color: '#0f3b66', accent: '#ffe27a', zones: GAMING, theme: 'sevens',
      desc: 'Video poker z 5 kartami: nizka hišna prednost, mirni in vztrajni igralci.',
    },
    imperialWheel: {
      name: 'Imperial Wheel of Riches', brand: 'Imperial Gaming', tier: 4, breakMul: 0.75,
      group: 'slots', cat: 'ultra', tierName: 'Imperial · kolo sreče', size: [3, 1], cost: 62000, upkeep: 20,
      seats: 3, layout: 'front', level: 3, game: 'slot', paytable: 'high', rtp: 0.955, minBet: 2, maxBet: 100, roundSec: 7, maxWin: 120000,
      jackpot: { seed: 30000, contrib: 0.018, odds: 1 / 50000 },
      appeal: 3.6, prestige: 20, style: 'cabWheel', color: '#1d2a6b', accent: '#ffd34d', zones: GAMING, theme: 'vault',
      desc: 'Banka treh avtomatov z velikim svetlečim kolesom na vrhu. Zadetek kolesa sproži bonus in hišni progresivni jackpot.',
    },
    leverClassic: {
      name: 'Vintage Lever Bandit', brand: 'Vintage Works', tier: 1, breakMul: 1.25,
      group: 'slots', cat: 'slot1', tierName: 'Mehanski · na ročko', size: [1, 1], cost: 3200, upkeep: 1.2,
      seats: 1, layout: 'front', level: 1, game: 'slot', paytable: 'low', rtp: 0.93, minBet: 1, maxBet: 10, roundSec: 6, maxWin: 5000, love: 2,
      appeal: 1.4, prestige: 2.2, style: 'cabLever', color: '#7a1f1f', accent: '#ffcf4d', zones: GAMING, theme: 'sevens',
      desc: 'Pravi enoroki bandit s ročko, kot v starih Vegas kazinojih. Turisti ga obožujejo zaradi nostalgije.',
    },
    leverGold: {
      name: 'Grand Lever 777', brand: 'Vintage Works', tier: 2, breakMul: 1.0,
      group: 'slots', cat: 'slot2', tierName: 'Mehanski · zlati', size: [1, 1], cost: 11000, upkeep: 2.5,
      seats: 1, layout: 'front', level: 2, game: 'slot', paytable: 'mid', rtp: 0.945, minBet: 2, maxBet: 40, roundSec: 6, maxWin: 60000, love: 3,
      appeal: 2.1, prestige: 5, style: 'cabLever', color: '#1b1b22', accent: '#ffd700', zones: GAMING, theme: 'sevens',
      desc: 'Kromirano-zlat mehanski avtomat z velikim 777 jackpotom. Ročka, zvonci in prava klasika.',
    },

    /* ---------- v4.2: moderni mega zasloni (izmišljena proizvajalca Vertex in Lumina) ---------- */
    lumDual: {
      name: 'Lumina Dual 43', brand: 'Lumina Gaming', tier: 2, breakMul: 0.95, mega: 'dual',
      group: 'slots', cat: 'slot2', tierName: 'Mega zaslon · dvojni', size: [1, 1], cost: 13500, upkeep: 4.2,
      seats: 1, layout: 'front', level: 2, game: 'slot', paytable: 'mid', rtp: 0.948, minBet: 1, maxBet: 40, roundSec: 6, maxWin: 50000,
      appeal: 2.2, prestige: 6, style: 'cabMega', color: '#1a1030', accent: '#ff4fd8', zones: GAMING, theme: 'sunset',
      desc: 'Dva 43-palčna zaslona drug nad drugim in mavrični LED robovi. Moderna kabina, ki jo gostje opazijo čez celo dvorano.',
    },
    alpenCurve: {
      name: 'Alpenmatic Curve 43', brand: 'Alpenmatic', tier: 3, breakMul: 0.8, mega: 'curve',
      group: 'slots', cat: 'slot3', tierName: 'Alpenmatic · ukrivljen', size: [1, 1], cost: 28000, upkeep: 7,
      seats: 1, layout: 'front', level: 2, game: 'slot', paytable: 'high', rtp: 0.953, minBet: 1, maxBet: 200, roundSec: 6, maxWin: 150000,
      appeal: 3.0, prestige: 12, style: 'cabCurve', curveSize: 1, color: '#0e1a14', accent: '#33d17a', zones: GAMING, theme: 'egypt',
      desc: 'Najnovejša evropska kabina: zaslon se v loku dviga od pulta do vrha. Ob bonusu igra prekrije cel zaslon — 6×5 valjev, 40 linij, free games.',
    },
    alpenCurveBank: {
      name: 'Alpenmatic Curve Bank ×4', brand: 'Alpenmatic', tier: 4, breakMul: 0.65, mega: 'curve',
      group: 'slots', cat: 'ultra', tierName: 'Alpenmatic · ukrivljena banka', size: [4, 1], cost: 150000, upkeep: 30,
      seats: 4, layout: 'front', level: 3, game: 'slot', paytable: 'high', rtp: 0.954, minBet: 1, maxBet: 250, roundSec: 6, maxWin: 220000,
      jackpot: { seed: 100000, contrib: 0.02, odds: 1 / 120000 },
      appeal: 4.3, prestige: 36, style: 'cabCurveBank', curveSize: 1, color: '#0e1a14', accent: '#33d17a', zones: GAMING, theme: 'egypt',
      desc: 'Štirje ukrivljeni Alpenmatic avtomati pod skupnim video wallom z jackpotom od $100.000. Bonusi čez cel zaslon na vseh štirih hkrati.',
    },
    vxPortrait: {
      name: 'Vertex Portrait 49', brand: 'Vertex Gaming', tier: 3, breakMul: 0.85, mega: 'portrait',
      group: 'slots', cat: 'slot3', tierName: 'Mega zaslon · pokončni', size: [1, 1], cost: 24000, upkeep: 6.5,
      seats: 1, layout: 'front', level: 2, game: 'slot', paytable: 'high', rtp: 0.952, minBet: 2, maxBet: 150, roundSec: 6, maxWin: 120000,
      appeal: 2.8, prestige: 10, style: 'cabMega', color: '#0b1220', accent: '#00f5d4', zones: GAMING, theme: 'neon',
      desc: 'Ogromen pokončni 49-palčni zaslon na dotik s 5×4 valji in tremi jackpoti (Mini, Major, Grand). Igralce posrka v igro.',
    },
    vxCurve: {
      name: 'Vertex Curve 65', brand: 'Vertex Gaming', tier: 4, breakMul: 0.7, mega: 'curve',
      group: 'slots', cat: 'ultra', tierName: 'Mega zaslon · ukrivljen', size: [1, 1], cost: 38000, upkeep: 9,
      seats: 1, layout: 'front', level: 3, game: 'slot', paytable: 'high', rtp: 0.955, minBet: 3, maxBet: 250, roundSec: 6, maxWin: 180000,
      appeal: 3.3, prestige: 15, style: 'cabCurve', curveSize: 1.25, color: '#1b0a0a', accent: '#ffb347', zones: GAMING, theme: 'dragon',
      desc: 'Vlajkonosilka: 65-palčni zaslon, ki se od pulta v loku dvigne nad igralca. V bonusu igra zavzame cel zaslon: 6×5 valjev in 40 linij.',
    },
    vxCurveBank: {
      name: 'Vertex Curve Bank ×3', brand: 'Vertex Gaming', tier: 4, breakMul: 0.65, mega: 'curve',
      group: 'slots', cat: 'ultra', tierName: 'Mega banka · 3 mesta', size: [3, 1], cost: 125000, upkeep: 26,
      seats: 3, layout: 'front', level: 3, game: 'slot', paytable: 'high', rtp: 0.955, minBet: 3, maxBet: 250, roundSec: 6, maxWin: 200000,
      jackpot: { seed: 75000, contrib: 0.02, odds: 1 / 90000 },
      appeal: 4.0, prestige: 30, style: 'cabCurveBank', curveSize: 1.25, color: '#1b0a0a', accent: '#ffb347', zones: GAMING, theme: 'dragon',
      desc: 'Trije ukrivljeni 65-palčni avtomati pod skupnim video wallom s hišnim progresivnim jackpotom. Središče vsake moderne dvorane.',
    },
    colossus: {
      name: 'Colossus Mega Wall ×4', brand: 'Vertex Gaming', tier: 5, breakMul: 0.55, mega: 'portrait',
      group: 'slots', cat: 'ultra', tierName: 'Mega banka · 4 mesta', size: [4, 1], cost: 240000, upkeep: 48,
      seats: 4, layout: 'front', level: 4, game: 'slot', paytable: 'high', rtp: 0.952, minBet: 5, maxBet: 400, roundSec: 6, maxWin: 300000,
      jackpot: { seed: 250000, contrib: 0.022, odds: 1 / 220000 },
      appeal: 4.8, prestige: 48, style: 'cabMegaBank', color: '#140a26', accent: '#ffd34d', zones: GAMING, theme: 'vault',
      desc: 'Štirje pokončni mega zasloni in nad njimi 4 metre širok video wall s progresivnim jackpotom od $250.000. Magnet za High Rollerje.',
    },

    /* ---------- v4.5: okrogel bar in kadilnici ---------- */
    barRound: {
      name: 'Okrogel koktajl bar', group: 'service', cat: 'dining', tierName: 'Bar · okrogel šank', size: [3, 3], cost: 42000, upkeep: 12,
      seats: 12, layout: 'ring', ringR: 1.62, level: 2, service: 'drink', spend: [14, 45], dur: 22, costRatio: 0.24, prestige: 10,
      style: 'barRound', color: '#2a1410', accent: '#ff4fa3', zones: PUBLIC, waiterBase: true,
      desc: 'Okrogel šank sredi dvorane: 12 barskih stolov naokoli, dva barmana, viseč obroč s kozarci in neonski sij. Baza za natakarje in magnet za goste.',
    },
    smokeCabin: {
      name: 'Kadilnica (steklena kabina)', group: 'service', cat: 'service', tierName: 'Kadilnica', size: [2, 2], cost: 9000, upkeep: 3,
      seats: 4, layout: 'inside', level: 1, service: 'smoke', dur: 9, prestige: 1,
      style: 'smokeCabin', color: '#2b3340', accent: '#7fd8ff', zones: PUBLIC,
      desc: 'Zaprta steklena kabina z odsesovanjem dima. Kadilci si vzamejo pavzo in se vrnejo k igri — brez nje postanejo nejevoljni in prej odidejo.',
    },
    cigarLounge: {
      name: 'Cigar lounge', group: 'service', cat: 'service', tierName: 'Kadilnica · VIP', size: [3, 2], cost: 48000, upkeep: 11,
      seats: 6, layout: 'inside', level: 3, service: 'smoke', spend: [25, 140], dur: 18, prestige: 9,
      style: 'cigarLounge', color: '#3a2014', accent: '#ffb347', zones: ['gaming', 'vip', 'lounge', 'dining', 'arena'],
      desc: 'Usnjeni fotelji, humidor in kristalne pepelnike za VIP goste. Prodaja vrhunskih cigar — kadilci ostanejo dlje in so zelo zadovoljni.',
    },

    /* ---------- Poker in kolo sreče (live, potrebujeta delivca) ---------- */
    livePoker: {
      name: "Live Casino Hold'em", group: 'live', cat: 'live', tierName: 'Live miza · poker', size: [3, 2], cost: 52000, upkeep: 6,
      seats: 5, layout: 'frontSides', level: 3, game: 'poker', minBet: 5, maxBet: 3000, roundSec: 85, needsDealer: true,
      appeal: 3.5, prestige: 16, style: 'livePoker', color: '#0b3d2e', accent: '#e8c46a', zones: GAMING,
      desc: 'Poker proti hiši: ante, flop in raise. Nizka prednost, igralci se radi vračajo.',
    },
    pokerHigh: {
      name: 'High Stakes Poker salon', group: 'live', cat: 'live', tierName: 'Live miza · VIP poker', size: [4, 2], cost: 98000, upkeep: 9,
      seats: 6, layout: 'frontSides', level: 4, game: 'poker', minBet: 50, maxBet: 30000, roundSec: 95, needsDealer: true, love: 3,
      appeal: 4.8, prestige: 32, style: 'livePoker', color: '#4a0f1c', accent: '#f5d17a', zones: ['vip', 'gaming'],
      desc: 'Ovalna VIP poker miza z usnjenimi sedeži. Kiti in High Rollerji stavijo kar do $30.000.',
    },
    liveWheel: {
      name: 'Big Wheel — Kolo sreče', group: 'live', cat: 'live', tierName: 'Live miza · kolo', size: [3, 2], cost: 36000, upkeep: 5,
      seats: 5, layout: 'frontSides', level: 2, game: 'wheel', minBet: 1, maxBet: 500, roundSec: 60, needsDealer: true,
      appeal: 3.0, prestige: 12, style: 'liveWheel', color: '#1e4a8a', accent: '#ffd34d', zones: GAMING,
      desc: 'Veliko navpično kolo z 54 polji (1, 2, 5, 10, 20, 40). Preprosto, glasno in zelo priljubljeno med turisti.',
    },

    /* ---------- Dekor ---------- */
    bigPalm: {
      name: 'Velika palma', group: 'decor', cat: 'decor', tierName: 'Dekor', size: [1, 1], cost: 1800, upkeep: 0.4, seats: 0, level: 1,
      prestige: 1.6, mood: 1.2, style: 'plant', color: '#1f9d55', accent: '#c0703a', zones: null,
      desc: 'Visoka kentia palma v glazirani posodi.',
    },
    flowerBed: {
      name: 'Cvetlično korito', group: 'decor', cat: 'decor', tierName: 'Dekor', size: [2, 1], cost: 2600, upkeep: 0.5, seats: 0, level: 1,
      prestige: 1.8, mood: 1.4, style: 'decorBed', color: '#e84393', accent: '#ffd166', zones: null,
      desc: 'Sveže rože v marmornem koritu. Barva in vonj.',
    },
    floorLamp: {
      name: 'Dvoranska svetilka', group: 'decor', cat: 'decor', tierName: 'Dekor', size: [1, 1], cost: 1500, upkeep: 0.3, seats: 0, level: 1,
      prestige: 1.4, mood: 1.0, style: 'decorLamp', color: '#d4af37', accent: '#ffd98a', zones: null,
      desc: 'Topla luč zlatih odtenkov, ki ustvari pravo kazino vzdušje.',
    },
    goldPillar: {
      name: 'Zlati steber', group: 'decor', cat: 'decor', tierName: 'Dekor', size: [1, 1], cost: 7000, upkeep: 0.5, seats: 0, level: 2,
      prestige: 4.5, mood: 1.5, style: 'decorPillar', color: '#e8e2d6', accent: '#d4af37', zones: null,
      desc: 'Marmorni steber z zlatimi okraski. Razkošje, ki se vidi že z vhoda.',
    },
    aquarium: {
      name: 'Akvarij', group: 'decor', cat: 'decor', tierName: 'Dekor', size: [3, 1], cost: 24000, upkeep: 5, seats: 0, level: 3,
      prestige: 11, mood: 4, style: 'decorTank', color: '#1b7fb0', accent: '#ff9f43', zones: null,
      desc: 'Velik akvarij s tropskimi ribami. Pomirja goste in jih zadrži dlje.',
    },
    grandPiano: {
      name: 'Klavir', group: 'decor', cat: 'decor', tierName: 'Dekor', size: [2, 2], cost: 32000, upkeep: 4, seats: 0, level: 3,
      prestige: 14, mood: 4.5, style: 'decorPiano', color: '#0d0d12', accent: '#ffffff', zones: null,
      desc: 'Črn koncertni klavir. Elegantno vzdušje za večerne ure.',
    },
    artFrame: {
      name: 'Umetnina na stojalu', group: 'decor', cat: 'decor', tierName: 'Dekor', size: [1, 1], cost: 12000, upkeep: 0.5, seats: 0, level: 3,
      prestige: 7, mood: 1.8, style: 'decorArt', color: '#2b3a67', accent: '#d4af37', zones: null,
      desc: 'Moderna slika v zlatem okvirju. Dvigne prestiž hiše.',
    },
    iceSculpture: {
      name: 'Ledena skulptura', group: 'decor', cat: 'decor', tierName: 'Dekor', size: [1, 1], cost: 19000, upkeep: 2, seats: 0, level: 4,
      prestige: 10, mood: 2.5, style: 'statue', color: '#8fdcff', accent: '#bfefff', zones: null,
      desc: 'Svetleča ledena skulptura za najelitnejše večere.',
    },
    jackpotStatue: {
      name: 'Veliki jackpot kip', group: 'decor', cat: 'decor', tierName: 'Dekor', size: [2, 2], cost: 85000, upkeep: 8, seats: 0, level: 4,
      prestige: 30, mood: 5, style: 'fountain', color: '#ffd700', accent: '#ffcf4d', zones: null,
      desc: 'Razkošen zlati spomenik z vodnimi curki. Znamenje uspešnega resorta.',
    },

    /* ---------- Pulse arena in video wall ---------- */
    wallWide: {
      name: 'Pulse Video Wall — ravni', group: 'arena', cat: 'decor', tierName: 'Arena · video wall', size: [10, 1], cost: 320000, upkeep: 38, seats: 0, level: 5,
      prestige: 52, mood: 3.5, screen: true, style: 'bigScreen', color: '#0b0f1a', accent: '#7a5cff', zones: ['arena'],
      desc: 'Ogromen ravni video wall (10 polj) za prenose in svetlobne šove. Šteje kot platno za tekme.',
    },
    wallCube: {
      name: 'Pulse Video Cube', group: 'arena', cat: 'decor', tierName: 'Arena · video wall', size: [3, 3], cost: 210000, upkeep: 30, seats: 0, level: 5,
      prestige: 36, mood: 3, style: 'wallCube', color: '#0b0f1a', accent: '#00e5ff', zones: ['arena'],
      desc: 'Visoka kocka z zasloni na vseh stranicah, ki visi nad areno. Ples barv in prenosi iz vseh kotov.',
    },
    wallTower: {
      name: 'Pulse LED stolp', group: 'arena', cat: 'decor', tierName: 'Arena · video wall', size: [1, 1], cost: 42000, upkeep: 7, seats: 0, level: 4,
      prestige: 9, mood: 1.6, style: 'wallTower', color: '#0b0f1a', accent: '#ff3df2', zones: ['arena'],
      desc: 'Tanek LED stolp s tekočimi barvami. Postavi jih več ob robu arene.',
    },
    ledFloor: {
      name: 'Pulse LED plesišče', group: 'arena', cat: 'decor', tierName: 'Arena · plesišče', size: [4, 4], cost: 150000, upkeep: 22, seats: 0, level: 5,
      prestige: 26, mood: 4, style: 'ledFloor', color: '#0b0f1a', accent: '#39d353', zones: ['arena'],
      desc: 'Plesišče z utripajočimi LED ploščicami v ritmu glasbe. Zabava za goste po tekmi.',
    },
    pulseLounge: {
      name: 'Skybox Lounge sedež', group: 'arena', cat: 'sport', tierName: 'Športne stave · lounge', size: [2, 1], cost: 38000, upkeep: 9, badgeZ: 40,
      seats: 2, layout: 'front', level: 5, game: 'slot', paytable: 'mid', rtp: 0.93, minBet: 10, maxBet: 1500, roundSec: 9, maxWin: 120000,
      appeal: 3.0, prestige: 13, breakMul: 0.6, style: 'betRecliner', color: '#2b1020', accent: '#ff5fa2', zones: ['arena'], theme: 'sport',
      desc: 'Dvojni lounge sedež s skupnim zaslonom za stave in pogledom na video wall.',
    },

    /* ---------- Varnost ---------- */
    securityOffice: {
      name: 'Varnostna pisarna', group: 'service', cat: 'facility', tierName: 'Varnost', size: [3, 2], cost: 28000, upkeep: 8,
      seats: 0, level: 3, staffRole: 'security', secOffice: true, prestige: 5, style: 'secOffice', color: '#1c2a3d', accent: '#4cc9ff', zones: PUBLIC,
      desc: 'Nadzorni center z monitorji in sprejemno ploščo. Varnostniki so z njo učinkovitejši, ob incidentih hitreje posredujejo.',
    },
    cctv: {
      name: 'Nadzorna kamera', group: 'service', cat: 'facility', tierName: 'Varnost', size: [1, 1], cost: 2800, upkeep: 0.6,
      seats: 0, level: 3, cctv: true, prestige: 0.6, style: 'cctv', color: '#2b3340', accent: '#ff3b3b', zones: null,
      desc: 'Kupola s kamero pokriva okolico. Več kamer = manj žeparij in goljufij.',
    },

    /* ---------- Oder in prireditve ---------- */
    stageSmall: {
      name: 'Mali oder', group: 'show', cat: 'decor', tierName: 'Oder', size: [4, 2], cost: 55000, upkeep: 9, seats: 0, level: 3,
      prestige: 12, mood: 2, stage: 1, style: 'stage', color: '#2a1630', accent: '#ff8ad8', zones: STAGE_ZONES,
      desc: 'Oder za živo glasbo in nastope. Vsak petek in soboto ob 21:00 izbereš med 3 ponujenimi nastopi.',
    },
    stage: {
      name: 'Veliki oder', group: 'show', cat: 'decor', tierName: 'Oder', size: [6, 3], cost: 160000, upkeep: 20, seats: 0, level: 4,
      prestige: 30, mood: 4, stage: 2, style: 'stage', color: '#150f2e', accent: '#7a5cff', zones: STAGE_ZONES,
      desc: 'Veliki oder z LED ozadjem. Vsak petek in soboto izbereš med 5 nastopi, tudi svetovnimi zvezdami in gala večerjami.',
    },
    lightRig: {
      name: 'Odrska razsvetljava', group: 'show', cat: 'decor', tierName: 'Oder', size: [1, 1], cost: 14000, upkeep: 3, seats: 0, level: 3,
      prestige: 5, mood: 1.5, rig: 1, style: 'decorLamp', color: '#6a5acd', accent: '#b9a8ff', zones: STAGE_ZONES,
      desc: 'Premični žarometi: vsak poveča prihodek od prireditev za 8 % (do 5 kosov).',
    },
    galaTable: {
      name: 'Gala miza', group: 'show', cat: 'dining', tierName: 'Gala večerja', size: [2, 2], cost: 14000, upkeep: 2.5,
      seats: 6, layout: 'inside', level: 3, service: 'meal', needsKitchen: true, spend: [70, 220], dur: 70, costRatio: 0.35, prestige: 5, gala: true,
      style: 'diningTable', color: '#f8f4ea', accent: '#d4af37', zones: ['dining', 'lounge', 'vip'],
      desc: 'Okrogla miza za 6 gostov z belim prtom. Ob gala večerji prinaša dvakratni prihodek.',
    },
  });

  CFG.GROUPS.splice(CFG.GROUPS.findIndex((g) => g.id === 'arena') + 1, 0, { id: 'show', name: 'Oder' });

  CFG.STAFF.security = {
    name: 'Varnostnik',
    tiers: [
      { name: 'Varnostnik', wage: 26, hire: 700, speed: 1, fatigue: 0, power: 1 },
      { name: 'Višji varnostnik', wage: 42, hire: 1800, speed: 1, fatigue: 0, power: 1.6 },
    ],
  };

  Object.assign(CFG.LEDGER, {
    smoke: 'Kadilnica (cigare)',
    incidents: 'Incidenti in škoda',
    events: 'Prireditve (vstopnice)',
    artists: 'Gaži izvajalcev',
  });
  CFG.EVENT_DEFS = {
    concert: { name: 'Koncert', hours: 2.5, ticket: 14, fee: [3000, 12000, 25000], boost: 1.25 },
    gala: { name: 'Gala večerja', hours: 3, ticket: 55, fee: [5000, 9000, 16000], boost: 1.15 },
  };
})(window.CT);

