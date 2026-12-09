/* =========================================================================
 * CASINO TYCOON — simulator za uravnoteženje (v5.4)
 * Samodejni igralec, ki igra s pravo kodo igre (brez izrisa) in meri, koliko
 * pravega časa pri hitrosti 1× potrebuje do vsake lokacije.
 * Slogi: varcen (veliko rezerve, malo nadgradenj), povprecen, agresiven.
 * Zagon: python3 tools/sim/run_sim.py index.html [slog] [dni]
 * ========================================================================= */
window.__bot = (function () {
  const CT = window.CT, CFG = CT.CFG, Econ = CT.Econ, Grid = CT.Grid, State = CT.State;
  const STY = {
    varcen: { reserve: 3, frac: 0.35, buysPerHour: 2, upgrade: 0.15, zoneOcc: 0.8 },
    povprecen: { reserve: 1.5, frac: 0.55, buysPerHour: 3, upgrade: 0.35, zoneOcc: 0.7 },
    agresiven: { reserve: 0.5, frac: 0.85, buysPerHour: 5, upgrade: 0.6, zoneOcc: 0.6 },
  };
  const realH = (s, c0) => (s.clock - c0) / CFG.GAME_MIN_PER_SEC / 3600;

  function dailyCost(s) { return CT.Finance ? CT.Finance.dailyCost(s) : 2000; }
  function playing(s) { let n = 0; s.items.forEach((it) => (it.seats || []).forEach((id) => { if (id != null) n++; })); return n; }

  function findSpot(s, type) {
    const def = CFG.ITEMS[type];
    const floors = CFG.FLOORS.map((f, i) => i).filter((f) => s.zones.some((id) => { const z = Grid.zoneById(id); return z && (z.floor || 0) === f; }));
    for (const f of floors) {
      for (let y = 1; y < CFG.MAP_H - 1; y += 1) {
        for (let x = 1; x < CFG.MAP_W - 1; x += 1) {
          if (!Grid.owned(s, x, y, f)) continue;
          // pusti prehode: le polja z (x + y) % 3 != 0 za igralne naprave
          if (def.game && (x % 4 === 0)) continue;
          for (let rot = 0; rot < 4; rot += 2) {
            if (Grid.canPlace(s, type, x, y, rot, null, f).ok) return { x, y, rot, f };
          }
        }
      }
    }
    return null;
  }

  function hireNeeds(s, log) {
    const d = s.d;
    const has = (r) => s.staff.filter((x) => x.role === r).length;
    const tables = s.items.filter((it) => CFG.ITEMS[it.type].needsDealer).length;
    const want = [['dealer', Math.ceil(tables * 1.2)], ['cook', d.kitchens], ['receptionist', d.receptions], ['cashier', d.cashiers || 0],
      ['technician', s.items.length >= 25 ? Math.max(1, Math.round(s.items.length / 60)) : 0]];
    for (const [r, n] of want) {
      while (has(r) < n) { const res = Econ.hire(s, r, 0); if (!res || !res.ok) break; log.hires++; }
    }
    if (tables) Econ.autoAssignAll(s);
  }

  /** Kandidati za nakup: igralne naprave in storitve po razmerju. */
  function wishList(s, sty) {
    const lvl = State.unlockLevel(s);
    const d = s.d;
    const cnt = (f) => s.items.filter((it) => f(CFG.ITEMS[it.type])).length;
    const seats = d.seats || 1;
    const out = [];
    // storitve po potrebi
    if (cnt((x) => x.service === 'wc') < Math.ceil(seats / 30)) out.push('toilet');
    if (cnt((x) => x.service === 'drink') < Math.ceil(seats / 25)) out.push('bar');
    if (cnt((x) => x.service === 'cash') < Math.ceil(seats / 45)) out.push(lvl >= 2 ? 'cashier' : 'atm');
    if (cnt((x) => x.group === 'decor') < Math.ceil(seats / 12)) out.push(lvl >= 3 ? 'fountain' : 'plant');
    // igralne naprave: najdražja dosegljiva v deležu gotovine, mešanica skupin
    const games = Object.keys(CFG.ITEMS).filter((k) => { const x = CFG.ITEMS[k]; return x.game && x.level <= lvl && !x.stage && x.group !== 'arena'; });
    const budget = Math.max(0, s.cash - sty.reserve * dailyCost(s)) * sty.frac;
    const byGroup = {};
    games.forEach((k) => { const x = CFG.ITEMS[k]; if (x.cost <= budget) (byGroup[x.group] = byGroup[x.group] || []).push(k); });
    const order = ['slots', 'slots', 'roulette', 'slots', 'etg', 'live', 'slots'];
    const pick = order[s.items.length % order.length];
    const pool = byGroup[pick] || byGroup.slots || [];
    pool.sort((a, b) => CFG.ITEMS[b].cost - CFG.ITEMS[a].cost);
    if (pool.length) out.push(pool[Math.min(pool.length - 1, s.items.length % 2)]);
    return out;
  }

  function buyZone(s) {
    const z = CFG.ZONES.filter((z) => Econ.zoneStatus(s, z.id).ok).sort((a, b) => a.cost - b.cost)[0];
    if (!z) return false;
    return Econ.buyZone(s, z.id).ok;
  }

  function hour(s, sty, log) {
    if (s.debt > 0 && s.cash > dailyCost(s) * 2) Econ.repay(s, Math.min(s.debt, s.cash - dailyCost(s) * 2));
    hireNeeds(s, log);
    // rezerva: dnevni stroški po slogu in del največjega možnega izplačila (kot previden igralec)
    const reserve = Math.max(sty.reserve * dailyCost(s), (s.d.maxSingle || 0) * 0.6) + (s.debt > 0 ? s.debt : 0);
    const occ = playing(s) / Math.max(1, s.d.seats);
    let bought = 0;
    for (let k = 0; k < sty.buysPerHour; k++) {
      if (s.cash < reserve) break;
      const wl = wishList(s, sty);
      let done = false;
      for (const type of wl) {
        if (s.cash - CFG.ITEMS[type].cost < reserve) continue;
        const sp = findSpot(s, type);
        if (!sp) { if (buyZone(s)) { log.zones++; done = true; break; } continue; }
        const r = Econ.buyItem(s, type, sp.x, sp.y, sp.rot, sp.f);
        if (r && r.ok) { log.buys++; bought++; done = true; break; }
      }
      if (!done) break;
    }
    if (occ > sty.zoneOcc && s.cash > reserve * 2) { if (buyZone(s)) log.zones++; }
    // nadgradnje najbolj igranih naprav
    if (Math.random() < sty.upgrade) {
      const it = s.items.filter((x) => CFG.ITEMS[x.type].game && x.level < CFG.MAX_UPGRADE).sort((a, b) => (b.stats.rounds || 0) - (a.stats.rounds || 0))[0];
      if (it && s.cash - Econ.upgradeCost(it) > reserve * 2) { if (Econ.upgradeItem(s, it.uid).ok) log.ups++; }
    }
    if (!bought && s.cash > reserve * 2) {
      // ni prostora: nadgradi, zamenjaj poceni naprave z dražjimi, položi boljša tla
      let n = 0;
      for (const it of s.items.filter((x) => CFG.ITEMS[x.type].game && x.level < CFG.MAX_UPGRADE).sort((a, b) => (b.stats.rounds || 0) - (a.stats.rounds || 0))) {
        if (n >= 4 || s.cash - Econ.upgradeCost(it) < reserve * 2) break;
        if (Econ.upgradeItem(s, it.uid).ok) { n++; log.ups++; bought++; }
      }
      const lvl = State.unlockLevel(s);
      for (let k = 0; k < 2; k++) {
        const cheap = s.items.filter((x) => { const d = CFG.ITEMS[x.type]; return d.game && d.size[0] === 1 && d.size[1] === 1 && d.group !== 'live'; }).sort((a, b) => CFG.ITEMS[a.type].cost - CFG.ITEMS[b.type].cost)[0];
        if (!cheap) break;
        const budget = (s.cash - reserve * 2) * sty.frac;
        const best = Object.keys(CFG.ITEMS).filter((t) => { const d = CFG.ITEMS[t]; return d.game && d.size[0] === 1 && d.size[1] === 1 && d.level <= lvl && d.cost <= budget && d.group !== 'live' && d.group !== 'arena'; }).sort((a, b) => CFG.ITEMS[b].cost - CFG.ITEMS[a].cost)[0];
        if (!best || CFG.ITEMS[best].cost < CFG.ITEMS[cheap.type].cost * 3) break;
        const p = { x: cheap.x, y: cheap.y, rot: cheap.rot, f: cheap.floor || 0 };
        if (!Econ.sellItem(s, cheap.uid).ok) break;
        if (Econ.buyItem(s, best, p.x, p.y, p.rot, p.f).ok) { log.repl = (log.repl || 0) + 1; bought++; }
      }
      if (CT.Tiles) {
        const tl = CFG.TILES.filter((t) => t.cost > 0).sort((a, b) => b.prestige - a.prestige)[0];
        let painted = 0;
        for (let y = 0; y < CFG.MAP_H && painted < 60; y++) for (let x = 0; x < CFG.MAP_W && painted < 60; x++) {
          if (!Grid.owned(s, x, y, 0) || CT.Tiles.at(s, 0, x, y) === tl.id) continue;
          if (s.cash - tl.cost < reserve * 2) break;
          if (CT.Tiles.paint(s, 0, x, y, tl.id).ok) painted++;
        }
        if (painted) { log.tiles = (log.tiles || 0) + painted; bought++; State.derive(s); }
      }
    }
    if (!bought) log.idleH++; else log.idleH = 0;
    log.maxIdle = Math.max(log.maxIdle, log.idleH);
  }

  /** Igra do 'days' dni ali do nakupa vseh lokacij; vrne poročilo. */
  async function run(style, days, budgetMs) {
    const sty = STY[style] || STY.povprecen;
    const G = CT.Game;
    if (CT.Landing && CT.Landing.isOpen && CT.Landing.isOpen()) CT.Landing.hide();
    CT.UI.closeModal && CT.UI.closeModal();
    G._headless = true;
    const s = G.state;
    s.settings.monthReport = false;
    if (s.stats.tut) s.stats.tut.done = true;
    const c0 = s.clock;
    const log = { buys: 0, zones: 0, ups: 0, hires: 0, idleH: 0, maxIdle: 0 };
    const curve = [];
    const marks = {};
    const order = Object.keys(CFG.SITE_DEFS);
    const t0 = performance.now();
    let lastHour = Math.floor(s.clock / 60);
    let heapStop = false;
    // v5.4: simulacija teče v kosih po ~250 ms in vmes odda nadzor brskalniku (časovniki, čiščenje pomnilnika),
    // sicer se je brskalnik pri dolgih simulacijah sesul
    const more = () => (s.clock - c0) < days * 1440 && performance.now() - t0 < budgetMs && !s.gameOver && !heapStop;
    while (more()) {
      const slice = performance.now();
      while (more() && performance.now() - slice < 250) {
      CT.Sim.step(s, 0.5);
      const h = Math.floor(s.clock / 60);
      if (h !== lastHour) {
        lastHour = h;
        hour(s, sty, log);
        if (h % 24 === 0 && performance.memory && performance.memory.usedJSHeapSize > 1.4e9) heapStop = true;
        if (h % 24 === 0) {
          curve.push(window.__lastCurve = { day: Math.round((s.clock - c0) / 1440), realH: +realH(s, c0).toFixed(2), cash: Math.round(s.cash), prestige: Math.round(s.d.prestige), level: s.d.level, items: s.items.length, zones: s.zones.length, guests: s.finance.history.length ? s.finance.history[s.finance.history.length - 1].guests : 0, ops: s.finance.history.length ? Math.round(s.finance.history[s.finance.history.length - 1].ops) : 0, heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null });
        }
        if (h % 24 === 0 && window.__lastCurve) console.log('CURVE ' + JSON.stringify(Object.assign({ marks }, window.__lastCurve, { guestsNow: s.guests.length, log: s.log.length })));
        for (const lv of [2, 3, 4, 5]) if (!marks['lvl' + lv] && s.d.level >= lv) marks['lvl' + lv] = +realH(s, c0).toFixed(2);
        for (const id of order) {
          const def = CFG.SITE_DEFS[id];
          if (marks[id] || s.sites[id]) continue;
          if (!marks[id + '_cash'] && s.cash >= def.price) marks[id + '_cash'] = +realH(s, c0).toFixed(2);
          const c = CT.Sites.canBuy(s, id);
          if (c.ok) {
            marks[id] = +realH(s, c0).toFixed(2);
            // kupi in nadaljuj rast na novi lokaciji (kot igralec)
            CT.Sites.buy(s, id);
          }
          break;
        }
      }
      }
      await new Promise((r) => setTimeout(r, 0));
    }
    return { heapStop, gameOver: !!s.gameOver, lastLog: s.gameOver ? s.log.slice(-25).map((l) => l.text || l.t || JSON.stringify(l)) : [], style, days: +((s.clock - c0) / 1440).toFixed(1), realH: +realH(s, c0).toFixed(2), wallMs: Math.round(performance.now() - t0), marks, log, end: curve[curve.length - 1], curve: curve.filter((x, i) => i % 2 === 0) };
  }
  return { run, STY };
})();
