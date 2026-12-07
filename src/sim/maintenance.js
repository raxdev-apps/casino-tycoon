/* =========================================================================
 * CASINO TYCOON — okvare naprav in serviser
 *
 * Avtomati in ETG naprave se z uporabo obrabljajo. Vsako uro obstaja majhna
 * verjetnost okvare, ki raste z obrabo (ure delovanja od zadnjega servisa)
 * in pada z nadgradnjo. Ob okvari gostje vstanejo, pokliče se serviser:
 *   čakanje (prihod) → hoja do naprave → popravilo → račun → odhod.
 * Igralec lahko plača ekspresni servis (hitreje, dražje) ali vnaprej
 * opravi preventivni servis, ki ponastavi obrabo.
 * ========================================================================= */
(function (CT) {
  'use strict';
  const CFG = CT.CFG;
  const U = CT.U;
  const Grid = CT.Grid;
  const State = CT.State;
  const Econ = CT.Econ;
  const Ev = CT.Events;

  const M = {};
  const TECH_SPEED = 0.42; // polj na igralno minuto
  const TECH_NAMES = ['Franc', 'Bojan', 'Marko', 'Igor', 'Darko', 'Stane', 'Zoran', 'Boris'];

  M.canBreak = (def) => def.game && !def.needsDealer;

  /** Verjetnost okvare na uro polnega delovanja. */
  M.hourlyRisk = function (it) {
    const def = CFG.ITEMS[it.type];
    if (!M.canBreak(def)) return 0;
    const base = def.group === 'etg' || def.group === 'roulette' ? 0.003 : 0.0022;
    const wear = Math.min(4, 1 + (it.wearH || 0) / 40);
    return base * (def.breakMul || 1) * wear * (1 - 0.15 * (it.level - 1));
  };

  M.serviceCost = (it) => Math.round((120 + CFG.ITEMS[it.type].cost * 0.03) / 10) * 10;

  function seatOf(it) {
    return Grid.seats(it)[0] || { x: it.x, y: it.y, ax: it.x + 0.5, ay: it.y + 0.5 };
  }

  /* ------------------------- Okvara ------------------------- */

  M.breakDown = function (s, it) {
    const def = CFG.ITEMS[it.type];
    const etg = def.group === 'etg' || def.group === 'roulette';
    const cost = Math.round((280 + def.cost * U.rand(0.07, 0.13)) / 10) * 10;
    const E = CFG.ENTRANCE;
    const inhouse = s.staff.some((x) => x.role === 'technician');
    it.broken = {
      phase: 'waiting',
      wait: Math.round(U.rand(25, 60)),
      repair: Math.round(U.rand(50, 140) * (etg ? 1.3 : 1)),
      repairTotal: 0,
      cost,
      express: false,
      since: s.clock,
      tech: { name: U.pick(TECH_NAMES), x: E.x + 0.5, y: E.y + 2.9, path: null, visible: false },
      extCost: cost,
    };
    if (inhouse) {
      // hišni serviser: samo deli, krajše popravilo; čaka v vrsti, dokler ni serviser prost
      const b = it.broken;
      b.inhouse = true;
      b.phase = 'queued';
      b.tech = null;
      b.techUid = null;
      b.cost = Math.round((40 + def.cost * U.rand(0.03, 0.05)) / 10) * 10;
      b.repair = Math.round(b.repair * 0.8);
    }
    it.broken.repairTotal = it.broken.repair;
    it.active = false;
    // gostje morajo vstati
    s.guests.forEach((g) => {
      if (g.target === it.uid && (g.state === 'play' || g.state === 'walk')) {
        g.mood = Math.max(0, g.mood - 8);
        CT.Guests.reset(s, g, false);
        CT.Guests.bubble(g, '😤', 3);
        g.status = 'Avtomat se je pokvaril';
      }
    });
    s.stats.breakdowns = (s.stats.breakdowns || 0) + 1;
    if (inhouse) {
      const free = CT.Staff.freeTechs(s);
      Econ.log(s, '⚠ Okvara: ' + def.name + ' #' + it.uid + ' — ' + (free ? 'hišni serviser gre takoj' : 'vsi hišni serviserji so zasedeni, okvara čaka v vrsti') + ' (deli ~' + U.money(it.broken.cost) + ').', 'warn');
      Ev.emit('toast', { text: 'Pokvaril se je ' + def.name + '! ' + (free ? 'Hišni serviser je na poti.' : 'Serviserji so zasedeni — razmisli o dodatnem serviserju.'), kind: 'warn' });
    } else {
      Econ.log(s, '⚠ Okvara: ' + def.name + ' #' + it.uid + ' — zunanji serviser ' + it.broken.tech.name + ' prihaja čez ~' + it.broken.wait + ' min (ocena ' + U.money(cost) + '). Hišni serviser bi bil cenejši.', 'warn');
      Ev.emit('toast', { text: 'Pokvaril se je ' + def.name + '! Zunanji serviser je na poti.', kind: 'warn' });
    }
    Ev.emit('breakdown', { item: it });
  };

  /** Ekspresni servis: +60 % cene, preostali čas se razpolovi. */
  M.express = function (s, uid) {
    const it = State.item(s, uid);
    if (!it || !it.broken) return { ok: false, reason: 'Naprava ni pokvarjena' };
    const b = it.broken;
    if (b.express) return { ok: false, reason: 'Ekspresni servis je že naročen' };
    if (b.inhouse) {
      if (b.phase === 'repairing') return { ok: false, reason: 'Hišni serviser že popravlja' };
      // namesto čakanja v vrsti pokliči zunanjega ekspresnega serviserja
      if (b.techUid) CT.Staff.release(s, b.techUid);
      const E = CFG.ENTRANCE;
      b.inhouse = false;
      b.techUid = null;
      b.phase = 'waiting';
      b.wait = Math.round(U.rand(25, 60));
      b.repair = Math.round(b.repairTotal / 0.8);
      b.repairTotal = b.repair;
      b.cost = b.extCost || b.cost * 3;
      b.tech = { name: U.pick(TECH_NAMES), x: E.x + 0.5, y: E.y + 2.9, path: null, visible: false };
    }
    b.express = true;
    b.cost = Math.round((b.cost * 1.6) / 10) * 10;
    b.wait = Math.ceil(b.wait / 2);
    b.repair = Math.ceil(b.repair / 2);
    Econ.log(s, 'Naročen ekspresni servis za ' + CFG.ITEMS[it.type].name + ' (novi račun ' + U.money(b.cost) + ').', 'buy');
    Ev.emit('sound', 'place');
    return { ok: true };
  };

  /** Preventivni servis: ponastavi obrabo, ko naprava deluje. */
  M.service = function (s, uid) {
    const it = State.item(s, uid);
    if (!it) return { ok: false, reason: 'Naprava ne obstaja' };
    if (it.broken) return { ok: false, reason: 'Naprava je v popravilu' };
    if ((it.wearH || 0) < 1) return { ok: false, reason: 'Naprava je že servisirana' };
    const cost = M.serviceCost(it);
    if (s.cash < cost) return { ok: false, reason: 'Premalo gotovine za servis' };
    Econ.book(s, 'repairs', -cost);
    Ev.emit('expense', { amount: cost, kind: 'service' });
    it.wearH = 0;
    Econ.log(s, 'Preventivni servis: ' + CFG.ITEMS[it.type].name + ' (' + U.money(-cost, { sign: true }) + ') — obraba ponastavljena.', 'buy');
    Ev.emit('sound', 'place');
    return { ok: true };
  };

  /* ------------------------- Hoja serviserja ------------------------- */

  function walk(t, gm) {
    let dist = TECH_SPEED * gm;
    while (dist > 0 && t.path && t.path.length) {
      const n = t.path[0];
      const tx = n.ax !== undefined ? n.ax : n.x + 0.5;
      const ty = n.ay !== undefined ? n.ay : n.y + 0.5;
      const dx = tx - t.x, dy = ty - t.y;
      const L = Math.hypot(dx, dy);
      if (L <= dist) { t.x = tx; t.y = ty; t.path.shift(); dist -= L; }
      else { t.x += (dx / L) * dist; t.y += (dy / L) * dist; dist = 0; }
    }
    return !t.path || t.path.length === 0;
  }

  function pathFromEntrance(s, seat, f) {
    const E = Grid.anchor(f);
    const p = Grid.findPath(s, f, E.x, E.y, seat.x, seat.y) || [];
    p.unshift({ x: E.x, y: E.y });
    const last = p[p.length - 1];
    if (!last || last.x !== seat.x || last.y !== seat.y) p.push({ x: seat.x, y: seat.y });
    p[p.length - 1].ax = seat.ax;
    p[p.length - 1].ay = seat.ay;
    return p;
  }

  /* ------------------------- Korak ------------------------- */

  M.tick = function (s, gm) {
    for (const it of s.items) {
      const b = it.broken;
      if (!b) continue;
      const def = CFG.ITEMS[it.type];
      const t = b.tech;
      if (b.inhouse) {
        if (b.phase === 'repairing') {
          b.repair -= gm;
          if (b.repair <= 0) finish(s, it);
        }
        continue;
      }
      if (b.phase === 'waiting') {
        b.wait -= gm;
        if (b.wait <= 0) {
          b.phase = 'walking';
          t.visible = true;
          const E = Grid.anchor(it.floor);
          t.floor = it.floor;
          t.x = E.x + 0.5;
          t.y = E.y + (it.floor ? 0.5 : 2.9);
          t.path = pathFromEntrance(s, seatOf(it), it.floor);
        }
      } else if (b.phase === 'walking') {
        t.floor = it.floor;
        if (!t.path) t.path = pathFromEntrance(s, seatOf(it), it.floor);
        if (walk(t, gm)) {
          b.phase = 'repairing';
          Econ.log(s, '🔧 Serviser ' + t.name + ' popravlja ' + def.name + ' #' + it.uid + ' (~' + Math.round(b.repair) + ' min).', 'info');
        }
      } else if (b.phase === 'repairing') {
        const seat = seatOf(it);
        t.x = seat.ax;
        t.y = seat.ay;
        b.repair -= gm;
        if (b.repair <= 0) finish(s, it);
      }
    }
    // serviserji, ki odhajajo
    if (s.techs && s.techs.length) {
      for (const t of s.techs) {
        if (walk(t, gm)) {
          if (!t.out) {
            const E = CFG.ENTRANCE;
            t.out = true;
            t.path = [{ x: E.x, y: E.y + 3, ax: E.x + 0.5, ay: E.y + 3.2 }];
          } else t.gone = true;
        }
      }
      s.techs = s.techs.filter((t) => !t.gone);
    }
  };

  function finish(s, it) {
    const def = CFG.ITEMS[it.type];
    const b = it.broken;
    Econ.book(s, 'repairs', -b.cost);
    s.stats.repairCost = (s.stats.repairCost || 0) + b.cost;
    it.wearH = 0;
    it.broken = null;
    Econ.log(s, '✅ ' + def.name + ' #' + it.uid + ' spet deluje. ' + (b.inhouse ? 'Deli: ' : 'Račun serviserja: ') + U.money(-b.cost, { sign: true }) + '.', 'loss');
    Ev.emit('repaired', { item: it, cost: b.cost });
    if (b.inhouse) {
      CT.Staff.release(s, b.techUid);
      CT.Econ.ensureLiquidity(s);
      return;
    }
    // serviser odide
    const t = b.tech;
    const E = Grid.anchor(it.floor);
    const p = Grid.findPath(s, it.floor, Math.floor(t.x), Math.floor(t.y), E.x, E.y) || [{ x: E.x, y: E.y }];
    if (!p.length) p.push({ x: E.x, y: E.y });
    s.techs = s.techs || [];
    s.techs.push({ name: t.name, x: t.x, y: t.y, floor: it.floor, path: p, out: it.floor !== 0, visible: true });
    CT.Econ.ensureLiquidity(s);
  }

  /** Urna kontrola: obraba in naključne okvare (ne preveč pogosto). */
  M.hourly = function (s) {
    const machines = s.items.filter((it) => M.canBreak(CFG.ITEMS[it.type]));
    const brokenNow = machines.filter((it) => it.broken).length;
    const maxBroken = Math.max(1, Math.floor(machines.length / 8));
    for (const it of machines) {
      const frac = Math.min(1, (it.activeMin || 0) / 60);
      it.activeMin = 0;
      if (it.broken || frac <= 0) continue;
      it.wearH = (it.wearH || 0) + frac;
      if (brokenNow < maxBroken && U.rng() < M.hourlyRisk(it) * frac) {
        M.breakDown(s, it);
        return; // največ ena nova okvara na uro
      }
    }
  };

  CT.Maint = M;
})(window.CT);

