/* =========================================================================
 * CASINO TYCOON v5.4 — cilji, mejniki, dosežki in voden začetek
 * Dosežki prinašajo trajen ugled (prestiž) in gotovino; izzivi po resortih
 * dajo vsakemu resortu svoje cilje. Voden začetek (»Prvih 10 minut«) nove
 * igralce s 5 nalogami pripelje do prvega uspeha.
 * Preverjanje teče enkrat na igralno minuto (poceni), okno se riše le odprto.
 * ========================================================================= */
(function (CT) {
  'use strict';
  const CFG = CT.CFG;
  const U = CT.U;
  const UI = CT.UI;
  const A = UI.actions;
  const Ev = CT.Events;
  const G = () => CT.Game;
  const esc = U.esc;

  const count = (s, f) => s.items.reduce((a, it) => a + (f(CFG.ITEMS[it.type], it) ? 1 : 0), 0);
  const games = (s) => count(s, (d) => !!d.game);
  const maxDay = (s) => Math.max(0, ...s.finance.history.map((h) => h.ops || 0));
  const maxGuests = (s) => Math.max(s.finance.dayGuests || 0, ...s.finance.history.map((h) => h.guests || 0));
  const monthBest = (s) => {
    if (!CT.Finance) return 0;
    return Math.max(0, ...CT.Finance.keys(s).map((k) => CT.Finance.total(s, k, 'all').ops));
  };
  const allZones = (s) => s.zones.length / Math.max(1, CFG.ZONES.length);
  const sitesOwned = (s) => (s.sites ? Object.keys(s.sites).length : 1);
  const p = (v, n) => Math.min(1, v / n);

  // [id, ikona, ime, opis, napredek(s) 0..1, nagrada {pr: prestiž, cash}, skupina, resort]
  const LIST = [
    ['m_first', '🎰', 'Prvi avtomat', 'Postavi svojo prvo igralno napravo.', (s) => p(Math.max(s.stats.bought || 0, games(s) - 3), 1), { pr: 1, cash: 500 }, 'Začetek'],
    ['m_10', '🎰', 'Igralnica', 'Imej 10 igralnih naprav hkrati.', (s) => p(games(s), 10), { pr: 3, cash: 2000 }, 'Rast'],
    ['m_50', '🎰', 'Pravi kazino', 'Imej 50 igralnih naprav hkrati.', (s) => p(games(s), 50), { pr: 8, cash: 25000 }, 'Rast'],
    ['m_150', '🏙️', 'Igralniški imperij', 'Imej 150 igralnih naprav hkrati.', (s) => p(games(s), 150), { pr: 15, cash: 250000 }, 'Rast'],
    ['live_1', '🃏', 'Delivec za mizo', 'Postavi prvo live mizo z delivcem.', (s) => p(count(s, (d) => d.group === 'live'), 1), { pr: 3, cash: 5000 }, 'Rast'],
    ['bar_1', '🍸', 'Na zdravje', 'Postavi bar, bistro ali restavracijo.', (s) => p(count(s, (d) => d.service === 'drink' || d.service === 'meal'), 1), { pr: 2, cash: 1500 }, 'Začetek'],
    ['hotel', '🏨', 'Hotel odprt', 'Imej recepcijo in vsaj eno hotelsko sobo.', (s) => p(count(s, (d, it) => it.type === 'reception'), 1) * 0.5 + p(count(s, (d) => d.group === 'hotel' && (d.cat === 'room' || d.cat === 'suite')), 1) * 0.5, { pr: 5, cash: 20000 }, 'Rast'],
    ['up_gold', '★', 'Zlata nadgradnja', 'Nadgradi napravo na stopnjo ★★ Zlato.', (s) => p(count(s, (d, it) => (it.level || 1) >= 2), 1), { pr: 2, cash: 3000 }, 'Rast'],
    ['up_dia', '💎', 'Diamantna nadgradnja', 'Nadgradi napravo na stopnjo ★★★ Diamant.', (s) => p(count(s, (d, it) => (it.level || 1) >= 3), 1), { pr: 5, cash: 15000 }, 'Rast'],
    ['g_100', '👥', 'Polna hiša', 'Sprejmi 100 gostov v enem dnevu.', (s) => p(maxGuests(s), 100), { pr: 4, cash: 5000 }, 'Gostje'],
    ['g_500', '👥', 'Množica', 'Sprejmi 500 gostov v enem dnevu.', (s) => p(maxGuests(s), 500), { pr: 10, cash: 50000 }, 'Gostje'],
    ['g_2000', '🎉', 'Mesto, ki nikoli ne spi', 'Sprejmi 2.000 gostov v enem dnevu.', (s) => p(maxGuests(s), 2000), { pr: 18, cash: 400000 }, 'Gostje'],
    ['rep_90', '⭐', 'Sloves', 'Dosezi ugled 90.', (s) => p(s.reputation, 90), { pr: 6, cash: 30000 }, 'Gostje'],
    ['d_10k', '💵', 'Dober dan', 'Zaključi dan z dobičkom $10.000.', (s) => p(maxDay(s), 10000), { pr: 3, cash: 3000 }, 'Denar'],
    ['d_100k', '💵', 'Odličen dan', 'Zaključi dan z dobičkom $100.000.', (s) => p(maxDay(s), 100000), { pr: 8, cash: 30000 }, 'Denar'],
    ['d_1m', '💰', 'Milijonski dan', 'Zaključi dan z dobičkom $1.000.000.', (s) => p(maxDay(s), 1e6), { pr: 15, cash: 250000 }, 'Denar'],
    ['mo_1m', '📅', 'Milijonski mesec', 'Zaključi mesec z dobičkom $1.000.000.', (s) => p(monthBest(s), 1e6), { pr: 8, cash: 100000 }, 'Denar'],
    ['mo_50m', '📅', 'Rekorden mesec', 'Zaključi mesec z dobičkom $50.000.000.', (s) => p(monthBest(s), 5e7), { pr: 20, cash: 2e6 }, 'Denar'],
    ['c_1m', '🏦', 'Milijonar', 'Imej $1.000.000 gotovine.', (s) => p(s.cash, 1e6), { pr: 5, cash: 0 }, 'Denar'],
    ['c_100m', '🏦', 'Stotinka milijarde', 'Imej $100.000.000 gotovine.', (s) => p(s.cash, 1e8), { pr: 15, cash: 0 }, 'Denar'],
    ['jp_1', '💥', 'Prvi jackpot', 'Gost zadene progresivni jackpot.', (s) => p(s.stats.jackpots || 0, 1), { pr: 2, cash: 0 }, 'Jackpoti'],
    ['jp_photo', '📸', 'Za album', 'Jackpot $10.000.000 ali več (fotografija v albumu).', (s) => p((s.stats.album || []).length, 1), { pr: 8, cash: 0 }, 'Jackpoti'],
    ['lvl_3', '🏆', 'Regionalni resort', 'Dosezi raven 3.', (s) => p(s.maxLevel, 3), { pr: 0, cash: 50000 }, 'Ravni'],
    ['lvl_4', '🏆', 'Las Vegas razred', 'Dosezi raven 4.', (s) => p(s.maxLevel, 4), { pr: 0, cash: 250000 }, 'Ravni'],
    ['lvl_5', '👑', 'Legenda', 'Dosezi raven 5.', (s) => p(s.maxLevel, 5), { pr: 0, cash: 1e6 }, 'Ravni'],
    ['site_2', '✈️', 'Druga lokacija', 'Kupi novo lokacijo (npr. Las Vegas).', (s) => p(sitesOwned(s), 2), { pr: 10, cash: 0 }, 'Ravni'],
    ['site_4', '🌍', 'Svetovna veriga', 'Imej 4 lokacije.', (s) => p(sitesOwned(s), 4), { pr: 25, cash: 0 }, 'Ravni'],
    // izzivi po resortih (napredek šteje samo, ko je resort aktiven)
    ['x_base_zones', '🏔️', 'Ves resort', 'Zakupi vse cone matičnega resorta.', (s) => allZones(s), { pr: 20, cash: 1e6 }, 'Izziv', 'base'],
    ['x_base_sky', '🌆', 'Sky Casino', 'Odpri 4. nadstropje (Sky foaje z dvigali) v matičnem resortu.', (s) => (s.zones.indexOf('f4lobby') >= 0 ? 1 : 0), { pr: 12, cash: 250000 }, 'Izziv', 'base'],
    ['x_base_day', '🏔️', 'Alpska zvezda', 'Dan z dobičkom $50.000 v matičnem resortu.', (s) => p(s.finance.history.length ? s.finance.history[s.finance.history.length - 1].ops || 0 : 0, 50000), { pr: 6, cash: 25000 }, 'Izziv', 'base'],
    ['x_vegas_300', '🎰', 'Strip v polnem sijaju', 'Imej 300 igralnih naprav v Las Vegasu.', (s) => p(games(s), 300), { pr: 20, cash: 1e6 }, 'Izziv', 'vegas'],
    ['x_vegas_titan', '🔱', 'Titan na Stripu', 'Postavi 4 avtomate Titan Millions v Las Vegasu.', (s) => p(count(s, (d, it) => it.type === 'titan'), 4), { pr: 10, cash: 500000 }, 'Izziv', 'vegas'],
    ['x_macau_vip', '🐉', 'Kralj baccarata', 'Imej 10 live miz v Macau.', (s) => p(count(s, (d) => d.group === 'live'), 10), { pr: 15, cash: 800000 }, 'Izziv', 'macau'],
    ['x_dubai_dia', '🏝️', 'Diamantna palma', 'Imej 50 naprav na stopnji ★★★ v Dubaju.', (s) => p(count(s, (d, it) => (it.level || 1) >= 3), 50), { pr: 20, cash: 2e6 }, 'Izziv', 'dubai'],
  ];
  const Goals = { LIST };
  CT.Goals = Goals;

  const st = (s) => {
    if (!s.stats.ach) s.stats.ach = {};
    return s.stats.ach;
  };

  function grant(s, g) {
    const a = st(s);
    if (a[g[0]]) return;
    a[g[0]] = { day: U.dayOf(s.clock) };
    const r = g[5];
    if (r.pr) s.stats.achPrestige = (s.stats.achPrestige || 0) + r.pr;
    if (r.cash) { s.cash += r.cash; CT.Econ.book(s, 'passive', 0); }
    CT.State.derive(s);
    const rw = [r.pr ? '+' + r.pr + ' ugleda' : '', r.cash ? '+' + U.money(r.cash) : ''].filter(Boolean).join(' · ');
    CT.Econ.log(s, '🏆 Dosežek: ' + g[2] + (rw ? ' (' + rw + ')' : ''), 'win');
    UI.toast('🏆 ' + CT.I18n.t('Dosežek') + ': ' + CT.I18n.t(g[2]) + (rw ? ' · ' + rw : ''), 'win');
    Ev.emit('sound', 'levelup');
    if (UI.modalOpen === 'goals') Goals.render();
  }

  Goals.check = function (s) {
    const a = st(s);
    for (const g of LIST) {
      if (a[g[0]]) continue;
      if (g[7] && (s.loc || 'base') !== g[7]) continue;
      let v = 0;
      try { v = g[4](s); } catch (e) { v = 0; }
      if (v >= 1) grant(s, g);
    }
  };

  // ob nakupu štejemo kupljene naprave (za »Prvi avtomat«)
  Ev.on('placed', () => { const s = G().state; s.stats.bought = (s.stats.bought || 0) + 1; });

  /* ------------------------- okno ------------------------- */

  Goals.html = function (s) {
    const a = st(s);
    const done = LIST.filter((g) => a[g[0]]).length;
    const groups = [];
    LIST.forEach((g) => { const k = g[6] === 'Izziv' ? 'Izzivi · ' + (CT.Sites ? CT.Sites.name(g[7]) : g[7]) : g[6]; if (groups.indexOf(k) < 0) groups.push(k); });
    let body = '';
    groups.forEach((k) => {
      const list = LIST.filter((g) => (g[6] === 'Izziv' ? 'Izzivi · ' + (CT.Sites ? CT.Sites.name(g[7]) : g[7]) : g[6]) === k);
      body += '<h4 class="gl-h">' + esc(k) + '</h4><div class="gl-grid">' + list.map((g) => {
        const got = a[g[0]];
        let v = 0;
        if (!got) { try { v = (g[7] && (s.loc || 'base') !== g[7]) ? 0 : g[4](s); } catch (e) { v = 0; } }
        const r = g[5];
        const rw = [r.pr ? '+' + r.pr + ' ⭐' : '', r.cash ? '+' + U.compact(r.cash) : ''].filter(Boolean).join(' · ');
        const locked = g[7] && !(s.sites && s.sites[g[7]]);
        return '<div class="gl-it' + (got ? ' got' : '') + (locked ? ' locked' : '') + '"><span class="gl-ic">' + g[1] + '</span><div><b>' + esc(g[2]) + '</b><small>' + esc(g[3]) + '</small>' +
          (got ? '<em>✓ ' + esc(U.dateShort(got.day)) + '</em>' : '<div class="fin-bar"><i style="width:' + (Math.min(1, v) * 100).toFixed(0) + '%"></i></div>') + '</div><span class="gl-rw">' + rw + '</span></div>';
      }).join('') + '</div>';
    });
    return '<div class="modal-head"><h2>🏆 Cilji in dosežki</h2><button class="icon-btn" data-action="closeModal">✕</button></div>' +
      '<div class="fin-kpis"><div><label>Doseženo</label><b>' + done + ' / ' + LIST.length + '</b><div class="fin-bar"><i style="width:' + (done / LIST.length * 100).toFixed(0) + '%"></i></div></div>' +
      '<div><label>Ugled iz dosežkov</label><b>+' + (s.stats.achPrestige || 0) + ' ⭐</b><small>trajno, šteje za raven</small></div>' +
      '<div><label>Album</label><b>' + (s.stats.album || []).length + ' 📸</b><small><a href="#" data-action="album">odpri album dosežkov</a></small></div></div>' + body;
  };
  Goals.render = function () {
    const card = document.getElementById('modalCard');
    if (!card) return;
    const sc = card.scrollTop;
    card.innerHTML = Goals.html(G().state);
    card.scrollTop = sc;
  };
  A.goals = () => UI.modal(Goals.html(G().state), 'goals');

  /* ------------------------- voden začetek: prvih 10 minut ------------------------- */

  const TUT = [
    { t: 'Kupi nov avtomat', d: 'Odpri 🎰 Naprave, izberi avtomat in ga postavi na prosto polje.', ok: (s) => (s.stats.bought || 0) >= 1, cash: 1000 },
    { t: 'Postavi bar', d: 'Gostje radi kaj spijejo — v 🎰 Naprave → Storitve postavi Koktajl bar.', ok: (s) => count(s, (d) => d.service === 'drink' || d.service === 'meal') >= 1, cash: 1500 },
    { t: 'Imej 8 igralnih naprav', d: 'Več naprav = več gostov naenkrat. Postavi jih skupaj, blizu vhoda.', ok: (s) => games(s) >= 8, cash: 2500 },
    { t: 'Sprejmi 40 gostov v dnevu', d: 'Pospeši čas (2× ali 3×) in opazuj, kako gostje prihajajo.', ok: (s) => maxGuests(s) >= 40, cash: 3000 },
    { t: 'Zaključi dan v plusu', d: 'Ob polnoči se dan zaključi — preveri rezultat v 📅 Koledarju.', ok: (s) => s.finance.history.some((h) => (h.ops || 0) > 0), cash: 5000 },
  ];
  Goals.TUT = TUT;
  const tut = (s) => s.stats.tut;

  function questEl() {
    let el = document.getElementById('quest');
    if (!el) {
      el = document.createElement('div');
      el.id = 'quest';
      document.getElementById('app').appendChild(el);
    }
    return el;
  }
  Goals.renderQuest = function () {
    const s = G().state;
    const q = tut(s);
    const el = questEl();
    if (!q || q.done || (CT.Landing && CT.Landing.isOpen && CT.Landing.isOpen())) { el.className = 'hidden'; return; }
    const i = q.step;
    const cur = TUT[i];
    el.className = q.min ? 'min' : '';
    el.innerHTML = '<div class="q-head" data-action="questMin"><span>🎯 ' + esc(CT.I18n.t('Prvih 10 minut')) + '</span><b>' + i + ' / ' + TUT.length + '</b><i>' + (q.min ? '▾' : '▴') + '</i></div>' +
      (q.min ? '' : '<ol class="q-list">' + TUT.map((x, k) => '<li class="' + (k < i ? 'done' : k === i ? 'cur' : '') + '"><span>' + (k < i ? '✓' : k + 1) + '</span><div><b>' + esc(x.t) + '</b>' + (k === i ? '<small>' + esc(x.d) + '</small><em>nagrada ' + U.money(x.cash) + '</em>' : '') + '</div></li>').join('') + '</ol>' +
        '<div class="q-foot"><button class="btn ghost" data-action="questSkip">Preskoči uvod</button></div>');
  };
  A.questMin = () => { const q = tut(G().state); if (q) { q.min = !q.min; Goals.renderQuest(); } };
  A.questSkip = () => { const q = tut(G().state); if (q) { q.done = true; Goals.renderQuest(); } };

  function tutTick(s) {
    const q = tut(s);
    if (!q || q.done) return;
    let changed = false;
    while (q.step < TUT.length && TUT[q.step].ok(s)) {
      const x = TUT[q.step];
      s.cash += x.cash;
      CT.Econ.log(s, '🎯 Naloga opravljena: ' + x.t + ' (+' + U.money(x.cash) + ')', 'win');
      UI.toast('🎯 ' + CT.I18n.t(x.t) + ' ✓ · +' + U.money(x.cash), 'win');
      q.step++;
      changed = true;
    }
    if (q.step >= TUT.length) {
      q.done = true;
      s.stats.achPrestige = (s.stats.achPrestige || 0) + 2;
      CT.State.derive(s);
      UI.toast('🎉 ' + CT.I18n.t('Uvod končan! Kazino teče — naprej te vodijo cilji (🏆) in pomočnik (💡).'), 'win');
      Ev.emit('sound', 'levelup');
    }
    if (changed) Goals.renderQuest();
  }

  /** Nova igra dobi uvod; stare shranjene igre ga ne dobijo. */
  function ensureTut(s) {
    if (s.stats.tut) return;
    const fresh = s.clock < 1440 && s.items.length <= 5 && s.finance.history.length === 0;
    s.stats.tut = { step: 0, done: !fresh, min: !!UI.mobile };
  }

  // preverjanje enkrat na igralno minuto (poceni)
  let acc = 0, lastClock = -1;
  const baseTick = UI.tick;
  UI.tick = function (dt) {
    baseTick.call(UI, dt);
    const s = G() && G().state;
    if (!s) return;
    acc += dt;
    if (acc < 0.5) return;
    acc = 0;
    if (s.clock !== lastClock) {
      lastClock = s.clock;
      ensureTut(s);
      tutTick(s);
      Goals.check(s);
    }
    const el = document.getElementById('quest');
    const shouldShow = s.stats.tut && !s.stats.tut.done && !UI.drawer && !UI.modalOpen && !(CT.Landing && CT.Landing.isOpen && CT.Landing.isOpen());
    if (shouldShow && (!el || el.classList.contains('hidden') || !el.innerHTML)) Goals.renderQuest();
    else if (!shouldShow && el && !el.classList.contains('hidden')) el.className = 'hidden';
  };
  Ev.on('siteSwitch', () => setTimeout(Goals.renderQuest, 50));
})(window.CT);
