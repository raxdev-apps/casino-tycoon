/* =========================================================================
 * CASINO TYCOON v5.4 — množične akcije, razveljavi in upravnik
 * • Razveljavi (Ctrl+Z ali gumb ↶): nakup, prodaja, premik/obrat, nadgradnja
 *   in množične akcije. Nakup in nadgradnjo lahko razveljaviš 2 igralni uri
 *   (polno vračilo), prodajo in premik kadarkoli med zadnjimi 20 dejanji.
 * • Množične akcije v oknu naprave: nadgradi vse iste vrste, zamenjaj vse z drugo
 *   napravo enake velikosti.
 * • Upravnik (od ravni 4): sam servisira obrabljene naprave, zaposluje manjkajoče
 *   osebje in naroča nastope na odru. Plača $150/uro.
 * ========================================================================= */
(function (CT) {
  'use strict';
  const CFG = CT.CFG;
  const U = CT.U;
  const UI = CT.UI;
  const A = UI.actions;
  const Ev = CT.Events;
  const Econ = CT.Econ;
  const State = CT.State;
  const Grid = CT.Grid;
  const G = () => CT.Game;
  const esc = U.esc;

  /* ------------------------- razveljavi ------------------------- */

  const Undo = { stack: [], busy: false, group: null };
  CT.Undo = Undo;
  const WINDOW = 120; // igralne minute za polno vračilo nakupa / nadgradnje

  function push(rec) {
    if (Undo.busy) return;
    rec.t = G().state.clock;
    rec.loc = G().state.loc || 'base';
    if (Undo.group) { Undo.group.list.push(rec); return; }
    Undo.stack.push(rec);
    if (Undo.stack.length > 20) Undo.stack.shift();
    renderBtn();
  }
  const clone = (o) => JSON.parse(JSON.stringify(o));

  const baseBuy = Econ.buyItem, baseSell = Econ.sellItem, baseMove = Econ.moveItem, baseUp = Econ.upgradeItem;
  Econ.buyItem = function (s, type, x, y, rot, floor) {
    const r = baseBuy.apply(Econ, arguments);
    if (r && r.ok) push({ k: 'buy', uid: r.item.uid, cost: CFG.ITEMS[type].cost, name: CFG.ITEMS[type].name });
    return r;
  };
  Econ.sellItem = function (s, uid) {
    const it = State.item(s, uid);
    const snap = it ? clone(it) : null;
    const r = baseSell.apply(Econ, arguments);
    if (r && r.ok && snap) { snap.dealer = null; push({ k: 'sell', item: snap, value: r.value, name: CFG.ITEMS[snap.type].name }); }
    return r;
  };
  Econ.moveItem = function (s, uid, x, y, rot, floor) {
    const it = State.item(s, uid);
    const prev = it ? { x: it.x, y: it.y, rot: it.rot, floor: it.floor } : null;
    const r = baseMove.apply(Econ, arguments);
    if (r && r.ok && prev && (prev.x !== x || prev.y !== y || prev.rot !== rot || (floor !== undefined && prev.floor !== floor))) push({ k: 'move', uid, prev, name: CFG.ITEMS[it.type].name });
    return r;
  };
  Econ.upgradeItem = function (s, uid) {
    const it = State.item(s, uid);
    const cost = it ? Econ.upgradeCost(it) : 0;
    const r = baseUp.apply(Econ, arguments);
    if (r && r.ok) push({ k: 'up', uid, cost, name: CFG.ITEMS[it.type].name });
    return r;
  };

  /** Ali je dejanje še mogoče razveljaviti (in zakaj ne). */
  function blocker(s, rec) {
    if (rec.loc !== (s.loc || 'base')) return 'dejanje je na drugi lokaciji';
    if ((rec.k === 'buy' || rec.k === 'up') && s.clock - rec.t > WINDOW) return 'nakup je starejši od 2 igralnih ur';
    if (rec.k === 'group') { for (const r of rec.list) { const b = blocker(s, r); if (b) return b; } }
    return null;
  }

  function undoOne(s, rec) {
    if (rec.k === 'buy') {
      const it = State.item(s, rec.uid);
      if (!it) return false;
      const r = baseSell.call(Econ, s, rec.uid);
      if (!r.ok) return false;
      Econ.book(s, 'sales', -r.value);
      Econ.book(s, 'capex', rec.cost);
      return true;
    }
    if (rec.k === 'sell') {
      const it = rec.item;
      if (s.cash < rec.value) return false;
      const chk = Grid.canPlace(s, it.type, it.x, it.y, it.rot, null, it.floor || 0);
      if (!chk.ok) return false;
      if (State.item(s, it.uid)) it.uid = s.nextUid++;
      s.items.push(it);
      State.hydrate(it);
      Econ.book(s, 'sales', -rec.value);
      s._gridVer++;
      State.derive(s);
      if (CFG.ITEMS[it.type].needsDealer) Econ.autoAssignOne(s, it);
      return true;
    }
    if (rec.k === 'move') {
      const r = baseMove.call(Econ, s, rec.uid, rec.prev.x, rec.prev.y, rec.prev.rot, rec.prev.floor);
      return !!(r && r.ok);
    }
    if (rec.k === 'up') {
      const it = State.item(s, rec.uid);
      if (!it || it.level <= 1) return false;
      it.level--;
      it.spent -= rec.cost;
      Econ.book(s, 'capex', rec.cost);
      State.derive(s);
      return true;
    }
    if (rec.k === 'group') {
      let ok = 0;
      for (let i = rec.list.length - 1; i >= 0; i--) if (undoOne(s, rec.list[i])) ok++;
      return ok > 0;
    }
    return false;
  }

  Undo.can = function () {
    const s = G().state;
    const rec = Undo.stack[Undo.stack.length - 1];
    return rec && !blocker(s, rec) ? rec : null;
  };
  Undo.run = function () {
    const s = G().state;
    const rec = Undo.stack[Undo.stack.length - 1];
    if (!rec) { UI.toast('Ni dejanja za razveljavitev.', 'info'); return; }
    const b = blocker(s, rec);
    if (b) { UI.toast('Ni mogoče razveljaviti: ' + b + '.', 'warn'); return; }
    Undo.busy = true;
    let ok = false;
    try { ok = undoOne(s, rec); } finally { Undo.busy = false; }
    Undo.stack.pop();
    renderBtn();
    if (ok) {
      const lbl = { buy: 'nakup', sell: 'prodaja', move: 'premik', up: 'nadgradnja', group: 'množična akcija' }[rec.k];
      Econ.log(s, '↶ Razveljavljeno: ' + lbl + ' · ' + rec.name, 'info');
      UI.toast('↶ ' + CT.I18n.t('Razveljavljeno') + ': ' + CT.I18n.t(lbl) + ' · ' + CT.I18n.t(rec.name), 'info');
      Ev.emit('sound', 'click');
      if (G().selected != null && !State.item(s, G().selected)) G().select(null);
      UI.refreshInspector && UI.refreshInspector(true);
      UI.refreshDrawer && UI.refreshDrawer(true);
    } else UI.toast('Razveljavitev ni uspela (prostor je zaseden ali ni dovolj gotovine).', 'warn');
  };
  Undo.begin = (name) => { Undo.group = { k: 'group', list: [], name }; };
  Undo.end = () => { const g = Undo.group; Undo.group = null; if (g && g.list.length) push(g); };

  function renderBtn() {
    let b = document.getElementById('navUndo');
    if (!b) {
      const wrap = document.querySelector('#nav .nav-ovl');
      if (!wrap) return;
      wrap.insertAdjacentHTML('beforeend', '<button id="navUndo" data-action="undo" title="Razveljavi zadnje dejanje (Ctrl+Z)">↶</button>');
      b = document.getElementById('navUndo');
    }
    const rec = Undo.can();
    b.disabled = !rec;
    b.title = CT.I18n.t('Razveljavi zadnje dejanje (Ctrl+Z)') + (rec ? ': ' + CT.I18n.t(rec.name) : '');
  }
  A.undo = () => Undo.run();
  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if ((e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'Z')) { e.preventDefault(); Undo.run(); }
  });
  Ev.on('siteSwitch', () => { Undo.stack = []; renderBtn(); });

  /* ------------------------- množične akcije ------------------------- */

  function sameType(s, it) { return s.items.filter((x) => x.type === it.type); }

  /** Zamenjave: ista skupina in enaka velikost, odklenjene, različne. */
  function replacements(s, it) {
    const def = CFG.ITEMS[it.type];
    const lvl = State.unlockLevel(s);
    return Object.keys(CFG.ITEMS).filter((k) => {
      const d = CFG.ITEMS[k];
      return k !== it.type && d.group === def.group && d.size[0] === def.size[0] && d.size[1] === def.size[1] && d.level <= lvl && !!d.game === !!def.game && (d.style !== 'pool');
    });
  }

  A.bulkUpgrade = (d) => {
    const s = G().state;
    const it = State.item(s, +d.uid);
    if (!it) return;
    const list = sameType(s, it).filter((x) => x.level === it.level && x.level < CFG.MAX_UPGRADE);
    let n = 0, spent = 0;
    Undo.begin(CFG.ITEMS[it.type].name + ' ×' + list.length);
    for (const x of list) {
      const c = Econ.upgradeCost(x);
      if (s.cash < c) break;
      const r = Econ.upgradeItem(s, x.uid);
      if (r && r.ok) { n++; spent += c; }
    }
    Undo.end();
    UI.toast('⬆ ' + n + ' × ' + CT.I18n.t(CFG.ITEMS[it.type].name) + ' · ' + U.money(-spent, { sign: true }) + (n < list.length ? ' · ' + CT.I18n.t('zmanjkalo je gotovine') : ''), n ? 'win' : 'warn');
    UI.refreshInspector(true);
  };

  A.bulkReplaceMenu = (d) => {
    const s = G().state;
    const it = State.item(s, +d.uid);
    if (!it) return;
    const def = CFG.ITEMS[it.type];
    const all = sameType(s, it);
    const sellSum = all.reduce((a, x) => a + State.sellValue(s, x), 0);
    const opts = replacements(s, it).sort((a, b) => CFG.ITEMS[a].cost - CFG.ITEMS[b].cost);
    UI.modal('<div class="modal-head"><h2>🔁 Zamenjaj vse: ' + esc(def.name) + ' (' + all.length + ')</h2><button class="icon-btn" data-action="closeModal">✕</button></div>' +
      '<p class="note">Vse naprave te vrste se prodajo po amortizirani vrednosti (skupaj ' + U.money(sellSum) + ') in na istih mestih postavijo nove. Nadgradnje se ne prenesejo. Dejanje lahko razveljaviš (↶) v 2 igralnih urah.</p>' +
      (opts.length ? '<div class="rep-grid">' + opts.map((k) => {
        const nd = CFG.ITEMS[k];
        const net = nd.cost * all.length - sellSum;
        return '<button class="rep-it" data-action="bulkReplace" data-uid="' + it.uid + '" data-type="' + k + '"' + (s.cash < net ? ' disabled' : '') + '><img alt="" src="' + CT.Render.icon(k) + '"><b>' + esc(nd.name) + '</b><small>' + esc(nd.tierName || '') + '</small><span>' + U.money(nd.cost) + ' / kos · skupaj ' + U.money(net, { sign: true }) + '</span></button>';
      }).join('') + '</div>' : '<p>Ni drugih naprav enake velikosti in skupine.</p>'), 'replace');
  };

  A.bulkReplace = (d) => {
    const s = G().state;
    const it = State.item(s, +d.uid);
    if (!it) return;
    const old = it.type, nt = d.type;
    const list = sameType(s, it).map((x) => ({ uid: x.uid, x: x.x, y: x.y, rot: x.rot, floor: x.floor || 0 }));
    let n = 0;
    Undo.begin(CFG.ITEMS[old].name + ' → ' + CFG.ITEMS[nt].name);
    for (const p of list) {
      if (s.cash < CFG.ITEMS[nt].cost - State.sellValue(s, State.item(s, p.uid))) break;
      const r1 = Econ.sellItem(s, p.uid);
      if (!r1.ok) continue;
      const r2 = Econ.buyItem(s, nt, p.x, p.y, p.rot, p.floor);
      if (r2 && r2.ok) n++;
    }
    Undo.end();
    UI.closeModal();
    G().select(null);
    UI.toast('🔁 ' + n + ' × ' + CT.I18n.t(CFG.ITEMS[old].name) + ' → ' + CT.I18n.t(CFG.ITEMS[nt].name), n ? 'win' : 'warn');
  };

  // gumbi v oknu naprave
  const baseInsp = UI.refreshInspector;
  UI.refreshInspector = function (force) {
    baseInsp.call(UI, force);
    const g = G();
    const it = g && g.selected != null ? State.item(g.state, g.selected) : null;
    const box = document.querySelector('#inspector .insp-actions');
    if (!it || !box || box.querySelector('[data-bulk]')) return;
    const s = g.state;
    const all = sameType(s, it);
    if (all.length < 2) return;
    const same = all.filter((x) => x.level === it.level && x.level < CFG.MAX_UPGRADE);
    const upCost = same.reduce((a, x) => a + Econ.upgradeCost(x), 0);
    const reps = replacements(s, it).length;
    box.insertAdjacentHTML('beforeend',
      (same.length > 1 ? '<button class="btn ghost" data-bulk="1" data-action="bulkUpgrade" data-uid="' + it.uid + '" title="Nadgradi vse naprave te vrste na isti stopnji">⬆ Nadgradi vse (' + same.length + ') · ' + U.money(upCost) + '</button>' : '') +
      (reps ? '<button class="btn ghost" data-bulk="1" data-action="bulkReplaceMenu" data-uid="' + it.uid + '">🔁 Zamenjaj vse (' + all.length + ')</button>' : ''));
  };

  /* ------------------------- upravnik ------------------------- */

  const MGR_LEVEL = 4, MGR_WAGE = 150;
  const mgr = (s) => s.stats.manager || (s.stats.manager = { on: false, repair: true, hire: true, stage: true, log: [] });

  function mlog(s, txt) {
    const m = mgr(s);
    m.log.unshift({ t: s.clock, txt });
    if (m.log.length > 30) m.log.length = 30;
    Econ.log(s, '🧑‍💼 Upravnik: ' + txt, 'info');
  }

  function hireIf(s, role, need, why) {
    const have = s.staff.filter((x) => x.role === role).length;
    if (have >= need) return 0;
    const t = CFG.STAFF[role].tiers[0];
    if (s.cash < t.hire + (CT.Finance ? CT.Finance.reserveTarget(s) : 0)) return 0;
    const r = Econ.hire(s, role, 0);
    if (r && r.ok) { mlog(s, 'zaposlil ' + CFG.STAFF[role].name.toLowerCase() + ' (' + why + ')'); return 1; }
    return 0;
  }

  function mgrHour(s) {
    const m = mgr(s);
    if (!m.on || State.unlockLevel(s) < MGR_LEVEL) return;
    Econ.book(s, 'wages', -MGR_WAGE);
    const d = s.d;
    if (m.hire) {
      const tables = s.items.filter((it) => CFG.ITEMS[it.type].needsDealer).length;
      let hired = 0;
      if (tables) { hired += hireIf(s, 'dealer', Math.ceil(tables * 1.25), tables + ' miz'); if (hired) Econ.autoAssignAll(s); }
      if (d.kitchens) hired += hireIf(s, 'cook', d.kitchens, 'kuhinja');
      if (d.receptions) hired += hireIf(s, 'receptionist', d.receptions, 'recepcija');
      if (d.cashiers) hired += hireIf(s, 'cashier', d.cashiers, 'blagajna');
      const breakable = s.items.filter((it) => CT.Maint.canBreak(CFG.ITEMS[it.type])).length;
      if (breakable >= 20) hireIf(s, 'technician', Math.max(1, Math.round(breakable / 60)), breakable + ' naprav');
    }
    if (m.repair) {
      // preventivni servis najbolj obrabljenih naprav (do 4 na uro)
      const worn = s.items.filter((it) => !it.broken && CT.Maint.canBreak(CFG.ITEMS[it.type]) && (it.wearH || 0) >= 30).sort((a, b) => b.wearH - a.wearH).slice(0, 4);
      let n = 0, cost = 0;
      for (const it of worn) {
        const c = CT.Maint.serviceCost(it);
        if (s.cash < c + (CT.Finance ? CT.Finance.reserveTarget(s) : 0)) break;
        const r = CT.Maint.service(s, it.uid);
        if (r && r.ok) { n++; cost += c; }
      }
      if (n) mlog(s, 'servisiral ' + n + ' obrabljenih naprav (' + U.money(-cost, { sign: true }) + ')');
    }
    if (m.stage && CT.Venue && CT.Venue.stageTier(s)) {
      CT.Venue.slots(s).forEach((sl) => {
        if (sl.chosen) return;
        const offers = CT.Venue.offers(s, sl.day);
        const best = offers.map((a) => [a, CT.Venue.estimate(s, a).net]).sort((a, b) => b[1] - a[1])[0];
        if (best && best[1] > 0 && s.cash > best[0].fee * 2) {
          CT.Venue.pick(s, sl.day, best[0].id);
          mlog(s, 'naročil nastop ' + best[0].name + ' za ' + U.dateShort(sl.day) + ' (ocena ' + U.money(best[1], { sign: true }) + ')');
        }
      });
    }
  }
  Ev.on('hourly', () => { try { mgrHour(G().state); } catch (e) { try { console.error('manager', e); } catch (e2) { /* */ } } });

  function mgrHtml(s) {
    const m = mgr(s);
    const ok = State.unlockLevel(s) >= MGR_LEVEL;
    const row = (k, name, sub) => '<div class="row"><div><div class="name">' + name + '</div><div class="sub">' + sub + '</div></div><div class="seg"><button data-action="mgrSet" data-k="' + k + '" data-v="1" class="' + (m[k] ? 'on' : '') + '">Vklop</button><button data-action="mgrSet" data-k="' + k + '" data-v="0" class="' + (m[k] ? '' : 'on') + '">Izklop</button></div></div>';
    return '<div class="modal-head"><h2>🧑‍💼 Upravnik</h2><button class="icon-btn" data-action="closeModal">✕</button></div>' +
      (ok ? '' : '<div class="box"><p class="note">Upravnika lahko zaposliš od ravni ' + MGR_LEVEL + ' naprej (zdaj raven ' + State.unlockLevel(s) + ').</p></div>') +
      '<div class="box"><div class="row"><div><div class="name">Upravnik ' + (m.on ? '<span class="pos">dela</span>' : '<span class="note">ni zaposlen</span>') + '</div><div class="sub">Plača ' + U.money(MGR_WAGE) + '/uro. Skrbi za drobnarije, da se lahko posvetiš rasti. Spoštuje rezervo blagajne.</div></div>' +
      '<div class="seg"><button data-action="mgrSet" data-k="on" data-v="1" class="' + (m.on ? 'on' : '') + '"' + (ok ? '' : ' disabled') + '>Zaposli</button><button data-action="mgrSet" data-k="on" data-v="0" class="' + (m.on ? '' : 'on') + '">Odpusti</button></div></div></div>' +
      '<div class="box"><h4>Naloge</h4>' +
      row('repair', '🛠 Servis in popravila', 'Vsako uro preventivno servisira do 4 najbolj obrabljene naprave (manj okvar).') +
      row('hire', '🤵 Zaposlovanje', 'Zaposli manjkajoče delivce, kuharje, receptorje, blagajnike in hišne serviserje.') +
      row('stage', '🎤 Naročanje nastopov', 'Za petke in sobote izbere nastop z najboljšim pričakovanim dobičkom.') +
      '</div>' +
      '<div class="box"><h4>Zadnja dejanja</h4>' + (m.log.length ? '<table class="t"><tbody>' + m.log.slice(0, 12).map((l) => '<tr><td class="note">' + esc(U.dateShort(U.dayOf(l.t))) + ' ' + U.clock(l.t) + '</td><td>' + esc(l.txt) + '</td></tr>').join('') + '</tbody></table>' : '<p class="note">Še nič.</p>') + '</div>';
  }
  A.manager = () => UI.modal(mgrHtml(G().state), 'manager');
  A.mgrSet = (d) => {
    const s = G().state;
    const m = mgr(s);
    m[d.k] = d.v === '1';
    if (d.k === 'on') mlog(s, m.on ? 'začel z delom' : 'odpuščen');
    const card = document.getElementById('modalCard');
    if (card) card.innerHTML = mgrHtml(s);
  };
  // gumb v meniju Osebje
  ['staff'].forEach((p) => {
    const panel = UI.panels[p];
    if (!panel) return;
    const base = panel.html;
    panel.html = function (s, ui) {
      const m = mgr(s);
      const ok = State.unlockLevel(s) >= MGR_LEVEL;
      return '<div class="again mgr-row"><span style="font-size:26px">🧑‍💼</span><div><small>Pozna igra</small><b>Upravnik ' + (m.on ? '· dela' : ok ? '· na voljo' : '· od ravni ' + MGR_LEVEL) + '</b></div><button class="btn primary" data-action="manager">' + (m.on ? 'Nastavitve' : 'Odpri') + '</button></div>' + base.call(panel, s, ui);
    };
  });

  setTimeout(renderBtn, 500);
  let acc = 0;
  const baseTick = UI.tick;
  UI.tick = function (dt) { baseTick.call(UI, dt); acc += dt; if (acc > 1) { acc = 0; renderBtn(); } };
})(window.CT);
