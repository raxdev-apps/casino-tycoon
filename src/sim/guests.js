/* =========================================================================
 * CASINO TYCOON — gostje: prihod, odločanje, potrebe, razpoloženje, odhod
 * Stanja: arrive → seek → walk → play / eat / use / sleep → … → leave → gone
 * Potrebe: lakota, energija, toaleta, gotovina (rezerva na bankomatu/blagajni).
 * Gostje se med nadstropji vozijo z dvigalom.
 * ========================================================================= */
(function (CT) {
  'use strict';
  const CFG = CT.CFG;
  const U = CT.U;
  const Grid = CT.Grid;
  const State = CT.State;
  const Ev = CT.Events;

  const SPEED = 0.34; // polj na igralno minuto
  const LIFT_MIN = 1.2; // vožnja z dvigalom (igralne minute)
  const SKINS = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac', '#d9a066'];
  const G = {};

  G.profile = (g) => CFG.PROFILES[g.type];

  function bubble(g, icon, secs) {
    g.bubble = { icon, t: secs || 3 };
  }

  /* ------------------------- Prihod ------------------------- */

  G.spawnTick = function (s, gm) {
    const d = s.d;
    if (d.seats === 0) return;
    const hour = Math.floor(s.clock / 60) % 24;
    const cap = Math.round(d.seats * 1.5 + d.diningSeats * 0.5 + d.wellness * 0.6 + d.lounges * 2 + 4);
    if (s.guests.length >= cap) return;
    const wd = U.gameDate(U.dayOf(s.clock)).getDay();
    const mod = CT.Sites ? CT.Sites.mods(s) : { traffic: 1 };
    const rate = mod.traffic * CFG.TRAFFIC[hour] * CFG.WEEKDAY_TRAFFIC[wd] *
      (3 + 1.7 * Math.sqrt(d.seats) + d.appeal * 0.06) *
      (0.45 + s.reputation / 100) *
      (1 + 0.12 * (d.level - 1)) *
      (1 + Math.min(0.6, d.upgrades * 0.025)) *
      (d.hotelOk ? 1.15 : 1) *
      (d.wellness ? 1.1 : 1) *
      (s.stats.hype > 0 ? 1.35 : 1) *
      (CT.Arena && CT.Arena.live(s) ? 1.15 : 1) *
      (CT.Venue && CT.Venue.live(s) ? (s.stats.event.boost || 1.2) : 1);
    s.spawnAcc += (rate * gm) / 60;
    while (s.spawnAcc >= 1) {
      s.spawnAcc -= 1;
      if (s.guests.length < cap) G.spawn(s);
    }
  };

  G.spawn = function (s, forceType) {
    const d = s.d;
    const lvl = State.unlockLevel(s);
    const w = {
      tourist: 60,
      enthusiast: 32,
      highroller: lvl >= 2 ? 5 + d.liveTables * 2.5 + d.rooms * 2.5 + d.premium * 0.8 + (d.hasVip ? 3 : 0) + d.cashiers * 2 + d.wellness * 0.4 : 0,
      whale: lvl >= 3 ? 0.6 + d.suites * 3 + (d.hasVip ? 2 : 0) + d.baccarat * 2 + (d.rooms ? 0.5 : 0) + d.wellness * 0.35 : 0,
    };
    const mod = CT.Sites ? CT.Sites.mods(s) : { vip: 1, whale: 1, bank: 1 };
    w.highroller *= mod.vip;
    w.whale *= mod.whale;
    const type = forceType || U.pickWeighted(Object.keys(w), (k) => w[k]);
    const prof = CFG.PROFILES[type];
    const E = CFG.ENTRANCE;
    const g = {
      id: s.nextGid++,
      type,
      floor: 0,
      x: E.x + 0.5 + U.rand(-0.2, 0.2),
      y: E.y + 2.9,
      path: [{ x: E.x, y: E.y }],
      next: null,
      lift: 0,
      state: 'arrive',
      intent: null,
      bankroll: Math.round(U.randRange(prof.bankroll) * mod.bank),
      mood: U.rand(60, 76),
      hunger: U.rand(5, 45),
      energy: U.rand(70, 100),
      bladder: U.rand(0, 40),
      smoker: U.chance(0.28),
      urge: U.rand(0, 50),
      stayLeft: U.randRange(prof.stay),
      risk: U.randRange(prof.risk),
      riskApp: U.rng(),
      target: null,
      seatIdx: -1,
      sessionLeft: 0,
      wait: 0,
      timer: 0,
      bubble: null,
      status: 'Prihaja v kazino',
      streak: 0,
      room: null,
      hidden: false,
      lastItem: null,
      skin: U.pick(SKINS),
      phase: U.rng() * 6,
      wonTotal: 0,
      relaxed: 0,
      rests: 0,
      served: -1e9,
    };
    // rezerva denarja: manjši gostje na bankomatu, veliki na blagajni (kreditna linija)
    const big = type === 'highroller' || type === 'whale';
    g.reserve = Math.round(g.bankroll * (big ? U.rand(0.8, 2) : U.rand(0.3, 1)));
    g.bigReserve = big;
    // Hotelski gostje: rezervacija sobe, večji bankroll in daljši obisk
    if (d.hotelOk && (big || (type === 'enthusiast' && U.chance(0.25)))) {
      const want = type === 'whale' ? ['suite', 'room'] : type === 'highroller' ? ['room', 'suite'] : ['room'];
      for (const kind of want) {
        const r = s.items.find((it) => it.type === kind && !it.booked && Grid.floorOpen(s, it.floor));
        if (r) {
          r.booked = g.id;
          g.room = r.uid;
          g.bankroll = Math.round(g.bankroll * (kind === 'suite' ? 2 : 1.5));
          g.stayLeft *= 1.8;
          break;
        }
      }
    }
    g.start = g.bankroll;
    s.guests.push(g);
    s.stats.guestsTotal++;
    s.finance.dayGuests = (s.finance.dayGuests || 0) + 1;
    return g;
  };

  /* ------------------------- Pomožne ------------------------- */

  function releaseSeat(s, g) {
    if (g.target != null) {
      const it = State.item(s, g.target);
      if (it && g.seatIdx >= 0 && it.seats[g.seatIdx] === g.id) it.seats[g.seatIdx] = null;
      if (it && it.queue) {
        const qi = it.queue.indexOf(g.id);
        if (qi >= 0) it.queue.splice(qi, 1);
      }
    }
    g.target = null;
    g.seatIdx = -1;
    g.queued = false;
  }
  G.releaseSeat = releaseSeat;

  function releaseRoom(s, g) {
    if (g.room != null) {
      const r = State.item(s, g.room);
      if (r && r.booked === g.id) r.booked = null;
    }
    g.room = null;
  }

  /** Ponastavi gosta na odločanje (npr. ko je naprava prodana ali premaknjena). */
  G.reset = function (s, g, loseRoom) {
    releaseSeat(s, g);
    if (loseRoom) releaseRoom(s, g);
    if (g.hidden || g.lift > 0) {
      g.hidden = false;
      g.lift = 0;
      if (g.next) { g.floor = g.next.floor; g.next = null; }
      const n = Grid.nearestWalkable(s, g.floor, Math.floor(g.x), Math.floor(g.y));
      if (n) { g.x = n.x + 0.5; g.y = n.y + 0.5; }
    }
    g.next = null;
    g.path = [];
    if (g.state !== 'leave' && g.state !== 'arrive') g.state = 'seek';
  };

  /** Pot do polja v nadstropju floor; po potrebi prek dvigala. */
  function routeTo(s, g, floor, tile, ax, ay) {
    const sx = Math.floor(g.x), sy = Math.floor(g.y);
    g.next = null;
    if (floor === g.floor) {
      const p = Grid.findPath(s, g.floor, sx, sy, tile.x, tile.y);
      if (!p) return false;
      if (!p.length) p.push({ x: tile.x, y: tile.y });
      if (ax !== undefined) {
        p[p.length - 1].ax = ax;
        p[p.length - 1].ay = ay;
      }
      g.path = p;
      g.dest = { floor, x: tile.x, y: tile.y, ax, ay };
      return true;
    }
    if (!Grid.floorOpen(s, floor) || !Grid.floorOpen(s, g.floor)) return false;
    const L = CFG.ELEVATOR;
    const p = Grid.findPath(s, g.floor, sx, sy, L.x, L.y);
    if (!p) return false;
    if (!p.length) p.push({ x: L.x, y: L.y });
    g.path = p;
    g.dest = { floor: g.floor, x: L.x, y: L.y };
    g.next = { floor, x: tile.x, y: tile.y, ax, ay };
    return true;
  }
  G.routeTo = routeTo;

  function moveAlong(s, g, gm) {
    if (g.lift > 0) {
      g.lift -= gm;
      if (g.lift > 0) return 'moving';
      g.hidden = false;
      const nx = g.next;
      // v5.4: gost je bil med vožnjo z dvigalom ponastavljen (npr. prodaja/premik naprave) — izstopi v isti etaži
      if (!nx) { g.lift = 0; g.x = CFG.ELEVATOR.x + 0.5; g.y = CFG.ELEVATOR.y + 0.5; return 'blocked'; }
      g.floor = nx.floor;
      g.x = CFG.ELEVATOR.x + 0.5;
      g.y = CFG.ELEVATOR.y + 0.5;
      g.next = null;
      return routeTo(s, g, nx.floor, nx, nx.ax, nx.ay) ? 'moving' : 'blocked';
    }
    let dist = SPEED * gm * (g.type === 'whale' ? 0.85 : 1);
    if (g.path.length && g.dest) {
      const n = g.path[0];
      if (Grid.inBounds(n.x, n.y) && !Grid.isWalkable(s, n.x, n.y, g.floor)) {
        const nx = g.next;
        const d = g.dest;
        const ok = nx ? routeTo(s, g, nx.floor, nx, nx.ax, nx.ay) : routeTo(s, g, d.floor, d, d.ax, d.ay);
        if (!ok) { g.path = []; return 'blocked'; }
      }
    }
    while (dist > 0 && g.path.length) {
      const n = g.path[0];
      const tx = n.ax !== undefined ? n.ax : n.x + 0.5;
      const ty = n.ay !== undefined ? n.ay : n.y + 0.5;
      const dx = tx - g.x, dy = ty - g.y;
      const L = Math.hypot(dx, dy);
      if (L <= dist) {
        g.x = tx; g.y = ty;
        g.path.shift();
        dist -= L;
      } else {
        g.x += (dx / L) * dist;
        g.y += (dy / L) * dist;
        dist = 0;
      }
    }
    if (g.path.length) return 'moving';
    if (g.next) {
      g.lift = LIFT_MIN;
      g.hidden = true;
      return 'moving';
    }
    return 'arrived';
  }

  /** Velikost stave: delež bankrolla, zaokrožen in omejen z limiti mize in profila. */
  G.betFor = function (g, def) {
    const prof = G.profile(g);
    let b = g.bankroll * g.risk;
    const hi = Math.min(def.maxBet, prof.maxBet);
    b = U.clamp(b, def.minBet, hi);
    const step = b < 5 ? 0.5 : b < 50 ? 1 : b < 500 ? 5 : b < 5000 ? 25 : 100;
    b = Math.max(def.minBet, Math.round(b / step) * step);
    return Math.min(b, hi);
  };

  function operational(s, it) {
    return !CT.Sim.reason(s, it) && Grid.floorOpen(s, it.floor);
  }

  function distCost(g, it) {
    const d = Math.abs(it.x - Math.floor(g.x)) + Math.abs(it.y - Math.floor(g.y));
    return 1 + (d + (it.floor !== g.floor ? 14 : 0)) * 0.04;
  }

  function freeSeats(it) {
    const free = [];
    it.seats.forEach((v, i) => { if (v === null) free.push(i); });
    return free;
  }

  /** Zasede sedež in usmeri gosta tja. */
  function claim(s, g, it, idx, intent, status) {
    const seat = Grid.seats(it)[idx];
    it.seats[idx] = g.id;
    g.target = it.uid;
    g.seatIdx = idx;
    if (!routeTo(s, g, it.floor, seat, seat.ax, seat.ay)) {
      releaseSeat(s, g);
      return false;
    }
    g.intent = intent;
    g.state = 'walk';
    g.status = status;
    return true;
  }

  /* ------------------------- Odločanje ------------------------- */

  function leave(s, g, icon, text, reasonKey) {
    releaseSeat(s, g);
    releaseRoom(s, g);
    if (g.hidden || g.lift > 0) G.reset(s, g, true);
    g.state = 'leave';
    g.status = text;
    bubble(g, icon, 4);
    const E = CFG.ENTRANCE;
    if (!routeTo(s, g, 0, E)) {
      g.floor = 0;
      g.next = null;
      g.path = [{ x: E.x, y: E.y }];
    }
    g.exiting = false;
    s.reputation = U.clamp(s.reputation + (g.mood - s.reputation) * 0.035, 0, 100);
    s.stats.left[reasonKey] = (s.stats.left[reasonKey] || 0) + 1;
    return true;
  }

  function goPlay(s, g) {
    const prof = G.profile(g);
    const desired = g.bankroll * g.risk;
    const cands = [];
    for (const it of s.items) {
      const def = CFG.ITEMS[it.type];
      if (!def.game) continue;
      if (def.minBet > prof.maxBet || def.minBet > g.bankroll * 0.3) continue;
      if (!operational(s, it)) continue;
      const free = it.queue && it.queue.length ? [] : freeSeats(it);
      const canQueue = !free.length && CT.Queue && CT.Queue.canJoin(it);
      if (!free.length && !canQueue) continue;
      let w = (prof.prefs[def.cat] || 0) * State.appealOf(it);
      if (w <= 0) continue;
      const z = Grid.zoneAt(it.x, it.y, it.floor);
      if (z && z.kind === 'vip' && (g.type === 'highroller' || g.type === 'whale')) w *= 1.6;
      if (z && z.kind === 'arena' && CT.Arena) {
        // med prenosom tekme vsi hočejo v areno; brez platna so športni terminali manj zanimivi
        if (CT.Arena.live(s)) w *= def.cat === 'sport' ? 2.2 : 1.35;
        else if (def.cat === 'sport' && !CT.Arena.screens(s)) w *= 0.6;
      }
      if (def.maxBet < desired) w *= U.clamp(def.maxBet / desired, 0.15, 1);
      if (it.uid === g.lastItem) w *= 0.3;
      if (canQueue) w *= 0.55;
      w /= distCost(g, it);
      cands.push({ it, free, w, queue: canQueue });
    }
    for (let tries = 0; tries < 3 && cands.length; tries++) {
      const c = U.pickWeighted(cands, (x) => x.w);
      if (!c) return false;
      if (c.queue) {
        if (CT.Queue.join(s, g, c.it)) return true;
      } else if (claim(s, g, c.it, U.pick(c.free), 'play', 'Gre igrat: ' + CFG.ITEMS[c.it.type].name)) return true;
      cands.splice(cands.indexOf(c), 1);
    }
    return false;
  }

  /** Splošna storitev (hrana, WC, bankomat, lounge, wellness). */
  function goService(s, g, accept, weight, status) {
    const cands = [];
    for (const it of s.items) {
      const def = CFG.ITEMS[it.type];
      if (!def.service || !accept(def, it) || !operational(s, it)) continue;
      const free = freeSeats(it);
      if (!free.length) continue;
      cands.push({ it, free, w: (weight ? weight(def, it) : 1) / distCost(g, it) });
    }
    for (let tries = 0; tries < 2 && cands.length; tries++) {
      const c = U.pickWeighted(cands, (x) => x.w);
      if (!c) return false;
      const def = CFG.ITEMS[c.it.type];
      const intent = def.service === 'meal' || def.service === 'drink' ? 'eat' : 'use';
      if (claim(s, g, c.it, U.pick(c.free), intent, typeof status === 'function' ? status(def) : status)) return true;
      cands.splice(cands.indexOf(c), 1);
    }
    return false;
  }

  function goSleep(s, g) {
    const r = State.item(s, g.room);
    if (!r || !s.d.hotelOk || r.seats[0] != null) return false;
    if (!claim(s, g, r, 0, 'sleep', 'Gre v hotelsko sobo')) return false;
    bubble(g, '😴', 3);
    return true;
  }

  function wander(s, g) {
    if (g.state !== 'wander') g.wait = 0;
    g.state = 'wander';
    g.status = 'Išče prosto mesto';
    g.reseek = U.rand(4, 8);
    bubble(g, '🔍', 2.5);
    const fx = Math.floor(g.x), fy = Math.floor(g.y);
    for (let i = 0; i < 8; i++) {
      const tx = fx + U.randInt(-3, 3), ty = fy + U.randInt(-3, 3);
      if (Grid.isWalkable(s, tx, ty, g.floor) && routeTo(s, g, g.floor, { x: tx, y: ty })) return;
    }
  }

  function minAffordable(s, g) {
    const prof = G.profile(g);
    let m = Infinity;
    s.items.forEach((it) => {
      const def = CFG.ITEMS[it.type];
      if (def.game && def.minBet <= prof.maxBet) m = Math.min(m, def.minBet);
    });
    return m;
  }

  const isWellness = (def) => def.group === 'wellness';

  G.decide = function (s, g) {
    const prof = G.profile(g);
    const d = s.d;
    // 1) gotovina: rezerva na bankomatu / blagajni
    if (g.bankroll < minAffordable(s, g) || g.bankroll < g.start * 0.06) {
      if (g.reserve > 0 && goService(s, g, (def, it) => def.service === 'cash' && (!g.bigReserve || it.type === 'cashier' || g.reserve < 3000),
        (def) => (def.staffRole ? 2 : 1), (def) => (def.staffRole ? 'Gre na blagajno' : 'Gre na bankomat'))) return true;
      return leave(s, g, '💸', 'Zmanjkalo denarja', 'broke');
    }
    if (g.bankroll > g.start * prof.winGoal && U.chance(0.4)) return leave(s, g, '😎', 'Odhaja z dobitkom', 'winner');
    // 2) toaleta
    if (g.bladder > 70) {
      if (goService(s, g, (def) => def.service === 'wc', null, 'Gre na stranišče')) return true;
      g.status = 'Išče stranišče';
      bubble(g, '🚻', 2.5);
      g.mood -= 4;
    }
    // 2b) kadilci: pavza v kadilnici
    if (g.smoker && g.urge > 70 && g.state !== 'play') {
      if (goService(s, g, (def) => def.service === 'smoke', (def) => (def.spend && (g.type === 'highroller' || g.type === 'whale') ? 3 : 1),
        (def) => (def.spend ? 'Gre v cigar lounge' : 'Gre v kadilnico'))) return true;
      if (g.urge > 85) {
        g.status = 'Išče kadilnico';
        bubble(g, '🚬', 2.5);
        g.mood -= 3;
        if (g.urge > 140) g.stayLeft -= 20;
      }
    }
    // 3) utrujenost in konec obiska
    if (g.energy < 22 || g.stayLeft <= 0) {
      if (g.room != null && d.hotelOk && goSleep(s, g)) return true;
      if (g.energy < 22 && g.rests < 2 && goService(s, g, (def) => def.service === 'rest', null, 'Gre počivat v lounge')) return true;
      return g.energy < 22 ? leave(s, g, '🥱', 'Utrujen — gre domov', 'tired') : leave(s, g, '👋', 'Konec obiska', 'done');
    }
    // 4) lakota
    if (g.hunger > 65) {
      if (goService(s, g, (def) => (def.service === 'meal' || def.service === 'drink'),
        (def) => (def.service === 'meal' ? (g.hunger > 75 ? 3 : 1.5) : 1),
        (def) => (def.service === 'meal' ? 'Gre jest' : 'Gre na pijačo'))) return true;
      g.status = 'Lačen';
      bubble(g, '🍔', 2.5);
      g.mood -= 3;
    }
    // 5) wellness za hotelske goste in velike igralce
    const wellnessGuest = g.room != null || g.type === 'highroller' || g.type === 'whale';
    if (d.wellness > 0 && wellnessGuest && s.clock - g.relaxed > 240 && U.chance(0.14)) {
      if (goService(s, g, isWellness, (def) => (def.service === 'spa' && g.type === 'whale' ? 3 : 1),
        (def) => (def.service === 'swim' ? 'Gre v bazen' : def.service === 'spa' ? 'Gre v spa' : 'Gre na ležalnik'))) return true;
    }
    // 6) kratek počitek v loungeu
    if (g.energy < 45 && g.rests < 2 && U.chance(0.3)) {
      if (goService(s, g, (def) => def.service === 'rest', null, 'Gre počivat v lounge')) return true;
    }
    if (goPlay(s, g)) return true;
    wander(s, g);
    return false;
  };

  /* ------------------------- Posodobitev ------------------------- */

  G.update = function (s, g, gm) {
    const prof = G.profile(g);
    if (g.bubble) {
      g.bubble.t -= gm / 4;
      if (g.bubble.t <= 0) g.bubble = null;
    }
    if (g.state !== 'sleep' && g.state !== 'leave') {
      g.hunger += (prof.hungerRate * gm) / 60;
      g.energy -= (prof.energyRate * gm) / 60;
      g.bladder += (7 * gm) / 60;
      if (g.smoker) g.urge = (g.urge || 0) + (11 * gm) / 60;
      g.stayLeft -= gm;
      let dm = 0;
      if (g.hunger > 70) dm -= 12;
      if (g.energy < 25) dm -= 8;
      if (g.bladder > 85) dm -= s.d.toilets ? 6 : 16;
      if (g.smoker && g.urge > 90) dm -= 10;
      if (g.state === 'wander') dm -= 32;
      if (g.state === 'queue') dm -= 6;
      if (g.state === 'play' || g.state === 'eat' || g.state === 'use') {
        const it = State.item(s, g.target);
        dm += 2 + (it ? (it.level - 1) * 1.5 + (CFG.ITEMS[it.type].love || 0) : 0);
      }
      if (g.bankroll < g.start * 0.3) dm -= 4;
      const z = Grid.zoneAt(Math.floor(g.x), Math.floor(g.y), g.floor);
      if (z && s.d.decorByZone[z.id]) dm += Math.min(6, s.d.decorByZone[z.id]);
      if (z && s.d.floorByZone && s.d.floorByZone[z.id]) dm += Math.min(4, s.d.floorByZone[z.id]);
      g.mood = U.clamp(g.mood + (dm * gm) / 60, 0, 100);
      if (g.mood <= 6) {
        leave(s, g, '😠', 'Nezadovoljen — odhaja', 'angry');
        return;
      }
    }

    switch (g.state) {
      case 'arrive': {
        if (moveAlong(s, g, gm) !== 'moving') {
          g.state = 'seek';
          g.dest = null;
        }
        break;
      }
      case 'seek':
        G.decide(s, g);
        break;

      case 'walk': {
        const it = State.item(s, g.target);
        if (!it || it.seats[g.seatIdx] !== g.id) { G.reset(s, g, false); break; }
        const r = moveAlong(s, g, gm);
        if (r === 'blocked') { G.reset(s, g, false); break; }
        if (r === 'arrived') arrive(s, g, it);
        break;
      }

      case 'queue':
        if (CT.Queue) CT.Queue.update(s, g, gm, moveAlong);
        break;

      case 'play': {
        const it = State.item(s, g.target);
        if (!it) { G.reset(s, g, false); break; }
        g.sessionLeft -= gm;
        const def = CFG.ITEMS[it.type];
        if (it.status) {
          g.wait += gm;
          g.status = 'Čaka: ' + it.status;
          if (g.wait > 3 && !g.bubble) bubble(g, '❗', 2);
          if (g.wait > 25) { g.mood -= 10; releaseSeat(s, g); g.state = 'seek'; }
          break;
        }
        g.wait = 0;
        g.status = 'Igra: ' + def.name;
        const bet = G.betFor(g, def);
        const needsFood = g.hunger > 78 && s.d.diningSeats > 0;
        const needsWc = g.bladder > 85 && s.d.toilets > 0;
        if (g.broke || g.bankroll < bet || g.sessionLeft <= 0 || needsFood || needsWc || g.energy < 20 || g.stayLeft <= 0 ||
          (g.bankroll > g.start * prof.winGoal && U.chance(0.03 * gm))) {
          g.broke = false;
          g.lastItem = it.uid;
          releaseSeat(s, g);
          g.state = 'seek';
        }
        break;
      }

      case 'eat':
      case 'use': {
        g.timer -= gm;
        if (g.useKind === 'swim' || g.useKind === 'spa' || g.useKind === 'sun') g.energy = Math.min(100, g.energy + (gm * 30) / 60);
        if (g.useKind === 'rest') g.energy = Math.min(100, g.energy + (gm * 55) / 60);
        if (g.timer <= 0) finishUse(s, g);
        break;
      }

      case 'sleep': {
        g.timer -= gm;
        g.energy = Math.min(100, g.energy + (gm * 100) / 300);
        if (g.timer <= 0) {
          g.hidden = false;
          g.energy = 100;
          g.hunger = Math.min(g.hunger, 50);
          g.mood = Math.min(100, g.mood + 15);
          g.stayLeft = Math.max(g.stayLeft, 0) + U.rand(180, 300);
          bubble(g, '☀️', 3);
          releaseSeat(s, g);
          g.state = 'seek';
        }
        break;
      }

      case 'wander': {
        g.wait += gm;
        g.reseek -= gm;
        if (g.path.length || g.lift > 0) moveAlong(s, g, gm);
        if (g.wait > prof.patience) {
          leave(s, g, '😠', 'Ni prostih mest — odhaja', 'noSeat');
          break;
        }
        if (g.reseek <= 0 && g.lift <= 0) {
          const w = g.wait;
          if (G.decide(s, g)) g.wait = 0;
          else g.wait = w;
        }
        break;
      }

      case 'leave': {
        if (moveAlong(s, g, gm) !== 'moving') {
          if (g.floor !== 0) {
            // dvigalo je izginilo — gost gre naravnost ven
            g.floor = 0;
            g.x = CFG.ENTRANCE.x + 0.5;
            g.y = CFG.ENTRANCE.y + 0.5;
          }
          if (!g.exiting) {
            g.exiting = true;
            g.dest = null;
            g.path = [{ x: CFG.ENTRANCE.x, y: CFG.ENTRANCE.y + 3, ax: CFG.ENTRANCE.x + 0.5, ay: CFG.ENTRANCE.y + 3.2 }];
          } else {
            g.state = 'gone';
          }
        }
        break;
      }
      default:
        break;
    }
  };

  function revenue(s, it, cat, amount) {
    CT.Econ.book(s, cat, amount);
    it.stats.rev += amount;
    it.stats.tRev += amount;
    it.stats.hourNet += amount;
  }

  function arrive(s, g, it) {
    const def = CFG.ITEMS[it.type];
    const prof = G.profile(g);
    g.dest = null;
    g.wait = 0;
    if (g.intent === 'play') {
      g.state = 'play';
      g.sessionLeft = U.rand(25, 100) * (1 + 0.15 * (it.level - 1));
      Ev.emit(def.needsDealer ? 'buyin' : 'cashin', { item: it, guest: g });
    } else if (g.intent === 'eat') {
      g.state = 'eat';
      g.useKind = def.service;
      g.timer = def.dur;
      const spend = Math.round(U.randRange(def.spend) * prof.spendMul * (def.gala && CT.Venue && CT.Venue.gala(s) ? 2 : 1));
      CT.Econ.book(s, 'foodCost', -spend * def.costRatio);
      revenue(s, it, 'food', spend);
      it.stats.hourNet -= spend * def.costRatio;
      it.stats.rev -= spend * def.costRatio;
      it.stats.tRev -= spend * def.costRatio;
      g.status = def.service === 'meal' ? 'Je' : 'Na pijači';
      g.bladder += 20;
      bubble(g, def.service === 'meal' ? '🍽️' : '🍸', 3);
    } else if (g.intent === 'use') {
      g.state = 'use';
      g.useKind = def.service;
      g.timer = def.dur * U.rand(0.8, 1.2);
      if (def.service === 'wc') {
        g.hidden = true;
        g.status = 'Na stranišču';
      } else if (def.service === 'cash') {
        g.status = it.type === 'atm' ? 'Dviga gotovino' : 'Na blagajni';
        bubble(g, '💳', 2);
      } else if (def.service === 'smoke') {
        g.status = def.spend ? 'Kadi cigaro' : 'Na pavzi za cigareto';
        bubble(g, def.spend ? '🚬' : '🚬', 2.5);
        if (def.spend) revenue(s, it, 'smoke', Math.round(U.randRange(def.spend) * prof.spendMul));
      } else if (def.service === 'rest') {
        g.status = 'Počiva v loungeu';
        g.rests++;
        bubble(g, '🛋️', 2.5);
      } else {
        const spend = Math.round(U.randRange(def.spend) * prof.spendMul);
        revenue(s, it, 'wellness', spend);
        g.relaxed = s.clock;
        g.status = def.service === 'swim' ? 'Plava v bazenu' : def.service === 'spa' ? 'V spa centru' : 'Sonči se';
        bubble(g, def.service === 'swim' ? '🏊' : def.service === 'spa' ? '💆' : '😎', 3);
      }
    } else if (g.intent === 'sleep') {
      g.state = 'sleep';
      g.hidden = true;
      g.timer = U.rand(300, 420);
      g.status = 'Spi v hotelu';
      revenue(s, it, 'hotel', def.nightly);
      Ev.emit('float', { x: g.x, y: g.y, floor: g.floor, z: 30, text: U.money(def.nightly, { sign: true }) + ' nočitev', color: '#7ee8c7' });
    }
  }

  function finishUse(s, g) {
    const it = State.item(s, g.target);
    const k = g.useKind;
    if (g.state === 'eat') {
      g.hunger = Math.max(0, g.hunger - (k === 'meal' ? 70 : 25));
      g.mood = Math.min(100, g.mood + 12);
      g.stayLeft += 30;
      bubble(g, '😊', 2);
    } else if (k === 'wc') {
      g.bladder = 0;
      g.hidden = false;
      g.mood = Math.min(100, g.mood + 4);
    } else if (k === 'cash') {
      const amount = g.reserve;
      g.bankroll += amount;
      g.start += amount * 0.5;
      g.reserve = 0;
      g.mood = Math.min(100, g.mood + 5);
      if (it && it.type === 'atm') {
        const def = CFG.ITEMS.atm;
        const fee = Math.round(def.fee[0] + amount * def.fee[1]);
        revenue(s, it, 'atm', fee);
      }
      bubble(g, '💵', 2.5);
    } else if (k === 'smoke') {
      g.urge = 0;
      g.mood = Math.min(100, g.mood + (it && CFG.ITEMS[it.type].spend ? 16 : 9));
      g.stayLeft += it && CFG.ITEMS[it.type].spend ? 40 : 15;
    } else if (k === 'rest') {
      g.mood = Math.min(100, g.mood + 8);
      g.stayLeft += 25;
    } else {
      g.mood = Math.min(100, g.mood + 14);
      g.stayLeft += 45;
      bubble(g, '✨', 2.5);
    }
    g.useKind = null;
    releaseSeat(s, g);
    g.state = 'seek';
  }

  G.bubble = bubble;
  CT.Guests = G;
})(window.CT);

