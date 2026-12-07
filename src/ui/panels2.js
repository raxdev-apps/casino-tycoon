/* =========================================================================
 * CASINO TYCOON v4.2 — prenovljena menija Osebje in Resort.
 * Osebje = ljudje (zaposlovanje po oddelkih, ekipa, varnost).
 * Resort = objekti (restavracija, hotel, wellness, oder s programom).
 * ========================================================================= */
(function (CT) {
  'use strict';
  const CFG = CT.CFG;
  const U = CT.U;
  const UI = CT.UI;
  const A = UI.actions;
  const State = CT.State;
  const Econ = CT.Econ;
  const Grid = CT.Grid;
  const esc = U.esc;

  /* ------------------------- skupni gradniki ------------------------- */

  const kpi = (ic, label, val, cls, sub) =>
    '<div class="kpi ' + (cls || '') + '"><i>' + ic + '</i><div><label>' + label + '</label><b>' + val + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</div></div>';

  const hero = (cls, ic, title, sub, kpis) =>
    '<div class="ph-hero ' + cls + '"><div class="ph-top"><span class="ph-ic">' + ic + '</span><div><h4>' + title + '</h4><p>' + sub + '</p></div></div>' +
    '<div class="kpis">' + kpis + '</div></div>';

  const chip = (ok, text, act) =>
    '<span class="chip ' + (ok ? 'ok' : 'bad') + '"' + (act || '') + '>' + (ok ? '✓ ' : '✗ ') + text + '</span>';

  const seg = (cur, items, action) => '<div class="seg2">' + items.map((it) =>
    '<button class="' + (cur === it[0] ? 'on' : '') + '" data-action="' + action + '" data-v="' + it[0] + '">' + it[1] + '</button>').join('') + '</div>';

  /* ------------------------- OSEBJE ------------------------- */

  const ROLE = {
    dealer: { ic: '🤵', lvl: 1, col: 'c-rose', desc: (t) => 'Vodi live mizo. Hitrost ' + Math.round(t.speed * 100) + ' % · utrujanje ' + Math.round(t.fatigue * 100) + ' %.' },
    cashier: { ic: '💰', lvl: 2, col: 'c-gold', desc: () => 'Obvezen za blagajno — gostje dvignejo nov denar in igrajo dlje.' },
    waiter: { ic: '🍹', lvl: 1, col: 'c-teal', desc: () => 'Streže goste pri avtomatih. Potrebuje Koktajl bar kot bazo.' },
    technician: { ic: '🔧', lvl: 1, col: 'c-blue', desc: () => 'Popravi okvare za ceno delov. Več serviserjev = krajša vrsta.' },
    security: { ic: '🛡️', lvl: 3, col: 'c-steel', desc: (t) => 'Patruljira in preprečuje prepire, žeparje in goljufe. Pokrije ~' + Math.round(45 * (t.power || 1)) + ' gostov.' },
    cook: { ic: '👨‍🍳', lvl: 2, col: 'c-orange', desc: () => 'Brez kuharja kuhinja ne kuha — restavracija ne zasluži.' },
    receptionist: { ic: '🛎️', lvl: 3, col: 'c-violet', desc: () => 'Brez receptorja hotel ne sprejema gostov.' },
  };
  const DEPTS = [
    { name: 'Igralnica', ic: '🎰', sub: 'delivci za live mize in blagajna', roles: [['dealer', 0], ['dealer', 1], ['dealer', 2], ['cashier', 0]] },
    { name: 'Strežba in tehnika', ic: '🍹', sub: 'natakarji in hišni serviserji', roles: [['waiter', 0], ['technician', 0]] },
    { name: 'Varnost', ic: '🛡️', sub: 'mirni gostje, manj incidentov', roles: [['security', 0], ['security', 1]] },
    { name: 'Resort ekipa', ic: '🏨', sub: 'kuhinja in hotel', roles: [['cook', 0], ['receptionist', 0]] },
  ];
  const ROMAN = ['I', 'II', 'III'];

  function hireCard(s, role, tier) {
    const t = CFG.STAFF[role].tiers[tier];
    const m = ROLE[role];
    const lock = State.unlockLevel(s) < m.lvl;
    const poor = s.cash < t.hire;
    const have = s.staff.filter((x) => x.role === role && x.tier === tier).length;
    const name = role === 'dealer' ? t.name + ' delivec' : t.name;
    const multi = CFG.STAFF[role].tiers.length > 1;
    const cta = lock ? '<span class="cta lockd">🔒 Raven ' + m.lvl + '</span>'
      : poor ? '<button class="cta poor" disabled>Premalo denarja</button>'
      : '<button class="cta" data-action="hire" data-role="' + role + '" data-tier="' + tier + '">Zaposli</button>';
    return '<div class="card staff-card ' + m.col + (lock ? ' locked' : '') + (poor && !lock ? ' poor' : '') + '">' +
      '<div class="avatar">' + m.ic + (multi ? '<span class="tier">' + ROMAN[tier] + '</span>' : '') + '</div>' +
      '<div><div class="card-title">' + esc(name) + (have ? ' <span class="tag">ekipa: ' + have + '</span>' : '') + '</div>' +
      '<div class="card-meta">' + esc(m.desc(t)) + '</div>' +
      '<div class="chips"><span class="chip">💵 ' + U.money(t.wage) + '/uro</span>' +
      (role === 'dealer' ? '<span class="chip">⚡ ' + Math.round(t.speed * 100) + ' %</span>' : '') +
      (role === 'security' ? '<span class="chip">👥 ~' + Math.round(45 * (t.power || 1)) + '</span>' : '') + '</div></div>' +
      '<div class="card-price"><b>' + U.money(t.hire) + '</b>' + cta + '</div></div>';
  }

  function teamRow(s, st, tables, ui) {
    const t = CFG.STAFF[st.role].tiers[st.tier];
    const m = ROLE[st.role] || { ic: '👤', col: '' };
    let assign = '';
    if (st.role === 'dealer') {
      assign = '<select data-change="assignStaff" data-staff="' + st.uid + '"><option value="">— rezerva —</option>' +
        tables.map((it) => '<option value="' + it.uid + '"' + (st.assigned === it.uid ? ' selected' : '') + '>' + esc(CFG.ITEMS[it.type].name) + ' #' + it.uid + '</option>').join('') + '</select>';
    }
    const confirm = ui.confirmFire === st.uid;
    const energy = st.role === 'dealer' ? '<div class="bar' + (st.energy < 30 ? ' low' : '') + '"><i style="width:' + Math.round(st.energy) + '%"></i></div>' : '';
    return '<div class="member ' + m.col + '"><div class="avatar sm">' + m.ic + '</div>' +
      '<div class="mb-main"><div class="name">' + esc(st.name) + ' <span class="tag">' + esc(st.role === 'dealer' ? t.name + ' delivec' : t.name) + '</span></div>' +
      '<div class="sub">' + esc(UI.staffStatus(s, st)) + ' · ' + U.money(t.wage) + '/uro</div>' + energy + '</div>' +
      '<div class="btns">' + assign + '<button class="btn ' + (confirm ? 'danger' : 'ghost') + '" data-action="fire" data-uid="' + st.uid + '">' +
      (confirm ? 'Potrdi' : 'Odpusti') + '</button></div></div>';
  }

  UI.staffTab = 'hire';
  A.staffTab = (d) => { UI.staffTab = d.v; UI.refreshDrawer(true); };

  UI.panels.staff = {
    title: '🤵 Osebje',
    html(s, ui) {
      const d = s.d;
      const tables = s.items.filter((it) => CFG.ITEMS[it.type].needsDealer);
      const noDealer = tables.filter((t) => !t.dealer).length;
      const sec = CT.Venue.security(s);
      const lvl = State.unlockLevel(s);
      let h = hero('staff', '🤵', 'Tvoja ekipa', 'Ljudje, ki držijo kazino pokonci — zaposli, razporedi, poskrbi za varnost.',
        kpi('👥', 'Zaposleni', s.staff.length) +
        kpi('💵', 'Plače', U.money(d.wages) + '/h') +
        kpi('🃏', 'Live mize', tables.length ? (noDealer ? noDealer + ' brez' : 'pokrite') : '—', tables.length ? (noDealer ? 'bad' : 'ok') : '') +
        kpi('🛡️', 'Varnost', lvl >= 3 ? Math.round(sec.coverage * 100) + ' %' : '🔒 R3', lvl >= 3 ? (sec.coverage >= 0.7 ? 'ok' : 'bad') : ''));
      if (noDealer) {
        h += '<div class="alert"><span>🃏 <b>' + noDealer + '</b> ' + (noDealer === 1 ? 'miza čaka' : 'miz čaka') + ' na delivca — brez njega ne zasluži nič.</span>' +
          '<button class="btn primary" data-action="autoAssign">Razporedi</button></div>';
      }
      if (d.waiters && !d.bars) h += '<div class="alert"><span>🍹 Natakarji potrebujejo <b>Koktajl bar</b> (Gradi → Storitve).</span></div>';
      h += seg(UI.staffTab, [['hire', '➕ Zaposli'], ['team', '👥 Ekipa (' + s.staff.length + ')']], 'staffTab');

      if (UI.staffTab === 'team') {
        if (!s.staff.length) return h + '<p class="empty">Še nimaš zaposlenih. Začni z delivcem za live mizo ali serviserjem za avtomate.</p>';
        DEPTS.forEach((dp) => {
          const roles = dp.roles.map((r) => r[0]);
          const list = s.staff.filter((st) => roles.indexOf(st.role) >= 0);
          if (!list.length) return;
          h += '<div class="dept-head"><span>' + dp.ic + '</span><b>' + dp.name + '</b><small>' + list.length + '</small></div>';
          list.forEach((st) => { h += teamRow(s, st, tables, ui); });
        });
        if (lvl >= 3) {
          h += '<div class="info-card"><b>🛡️ Varnost</b><span>Varnostniki ' + sec.guards + ' · pisarna ' + sec.offices + ' · kamere ' + sec.cams +
            ' · preprečeno ' + (s.stats.prevented || 0) + ' · incidentov ' + (s.stats.incidents || 0) + ' (' + U.money(-(s.stats.incidentCost || 0)) + ')</span></div>';
        }
        return h;
      }
      DEPTS.forEach((dp) => {
        h += '<div class="dept-head"><span>' + dp.ic + '</span><b>' + dp.name + '</b><small>' + dp.sub + '</small></div>';
        dp.roles.forEach((r) => { h += hireCard(s, r[0], r[1]); });
      });
      return h;
    },
  };

  /* ------------------------- RESORT ------------------------- */

  function zoneCard(s, id) {
    const z = Grid.zoneById(id);
    if (!z) return '';
    const st = Econ.zoneStatus(s, id);
    if (st.owned) return '';
    return '<div class="card zone-card"><div class="avatar">🗺️</div><div><div class="card-title">Zakupi: ' + esc(z.name) + '</div>' +
      '<div class="card-meta">' + z.w * z.h + ' polj · najem ' + U.money(z.rent) + '/uro' + (st.reason ? ' · <span class="warnc">' + esc(st.reason) + '</span>' : '') + '</div></div>' +
      '<div class="card-price"><b>' + U.money(z.cost) + '</b>' + (st.ok ? '<button class="cta zone" data-action="buyZone" data-id="' + id + '">Zakupi</button>' : '<span class="cta lockd">🔒</span>') + '</div></div>';
  }
  /** Prva nezakupljena cona izbrane vrste na TRENUTNI lokaciji (vsaka lokacija ima svoje cone). */
  function zoneOfKind(s, kind) {
    if (CFG.ZONES.some((z) => z.kind === kind && s.zones.indexOf(z.id) >= 0)) return '';
    const z = CFG.ZONES.filter((q) => q.kind === kind).sort((a, b) => a.level - b.level || a.cost - b.cost)[0];
    return z ? zoneCard(s, z.id) : '';
  }

  function section(cls, ic, title, today, sub, chips, body) {
    return '<div class="res-sec ' + cls + '"><div class="rs-head"><span class="rs-ic">' + ic + '</span><div><b>' + title + '</b><small>' + sub + '</small></div>' +
      '<span class="rs-today ' + (today > 0 ? 'pos' : '') + '">danes ' + U.money(today, { sign: true }) + '</span></div>' +
      '<div class="chips">' + chips + '</div></div>' + body;
  }

  const cap = (t) => String(t).charAt(0).toUpperCase() + String(t).slice(1);
  const hireLink = ' data-action="drawer" data-panel="staff"';

  UI.panels.facilities = {
    title: '🏨 Resort',
    html(s, ui) {
      const d = s.d;
      const t = s.finance.today;
      const active = ui.game.ghost && !ui.game.moving ? ui.game.ghost.type : null;
      const food = (t.food || 0) + (t.foodCost || 0);
      const V = CT.Venue;
      const tier = V.stageTier(s);
      const nx = tier ? V.next(s) : null;
      const booked = s.items.filter((it) => (it.type === 'room' || it.type === 'suite') && it.booked).length;
      let h = hero('resort', '🏨', 'Resort in zabava', 'Restavracija, hotel, wellness in oder — gostje ostanejo dlje in pustijo več.',
        kpi('🍽️', 'Restavracija', U.money(food, { sign: true }), food > 0 ? 'ok' : '') +
        kpi('🛏️', 'Hotel', U.money(t.hotel || 0, { sign: true }), t.hotel > 0 ? 'ok' : '', d.rooms + d.suites ? booked + '/' + (d.rooms + d.suites) + ' zasedeno' : '') +
        kpi('🏊', 'Wellness', U.money(t.wellness || 0, { sign: true }), t.wellness > 0 ? 'ok' : '') +
        kpi('🎤', 'Oder', tier ? (nx && nx.act ? '✓' : 'izberi') : '🔒', tier ? (nx && nx.act ? 'ok' : 'bad') : ''));

      // program prireditev
      if (tier) {
        h += '<div class="feature-card program-card"><div class="fc-art">🎤</div><div class="fc-body"><small>Program prireditev · ' + (tier > 1 ? 'veliki oder, 5 ponudb' : 'mali oder, 3 ponudbe') + '</small>' +
          '<b>' + (nx ? cap(V.wdName(nx.day)) + ' ob 21:00 — ' + (nx.act ? esc(nx.act.name) : '<span class="neg">nastop še ni izbran</span>') : 'Ni terminov') + '</b>' +
          '<span>Vsak petek in soboto izbereš nocojšnji nastop.</span></div><button class="cta" data-action="program">Program</button></div>';
      } else {
        h += '<div class="feature-card locked-fc"><div class="fc-art">🎤</div><div class="fc-body"><small>Oder · ' + (State.unlockLevel(s) >= 3 ? 'na voljo' : 'od ravni 3') + '</small>' +
          '<b>Koncerti in gala večerje</b><span>Postavi oder (Gradi → Oder) in vsak petek in soboto izberi nastop.</span></div>' +
          (State.unlockLevel(s) >= 3 ? '<button class="cta" data-action="resortShow">Gradi oder</button>' : '') + '</div>';
      }

      h += section('rs-food', '🍽️', 'Restavracija', food, 'Siti gostje ostanejo dlje in igrajo več.',
        chip(d.kitchens > 0, 'Kuhinja ' + d.kitchens) + chip(d.cooks > 0, 'Kuhar ' + d.cooks, d.cooks ? '' : hireLink) + chip(d.diningSeats > 0, 'Sedeži ' + d.diningSeats),
        zoneOfKind(s, 'dining') + UI.cardsFor(s, 'dining', active));
      h += section('rs-hotel', '🛏️', 'Hotel', t.hotel || 0, 'Bogatejši gostje prespijo in igrajo več ciklov.',
        chip(d.receptions > 0, 'Recepcija ' + d.receptions) + chip(d.receptionists > 0, 'Receptor ' + d.receptionists, d.receptionists ? '' : hireLink) + chip(d.rooms + d.suites > 0, 'Sobe ' + d.rooms + ' · suite ' + d.suites),
        zoneOfKind(s, 'hotel') + UI.cardsFor(s, 'hotel', active));
      h += section('rs-well', '🏊', 'Wellness na strešni terasi', t.wellness || 0, 'Bazen, ležalniki in spa za VIP goste.',
        (CT.Sites && CT.Sites.count(s) > 1 && s.loc !== 'base' ? chip(CFG.ZONES.some((z) => z.kind === 'wellness' && s.zones.indexOf(z.id) >= 0), 'Wellness cona') : chip(Grid.floorOpen(s, 2), 'Dvigalo do terase')) + chip(d.wellness > 0, 'Mesta ' + d.wellness),
        zoneOfKind(s, 'wellness') + UI.cardsFor(s, 'wellness', active));
      return h;
    },
  };
  A.resortShow = () => { UI.buildTab = 'show'; UI.openDrawer('build'); };
})(window.CT);

