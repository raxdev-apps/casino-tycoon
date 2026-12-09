/* =========================================================================
 * CASINO TYCOON — statistika, finance, tveganje/likvidnost in verjetnosti
 * ========================================================================= */
(function (CT) {
  'use strict';
  const CFG = CT.CFG;
  const U = CT.U;
  const UI = CT.UI;
  const Prob = CT.Prob;
  const esc = U.esc;

  UI.probType = 'retro';

  function ledgerTable(t) {
    let ops = 0;
    let rows = '';
    Object.keys(CFG.LEDGER).forEach((k) => {
      const v = t[k] || 0;
      if (Math.abs(v) < 0.5) return;
      if (CFG.CAPEX_CATS.indexOf(k) < 0) ops += v;
      rows += '<tr><td>' + CFG.LEDGER[k] + (CFG.CAPEX_CATS.indexOf(k) >= 0 ? ' <span class="tag gold">naložba</span>' : '') +
        '</td><td class="r ' + (v >= 0 ? 'pos' : 'neg') + '">' + U.money(v, { sign: true }) + '</td></tr>';
    });
    if (!rows) rows = '<tr><td colspan="2" class="note">Še ni prometa.</td></tr>';
    return '<table class="t"><tbody>' + rows + '<tr class="total"><td>Obratovalni rezultat</td><td class="r ' + (ops >= 0 ? 'pos' : 'neg') + '">' +
      U.money(ops, { sign: true }) + '</td></tr></tbody></table>';
  }

  function machinesTable(s) {
    const rows = s.items
      .filter((it) => CFG.ITEMS[it.type].game)
      .map((it) => ({ it, def: CFG.ITEMS[it.type], net: it.stats.handle - it.stats.paid }))
      .sort((a, b) => b.net - a.net)
      .map((r) => {
        const st = r.it.stats;
        const info = Prob.info(r.def);
        const hold = st.handle > 0 ? (st.handle - st.paid) / st.handle : null;
        return '<tr><td>' + esc(r.def.name) + ' <span class="note">#' + r.it.uid + '</span></td><td class="r">' + U.num(st.rounds) + '</td><td class="r">' +
          U.money(st.handle) + '</td><td class="r">' + U.money(st.paid) + '</td><td class="r ' + (r.net >= 0 ? 'pos' : 'neg') + '">' + U.money(r.net, { sign: true }) +
          '</td><td class="r">' + (hold === null ? '—' : U.pct(hold, 1)) + '</td><td class="r">' + U.pct(info.edgeMin, 1) + '</td></tr>';
      }).join('');
    return '<table class="t"><thead><tr><th>Naprava</th><th class="r">Igre</th><th class="r">Promet</th><th class="r">Izplačila</th><th class="r">Neto</th><th class="r">Dejanski hold</th><th class="r">Teoretični</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="7" class="note">Ni igralnih naprav.</td></tr>') + '</tbody></table>' +
      '<p class="note">Dejanski hold niha okoli teoretične hišne prednosti. Pri visoki volatilnosti se približa šele po velikem številu iger — zakon velikih števil dela za hišo, kratkoročno pa vse gre na kocke.</p>';
  }

  function riskBox(s) {
    const d = s.d;
    const pools = s.items.filter((it) => CFG.ITEMS[it.type].jackpot && !CFG.ITEMS[it.type].jackpot.network)
      .map((it) => '<div class="kv"><span>Jackpot · ' + esc(CFG.ITEMS[it.type].name) + ' #' + it.uid + '</span><span class="warnc">' + U.money(Math.floor(it.pool)) + '</span></div>').join('');
    const cover = d.maxSingle > 0 ? s.cash / d.maxSingle : Infinity;
    return '<div class="kv"><span>Gotovina</span><span>' + U.money(s.cash) + '</span></div>' +
      '<div class="kv"><span>Največje možno enkratno izplačilo</span><span>' + U.money(d.maxSingle) + '</span></div>' +
      '<div class="kv"><span>&nbsp;&nbsp;↳ vir</span><span>' + esc(d.maxSingleName || '—') + '</span></div>' +
      '<div class="kv"><span>Pokritost (gotovina / izpostavljenost)</span><span class="' + (cover < 1 ? 'neg' : cover < 2 ? 'warnc' : 'pos') + '">' +
      (isFinite(cover) ? cover.toFixed(2).replace('.', ',') + '×' : '—') + '</span></div>' + pools +
      '<div class="kv"><span>Dolg</span><span class="' + (s.debt > 0 ? 'neg' : '') + '">' + U.money(s.debt) + '</span></div>' +
      '<div class="kv"><span>Kreditni limit (60 % opreme + $25.000)</span><span>' + U.money(d.creditLimit) + '</span></div>' +
      '<div class="kv"><span>Obresti</span><span>' + U.pct(CFG.LOAN_RATE_H, 1) + ' / uro' + (s.debt > 0 ? ' = ' + U.money(s.debt * CFG.LOAN_RATE_H) + '/h' : '') + '</span></div>' +
      (s.insolventHours > 0 ? '<div class="kv"><span class="neg">Ure v minusu</span><span class="neg">' + s.insolventHours + ' / ' + CFG.BANKRUPT_HOURS + '</span></div>' : '') +
      '<div class="btns" style="margin-top:10px"><button class="btn" data-action="loan" data-v="10000">Vzemi $10.000</button>' +
      '<button class="btn" data-action="loan" data-v="50000">Vzemi $50.000</button>' +
      '<button class="btn ghost" data-action="repay" data-v="10000"' + (s.debt <= 0 ? ' disabled' : '') + '>Odplačaj $10.000</button>' +
      '<button class="btn ghost" data-action="repay" data-v="all"' + (s.debt <= 0 ? ' disabled' : '') + '>Odplačaj vse</button></div>' +
      '<p class="note">Če blagajna ob velikem dobitku pade pod nič, banka samodejno odobri posojilo v sili (do 2× kreditnega limita). Ko je tudi to izčrpano, osebje stavka; po ' + CFG.BANKRUPT_HOURS + ' urah v minusu sledi bankrot.</p>';
  }

  function probBox(s) {
    const types = Object.keys(CFG.ITEMS).filter((k) => CFG.ITEMS[k].game);
    if (types.indexOf(UI.probType) < 0) UI.probType = types[0];
    const def = CFG.ITEMS[UI.probType];
    const info = Prob.info(def);
    let h = '<select data-change="probType" style="width:100%;margin-bottom:8px">' +
      types.map((k) => '<option value="' + k + '"' + (k === UI.probType ? ' selected' : '') + '>' + esc(CFG.ITEMS[k].name) + ' — ' + Prob.GAMES[CFG.ITEMS[k].game === 'slot' ? 'slot' : CFG.ITEMS[k].game].name + '</option>')
        .join('') + '</select>';
    info.bets.forEach((b) => {
      h += '<table class="t" style="margin-bottom:8px"><thead><tr><th>' + esc(b.label) + '</th><th class="r">Verjetnost</th><th class="r">Vračilo</th><th class="r">Prispevek k RTP</th></tr></thead><tbody>' +
        b.rows.map((r, i) => '<tr><td>' + esc(r.label || (i === 0 ? 'Dobitek' : r.ret === 1 ? 'Vrnjena stava' : 'Izguba')) + '</td><td class="r">' +
          (r.p < 0.001 ? '1 : ' + U.num(1 / r.p) : U.pct(r.p, 2)) + '</td><td class="r">' + (r.ret ? r.ret.toString().replace('.', ',') + '×' : '0') + '</td><td class="r">' +
          U.pct(r.p * r.ret, 2) + '</td></tr>').join('') +
        '<tr class="total"><td>RTP / prednost hiše</td><td></td><td class="r">' + U.pct(b.stats.rtp, 2) + '</td><td class="r">' + U.pct(b.stats.edge, 2) + '</td></tr></tbody></table>';
    });
    if (def.jackpot && def.jackpot.network) {
      h += '<p class="note">Mrežni jackpot: hiša plača ' + U.pct(def.jackpot.contrib, 1) + ' vsake stave mreži, ki izplača jackpot (začetni ' + U.money(def.jackpot.seed) +
        '). Verjetnost zadetka 1 : ' + U.num(1 / def.jackpot.odds) + ' na vrtljaj. Gostom osnovna igra vrne ' + U.pct(info.baseRtp, 1) + ', hiši ostane ' + U.pct(1 - def.rtp, 1) + '.</p>';
    } else if (def.jackpot) {
      h += '<p class="note">Progresivni jackpot: ' + U.pct(def.jackpot.contrib, 1) + ' vsake stave gre v sklad (začetni ' + U.money(def.jackpot.seed) +
        '), verjetnost zadetka 1 : ' + U.num(1 / def.jackpot.odds) + ' na vrtljaj. Osnovna igra ima RTP ' + U.pct(info.baseRtp, 1) + '.</p>';
    }
    h += '<p class="note">Volatilnost: ' + info.vol + ' (σ = ' + info.sigma.toFixed(2).replace('.', ',') + ' stave na igro). Višji σ pomeni redkejše, a večje dobitke — in večja nihanja tvoje blagajne.</p>';
    return h;
  }

  function guestBox(s) {
    const counts = {};
    s.guests.forEach((g) => (counts[g.type] = (counts[g.type] || 0) + 1));
    const names = { broke: 'Zmanjkalo denarja', winner: 'Odšli z dobitkom', noSeat: 'Ni prostih mest', done: 'Konec obiska', tired: 'Utrujeni', angry: 'Nezadovoljni' };
    const avgMood = s.guests.length ? s.guests.reduce((a, g) => a + g.mood, 0) / s.guests.length : 0;
    return Object.keys(CFG.PROFILES).map((k) => '<div class="kv"><span><span style="color:' + CFG.PROFILES[k].color + '">●</span> ' + CFG.PROFILES[k].name + '</span><span>' + (counts[k] || 0) + '</span></div>').join('') +
      '<div class="kv"><span>Povprečno razpoloženje</span><span>' + Math.round(avgMood) + ' %</span></div>' +
      '<div class="kv"><span>Ugled kazinoja</span><span>' + Math.round(s.reputation) + ' %</span></div>' +
      '<div class="kv"><span>Največji izplačani dobitek</span><span>' + U.money(s.stats.biggestWin) + '</span></div>' +
      '<div class="kv"><span>Jackpoti</span><span>' + s.stats.jackpots + '</span></div>' +
      '<div class="kv"><span>Okvare naprav</span><span>' + (s.stats.breakdowns || 0) + '</span></div>' +
      '<div class="kv"><span>Skupaj plačano serviserjem</span><span class="neg">' + U.money(-(s.stats.repairCost || 0)) + '</span></div>' +
      '<div class="section-title">Razlogi za odhod</div>' +
      Object.keys(names).map((k) => '<div class="kv"><span>' + names[k] + '</span><span>' + U.num(s.stats.left[k] || 0) + '</span></div>').join('');
  }

  function drawBars(canvas, values, labels) {
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = canvas.clientWidth, h = canvas.clientHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (!values.length) {
      ctx.fillStyle = '#9a97ad';
      ctx.font = '12px system-ui';
      ctx.fillText('Podatki se še zbirajo …', 10, h / 2);
      return;
    }
    const max = Math.max(1, ...values.map((v) => Math.abs(v)));
    const mid = h / 2;
    const bw = w / Math.max(values.length, 12);
    ctx.strokeStyle = 'rgba(255,255,255,0.15)';
    ctx.beginPath(); ctx.moveTo(0, mid); ctx.lineTo(w, mid); ctx.stroke();
    values.forEach((v, i) => {
      const bh = (Math.abs(v) / max) * (mid - 12);
      ctx.fillStyle = v >= 0 ? '#5dff9e' : '#ff6b7a';
      ctx.globalAlpha = 0.85;
      const x = i * bw + bw * 0.15;
      if (v >= 0) ctx.fillRect(x, mid - bh, bw * 0.7, bh);
      else ctx.fillRect(x, mid, bw * 0.7, bh);
      ctx.globalAlpha = 1;
      if (labels && (values.length <= 14 || i % 3 === 0)) {
        ctx.fillStyle = '#9a97ad';
        ctx.font = '9px system-ui';
        ctx.textAlign = 'center';
        ctx.fillText(labels[i], x + bw * 0.35, h - 2);
      }
    });
    ctx.fillStyle = '#9a97ad';
    ctx.font = '10px system-ui';
    ctx.textAlign = 'left';
    ctx.fillText(U.money(max, { sign: true }), 4, 10);
  }

  function html(s) {
    return '<div class="modal-head"><h2>Statistika in tveganje</h2><button class="icon-btn" data-action="closeModal">✕</button></div>' +
      '<div class="grid2">' +
      '<div class="box"><h4>Finance · danes</h4>' + ledgerTable(s.finance.today) + '</div>' +
      '<div class="box"><h4>Neto po urah (zadnjih 24)</h4><canvas class="chart" id="chHour"></canvas>' +
      '<h4 style="margin-top:12px">Obratovalni rezultat po dnevih</h4><canvas class="chart" id="chDay"></canvas></div>' +
      '</div>' +
      '<div class="box" style="margin-top:16px"><h4>Igralne naprave</h4>' + machinesTable(s) + '</div>' +
      '<div class="grid2" style="margin-top:16px">' +
      '<div class="box"><h4>Tveganje in likvidnost</h4>' + riskBox(s) + '</div>' +
      '<div class="box"><h4>Verjetnosti iger</h4>' + probBox(s) + '</div>' +
      '</div>' +
      '<div class="box" style="margin-top:16px"><h4>Gostje</h4>' + guestBox(s) + '</div>';
  }

  /* ------------------------- Denarnica (v5.0) ------------------------- */
  function walletHtml(s) {
    const d = s.d;
    const t = s.finance.today;
    let rev = 0, cost = 0;
    Object.keys(t).forEach((k) => {
      if (CFG.CAPEX_CATS.indexOf(k) >= 0) return;
      const v = t[k] || 0;
      if (v > 0) rev += v; else cost += v;
    });
    const hist = s.finance.history;
    const y = hist.length ? hist[hist.length - 1] : null;
    const last30 = hist.slice(-30);
    const sum30 = last30.reduce((a, h) => a + (h.ops || 0), 0);
    const lastHour = s.finance.hourly.length ? s.finance.hourly[s.finance.hourly.length - 1].net : 0;
    const free = Math.max(0, d.creditLimit - s.debt);
    const cls = (v) => (v > 0 ? 'pos' : v < 0 ? 'neg' : '');
    return '<div class="modal-head"><h2>👛 Denarnica</h2><button class="icon-btn" data-action="closeModal" aria-label="Zapri">✕</button></div>' +
      '<div class="wl-hero"><div class="wl-cash"><label>Gotovina</label><b class="' + (s.cash < 0 ? 'neg' : '') + '">' + U.money(s.cash) + '</b>' +
      '<small><span class="' + cls(lastHour) + '">' + U.money(lastHour, { sign: true }) + '</span> v zadnji uri</small></div>' +
      '<div class="wl-kpis"><div><label>Dolg</label><b class="' + (s.debt > 0 ? 'neg' : '') + '">' + U.money(s.debt) + '</b></div>' +
      '<div><label>Kreditni limit</label><b>' + U.money(d.creditLimit) + '</b></div>' +
      '<div><label>Še na voljo</label><b class="pos">' + U.money(free) + '</b></div></div></div>' +
      '<div class="grid3 wl-sum">' +
      '<div class="wl-card"><label>Prihodki danes</label><b class="pos">' + U.money(rev, { sign: true }) + '</b><small>vložki, hotel, gostinstvo, prireditve</small></div>' +
      '<div class="wl-card"><label>Stroški danes</label><b class="neg">' + U.money(cost, { sign: true }) + '</b><small>izplačila, plače, najem, servis</small></div>' +
      '<div class="wl-card"><label>Zadnjih 30 dni</label><b class="' + cls(sum30) + '">' + U.money(sum30, { sign: true }) + '</b><small>obratovalni rezultat · ' + last30.length + ' dni</small></div>' +
      '</div>' +
      '<div class="grid2">' +
      '<div class="box"><h4>Finance · danes</h4>' + ledgerTable(t) + '</div>' +
      '<div class="box"><h4>Včeraj</h4>' + (y ? ledgerTable(y.ledger || {}) : '<p class="note">Še ni zaključenega dneva.</p>') + '</div>' +
      '</div>' +
      '<div class="grid2">' +
      '<div class="box"><h4>Posojila in likvidnost</h4>' + riskBox(s) + '</div>' +
      '<div class="box"><h4>Obratovalni rezultat po dnevih</h4><canvas class="chart" id="chWallet"></canvas>' +
      '<div class="btns" style="margin-top:12px"><button class="btn ghost" data-action="stats">📊 Statistika</button><button class="btn ghost" data-action="calendar">📅 Koledar</button><button class="btn ghost" data-action="logFull">📜 Dnevnik dogodkov</button></div></div>' +
      '</div>';
  }
  UI._walletHtml = walletHtml;
  UI._riskBox = riskBox;
  UI.openWallet = function () {
    UI.modal(walletHtml(CT.Game.state), 'wallet');
    UI.drawWalletChart();
  };
  UI.drawWalletChart = function () {
    const h = CT.Game.state.finance.history.slice(-30);
    drawBars(document.getElementById('chWallet'), h.map((x) => x.ops), h.map((x) => 'D' + x.day));
  };
  UI._walletAcc = 0;
  UI.refreshWallet = function (force) {
    UI._walletAcc++;
    if (!force && UI._walletAcc % 4 !== 0) return;
    const card = document.getElementById('modalCard');
    const scroll = card.scrollTop;
    card.innerHTML = walletHtml(CT.Game.state);
    card.scrollTop = scroll;
    UI.drawWalletChart();
  };

  UI.openStats = function () {
    UI.modal(html(CT.Game.state), 'stats');
    UI.drawStatsCharts();
  };

  UI.drawStatsCharts = function () {
    const s = CT.Game.state;
    drawBars(document.getElementById('chHour'), s.finance.hourly.map((h) => h.net), s.finance.hourly.map((h) => String(h.hour).padStart(2, '0')));
    const hist = s.finance.history.slice(-14);
    drawBars(document.getElementById('chDay'), hist.map((h) => h.ops), hist.map((h) => 'D' + h.day));
  };

  UI._statsAcc = 0;
  UI.refreshStats = function (force) {
    UI._statsAcc++;
    if (!force && UI._statsAcc % 4 !== 0) return;
    const ae = document.activeElement;
    if (ae && ae.tagName === 'SELECT') return;
    const card = document.getElementById('modalCard');
    const scroll = card.scrollTop;
    card.innerHTML = html(CT.Game.state);
    card.scrollTop = scroll;
    UI.drawStatsCharts();
  };

  UI.changes.probType = (v) => {
    UI.probType = v;
    UI.refreshStats(true);
  };
})(window.CT);

