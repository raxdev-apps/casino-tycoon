/* =========================================================================
 * CASINO TYCOON — stanje igre: ustvarjanje, hidracija in izpeljane vrednosti
 * ========================================================================= */
(function (CT) {
  'use strict';
  const CFG = CT.CFG;
  const Grid = CT.Grid;

  const State = {};

  function emptyLedger() {
    const o = {};
    Object.keys(CFG.LEDGER).forEach((k) => (o[k] = 0));
    return o;
  }
  State.emptyLedger = emptyLedger;

  State.create = function () {
    if (CT.Sites) CT.Sites.applyConfig('base');
    const s = {
      version: 1,
      cash: CFG.START_CASH,
      debt: 0,
      clock: CFG.START_HOUR * 60,
      zones: ['main'],
      items: [],
      staff: [],
      guests: [],
      reputation: CFG.START_REPUTATION,
      maxLevel: 1,
      nextUid: 1,
      nextGid: 1,
      spawnAcc: 0,
      insolventHours: 0,
      unpaid: false,
      gameOver: false,
      finance: { today: emptyLedger(), history: [], hourly: [], hourAcc: 0, dayGuests: 0, dayMaxWin: 0 },
      stats: { guestsTotal: 0, biggestWin: 0, biggestWinWhere: '', jackpots: 0, left: {} },
      log: [],
      settings: { sound: true, soundLevel: 2, speed: 1, intro: true, volume: 0.6,
        audio: { pack: 'fruit', track: 'jazz', slots: false, stacker: false, chips: false, finance: false, music: true, ui: false } },
      warnAt: {},
      _gridVer: 1,
    };
    if (CT.Sites) CT.Sites.init(s);
    // Skromen začetek: trije sadni avtomati in palma
    [[6, 6], [7, 6], [8, 6]].forEach((p) => s.items.push(State.newItem(s, 'retro', p[0], p[1], 0)));
    s.items.push(State.newItem(s, 'plant', 10, 5, 0));
    State.derive(s);
    return s;
  };

  State.newItem = function (s, type, x, y, rot, floor) {
    const def = CFG.ITEMS[type];
    const it = {
      uid: s.nextUid++,
      type, x, y, rot,
      floor: floor || 0,
      level: 1,
      spent: def.cost,
      builtClock: s.clock,
      pool: def.jackpot && !def.jackpot.network ? def.jackpot.seed : 0,
      dealer: null,
      stats: { rounds: 0, handle: 0, paid: 0, rev: 0, tHandle: 0, tPaid: 0, tRev: 0, hourNet: 0 },
      last: null,
      lastClock: -1e9,
    };
    State.hydrate(it);
    return it;
  };

  /** Prehodni (neshranjeni) podatki naprave. */
  State.hydrate = function (it) {
    const def = CFG.ITEMS[it.type];
    it.seats = new Array(def.seats || 0).fill(null);
    it.seatAcc = new Array(def.seats || 0).fill(0);
    it.roundAcc = 0;
    it.booked = null;
    it.status = '';
    it.active = false;
    it.queue = [];
    if (it.floor === undefined) it.floor = 0;
  };

  State.item = function (s, uid) {
    if (uid == null) return null;
    if (!s._itemMap || s._itemMapVer !== s._gridVer || s._itemMapLen !== s.items.length) {
      s._itemMap = new Map();
      s.items.forEach((i) => s._itemMap.set(i.uid, i));
      s._itemMapVer = s._gridVer;
      s._itemMapLen = s.items.length;
    }
    return s._itemMap.get(uid) || null;
  };

  State.staff = (s, uid) => s.staff.find((x) => x.uid === uid) || null;

  State.levelFor = function (prestige) {
    let L = CFG.LEVELS[0];
    CFG.LEVELS.forEach((l) => {
      if (prestige >= l.prestige) L = l;
    });
    return L;
  };

  State.sellValue = function (s, it) {
    const ageDays = (s.clock - it.builtClock) / 1440;
    const f = Math.max(0.35, 0.7 - 0.04 * ageDays);
    return Math.round(it.spent * f);
  };

  State.upkeepOf = (it) => CFG.ITEMS[it.type].upkeep * (1 + 0.1 * (it.level - 1));
  State.appealOf = (it) => (CFG.ITEMS[it.type].appeal || 0) * (1 + 0.35 * (it.level - 1));

  /** Izpeljane vrednosti (prestiž, raven, kapacitete, tveganje). Kliče se ob spremembah. */
  State.derive = function (s) {
    const d = {
      prestige: 0, seats: 0, tilesOwned: 0, tilesUsed: 0, appeal: 0, assets: 0,
      liveTables: 0, rooms: 0, suites: 0, kitchens: 0, receptions: 0, premium: 0, baccarat: 0,
      diningSeats: 0, maxSingle: 0, maxSingleName: '', poolTotal: 0, decorByZone: {}, hasVip: false,
      rent: 0, upkeep: 0, wages: 0, toilets: 0, cashPoints: 0, atms: 0, cashiers: 0, wellness: 0, bars: 0, lounges: 0,
      upgrades: 0, floorsOpen: 1,
    };
    s.zones.forEach((id) => {
      const z = Grid.zoneById(id);
      d.tilesOwned += z.w * z.h;
      d.rent += z.rent;
      if (z.kind === 'vip') d.hasVip = true;
    });
    s.items.forEach((it) => {
      const def = CFG.ITEMS[it.type];
      const z = Grid.zoneAt(it.x, it.y, it.floor);
      const vipMul = z && z.kind === 'vip' && def.game ? 1.5 : 1;
      d.prestige += def.prestige * (1 + 0.25 * (it.level - 1)) * vipMul;
      d.tilesUsed += def.size[0] * def.size[1];
      d.assets += State.sellValue(s, it);
      d.upkeep += State.upkeepOf(it);
      if (def.game) {
        d.seats += def.seats;
        d.appeal += State.appealOf(it) * def.seats;
        const exposure = Math.min(def.maxBet * CT.Prob.maxRet(def), def.maxWin || Infinity);
        if (exposure > d.maxSingle) { d.maxSingle = exposure; d.maxSingleName = def.name; }
        if (def.jackpot && !def.jackpot.network) {
          d.poolTotal += it.pool;
          if (it.pool > d.maxSingle) { d.maxSingle = it.pool; d.maxSingleName = def.name + ' (jackpot)'; }
        }
      }
      if (def.needsDealer) d.liveTables++;
      if (def.game === 'baccarat') d.baccarat++;
      if (def.cat === 'slot3' || def.cat === 'ultra') d.premium++;
      if (it.type === 'room') d.rooms++;
      if (it.type === 'suite') d.suites++;
      if (it.type === 'kitchen') d.kitchens++;
      if (it.type === 'reception') d.receptions++;
      if (def.service === 'meal' || def.service === 'drink') d.diningSeats += def.seats;
      if (def.service === 'wc') d.toilets++;
      if (it.type === 'atm') d.atms++;
      if (it.type === 'cashier') d.cashiers++;
      if (def.service === 'cash') d.cashPoints++;
      if (def.group === 'wellness') d.wellness += def.seats;
      if (def.waiterBase) d.bars++;
      if (def.service === 'rest') d.lounges++;
      d.upgrades += it.level - 1;
      if (def.mood && z) d.decorByZone[z.id] = (d.decorByZone[z.id] || 0) + def.mood * (1 + 0.25 * (it.level - 1));
    });
    const count = (role) => s.staff.filter((x) => x.role === role).length;
    d.cooks = count('cook');
    d.receptionists = count('receptionist');
    d.waiters = count('waiter');
    d.techs = count('technician');
    d.cashierStaff = count('cashier');
    d.floorsOpen = CFG.FLOORS.filter((f) => Grid.floorOpen(s, f.id)).length;
    d.dealers = count('dealer');
    s.staff.forEach((st) => (d.wages += CFG.STAFF[st.role].tiers[st.tier].wage));
    d.kitchenOk = d.kitchens > 0 && d.cooks > 0 && !s.unpaid;
    d.hotelOk = d.receptions > 0 && d.receptionists > 0 && !s.unpaid;
    if (CT.Tiles) CT.Tiles.derive(s, d);
    // razčlenitev prestiža (za okno »Pot do vrha«)
    d.pDev = d.prestige;
    d.pTiles = d.tilePrestige || 0;
    d.pZones = s.zones.length * 4;
    d.pRep = Math.max(0, s.reputation - 50) * 0.4;
    // druge lokacije (v3.7): prestiž in oprema se seštevata, raven je ena za celotno podjetje
    const oth = CT.Sites ? CT.Sites.others(s) : { prestige: 0, assets: 0 };
    d.pSites = oth.prestige;
    d.otherAssets = oth.assets;
    d.assets += oth.assets;
    d.pAch = (s.stats && s.stats.achPrestige) || 0; // v5.4: nagrade dosežkov
    d.prestige += d.pTiles + d.pZones + d.pRep + d.pSites + d.pAch;
    const L = State.levelFor(d.prestige);
    d.level = L.lvl;
    d.levelName = L.name;
    const next = CFG.LEVELS.find((l) => l.lvl === L.lvl + 1);
    d.nextLevel = next || null;
    d.levelProgress = next ? (d.prestige - L.prestige) / (next.prestige - L.prestige) : 1;
    d.creditLimit = Math.round((25000 + d.assets * 0.6) / 1000) * 1000;
    s.d = d;

    if (d.level > s.maxLevel) {
      const prev = s.maxLevel;
      s.maxLevel = d.level;
      if (s._ready) CT.Events.emit('levelup', { level: d.level, name: d.levelName, prev });
    }
    return d;
  };

  /** Raven, ki odklepa vsebino (dosežena raven se ne izgubi). */
  State.unlockLevel = (s) => Math.max(s.maxLevel, s.d ? s.d.level : 1);

  CT.State = State;
})(window.CT);

