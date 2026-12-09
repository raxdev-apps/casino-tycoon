/* =========================================================================
 * CASINO TYCOON — ekonomija: knjiženje, nakupi, prostor, osebje, posojila,
 * urni stroški in dnevni zaključek. Vse akcije igralca gredo skozi ta modul.
 * ========================================================================= */
(function (CT) {
  'use strict';
  const CFG = CT.CFG;
  const U = CT.U;
  const Grid = CT.Grid;
  const State = CT.State;
  const Ev = CT.Events;

  const Econ = {};

  /** Knjiženje v blagajno in dnevno knjigo. */
  Econ.book = function (s, cat, amount) {
    s.cash += amount;
    s.finance.today[cat] = (s.finance.today[cat] || 0) + amount;
    if (CFG.CAPEX_CATS.indexOf(cat) < 0) s.finance.hourAcc += amount;
  };

  Econ.log = function (s, text, kind) {
    const e = { t: s.clock, text, kind: kind || 'info' };
    s.log.push(e);
    if (s.log.length > 300) s.log.shift();
    Ev.emit('log', e);
  };

  function fail(reason) {
    Ev.emit('sound', 'error');
    return { ok: false, reason };
  }

  function touchGrid(s) {
    s._gridVer++;
    State.derive(s);
  }

  /** Izseli goste, ki uporabljajo napravo, in jih premakne s polj, ki niso več prehodna. */
  function evictGuests(s, uid) {
    s.guests.forEach((g) => {
      if (g.target === uid || g.room === uid) CT.Guests.reset(s, g, g.room === uid);
    });
  }
  function rescueGuests(s) {
    s.guests.forEach((g) => {
      if (g.hidden || g.state === 'arrive' || g.lift > 0) return;
      const tx = Math.floor(g.x), ty = Math.floor(g.y);
      if (!Grid.inBounds(tx, ty)) return;
      if (!Grid.isWalkable(s, tx, ty, g.floor)) {
        const inside = g.target != null && (g.state === 'use' || g.state === 'eat');
        if (inside) return; // gostje v bazenu/loungeu stojijo znotraj naprave
        const n = Grid.nearestWalkable(s, g.floor, tx, ty);
        if (n) { g.x = n.x + 0.5; g.y = n.y + 0.5; }
        g.path = [];
        if (g.state === 'walk' || g.state === 'wander') CT.Guests.reset(s, g, false);
      }
    });
  }

  /* ------------------------- Naprave ------------------------- */

  Econ.buyItem = function (s, type, x, y, rot, floor) {
    floor = floor || 0;
    const def = CFG.ITEMS[type];
    if (def.level > State.unlockLevel(s)) return fail('Zahteva raven ' + def.level);
    if (s.cash < def.cost) return fail('Premalo gotovine (potrebuješ ' + U.money(def.cost) + ')');
    const chk = Grid.canPlace(s, type, x, y, rot, null, floor);
    if (!chk.ok) return fail(chk.reason);
    const it = State.newItem(s, type, x, y, rot, floor);
    s.items.push(it);
    Econ.book(s, 'capex', -def.cost);
    touchGrid(s);
    rescueGuests(s);
    Econ.log(s, 'Kupljeno: ' + def.name + ' (' + U.money(-def.cost, { sign: true }) + ')', 'buy');
    Ev.emit('sound', 'place');
    Ev.emit('placed', it);
    if (def.needsDealer) {
      if (!Econ.autoAssignOne(s, it)) {
        Econ.log(s, 'Opozorilo: ' + def.name + ' nima dodeljenega delivca — zaposli ga v meniju Osebje.', 'warn');
      }
    }
    if (def.staffRole) {
      const have = s.staff.some((x) => x.role === def.staffRole);
      if (!have) Econ.log(s, 'Opozorilo: ' + def.name + ' potrebuje osebje (' + CFG.STAFF[def.staffRole].name.toLowerCase() + ').', 'warn');
    }
    return { ok: true, item: it };
  };

  Econ.moveItem = function (s, uid, x, y, rot, floor) {
    const it = State.item(s, uid);
    if (!it) return fail('Naprava ne obstaja');
    if (floor === undefined) floor = it.floor;
    const chk = Grid.canPlace(s, it.type, x, y, rot, uid, floor);
    if (!chk.ok) return fail(chk.reason);
    evictGuests(s, uid);
    it.x = x; it.y = y; it.rot = rot; it.floor = floor;
    if (it.broken && it.broken.tech) it.broken.tech.path = null;
    State.hydrate(it);
    touchGrid(s);
    rescueGuests(s);
    Ev.emit('sound', 'place');
    return { ok: true, item: it };
  };

  Econ.sellItem = function (s, uid) {
    const it = State.item(s, uid);
    if (!it) return fail('Naprava ne obstaja');
    const def = CFG.ITEMS[it.type];
    const value = State.sellValue(s, it);
    evictGuests(s, uid);
    if (it.dealer) {
      const st = State.staff(s, it.dealer);
      if (st) st.assigned = null;
    }
    s.items.splice(s.items.indexOf(it), 1);
    Econ.book(s, 'sales', value);
    touchGrid(s);
    Econ.log(s, 'Prodano: ' + def.name + ' (' + U.money(value, { sign: true }) + ', amortizirana vrednost)', 'sell');
    Ev.emit('sound', 'coin');
    return { ok: true, value };
  };

  Econ.upgradeCost = (it) => Math.round(CFG.ITEMS[it.type].cost * 0.45 * it.level);

  Econ.upgradeItem = function (s, uid) {
    const it = State.item(s, uid);
    if (!it) return fail('Naprava ne obstaja');
    if (it.level >= CFG.MAX_UPGRADE) return fail('Največja stopnja nadgradnje');
    const cost = Econ.upgradeCost(it);
    if (s.cash < cost) return fail('Premalo gotovine za nadgradnjo');
    Econ.book(s, 'capex', -cost);
    it.level++;
    it.spent += cost;
    State.derive(s);
    Econ.log(s, 'Nadgradnja: ' + CFG.ITEMS[it.type].name + ' → stopnja ' + it.level + ' (' + U.money(-cost, { sign: true }) + ')', 'buy');
    Ev.emit('sound', 'levelup');
    return { ok: true };
  };

  /* ------------------------- Prostor ------------------------- */

  Econ.zoneStatus = function (s, id) {
    const z = Grid.zoneById(id);
    if (s.zones.indexOf(id) >= 0) return { owned: true, ok: false, reason: 'V lasti' };
    if (z.level > State.unlockLevel(s)) return { owned: false, ok: false, reason: 'Zahteva raven ' + z.level };
    // v5.4.1: vrhnje etaže se odprejo šele z zadostnim ugledom (naslednja stopnja po ravni 5)
    if (z.minPrestige && ((s.d && s.d.prestige) || 0) < z.minPrestige) return { owned: false, ok: false, reason: 'Zahteva ugled ' + U.num(z.minPrestige) };
    if (!Grid.zoneAdjacent(s, z)) {
      return { owned: false, ok: false, reason: z.requires ? 'Najprej zakupi: ' + Grid.zoneById(z.requires).name : 'Ne meji na tvoj prostor' };
    }
    if (s.cash < z.cost) return { owned: false, ok: false, reason: 'Premalo gotovine', affordable: false, available: true };
    return { owned: false, ok: true, reason: '', available: true };
  };

  Econ.buyZone = function (s, id) {
    const z = Grid.zoneById(id);
    const st = Econ.zoneStatus(s, id);
    if (!st.ok) return fail(st.reason);
    Econ.book(s, 'capex', -z.cost);
    s.zones.push(id);
    touchGrid(s);
    Econ.log(s, 'Zakup novih ' + z.w * z.h + ' polj prostora: ' + z.name + ' (' + U.money(-z.cost, { sign: true }) + ', najem +' + U.money(z.rent) + '/uro)', 'buy');
    Ev.emit('sound', 'levelup');
    Ev.emit('zone', z);
    return { ok: true };
  };

  /* ------------------------- Osebje ------------------------- */

  function staffName(s) {
    const used = new Set(s.staff.map((x) => x.name));
    const free = CFG.STAFF_NAMES.filter((n) => !used.has(n));
    return free.length ? U.pick(free) : U.pick(CFG.STAFF_NAMES) + ' ' + (s.staff.length + 1);
  }

  Econ.hire = function (s, role, tier) {
    const t = CFG.STAFF[role].tiers[tier || 0];
    if (s.cash < t.hire) return fail('Premalo gotovine za zaposlitev');
    Econ.book(s, 'hire', -t.hire);
    Ev.emit('expense', { amount: t.hire, kind: 'hire' });
    const st = { uid: s.nextUid++, role, tier: tier || 0, name: staffName(s), energy: 100, assigned: null, breakLeft: 0 };
    s.staff.push(st);
    State.derive(s);
    Econ.log(s, 'Zaposlen: ' + st.name + ' (' + (role === 'dealer' ? t.name + ' delivec' : t.name) + ', plača ' + U.money(t.wage) + '/uro)', 'buy');
    if (role === 'dealer') {
      const table = s.items.find((it) => CFG.ITEMS[it.type].needsDealer && !it.dealer);
      if (table) Econ.assign(s, st.uid, table.uid, true);
    }
    Ev.emit('sound', 'click');
    return { ok: true, staff: st };
  };

  Econ.fire = function (s, uid) {
    const st = State.staff(s, uid);
    if (!st) return fail('Ni takšnega zaposlenega');
    const t = CFG.STAFF[st.role].tiers[st.tier];
    const severance = Math.round(t.wage * 6);
    Econ.book(s, 'wages', -severance);
    Ev.emit('expense', { amount: severance, kind: 'severance' });
    if (st.assigned) {
      const it = State.item(s, st.assigned);
      if (it) it.dealer = null;
    }
    if (CT.Staff) CT.Staff.onFire(s, st);
    s.staff.splice(s.staff.indexOf(st), 1);
    State.derive(s);
    Econ.log(s, 'Odpuščen: ' + st.name + ' (odpravnina ' + U.money(-severance, { sign: true }) + ')', 'sell');
    return { ok: true };
  };

  /** Dodeli delivca mizi (staffUid null = odstrani delivca z mize). */
  Econ.assign = function (s, staffUid, itemUid, quiet) {
    const it = State.item(s, itemUid);
    if (!it) return fail('Miza ne obstaja');
    if (it.dealer) {
      const old = State.staff(s, it.dealer);
      if (old) old.assigned = null;
      it.dealer = null;
    }
    if (staffUid != null) {
      const st = State.staff(s, staffUid);
      if (!st || st.role !== 'dealer') return fail('Ni delivca');
      if (st.assigned) {
        const prev = State.item(s, st.assigned);
        if (prev) prev.dealer = null;
      }
      st.assigned = it.uid;
      it.dealer = st.uid;
      if (!quiet) Econ.log(s, st.name + ' deli za mizo ' + CFG.ITEMS[it.type].name + '.', 'info');
    }
    return { ok: true };
  };

  Econ.autoAssignOne = function (s, it) {
    const free = s.staff
      .filter((x) => x.role === 'dealer' && !x.assigned)
      .sort((a, b) => b.tier - a.tier || b.energy - a.energy)[0];
    if (!free) return false;
    Econ.assign(s, free.uid, it.uid, true);
    Econ.log(s, free.name + ' je samodejno dodeljen(a) mizi ' + CFG.ITEMS[it.type].name + '.', 'info');
    return true;
  };

  Econ.autoAssignAll = function (s) {
    let n = 0;
    s.items.forEach((it) => {
      if (CFG.ITEMS[it.type].needsDealer && !it.dealer && Econ.autoAssignOne(s, it)) n++;
    });
    if (!n) Econ.log(s, 'Ni prostih delivcev ali miz brez delivca.', 'info');
    return { ok: true, n };
  };

  /* ------------------------- Posojila ------------------------- */

  // v5.4: posojilo v sili sme seči do 2× kreditnega limita (premostitev velikega dobitka) — simulator je pokazal,
  // da je en sam velik dobitek na začetku igre prepogosto pomenil bankrot v 24 urah
  Econ.emergencyLimit = (s) => s.d.creditLimit * 2;
  Econ.takeLoan = function (s, amount, emergency) {
    const room = (emergency ? Econ.emergencyLimit(s) : s.d.creditLimit) - s.debt;
    const take = Math.min(room, amount);
    if (take <= 0) return fail('Kreditni limit je izčrpan');
    s.debt += take;
    s.cash += take;
    Econ.log(s, (emergency ? 'Posojilo v sili: ' : 'Posojilo: ') + U.money(take, { sign: true }) + ' (obresti ' + U.pct(CFG.LOAN_RATE_H, 1) + ' na uro)', 'warn');
    Ev.emit('sound', emergency ? 'alarm' : 'coin');
    return { ok: true, amount: take };
  };

  Econ.repay = function (s, amount) {
    const pay = Math.min(amount, s.debt, Math.max(0, s.cash));
    if (pay <= 0) return fail('Ni kaj odplačati ali premalo gotovine');
    s.debt -= pay;
    s.cash -= pay;
    Econ.log(s, 'Odplačano posojilo: ' + U.money(-pay, { sign: true }) + ' (preostali dolg ' + U.money(s.debt) + ')', 'info');
    Ev.emit('sound', 'coin');
    return { ok: true };
  };

  /** Če blagajna pade pod nič (npr. ob velikem izplačilu), se samodejno vzame posojilo v sili. */
  Econ.ensureLiquidity = function (s) {
    if (s.cash >= 0) return;
    const need = Math.ceil(-s.cash / CFG.LOAN_STEP) * CFG.LOAN_STEP;
    if (Econ.emergencyLimit(s) - s.debt > 0) Econ.takeLoan(s, need, true);
  };

  /* ------------------------- Urni in dnevni obračun ------------------------- */

  Econ.hourly = function (s, hour) {
    const d = State.derive(s);
    Econ.book(s, 'rent', -d.rent);
    Econ.book(s, 'upkeep', -d.upkeep);
    if (d.wages > 0) Econ.book(s, 'wages', -d.wages);
    if (s.debt > 0) Econ.book(s, 'interest', -s.debt * CFG.LOAN_RATE_H);
    Econ.ensureLiquidity(s);

    // Plačilna nesposobnost: osebje stavka, po 24 urah bankrot
    if (s.cash < 0) {
      s.insolventHours++;
      if (!s.unpaid) Econ.log(s, 'Neplačane plače! Delivci, kuharji in receptorji stavkajo, dokler blagajna ni pozitivna.', 'loss');
      s.unpaid = true;
      if (s.insolventHours >= CFG.BANKRUPT_HOURS) {
        s.gameOver = true;
        Econ.log(s, 'BANKROT — upniki so zaprli kazino.', 'loss');
        Ev.emit('gameover', {});
      } else if (s.insolventHours % 6 === 0) {
        Ev.emit('toast', { text: 'Blagajna je v minusu že ' + s.insolventHours + ' ur. Po ' + CFG.BANKRUPT_HOURS + ' urah sledi bankrot!', kind: 'loss' });
      }
    } else {
      if (s.unpaid) Econ.log(s, 'Plače so poravnane — osebje se vrača na delo.', 'win');
      s.unpaid = false;
      s.insolventHours = 0;
    }

    // Urni povzetek
    const net = s.finance.hourAcc;
    // drseče povprečje donosa aktivne lokacije (brez pasivnega dohodka drugih): osnova za pasivni dohodek, ko jo zapustiš
    const own = net - (s._passH || 0);
    s._passH = 0;
    s.siteEma = s.siteEma == null ? own : s.siteEma * 0.96 + own * 0.04;
    s.finance.hourly.push({ hour, net });
    if (s.finance.hourly.length > 24) s.finance.hourly.shift();
    s.finance.hourAcc = 0;
    Ev.emit('hourly', { hour, net, wages: d.wages });

    // Plavajoči napisi nad napravami in najboljša/najslabša naprava ure
    let top = null;
    s.items.forEach((it) => {
      const v = it.stats.hourNet;
      if (Math.abs(v) >= 1) {
        Ev.emit('itemFloat', { item: it, value: v });
        if (!top || Math.abs(v) > Math.abs(top.stats.hourNet)) top = it;
      }
    });
    if (top && Math.abs(top.stats.hourNet) >= 300) {
      const v = top.stats.hourNet;
      const def = CFG.ITEMS[top.type];
      const src = def.service ? 'iz ' : def.game ? (v >= 0 ? 'iz ' : 'na ') : 'iz ';
      Econ.log(s, U.money(v, { sign: true }) + ' ' + src + def.name + ' (zadnja ura)', v >= 0 ? 'win' : 'loss');
    }
    s.items.forEach((it) => (it.stats.hourNet = 0));

    // Opozorila
    const warn = (key, every, text, kind) => {
      const last = s.warnAt[key] || -1e9;
      if (s.clock - last >= every * 60) {
        s.warnAt[key] = s.clock;
        Econ.log(s, text, kind || 'warn');
        Ev.emit('toast', { text, kind: kind || 'warn' });
      }
    };
    s.items.forEach((it) => {
      const def = CFG.ITEMS[it.type];
      if (def.needsDealer && !it.dealer) warn('dealer' + it.uid, 4, 'Opozorilo: ' + def.name + ' nima dodeljenega delivca.');
    });
    if (d.kitchens > 0 && d.cooks === 0) warn('cook', 6, 'Opozorilo: kuhinja nima kuharja — mize ne strežejo obrokov.');
    if (d.receptions > 0 && d.receptionists === 0) warn('recep', 6, 'Opozorilo: recepcija nima receptorja — hotel ne sprejema gostov.');
    if ((d.rooms || d.suites) && !d.receptions) warn('recep2', 6, 'Opozorilo: hotel potrebuje recepcijo.');
    if (d.maxSingle > 0 && s.cash < d.maxSingle * 0.6) {
      warn('liq', 8, 'Tveganje likvidnosti: največji možni dobitek (' + U.money(d.maxSingle) + ', ' + d.maxSingleName + ') presega blagajno.');
    }

    if (hour === 0) Econ.dayRollover(s);
  };

  Econ.dayRollover = function (s) {
    const t = s.finance.today;
    let ops = 0, capex = 0;
    Object.keys(t).forEach((k) => {
      if (CFG.CAPEX_CATS.indexOf(k) >= 0) capex += t[k];
      else ops += t[k];
    });
    const day = Math.floor((s.clock - 1) / 1440) + 1;
    s.finance.history.push({
      day, ops, capex, ledger: Object.assign({}, t),
      guests: s.finance.dayGuests || 0, maxWin: Math.round(s.finance.dayMaxWin || 0), cash: Math.round(s.cash),
      jp: s.finance.dayJp || 0, ev: s.finance.dayEv || null,
    });
    if (s.finance.history.length > CFG.HISTORY_DAYS) s.finance.history.shift();
    s.finance.today = State.emptyLedger();
    s.finance.dayGuests = 0;
    s.finance.dayMaxWin = 0;
    s.finance.dayJp = 0;
    s.finance.dayEv = null;
    s.items.forEach((it) => {
      // v5.3: včerajšnji neto naprave (prikaz »dobiček na napravo«)
      it.stats.yNet = Math.round((it.stats.tHandle || 0) - (it.stats.tPaid || 0) + (it.stats.tRev || 0));
      it.stats.tHandle = 0;
      it.stats.tPaid = 0;
      it.stats.tRev = 0;
    });
    Econ.log(s, 'Dan ' + day + ' (' + U.dateShort(day) + ') zaključen · obratovalni rezultat ' + U.money(ops, { sign: true }) + ' · naložbe ' + U.money(capex, { sign: true }), ops >= 0 ? 'win' : 'loss');
    Ev.emit('day', { day, ops, capex });
  };

  CT.Econ = Econ;
})(window.CT);

