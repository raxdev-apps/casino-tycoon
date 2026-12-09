/* =========================================================================
 * CASINO TYCOON — koledar hiše: mesečni pregled dnevnega dobička/izgube,
 * podrobnosti posameznega dne in kumulativni potek meseca.
 * ========================================================================= */
(function (CT) {
  'use strict';
  const CFG = CT.CFG;
  const U = CT.U;
  const UI = CT.UI;

  const WEEKDAYS = ['pon', 'tor', 'sre', 'čet', 'pet', 'sob', 'ned'];
  const monthFmt = new Intl.DateTimeFormat(CT.I18n.locale, { month: 'long', year: 'numeric' });
  const DAY_MS = 86400000;

  UI.calOffset = 0;
  UI.calSel = null;

  function todayOps(s) {
    let ops = 0, capex = 0;
    Object.keys(s.finance.today).forEach((k) => {
      if (CFG.CAPEX_CATS.indexOf(k) >= 0) capex += s.finance.today[k];
      else ops += s.finance.today[k];
    });
    return { ops, capex };
  }

  function dayIndex(date) {
    const sd = CFG.START_DATE;
    const start = new Date(sd[0], sd[1], sd[2], 12);
    return Math.round((date - start) / DAY_MS) + 1;
  }

  /** Vsi zapisi po dnevih, vključno z današnjim (v teku). */
  function records(s) {
    const map = new Map();
    s.finance.history.forEach((h) => map.set(h.day, h));
    const cur = U.dayOf(s.clock);
    const t = todayOps(s);
    map.set(cur, {
      day: cur, ops: t.ops, capex: t.capex, ledger: s.finance.today, live: true,
      guests: s.finance.dayGuests || 0, maxWin: Math.round(s.finance.dayMaxWin || 0), cash: Math.round(s.cash),
      jp: s.finance.dayJp || 0, ev: s.finance.dayEv || null,
    });
    return { map, cur };
  }

  function streak(s) {
    const h = s.finance.history;
    let n = 0;
    for (let i = h.length - 1; i >= 0; i--) {
      if (h[i].ops > 0) { if (n < 0) break; n++; }
      else if (h[i].ops < 0) { if (n > 0) break; n--; }
      else break;
    }
    return n;
  }

  /** v5.3: oznake dneva (jackpot, nastop, tekma, konec meseca) — tudi za prihodnje dni po urniku. */
  function marks(s, gd, rec, cur, lastOfMonth) {
    const out = [];
    const V = CT.Venue, A = CT.Arena;
    if (rec && rec.jp) out.push(['💥', rec.jp > 1 ? rec.jp + '× jackpot' : 'jackpot']);
    if (rec && rec.ev) out.push([rec.ev, 'nastop na odru']);
    else if (gd >= cur && V && V.stageTier && V.stageTier(s) && V.isSlotDay(gd)) {
      const prog = V.program(s)[gd];
      const act = prog && V.act ? V.act(prog) : null;
      out.push([act ? act.emoji : '🎤', act ? act.name : 'nastop: izberi program']);
    }
    if (gd >= cur && A && A.screens && A.screens(s)) out.push(['⚽', A.schedule(gd).length + ' tekme']);
    if (lastOfMonth) out.push(['🏁', 'konec meseca']);
    return out;
  }

  function detail(rec, day) {
    if (!rec) {
      return '<div class="box"><h4>' + U.esc(U.dateLong(day)) + '</h4><p class="note">Za ta dan ni podatkov.</p></div>';
    }
    const rows = Object.keys(CFG.LEDGER).filter((k) => Math.abs(rec.ledger[k] || 0) >= 0.5).map((k) => {
      const v = rec.ledger[k];
      return '<tr><td>' + CFG.LEDGER[k] + '</td><td class="r ' + (v >= 0 ? 'pos' : 'neg') + '">' + U.money(v, { sign: true }) + '</td></tr>';
    }).join('');
    return '<div class="box"><h4>' + U.esc(U.dateLong(day)) + (rec.live ? ' · v teku' : '') + '</h4>' +
      '<div class="cal-big ' + (rec.ops >= 0 ? 'pos' : 'neg') + '">' + U.money(rec.ops, { sign: true }) + '</div>' +
      '<div class="note" style="margin-top:-2px">obratovalni rezultat hiše · dan ' + day + '</div>' +
      '<div class="kv"><span>Gostov</span><span>' + U.num(rec.guests || 0) + '</span></div>' +
      '<div class="kv"><span>Največji izplačani dobitek</span><span>' + U.money(rec.maxWin || 0) + '</span></div>' +
      '<div class="kv"><span>Naložbe in prodaje</span><span class="' + ((rec.capex || 0) < 0 ? 'neg' : '') + '">' + U.money(rec.capex || 0, { sign: true }) + '</span></div>' +
      (rec.cash !== undefined ? '<div class="kv"><span>' + (rec.live ? 'Gotovina zdaj' : 'Gotovina ob koncu dne') + '</span><span>' + U.money(rec.cash) + '</span></div>' : '') +
      '<table class="t" style="margin-top:10px"><tbody>' + (rows || '<tr><td class="note">Brez prometa.</td></tr>') + '</tbody></table></div>';
  }

  function html(s) {
    const { map, cur } = records(s);
    const curDate = U.gameDate(cur);
    const view = new Date(curDate.getFullYear(), curDate.getMonth() + UI.calOffset, 1, 12);
    const daysInMonth = new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate();
    const lead = (view.getDay() + 6) % 7;
    const monthEnd = dayIndex(new Date(view.getFullYear(), view.getMonth(), daysInMonth, 12));
    if (UI.calSel == null) UI.calSel = cur;

    // statistika meseca
    let maxAbs = 1, total = 0, plus = 0, counted = 0, best = null, worst = null;
    const cells = [];
    for (let d = 1; d <= daysInMonth; d++) {
      const date = new Date(view.getFullYear(), view.getMonth(), d, 12);
      const gd = dayIndex(date);
      const rec = map.get(gd) || null;
      cells.push({ d, gd, rec, date });
      if (rec) {
        maxAbs = Math.max(maxAbs, Math.abs(rec.ops));
        total += rec.ops;
        counted++;
        if (rec.ops > 0) plus++;
        if (!rec.live) {
          if (!best || rec.ops > best.ops) best = rec;
          if (!worst || rec.ops < worst.ops) worst = rec;
        }
      }
    }

    let grid = WEEKDAYS.map((w, i) => '<div class="cal-wd' + (i >= 4 ? ' wk' : '') + '">' + w + '</div>').join('');
    for (let i = 0; i < lead; i++) grid += '<div class="cal-cell empty"></div>';
    cells.forEach((c) => {
      const before = c.gd < 1;
      const future = c.gd > cur;
      let style = '', cls = 'cal-cell';
      let body = '';
      const mk = before ? [] : marks(s, c.gd, c.rec, cur, c.d === daysInMonth);
      if (before) cls += ' empty';
      else if (future) { cls += ' future'; body = mk.length ? '' : '<small class="note">·</small>'; }
      else if (c.rec) {
        const a = 0.16 + 0.62 * Math.sqrt(Math.min(1, Math.abs(c.rec.ops) / maxAbs));
        style = c.rec.ops >= 0 ? 'background:rgba(46,204,113,' + a.toFixed(2) + ')' : 'background:rgba(255,77,100,' + a.toFixed(2) + ')';
        body = '<b>' + U.compact(c.rec.ops).replace('$', c.rec.ops >= 0 ? '+$' : '$') + '</b><small>👥 ' + U.num(c.rec.guests || 0) + '</small>';
      } else {
        body = '<small class="note">—</small>';
      }
      if (c.gd === cur) cls += ' today';
      if (c.gd === UI.calSel) cls += ' sel';
      const wk = (c.date.getDay() + 6) % 7 >= 4;
      const mkHtml = mk.length ? '<span class="cal-mk" title="' + U.esc(mk.map((m) => m[1]).join(' · ')) + '">' + mk.map((m) => '<i>' + m[0] + '</i>').join('') + '</span>' : '';
      grid += '<div class="' + cls + (wk ? ' wkend' : '') + (c.d === daysInMonth ? ' eom' : '') + '" style="' + style + '"' + (!before && !future ? ' data-action="calDay" data-day="' + c.gd + '"' : '') + '>' +
        '<span class="cal-d">' + c.d + (c.gd === cur ? ' <em>danes</em>' : c.gd === 1 ? ' <em>otvoritev</em>' : '') + '</span>' + mkHtml + body + '</div>';
    });

    // v5.3: plače in konec meseca
    let wages = 0, income = 0, costs = 0;
    cells.forEach((c) => {
      if (!c.rec || !c.rec.ledger) return;
      Object.keys(c.rec.ledger).forEach((k) => {
        if (CFG.CAPEX_CATS.indexOf(k) >= 0) return;
        const v = c.rec.ledger[k] || 0;
        if (k === 'wages') wages += v;
        if (v >= 0) income += v; else costs += v;
      });
    });
    const left = Math.max(0, monthEnd - cur);
    const proj = total + (counted ? total / counted : 0) * left;
    const wagesNow = ((s.d && s.d.wages) || 0) * 24;
    const eom = UI.calOffset === 0
      ? '<div class="box cal-eom"><h4>Konec meseca</h4>' +
        '<div class="kv"><span>Do konca meseca</span><span>' + (left === 0 ? 'danes 🏁' : left + (left === 1 ? ' dan' : left === 2 ? ' dneva' : left <= 4 ? ' dnevi' : ' dni')) + '</span></div>' +
        '<div class="kv"><span>Prihodki meseca</span><span class="pos">' + U.money(income, { sign: income !== 0 }) + '</span></div>' +
        '<div class="kv"><span>Stroški meseca</span><span class="neg">' + U.money(costs, { sign: costs !== 0 }) + '</span></div>' +
        '<div class="kv"><span>💼 Plače meseca</span><span class="neg">' + U.money(wages, { sign: wages !== 0 }) + '</span></div>' +
        '<div class="kv"><span>💼 Plače na dan (zdaj)</span><span>' + U.money(-wagesNow, { sign: wagesNow !== 0 }) + '</span></div>' +
        '<div class="kv"><span>Napoved rezultata meseca</span><span class="' + (proj >= 0 ? 'pos' : 'neg') + '"><b>' + U.money(proj, { sign: true }) + '</b></span></div>' +
        '</div>'
      : '';
    const legend = '<div class="cal-legend"><span><i>💥</i> jackpot</span><span><i>🎤</i> nastop</span><span><i>⚽</i> tekma</span><span><i>🏁</i> konec meseca</span><span><i class="sw pos"></i> dobiček</span><span><i class="sw neg"></i> izguba</span></div>';
    const st = streak(s);
    const monthName = monthFmt.format(view);
    const summary =
      '<div class="cal-sum">' +
      '<div><label>Rezultat meseca</label><span class="' + (total >= 0 ? 'pos' : 'neg') + '">' + U.money(total, { sign: true }) + '</span></div>' +
      '<div><label>Dobičkonosni dnevi</label><span>' + plus + ' / ' + counted + '</span></div>' +
      '<div><label>Povprečje na dan</label><span class="' + (total >= 0 ? 'pos' : 'neg') + '">' + U.money(counted ? total / counted : 0, { sign: true }) + '</span></div>' +
      '<div><label>Najboljši dan</label><span class="pos">' + (best ? U.money(best.ops, { sign: true }) + ' · ' + U.dateShort(best.day) : '—') + '</span></div>' +
      '<div><label>Najslabši dan</label><span class="neg">' + (worst ? U.money(worst.ops, { sign: true }) + ' · ' + U.dateShort(worst.day) : '—') + '</span></div>' +
      '<div><label>Trenutni niz</label><span class="' + (st >= 0 ? 'pos' : 'neg') + '">' + (st === 0 ? '—' : Math.abs(st) + (st > 0 ? ' v plusu' : ' v minusu')) + '</span></div>' +
      '</div>';

    return '<div class="modal-head"><h2>Koledar hiše</h2><button class="icon-btn" data-action="closeModal">✕</button></div>' +
      '<p class="note">Vsak dan je obarvan po obratovalnem rezultatu hiše (brez nakupov opreme): zelena = dobiček, rdeča = izguba, močnejša barva = večji znesek. Petki in sobote prinesejo več obiska.</p>' +
      summary +
      '<div class="cal-wrap"><div>' +
      '<div class="cal-nav"><button class="btn ghost" data-action="calNav" data-v="-1">◂</button><b>' + monthName + '</b>' +
      '<button class="btn ghost" data-action="calNav" data-v="1"' + (UI.calOffset >= 1 ? ' disabled' : '') + '>▸</button>' +
      (UI.calOffset !== 0 ? '<button class="btn ghost" data-action="calNav" data-v="0">Danes</button>' : '') + '</div>' +
      '<div class="cal">' + grid + '</div>' + legend +
      '<div class="box" style="margin-top:12px"><h4>Kumulativni rezultat meseca</h4><canvas class="chart" id="chCal"></canvas></div>' +
      '</div><div>' + eom + detail(map.get(UI.calSel), UI.calSel) + '</div></div>';
  }

  function drawCumulative(s) {
    const cv = document.getElementById('chCal');
    if (!cv) return;
    const { map, cur } = records(s);
    const curDate = U.gameDate(cur);
    const view = new Date(curDate.getFullYear(), curDate.getMonth() + UI.calOffset, 1, 12);
    const dim = new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate();
    const pts = [];
    let acc = 0;
    for (let d = 1; d <= dim; d++) {
      const rec = map.get(dayIndex(new Date(view.getFullYear(), view.getMonth(), d, 12)));
      if (!rec) continue;
      acc += rec.ops;
      pts.push({ d, v: acc });
    }
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = cv.clientWidth, h = cv.clientHeight;
    cv.width = w * dpr;
    cv.height = h * dpr;
    const ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (!pts.length) {
      ctx.fillStyle = '#9a97ad';
      ctx.font = '12px system-ui';
      ctx.fillText('Ni podatkov za ta mesec.', 10, h / 2);
      return;
    }
    const lo = Math.min(0, ...pts.map((p) => p.v)), hi = Math.max(0, ...pts.map((p) => p.v));
    const span = hi - lo || 1;
    const X = (d) => 12 + ((d - 1) / Math.max(1, dim - 1)) * (w - 24);
    const Y = (v) => 22 + (1 - (v - lo) / span) * (h - 34);
    ctx.strokeStyle = 'rgba(255,255,255,0.15)';
    ctx.beginPath(); ctx.moveTo(0, Y(0)); ctx.lineTo(w, Y(0)); ctx.stroke();
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, 'rgba(245,197,107,0.35)');
    grad.addColorStop(1, 'rgba(245,197,107,0)');
    ctx.beginPath();
    ctx.moveTo(X(pts[0].d), Y(0));
    pts.forEach((p) => ctx.lineTo(X(p.d), Y(p.v)));
    ctx.lineTo(X(pts[pts.length - 1].d), Y(0));
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = '#f5c56b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(X(p.d), Y(p.v)) : ctx.moveTo(X(p.d), Y(p.v))));
    ctx.stroke();
    pts.forEach((p) => {
      ctx.fillStyle = p.v >= 0 ? '#5dff9e' : '#ff6b7a';
      ctx.beginPath(); ctx.arc(X(p.d), Y(p.v), 2.6, 0, Math.PI * 2); ctx.fill();
    });
    const last = pts[pts.length - 1];
    ctx.fillStyle = '#ece8f4';
    ctx.font = 'bold 11px system-ui';
    ctx.textAlign = last.d > dim * 0.7 ? 'right' : 'left';
    ctx.fillText(U.money(last.v, { sign: true }), X(last.d) + (last.d > dim * 0.7 ? -6 : 6), Y(last.v) - 6);
  }

  UI.openCalendar = function () {
    UI.calOffset = 0;
    UI.calSel = U.dayOf(CT.Game.state.clock);
    UI.modal(html(CT.Game.state), 'calendar');
    drawCumulative(CT.Game.state);
  };

  UI._calAcc = 0;
  UI.refreshCalendar = function (force) {
    UI._calAcc++;
    if (!force && UI._calAcc % 4 !== 0) return;
    const card = document.getElementById('modalCard');
    const scroll = card.scrollTop;
    card.innerHTML = html(CT.Game.state);
    card.scrollTop = scroll;
    drawCumulative(CT.Game.state);
  };

  UI.actions.calendar = () => UI.openCalendar();
  UI.actions.calNav = (d) => {
    const v = +d.v;
    UI.calOffset = v === 0 ? 0 : Math.min(1, UI.calOffset + v);
    UI.refreshCalendar(true);
  };
  UI.actions.calDay = (d) => {
    UI.calSel = +d.day;
    UI.refreshCalendar(true);
  };

  // Ob koncu dne kratko obvestilo z rezultatom
  CT.Events.on('day', (e) => {
    UI.toast(U.dateShort(e.day) + ' zaključen: ' + U.money(e.ops, { sign: true }) + ' (koledar: K)', e.ops >= 0 ? 'win' : 'loss');
  });
})(window.CT);

