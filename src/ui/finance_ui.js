/* =========================================================================
 * CASINO TYCOON v5.4 — finance kot glavni sektor
 * Denarnica dobi zavihke: Pregled · Mesečno poročilo · Jackpoti · Rezerva.
 * Mesečno poročilo: grafikon zadnjih 12 mesecev po skupinah, podrobnosti
 * izbranega meseca, primerjava s prejšnjim, 5 najboljših in 5 najslabših naprav,
 * izbira resorta. Ob koncu meseca se igra ustavi in odpre poročilo direktorju.
 * ========================================================================= */
(function (CT) {
  'use strict';
  const CFG = CT.CFG;
  const U = CT.U;
  const UI = CT.UI;
  const A = UI.actions;
  const F = CT.Finance;
  const Ev = CT.Events;
  const G = () => CT.Game;
  const esc = U.esc;
  const t = (x) => CT.I18n.t(x);

  UI.walletTab = 'overview';
  UI.finMonth = null;
  UI.finLoc = 'all';

  const cls = (v) => (v > 0 ? 'pos' : v < 0 ? 'neg' : '');
  const locName = (id) => (CT.Sites ? CT.Sites.name(id) : id);

  function tabs() {
    const T = [['overview', '👛 Pregled'], ['month', '📅 Mesečno poročilo'], ['jackpots', '💥 Jackpoti'], ['reserve', '🛡 Rezerva']];
    return '<div class="fin-tabs">' + T.map((x) => '<button data-action="walletTab" data-v="' + x[0] + '" class="' + (UI.walletTab === x[0] ? 'on' : '') + '">' + x[1] + '</button>').join('') + '</div>';
  }

  /* ------------------------- mesečno poročilo ------------------------- */

  /** Zložen stolpčni grafikon (SVG): pozitivne skupine navzgor, stroški navzdol, črta = dobiček. */
  function chart(s, keys, loc) {
    const W = 640, H = 230, padL = 52, padB = 26, padT = 10;
    const data = keys.map((k) => F.total(s, k, loc));
    let maxUp = 1, maxDn = 1;
    data.forEach((d) => {
      let up = 0, dn = 0;
      Object.values(d.r).forEach((v) => { if (v > 0) up += v; else dn -= v; });
      Object.values(d.c).forEach((v) => { if (v < 0) dn -= v; else up += v; });
      maxUp = Math.max(maxUp, up); maxDn = Math.max(maxDn, dn);
    });
    const span = maxUp + maxDn;
    const y0 = padT + (H - padT - padB) * (maxUp / span);
    const sc = (H - padT - padB) / span;
    const bw = Math.min(38, (W - padL - 10) / keys.length - 8);
    let svg = '<svg class="fin-chart" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none">';
    // mreža
    [maxUp, maxUp / 2, 0, -maxDn / 2, -maxDn].forEach((v) => {
      const y = y0 - v * sc;
      svg += '<line x1="' + padL + '" x2="' + W + '" y1="' + y.toFixed(1) + '" y2="' + y.toFixed(1) + '" stroke="rgba(255,255,255,' + (v === 0 ? 0.35 : 0.08) + ')"/>';
      svg += '<text x="' + (padL - 6) + '" y="' + (y + 3).toFixed(1) + '" text-anchor="end" font-size="10" fill="rgba(255,240,215,0.55)">' + esc(U.compact(v)) + '</text>';
    });
    const pts = [];
    data.forEach((d, i) => {
      const x = padL + 8 + i * ((W - padL - 10) / keys.length);
      let up = 0, dn = 0;
      F.GROUPS.forEach((g) => {
        const v = d.r[g.id] || 0;
        if (v > 0) { const h = v * sc; svg += '<rect x="' + x.toFixed(1) + '" y="' + (y0 - up - h).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + h.toFixed(1) + '" fill="' + g.color + '"><title>' + esc(t(g.name)) + ': ' + esc(U.money(v)) + '</title></rect>'; up += h; }
        else if (v < 0) { const h = -v * sc; svg += '<rect x="' + x.toFixed(1) + '" y="' + (y0 + dn).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + h.toFixed(1) + '" fill="' + g.color + '" opacity="0.55"><title>' + esc(t(g.name)) + ': ' + esc(U.money(v)) + '</title></rect>'; dn += h; }
      });
      Object.keys(d.c).forEach((k) => {
        const v = d.c[k];
        if (v >= 0) return;
        const h = -v * sc;
        svg += '<rect x="' + x.toFixed(1) + '" y="' + (y0 + dn).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + h.toFixed(1) + '" fill="#ff4d64" opacity="' + (k === 'jackpot' ? 0.95 : 0.7) + '"><title>' + esc(t(F.COST_NAMES[k] || k)) + ': ' + esc(U.money(v)) + '</title></rect>';
        dn += h;
      });
      const sel = keys[i] === UI.finMonth;
      svg += '<rect x="' + (x - 4).toFixed(1) + '" y="' + padT + '" width="' + (bw + 8).toFixed(1) + '" height="' + (H - padT - padB + 16) + '" fill="' + (sel ? 'rgba(245,197,107,0.14)' : 'transparent') + '" stroke="' + (sel ? 'rgba(245,197,107,0.7)' : 'none') + '" rx="6" data-action="finMonth" data-v="' + keys[i] + '" style="cursor:pointer"/>';
      svg += '<text x="' + (x + bw / 2).toFixed(1) + '" y="' + (H - 6) + '" text-anchor="middle" font-size="10.5" fill="' + (sel ? '#ffd98a' : 'rgba(255,240,215,0.7)') + '" pointer-events="none">' + esc(F.monthShort(keys[i])) + (d.live ? '*' : '') + '</text>';
      pts.push([x + bw / 2, y0 - d.ops * sc]);
    });
    if (pts.length > 1) svg += '<polyline points="' + pts.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ') + '" fill="none" stroke="#fff" stroke-width="2" stroke-dasharray="4 3" pointer-events="none"/>';
    pts.forEach((p) => { svg += '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="3.2" fill="#fff" pointer-events="none"/>'; });
    svg += '</svg>';
    const legend = '<div class="fin-legend">' + F.GROUPS.filter((g) => data.some((d) => d.r[g.id])).map((g) => '<span><i style="background:' + g.color + '"></i>' + esc(g.name) + '</span>').join('') +
      '<span><i style="background:#ff4d64"></i>Stroški</span><span><i class="line"></i>Dobiček</span></div>';
    return svg + legend;
  }

  function delta(cur, prev, inv) {
    if (!prev) return '';
    const dv = cur - prev;
    const p = prev !== 0 ? dv / Math.abs(prev) : 0;
    return ' <small class="' + cls(inv ? -dv : dv) + '">' + (dv >= 0 ? '▲' : '▼') + ' ' + U.pct(Math.abs(p), 0) + '</small>';
  }

  /** Tekoči (nedokončan) mesec primerjamo s sorazmernim delom prejšnjega meseca. */
  function prorate(p, d) {
    if (!d.live || !p.d) return p;
    const k = Math.min(1, d.d / p.d);
    const o = { r: {}, c: {}, ops: p.ops * k, rev: p.rev * k, cost: p.cost * k, d: p.d };
    Object.keys(p.r).forEach((x) => (o.r[x] = p.r[x] * k));
    Object.keys(p.c).forEach((x) => (o.c[x] = p.c[x] * k));
    return o;
  }

  function itemRows(list) {
    if (!list.length) return '<p class="note">Še ni podatkov.</p>';
    return '<table class="t"><tbody>' + list.map((e) => {
      const def = CFG.ITEMS[e.type];
      return '<tr><td><img class="fin-ic" alt="" src="' + CT.Render.icon(e.type) + '"></td><td>' + esc(def ? def.name : e.type) + (UI.finLoc === 'all' && F.locs(G().state).length > 1 ? ' <small class="note">· ' + esc(locName(e.loc)) + '</small>' : '') + '</td><td class="r ' + cls(e.net) + '">' + U.money(e.net, { sign: true }) + '</td></tr>';
    }).join('') + '</tbody></table>';
  }

  /** Podrobnosti meseca: skupine, stroški, primerjava, naprave. */
  function monthDetail(s, key, loc) {
    const keys = F.keys(s);
    const i = keys.indexOf(key);
    const d = F.total(s, key, loc);
    const p = i > 0 ? prorate(F.total(s, keys[i - 1], loc), d) : null;
    let rows = '';
    F.GROUPS.forEach((g) => {
      const v = d.r[g.id];
      if (!v) return;
      rows += '<tr><td><i class="fin-dot" style="background:' + g.color + '"></i>' + esc(g.name) + '</td><td class="r ' + cls(v) + '">' + U.money(v, { sign: true }) + '</td><td class="r note">' + (p && p.r[g.id] ? delta(v, p.r[g.id]).replace(' <small', '<small') : '') + '</td></tr>';
    });
    let crow = '';
    F.COSTS.forEach((k) => {
      const v = d.c[k];
      if (!v) return;
      crow += '<tr><td>' + esc(F.COST_NAMES[k]) + '</td><td class="r neg">' + U.money(v, { sign: true }) + '</td><td class="r note">' + (p && p.c[k] ? delta(-v, -p.c[k], true).replace(' <small', '<small') : '') + '</td></tr>';
    });
    const sorted = d.it.slice().sort((a, b) => b.net - a.net);
    const best = sorted.slice(0, 5), worst = sorted.slice(-5).reverse().filter((e) => best.indexOf(e) < 0);
    return '<div class="fin-kpis">' +
      '<div><label>Prihodek</label><b class="' + cls(d.rev) + '">' + U.money(d.rev, { sign: true }) + '</b>' + delta(d.rev, p && p.rev) + '</div>' +
      '<div><label>Stroški</label><b class="neg">' + U.money(d.cost, { sign: true }) + '</b>' + delta(-d.cost, p && -p.cost, true) + '</div>' +
      '<div><label>Dobiček</label><b class="' + cls(d.ops) + '">' + U.money(d.ops, { sign: true }) + '</b>' + delta(d.ops, p && p.ops) + '</div>' +
      '<div><label>Dni</label><b>' + d.d + (d.live ? ' <small class="note">(v teku)</small>' : '') + '</b></div></div>' +
      '<div class="grid2">' +
      '<div class="box"><h4>Prihodki po skupinah</h4><table class="t"><tbody>' + (rows || '<tr><td class="note">—</td></tr>') + '</tbody></table>' +
      '<h4 style="margin-top:12px">Stroški</h4><table class="t"><tbody>' + (crow || '<tr><td class="note">—</td></tr>') + '</tbody></table></div>' +
      '<div class="box"><h4>🏆 5 najboljših naprav</h4>' + itemRows(best) + '<h4 style="margin-top:12px">⚠ 5 najslabših naprav</h4>' + itemRows(worst) +
      '<p class="note">Najslabše naprave so kandidatke za nadgradnjo, zamenjavo ali premik na bolj obiskano mesto.</p></div>' +
      '</div>';
  }

  function monthHtml(s) {
    const keys = F.keys(s).slice(-12);
    if (!UI.finMonth || keys.indexOf(UI.finMonth) < 0) UI.finMonth = keys[keys.length - 1];
    const locs = F.locs(s);
    const sel = locs.length > 1 ? '<div class="seg fin-loc"><button data-action="finLoc" data-v="all" class="' + (UI.finLoc === 'all' ? 'on' : '') + '">Vsi resorti</button>' +
      locs.map((l) => '<button data-action="finLoc" data-v="' + l + '" class="' + (UI.finLoc === l ? 'on' : '') + '">' + esc(locName(l)) + '</button>').join('') + '</div>' : '';
    const years = Object.keys(s.finance.years || {}).sort();
    const yrs = years.length ? '<div class="box"><h4>Starejša leta</h4><table class="t"><tbody>' + years.map((y) => { const e = s.finance.years[y]; return '<tr><td>' + y + '</td><td class="r">' + U.money(e.rev) + '</td><td class="r neg">' + U.money(e.cost) + '</td><td class="r ' + cls(e.ops) + '"><b>' + U.money(e.ops, { sign: true }) + '</b></td></tr>'; }).join('') + '</tbody></table></div>' : '';
    return sel + '<div class="box"><h4>Zadnjih 12 mesecev po skupinah <small class="note">· klikni mesec za podrobnosti · * tekoči mesec</small></h4>' + chart(s, keys, UI.finLoc) + '</div>' +
      '<h3 class="fin-mtitle">' + esc(F.monthName(UI.finMonth)) + (UI.finLoc !== 'all' ? ' · ' + esc(locName(UI.finLoc)) : '') + '</h3>' +
      monthDetail(s, UI.finMonth, UI.finLoc) + yrs;
  }

  /* ------------------------- skladi jackpotov ------------------------- */

  function jackpotsHtml(s) {
    const own = s.items.filter((it) => CFG.ITEMS[it.type].jackpot && !CFG.ITEMS[it.type].jackpot.network);
    const net = s.items.filter((it) => CFG.ITEMS[it.type].jackpot && CFG.ITEMS[it.type].jackpot.network);
    let liab = 0, seed = 0;
    const rows = own.map((it) => {
      const def = CFG.ITEMS[it.type];
      liab += it.pool || 0; seed += def.jackpot.seed;
      const fill = Math.min(1, (it.pool || 0) / (def.jackpot.seed * 3));
      return '<tr><td><img class="fin-ic" alt="" src="' + CT.Render.icon(it.type) + '"></td><td>' + esc(def.name) + ' <small class="note">#' + it.uid + '</small><div class="fin-bar"><i style="width:' + (fill * 100).toFixed(0) + '%"></i></div></td>' +
        '<td class="r">' + U.money(def.jackpot.seed) + '</td><td class="r warnc"><b>' + U.money(Math.floor(it.pool || 0)) + '</b></td><td class="r note">1 : ' + U.num(Math.round(1 / def.jackpot.odds)) + '</td></tr>';
    }).join('');
    const wap = s.stats.wapPool || 0;
    const cover = liab > 0 ? s.cash / liab : Infinity;
    const recent = (s.stats.album || []).slice(-5).reverse();
    return '<div class="fin-kpis">' +
      '<div><label>Hišni skladi skupaj</label><b class="warnc">' + U.money(Math.floor(liab)) + '</b><small>' + own.length + ' naprav</small></div>' +
      '<div><label>Nad začetno vrednostjo</label><b>' + U.money(Math.max(0, Math.floor(liab - seed))) + '</b><small>nabrano iz vložkov</small></div>' +
      '<div><label>Titan Network</label><b>' + U.money(Math.floor(wap)) + '</b><small>' + (net.length ? net.length + ' avtomatov v mreži · plača mreža' : 'nisi v mreži') + '</small></div>' +
      '<div><label>Pokritost z gotovino</label><b class="' + (cover < 1 ? 'neg' : cover < 2 ? 'warnc' : 'pos') + '">' + (isFinite(cover) ? cover.toFixed(1).replace('.', ',') + '×' : '—') + '</b><small>gotovina / hišni skladi</small></div></div>' +
      '<div class="box"><h4>Hišni progresivni skladi</h4>' + (rows ? '<table class="t"><thead><tr><th></th><th>Naprava</th><th class="r">Začetek</th><th class="r">Zdaj</th><th class="r">Verjetnost</th></tr></thead><tbody>' + rows + '</tbody></table>' : '<p class="note">Nimaš avtomatov s hišnim jackpotom.</p>') +
      '<p class="note">Hišni jackpot izplača kazino iz blagajne — če je sklad večji od gotovine, se ob zadetku vzame posojilo v sili. Mrežni jackpot (Titan) plača mreža, ti plačuješ le provizijo od vložkov.</p></div>' +
      (recent.length ? '<div class="box"><h4>Zadnji veliki jackpoti</h4><table class="t"><tbody>' + recent.map((e) => '<tr><td>' + esc(U.dateShort(e.day)) + '</td><td>' + esc(CFG.ITEMS[e.type] ? CFG.ITEMS[e.type].name : e.type) + '</td><td class="r warnc"><b>' + U.money(e.amount) + '</b></td><td class="r"><button class="btn ghost" data-action="photoOpen" data-id="' + e.id + '">📸</button></td></tr>').join('') + '</tbody></table></div>' : '');
  }

  /* ------------------------- rezerva in opozorila ------------------------- */

  /** Povprečni dnevni stroški (zadnjih 7 dni). */
  F.dailyCost = function (s) {
    const h = s.finance.history.slice(-7);
    if (!h.length) return Math.abs(F.splitDay(s, s.finance.today).ops < 0 ? F.splitDay(s, s.finance.today).ops : 0) || 1000;
    let c = 0;
    h.forEach((x) => { F.COSTS.forEach((k) => { if (k !== 'jackpot' && x.ledger && x.ledger[k] < 0) c -= x.ledger[k]; }); });
    return Math.max(500, c / h.length);
  };
  F.reserveTarget = (s) => (s.finance.reserveDays || 0) * F.dailyCost(s);

  function reserveHtml(s) {
    const dc = F.dailyCost(s);
    const days = s.finance.reserveDays || 0;
    const tgt = days * dc;
    const cover = s.cash / dc;
    const pct = tgt > 0 ? Math.min(1, s.cash / tgt) : 1;
    return '<div class="fin-kpis">' +
      '<div><label>Dnevni stroški</label><b class="neg">' + U.money(-dc, { sign: true }) + '</b><small>povprečje 7 dni (brez jackpotov)</small></div>' +
      '<div><label>Gotovina pokrije</label><b class="' + (cover < 2 ? 'neg' : cover < 5 ? 'warnc' : 'pos') + '">' + (cover > 999 ? '999+' : cover.toFixed(1).replace('.', ',')) + ' dni</b><small>stroškov brez prihodkov</small></div>' +
      '<div><label>Rezerva blagajne</label><b>' + (days ? U.money(tgt) : '—') + '</b><small>' + (days ? days + ' dni stroškov' : 'izklopljena') + '</small></div></div>' +
      '<div class="box"><h4>Rezerva blagajne</h4><p class="note">Rezerva je znesek, ki naj ostane v blagajni. Nakupi, ki bi gotovino spustili pod rezervo, zahtevajo potrditev, igra pa te opozori, ko gotovina pade pod njo.</p>' +
      '<div class="seg">' + [0, 1, 3, 7, 14].map((n) => '<button data-action="reserveDays" data-v="' + n + '" class="' + (days === n ? 'on' : '') + '">' + (n ? n + ' ' + (n === 1 ? 'dan' : n === 3 ? 'dni' : 'dni') : 'brez') + '</button>').join('') + '</div>' +
      (days ? '<div class="fin-bar big"><i class="' + (pct < 1 ? 'low' : '') + '" style="width:' + (pct * 100).toFixed(0) + '%"></i></div><p class="note">' + (pct < 1 ? 'Gotovina je pod rezervo — manjka ' + U.money(tgt - s.cash) + '.' : 'Rezerva je pokrita.') + '</p>' : '') +
      '</div>' +
      '<div class="box"><h4>Opozorila</h4>' +
      '<div class="row"><div><div class="name">Opozorilo ob nizki gotovini</div><div class="sub">Ko gotovina pade pod rezervo ali pod 2 dni stroškov.</div></div><div class="seg"><button data-action="finWarn" data-v="1" class="' + (s.finance.warnOff ? '' : 'on') + '">Vklop</button><button data-action="finWarn" data-v="0" class="' + (s.finance.warnOff ? 'on' : '') + '">Izklop</button></div></div>' +
      '<div class="row"><div><div class="name">Poročilo direktorju ob koncu meseca</div><div class="sub">Igra se ustavi in odpre pismo z rezultati meseca.</div></div><div class="seg"><button data-action="monthReportSet" data-v="1" class="' + (s.settings.monthReport === false ? '' : 'on') + '">Vklop</button><button data-action="monthReportSet" data-v="0" class="' + (s.settings.monthReport === false ? 'on' : '') + '">Izklop</button></div></div>' +
      '</div>' +
      '<div class="box"><h4>Posojila</h4>' + (UI._riskBox ? UI._riskBox(s) : '') + '</div>';
  }

  /* ------------------------- okno ------------------------- */

  function walletHtml(s) {
    const head = '<div class="modal-head"><h2>👛 Finance</h2><button class="icon-btn" data-action="closeModal" aria-label="Zapri">✕</button></div>';
    if (UI.walletTab === 'overview') return UI._walletHtml(s).replace(/^<div class="modal-head">.*?<\/div>/, head + tabs());
    const body = UI.walletTab === 'month' ? monthHtml(s) : UI.walletTab === 'jackpots' ? jackpotsHtml(s) : reserveHtml(s);
    return head + tabs() + body;
  }

  UI.openWallet = function () {
    UI.modal(walletHtml(G().state), 'wallet');
    if (UI.walletTab === 'overview') UI.drawWalletChart();
  };
  UI.refreshWallet = function (force) {
    UI._walletAcc = (UI._walletAcc || 0) + 1;
    if (!force && (UI._walletAcc % 4 !== 0 || UI.walletTab === 'month')) return;
    const card = document.getElementById('modalCard');
    if (!card) return;
    const scroll = card.scrollTop;
    card.innerHTML = walletHtml(G().state);
    card.scrollTop = scroll;
    if (UI.walletTab === 'overview') UI.drawWalletChart();
  };
  A.walletTab = (d) => { UI.walletTab = d.v; UI.refreshWallet(true); const c = document.getElementById('modalCard'); if (c) c.scrollTop = 0; };
  A.finMonth = (d) => { UI.finMonth = d.v; UI.refreshWallet(true); };
  A.finLoc = (d) => { UI.finLoc = d.v; UI.refreshWallet(true); };
  A.reserveDays = (d) => { G().state.finance.reserveDays = +d.v; UI.refreshWallet(true); };
  A.finWarn = (d) => { G().state.finance.warnOff = d.v === '0'; UI.refreshWallet(true); };
  A.monthReportSet = (d) => { G().state.settings.monthReport = d.v === '1'; if (UI.modalOpen === 'wallet') UI.refreshWallet(true); else if (UI.modalOpen === 'report') UI.closeModal(); };
  A.finance = (d) => { UI.walletTab = (d && d.v) || 'overview'; UI.openWallet(); };

  // opozorilo ob nizki gotovini (največ vsakih 6 igralnih ur)
  Ev.on('hourly', () => {
    const s = G().state;
    if (s.finance.warnOff || !s.items.length) return;
    const dc = F.dailyCost(s), tgt = F.reserveTarget(s);
    const low = (tgt > 0 && s.cash < tgt) || s.cash < dc * 2;
    if (!low) return;
    if (s.clock - (s.finance.warnLowAt || -1e9) < 360) return;
    s.finance.warnLowAt = s.clock;
    const txt = tgt > 0 && s.cash < tgt ? 'Gotovina (' + U.money(s.cash) + ') je pod rezervo blagajne (' + U.money(tgt) + ').' : 'Gotovine je le še za ' + (s.cash / dc).toFixed(1).replace('.', ',') + ' dni stroškov.';
    UI.toast('🛡 ' + txt + ' Odpri Finance.', 'warn');
    CT.Econ.log(s, '🛡 ' + txt, 'warn');
  });

  // nakup pod rezervo zahteva potrditev
  const baseBuild = A.build;
  A.build = function (d) {
    const s = G().state;
    const def = CFG.ITEMS[d.type];
    const tgt = F.reserveTarget(s);
    if (def && tgt > 0 && s.cash - def.cost < tgt && !d.force) {
      UI.modal('<div class="modal-head"><h2>🛡 Pod rezervo blagajne</h2><button class="icon-btn" data-action="closeModal">✕</button></div>' +
        '<p>Nakup <b>' + esc(def.name) + '</b> (' + U.money(def.cost) + ') bi gotovino spustil na <b>' + U.money(s.cash - def.cost) + '</b>, rezerva pa je <b>' + U.money(tgt) + '</b>.</p>' +
        '<div class="btns"><button class="btn primary" data-action="buildForce" data-type="' + d.type + '">Vseeno kupi</button><button class="btn ghost" data-action="closeModal">Prekliči</button><button class="btn ghost" data-action="finance" data-v="reserve">Nastavi rezervo</button></div>', 'small');
      return;
    }
    baseBuild.call(A, d);
  };
  A.buildForce = (d) => { UI.closeModal(); A.build({ type: d.type, force: true }); };

  /* ------------------------- poročilo direktorju ------------------------- */

  function mentor(d, p) {
    const msgs = [];
    if (d.ops < 0) msgs.push('Mesec je bil v izgubi. Poglej najslabše naprave in stroške plač — morda je osebja preveč za trenuten obisk.');
    else if (p && d.ops > p.ops * 1.25) msgs.push('Odličen mesec! Dobiček je zrasel za več kot četrtino. Zdaj je pravi čas za nadgradnjo najbolj obiskanih naprav.');
    else if (p && d.ops < p.ops * 0.8) msgs.push('Dobiček je padel. Preveri gnečo in zadovoljstvo na zemljevidu (gumb 👁) — gostje morda ne najdejo prostih mest.');
    else msgs.push('Stabilen mesec. Razmisli o novi coni ali dražjih napravah, da rast ne zastane.');
    const top = F.GROUPS.map((g) => [g, d.r[g.id] || 0]).sort((a, b) => b[1] - a[1])[0];
    if (top && top[1] > 0) msgs.push('Največ je prinesla skupina »' + top[0].name + '«.');
    if ((d.c.jackpot || 0) < -Math.max(1, d.rev) * 0.25) msgs.push('Jackpoti so ta mesec pobrali velik del prihodka — to je normalno nihanje, ne panika.');
    return msgs.join(' ');
  }

  UI.openReport = function (key) {
    if (!key) return;
    const s = G().state;
    const keys = F.keys(s);
    const i = keys.indexOf(key);
    const d = F.total(s, key, 'all');
    const p = i > 0 ? F.total(s, keys[i - 1], 'all') : null;
    const sorted = d.it.slice().sort((a, b) => b.net - a.net);
    const best = sorted[0], worst = sorted[sorted.length - 1];
    const groups = F.GROUPS.filter((g) => d.r[g.id]).map((g) => {
      const v = d.r[g.id];
      return '<div class="rp-g"><i style="background:' + g.color + '"></i><span>' + esc(g.name) + '</span><b class="' + cls(v) + '">' + U.money(v, { sign: true }) + '</b></div>';
    }).join('');
    UI.modal('<div class="modal-head"><h2>✉️ Poročilo direktorju · ' + esc(F.monthName(key)) + '</h2><button class="icon-btn" data-action="reportClose">✕</button></div>' +
      '<div class="report">' +
      '<p class="rp-to">Spoštovani direktor,<br>pošiljamo pregled poslovanja za ' + esc(CT.LANG === 'en' ? F.monthName(key) : F.monthName(key).toLowerCase()) + '.</p>' +
      '<div class="fin-kpis">' +
      '<div><label>Prihodek</label><b class="' + cls(d.rev) + '">' + U.money(d.rev, { sign: true }) + '</b>' + delta(d.rev, p && p.rev) + '</div>' +
      '<div><label>Stroški</label><b class="neg">' + U.money(d.cost, { sign: true }) + '</b>' + delta(-d.cost, p && -p.cost, true) + '</div>' +
      '<div><label>Dobiček</label><b class="' + cls(d.ops) + '">' + U.money(d.ops, { sign: true }) + '</b>' + delta(d.ops, p && p.ops) + '</div></div>' +
      '<div class="rp-groups">' + groups + '</div>' +
      (best ? '<div class="grid2"><div class="box"><h4>🏆 Naprava meseca</h4><div class="rp-it"><img alt="" src="' + CT.Render.icon(best.type) + '"><div><b>' + esc(CFG.ITEMS[best.type].name) + '</b><span class="pos">' + U.money(best.net, { sign: true }) + '</span></div></div></div>' +
        '<div class="box"><h4>⚠ Najslabša naprava</h4><div class="rp-it"><img alt="" src="' + CT.Render.icon(worst.type) + '"><div><b>' + esc(CFG.ITEMS[worst.type].name) + '</b><span class="' + cls(worst.net) + '">' + U.money(worst.net, { sign: true }) + '</span></div></div></div></div>' : '') +
      '<div class="rp-mentor"><span>🎩</span><p><b>Mentor:</b> ' + esc(mentor(d, p)) + '</p></div>' +
      '<div class="btns"><button class="btn primary" data-action="reportClose">Nadaljuj igro</button><button class="btn ghost" data-action="reportOpenFin" data-v="' + key + '">📅 Celotno poročilo</button><button class="btn ghost" data-action="monthReportSet" data-v="0">Ne pošiljaj več</button></div>' +
      '</div>', 'report');
  };
  let resumeSpeed = null;
  A.reportClose = () => { UI.closeModal(); if (resumeSpeed != null) { G().setSpeed(resumeSpeed); resumeSpeed = null; } };
  A.reportOpenFin = (d) => { if (resumeSpeed != null) { G().setSpeed(resumeSpeed); resumeSpeed = null; } UI.walletTab = 'month'; UI.finMonth = d.v; UI.finLoc = 'all'; UI.openWallet(); };
  Ev.on('monthEnd', (e) => {
    const s = G().state;
    if (s.settings.monthReport === false || G()._headless) return;
    if (CT.Landing && CT.Landing.isOpen && CT.Landing.isOpen()) return;
    setTimeout(() => {
      if (UI.modalOpen && UI.modalOpen !== 'wallet') return;
      resumeSpeed = s.settings.speed || 1;
      G().setSpeed(0);
      UI.openReport(e.key);
    }, 50);
  });
})(window.CT);
