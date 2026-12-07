/* =========================================================================
 * CASINO TYCOON v4.1 — Program prireditev: za vsak petek in soboto upravnik
 * izbere 1 od 3 (mali oder) ali 5 (veliki oder) ponujenih nastopov.
 * ========================================================================= */
(function (CT) {
  'use strict';
  const CFG = CT.CFG;
  const U = CT.U;
  const UI = CT.UI;
  const A = UI.actions;
  const esc = U.esc;
  const V = () => CT.Venue;
  const G = () => CT.Game;

  const STARS = (n) => '<span class="pg-stars">' + '★'.repeat(n) + '<i>' + '★'.repeat(5 - n) + '</i></span>';
  const GRAD = { 1: ['#3a4a6a', '#161c2e'], 2: ['#4a3a7a', '#1a1433'], 3: ['#7a3a6a', '#2a1230'], 4: ['#b8742a', '#33170e'], 5: ['#d4a017', '#3a1608'] };

  function actCard(s, slot, a) {
    const est = V().estimate(s, a);
    const chosen = slot.chosen === a.id;
    const poor = s.cash < a.fee;
    const g = GRAD[a.star];
    const netCls = est.net >= 0 ? 'pos' : 'neg';
    const gala = a.kind === 'gala';
    const btn = chosen
      ? '<button class="btn ghost" data-action="pickAct" data-day="' + slot.day + '" data-act="">Prekliči izbiro</button>'
      : '<button class="btn primary' + (poor ? ' poor' : '') + '" data-action="pickAct" data-day="' + slot.day + '" data-act="' + a.id + '">' + (poor ? 'Manjka ' + U.compact(a.fee - s.cash) : 'Izberi · ' + U.money(a.fee)) + '</button>';
    return '<div class="pg-card' + (chosen ? ' on' : '') + '">' +
      '<div class="pg-img" style="--g1:' + g[0] + ';--g2:' + g[1] + '"><span class="pg-emoji">' + a.emoji + '</span>' +
      (chosen ? '<span class="zbadge own">✓ Izbrano</span>' : '<span class="zbadge ' + (gala ? 'ok' : '') + '">' + (gala ? 'GALA' : 'KONCERT') + '</span>') + '</div>' +
      '<div class="pg-body"><div class="pg-name">' + esc(a.name) + ' ' + STARS(a.star) + '</div>' +
      '<div class="pg-desc">' + esc(a.desc) + '</div>' +
      '<div class="zchips"><span>💵 gaža ' + U.money(a.fee) + '</span><span>🎟️ vstopnica ' + U.money(a.ticket * (gala ? 1 : 1)) + '</span>' +
      '<span>👥 ~' + est.aud + ' obiskovalcev</span><span>📈 +' + Math.round((a.boost - 1) * 100) + ' % gostov</span><span>⭐ ugled +' + a.rep.toString().replace('.', ',') + '</span></div>' +
      '<div class="pg-net">Ocena donosa: <b>' + U.money(est.rev) + '</b> · po gaži <b class="' + netCls + '">' + U.money(est.net, { sign: true }) + '</b>' +
      (gala && est.seatMul < 1 ? ' <span class="neg">(premalo gala miz)</span>' : '') + '</div>' +
      '<div class="zbtns">' + btn + '</div></div></div>';
  }

  UI.openProgram = function () {
    const s = G().state;
    const tier = V().stageTier(s);
    let h = '<div class="modal-head"><h2>🎤 Program prireditev</h2><button class="icon-btn" data-action="closeModal" aria-label="Zapri">✕</button></div>';
    if (!tier) {
      h += '<p class="note">Najprej postavi oder (meni Gradi → Oder). Z malim odrom izbiraš med 3 nastopi, z velikim med 5.</p>';
      UI.modal(h, 'levels program');
      return;
    }
    h += '<p class="note">Vsak petek in soboto ob 21:00 izbereš nocojšnji nastop. ' + (tier >= 2 ? 'Veliki oder: 5 ponudb, tudi svetovne zvezde.' : 'Mali oder: 3 ponudbe. Veliki oder odpre 5 ponudb z zvezdami.') +
      ' Gaža se plača ob začetku, vstopnice se zaračunavajo med nastopom. Brez izbire oder ostane prazen.</p>';
    const slots = V().slots(s);
    if (!slots.length) h += '<p class="note">Ni prihajajočih terminov.</p>';
    slots.forEach((sl) => {
      const a = sl.chosen ? V().act(sl.chosen) : null;
      h += '<div class="section-title">' + U.dateShort(sl.day).toUpperCase() + ' · 21:00 — ' + (a ? '<span class="pos">' + esc(a.name) + '</span>' : '<span class="neg">ni izbrano</span>') + '</div>';
      h += V().offers(s, sl.day).map((o) => actCard(s, sl, o)).join('');
    });
    UI.modal(h, 'levels program');
  };

  A.program = () => UI.openProgram();
  A.pickAct = (d) => {
    const s = G().state;
    const day = +d.day;
    const act = d.act || null;
    const sc = document.querySelector('#modalCard') ? document.querySelector('#modalCard').scrollTop : 0;
    if (act) {
      const a = V().act(act);
      if (s.cash < a.fee) { UI.toast('Za ' + a.name + ' potrebuješ ' + U.money(a.fee) + '.', 'error'); return; }
    }
    const r = V().pick(s, day, act);
    if (!r.ok) { UI.toast(r.reason, 'error'); return; }
    if (act) UI.toast(V().act(act).emoji + ' ' + V().act(act).name + ' bo nastopil ' + V().wdName(day) + ' ob 21:00.', 'win');
    CT.Events.emit('sound', 'click');
    UI.openProgram();
    const c = document.querySelector('#modalCard');
    if (c) c.scrollTop = sc;
    UI.renderHelperFab && UI.renderHelperFab();
  };

  // ob 12:00 petka/sobote brez izbire: odpri program (ne med postavljanjem)
  CT.Events.on('programDue', () => {
    const g = G();
    if (!g || g.ghost || g.paint) { UI.toast('🎤 Nocoj je oder prost: izberi program (Resort → Program).', 'info'); return; }
    if (UI.modalOpen) { UI.toast('🎤 Nocoj je oder prost: izberi program.', 'info'); return; }
    UI.openProgram();
  });
})(window.CT);

