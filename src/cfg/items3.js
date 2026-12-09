/* =========================================================================
 * CASINO TYCOON v5.3.1 — novi avtomati in naprave
 * Nove teme (sreča, ocean, vesolje, karneval, lotos), izmišljena proizvajalca
 * Aurora Games in Vertex Gaming, VIP mize z visokimi limiti in nov dekor.
 * Vsaka nova naprava temelji na preizkušeni risbi in mehaniki obstoječe.
 * ========================================================================= */
(function (CT) {
  'use strict';
  const CFG = CT.CFG;
  const I = CFG.ITEMS;
  const clone = (base, o) => Object.assign({}, I[base], o);

  const add = {
    alpenLucky: clone('alpenFruit', {
      name: 'Alpenmatic Lucky Clover', cost: 2600, rtp: 0.928, appeal: 1.2, prestige: 1.4, color: '#145c2e', accent: '#c8ff6b', theme: 'irish',
      desc: 'Detelja s štirimi listi, podkve in mavrica. Prijazen avtomat za začetek z malo višjim izplačilom od sadnega.',
    }),
    leverLiberty: clone('leverClassic', {
      name: 'Liberty Bell 1899', cost: 4600, tier: 1, love: 3, appeal: 1.6, prestige: 2.8, color: '#5a3a1a', accent: '#e8c46a', theme: 'fruit', breakMul: 1.15,
      desc: 'Bakren enoroki bandit po vzoru prvega avtomata na svetu: zvonec, ročka in lesena omarica. Turisti se z njim fotografirajo.',
    }),
    auroraPearl: clone('alpenBook', {
      name: 'Aurora Pearl Lagoon', brand: 'Aurora Games', tierName: 'Aurora · srednji', cost: 8400, rtp: 0.946, appeal: 1.8, prestige: 3.6, color: '#0b4f6b', accent: '#4dd0e1', theme: 'ocean', breakMul: 1.0,
      desc: 'Podvodna laguna s školjkami in biseri. Mirni zvoki valov, free spini z lovljenjem biserov.',
    }),
    auroraLotus: clone('alpenBook', {
      name: 'Aurora Golden Lotus', brand: 'Aurora Games', tierName: 'Aurora · srednji', cost: 9800, rtp: 0.947, appeal: 1.9, prestige: 4, color: '#6a1030', accent: '#ffd54f', theme: 'lotus', breakMul: 0.95, maxBet: 40, maxWin: 50000,
      desc: 'Azijski klasik z zlatim lotosom in zmaji. Priljubljen pri bogatejših gostih iz Azije.',
    }),
    imperialCarnevale: clone('imperialDouble', {
      name: 'Imperial Carnevale', cost: 33000, appeal: 2.8, prestige: 11.5, color: '#4a0d3f', accent: '#ff4081', theme: 'carnival',
      desc: 'Beneški karneval na dveh ukrivljenih zaslonih: maske, konfeti in razširitveni simboli.',
    }),
    vxGalaxy: clone('vxPortrait', {
      name: 'Vertex Galaxy 49', cost: 26000, appeal: 2.9, prestige: 10.5, color: '#120a2e', accent: '#7c4dff', theme: 'space',
      desc: 'Pokončni 49-palčni zaslon z vesoljsko igro: planeti, rakete in trije jackpoti (Mini, Major, Grand).',
    }),
    vxLotusCurve: clone('vxCurve', {
      name: 'Vertex Lotus Curve 65', cost: 41000, appeal: 3.4, prestige: 16, color: '#2a0716', accent: '#ffd54f', theme: 'lotus',
      desc: 'Ukrivljen 65-palčni zaslon v zlatu in bordo: lotos, zmaji in bonus čez cel zaslon.',
    }),
    auroraOceanBank: clone('alpenCurveBank', {
      name: 'Aurora Ocean Curve ×4', brand: 'Aurora Games', tierName: 'Aurora · ukrivljena banka', cost: 165000, appeal: 4.4, prestige: 38, color: '#06283a', accent: '#4dd0e1', theme: 'ocean',
      jackpot: { seed: 120000, contrib: 0.02, odds: 1 / 130000 },
      desc: 'Štirje ukrivljeni avtomati pod skupnim podvodnim video wallom s hišnim jackpotom od $120.000.',
    }),
    liveRouletteVip: clone('liveRoulette', {
      name: 'VIP ruleta Monte Carlo', tierName: 'Live miza · VIP', cost: 120000, upkeep: 10, level: 4, minBet: 100, maxBet: 20000, appeal: 4.2, prestige: 30,
      color: '#5a0f1f', accent: '#d4af37', zones: ['vip'],
      desc: 'Ruleta z bordo suknom in visokimi limiti, samo za VIP salon. Kiti in High Rollerji stavijo do $20.000.',
    }),
    blackjackHigh: clone('liveBlackjack', {
      name: 'High Limit blackjack', tierName: 'Live miza · VIP', cost: 140000, upkeep: 10, level: 4, minBet: 200, maxBet: 25000, appeal: 4.4, prestige: 32,
      color: '#13294b', accent: '#d4af37', zones: ['vip'],
      desc: 'Blackjack z modrim suknom in zlatim robom za VIP salon. Stave do $25.000 — velike serije, veliko drame.',
    }),
    marblePillar: clone('goldPillar', {
      name: 'Marmorni steber s srebrom', cost: 5200, prestige: 3.6, mood: 1.2, level: 1, color: '#f2efe9', accent: '#c9d0d6', capCols: ['#9aa6b4', '#e6edf5'],
      desc: 'Bel marmor s srebrnim podnožjem in glavo. Cenejša različica zlatega stebra.',
    }),
    iceStatue: clone('statue', {
      name: 'Ledeni kip', cost: 12000, prestige: 6, mood: 2, level: 4, color: '#dfe9f5', accent: '#bfe9ff', statueCols: ['#ffffff', '#9fd8ff', '#3d7bb8'],
      desc: 'Kristalno moder kip, ki se blešči v luči reflektorjev. Pritegne poglede v VIP salonu.',
    }),
    reefTank: clone('aquarium', {
      name: 'Koralni akvarij', coral: true, cost: 28000, prestige: 12.5, mood: 4.4, color: '#0d3f8a', accent: '#ffd54f',
      desc: 'Globoko moder akvarij s koralami in rumenimi ribami. Še bolj pomirja kot klasični akvarij.',
    }),
  };
  // novi elementi se v meniju pokažejo za sorodnimi napravami iste skupine (vrstni red ključev)
  const order = Object.keys(I);
  const after = { alpenLucky: 'alpenFruit', leverLiberty: 'leverClassic', auroraPearl: 'alpenBook', auroraLotus: 'auroraPearl', imperialCarnevale: 'imperialDouble', vxGalaxy: 'vxPortrait', vxLotusCurve: 'vxCurve', auroraOceanBank: 'alpenCurveBank', liveRouletteVip: 'liveRoulette', blackjackHigh: 'liveBlackjack', marblePillar: 'goldPillar', iceStatue: 'statue', reefTank: 'aquarium' };
  Object.keys(add).forEach((k) => {
    const i = order.indexOf(after[k]);
    order.splice(i >= 0 ? i + 1 : order.length, 0, k);
  });
  const all = Object.assign({}, I, add);
  Object.keys(I).forEach((k) => delete I[k]);
  order.forEach((k) => { I[k] = all[k]; });
})(window.CT);
