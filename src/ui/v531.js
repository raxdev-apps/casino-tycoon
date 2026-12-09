/* =========================================================================
 * CASINO TYCOON v5.3.1 — meni naprav si zapomni zadnjo izbiro
 * Po postavitvi se meni odpre na istem zavihku in na istem mestu seznama,
 * zadnja izbrana naprava je označena, na vrhu menija je gumb »Še enkrat«,
 * v oknu postavljene naprave pa »➕ Še ena taka«. Velja za vse menije z napravami.
 * ========================================================================= */
(function (CT) {
  'use strict';
  const CFG = CT.CFG;
  const U = CT.U;
  const UI = CT.UI;
  const A = UI.actions;
  const $ = (id) => document.getElementById(id);

  const mem = { scroll: {}, last: {}, lastAny: null };
  UI.pickMem = mem;
  const tabOf = (panel) => (panel === 'build' ? UI.buildTab || '' : panel === 'facilities' ? UI.facTab || UI.resortTab || '' : '');
  const keyOf = (panel) => panel + '|' + tabOf(panel);
  try { const v = JSON.parse(localStorage.getItem('ct_lastpick') || 'null'); if (v && typeof v === 'object') { mem.last = v.last || {}; mem.lastAny = v.lastAny || null; } } catch (e) { /* */ }
  const persist = () => { try { localStorage.setItem('ct_lastpick', JSON.stringify({ last: mem.last, lastAny: mem.lastAny })); } catch (e) { /* */ } };

  function saveScroll() {
    if (!UI.drawer) return;
    const b = $('drawerBody');
    if (b) mem.scroll[keyOf(UI.drawer)] = b.scrollTop;
  }

  /** Označi zadnjo izbrano kartico (po vsakem osveževanju menija). */
  function markLast() {
    if (!UI.drawer) return;
    const t = mem.last[keyOf(UI.drawer)];
    const body = $('drawerBody');
    if (!body || !t) return;
    const btn = body.querySelector('.card [data-type="' + t + '"]');
    const card = btn && btn.closest('.card');
    if (card && !card.classList.contains('lastpick')) { card.classList.add('lastpick'); card.setAttribute('data-lp', CT.I18n.t('zadnje izbrano')); }
    return card;
  }

  function restoreScroll(panel) {
    const body = $('drawerBody');
    if (!body) return;
    const k = keyOf(panel);
    if (mem.scroll[k] != null) body.scrollTop = mem.scroll[k];
    else {
      const card = markLast();
      if (card) card.scrollIntoView({ block: 'center' });
    }
  }

  const baseOpen = UI.openDrawer;
  UI.openDrawer = function (name) {
    if (UI.drawer && UI.drawer !== name) saveScroll();
    baseOpen.call(UI, name);
    if (UI.drawer === name) { markLast(); restoreScroll(name); }
  };
  const baseClose = UI.closeDrawer;
  UI.closeDrawer = function () { saveScroll(); baseClose.call(UI); };
  const baseRefresh = UI.refreshDrawer;
  UI.refreshDrawer = function (force) { baseRefresh.call(UI, force); markLast(); };

  // zamenjava zavihka: vsak zavihek ima svoj položaj seznama
  ['tab', 'facTab', 'resortTab'].forEach((name) => {
    const base = A[name];
    if (typeof base !== 'function') return;
    A[name] = function (d) {
      saveScroll();
      base.call(A, d);
      restoreScroll(UI.drawer);
    };
  });

  // izbira naprave: zapomni si napravo in položaj seznama
  const baseBuild = A.build;
  A.build = function (d) {
    const panel = UI.drawer || UI.placeReturn || 'build';
    if (CFG.ITEMS[d.type]) {
      mem.last[keyOf(panel)] = d.type;
      mem.lastAny = { type: d.type, panel, tab: tabOf(panel) };
      persist();
    }
    saveScroll();
    baseBuild.call(A, d);
  };

  /** Vrstica »Še enkrat« na vrhu menija naprav. */
  function againRow(s, ui) {
    const la = mem.lastAny;
    if (!la || !CFG.ITEMS[la.type]) return '';
    const def = CFG.ITEMS[la.type];
    if (def.level > CT.State.unlockLevel(s)) return '';
    return '<div class="again"><img alt="" src="' + CT.Render.icon(la.type) + '"><div><small>Zadnje izbrano</small><b>' + U.esc(def.name) + '</b></div>' +
      '<span class="again-price">' + U.money(def.cost) + '</span><button class="cta" data-action="build" data-type="' + la.type + '"' + (s.cash < def.cost ? ' disabled' : '') + '>⟲ Še enkrat</button></div>';
  }
  ['build', 'facilities'].forEach((p) => {
    const panel = UI.panels[p];
    if (!panel) return;
    const base = panel.html;
    panel.html = function (s, ui) { return againRow(s, ui) + base.call(panel, s, ui); };
  });

  // okno postavljene naprave: »Še ena taka«
  const baseInsp = UI.refreshInspector;
  UI.refreshInspector = function (force) {
    baseInsp.call(UI, force);
    const g = UI.game;
    const it = g && g.selected != null ? CT.State.item(g.state, g.selected) : null;
    const box = document.querySelector('#inspector .insp-actions');
    if (!it || !box || box.querySelector('[data-again]')) return;
    const def = CFG.ITEMS[it.type];
    if (!def || def.level > CT.State.unlockLevel(g.state)) return;
    box.insertAdjacentHTML('afterbegin', '<button class="btn primary" data-again="1" data-action="build" data-type="' + it.type + '"' + (g.state.cash < def.cost ? ' disabled' : '') + ' title="Postavi še eno enako napravo">➕ Še ena taka · ' + U.money(def.cost) + '</button>');
  };
})(window.CT);
