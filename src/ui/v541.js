/* =========================================================================
 * CASINO TYCOON v5.4.1 — pregleden meni naprav
 * - avtomati razdeljeni po zvezdicah (★★ klasični … ★★★★★ najnovejši)
 * - iskalnik čez vse zavihke (tipka / ali Ctrl+F v meniju)
 * - vsaka kartica je cela klikljiva, jasno obrobljena, s pasom razreda
 * ========================================================================= */
(function (CT) {
  'use strict';
  const CFG = CT.CFG;
  const U = CT.U;
  const UI = CT.UI;
  const A = UI.actions;
  const esc = U.esc;
  const $ = (id) => document.getElementById(id);

  /* ---------- razredi avtomatov ---------- */
  const TIERS = [
    { st: 2, cat: 'slot1', name: 'Klasični', sub: 'stari preizkušeni kabineti · nizke stave · poceni začetek' },
    { st: 3, cat: 'slot2', name: 'Boljši', sub: 'video avtomati srednjega razreda · več prometa' },
    { st: 4, cat: 'slot3', name: 'Novejši', sub: 'premium zasloni · višje stave · privabijo High Rollerje' },
    { st: 5, cat: 'ultra', name: 'Najnovejši', sub: 'progresivni jackpoti, ukrivljene banke in mega zasloni' },
  ];
  const BY_CAT = {};
  TIERS.forEach((t) => { BY_CAT[t.cat] = t; });
  UI.SLOT_TIERS = TIERS;
  UI.starsOf = (def) => (def && def.group === 'slots' && BY_CAT[def.cat] ? BY_CAT[def.cat].st : 0);

  try { UI.slotTier = +localStorage.getItem('ct_slottier') || 0; } catch (e) { UI.slotTier = 0; }
  UI.buildQuery = '';

  const groupName = (g) => { const x = CFG.GROUPS.find((y) => y.id === g); return x ? x.name : g; };
  const keysOf = (g) => Object.keys(CFG.ITEMS).filter((k) => CFG.ITEMS[k].group === g);
  const byCost = (a, b) => CFG.ITEMS[a].level - CFG.ITEMS[b].level || CFG.ITEMS[a].cost - CFG.ITEMS[b].cost;
  const norm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

  /* ---------- orodna vrstica: iskalnik + razredi ---------- */
  UI.buildTools = function (s, ui) {
    const q = UI.buildQuery || '';
    let h = '<div class="bsearch"><span class="bs-ico">🔎</span><input id="buildSearch" type="search" autocomplete="off" spellcheck="false" placeholder="' +
      esc(CT.I18n.t('Išči napravo, znamko ali razred …')) + '" value="' + esc(q) + '">' +
      (q ? '<button class="bs-x" data-action="bsClear" title="Počisti">✕</button>' : '<kbd class="bs-k">/</kbd>') + '</div>';
    if (ui.buildTab === 'slots' && !q) {
      const all = keysOf('slots').length;
      h += '<div class="tierbar">' +
        '<button data-action="slotTier" data-v="0" class="' + (!UI.slotTier ? 'on' : '') + '"><b>Vsi</b><i>' + all + '</i></button>' +
        TIERS.map((t) => '<button data-action="slotTier" data-v="' + t.st + '" class="t' + t.st + (UI.slotTier === t.st ? ' on' : '') + '"><span class="stars s' + t.st + '">' + '★'.repeat(t.st) + '</span><b>' + t.name + '</b><i>' + keysOf('slots').filter((k) => CFG.ITEMS[k].cat === t.cat).length + '</i></button>').join('') +
        '</div>';
    }
    return h;
  };

  /* ---------- seznam kartic ---------- */
  function listHtml(s, ui, active) {
    const q = norm(UI.buildQuery).trim();
    if (q) {
      const words = q.split(/\s+/);
      let n = 0;
      let h = '';
      CFG.GROUPS.forEach((g) => {
        if (g.id === 'tiles') return;
        const ks = keysOf(g.id).filter((k) => {
          const d = CFG.ITEMS[k];
          const hay = norm(d.name + ' ' + (d.brand || '') + ' ' + (d.tierName || '') + ' ' + groupName(g.id) + ' ' + CT.I18n.t(d.name) + ' ' + CT.I18n.t(d.tierName || '') + ' ' + CT.I18n.t(groupName(g.id)) + (UI.starsOf(d) ? ' ' + UI.starsOf(d) + '*' : ''));
          return words.every((w) => hay.indexOf(w) >= 0);
        }).sort(byCost);
        if (!ks.length) return;
        n += ks.length;
        h += '<div class="section-title sec-grp">' + esc(groupName(g.id)) + ' <i class="sec-n">' + ks.length + '</i></div>' + ks.map((k) => UI.itemCard(s, k, active)).join('');
      });
      return '<p class="bs-res">' + (n ? '<b>' + n + '</b> ' + esc(CT.I18n.t('zadetkov za')) : esc(CT.I18n.t('Ni zadetkov za'))) + ' »' + esc(UI.buildQuery) + '«</p>' + h;
    }
    if (ui.buildTab === 'slots') {
      const show = UI.slotTier ? TIERS.filter((t) => t.st === UI.slotTier) : TIERS;
      return show.map((t) => {
        const ks = keysOf('slots').filter((k) => CFG.ITEMS[k].cat === t.cat).sort(byCost);
        const lo = CFG.ITEMS[ks[0]].cost, hi = CFG.ITEMS[ks[ks.length - 1]].cost;
        return '<div class="tier-sec t' + t.st + '"><div class="tier-h"><span class="stars s' + t.st + '">' + '★'.repeat(t.st) + '</span><b>' + t.name + '</b>' +
          '<small>' + esc(CT.I18n.t(t.sub)) + '</small><em>' + U.money(lo) + ' – ' + U.money(hi) + '</em></div>' +
          ks.map((k) => UI.itemCard(s, k, active)).join('') + '</div>';
      }).join('');
    }
    return keysOf(ui.buildTab).sort(byCost).map((k) => UI.itemCard(s, k, active)).join('');
  }
  UI.buildBody = (s, ui, active) => '<div id="buildList">' + listHtml(s, ui, active) + '</div>';

  function activeType() { const g = UI.game; return g && g.ghost && !g.moving ? g.ghost.type : null; }
  function relist() {
    const box = $('buildList');
    if (!box || UI.drawer !== 'build') return UI.refreshDrawer(true);
    box.innerHTML = listHtml(UI.game.state, UI, activeType());
    const x = document.querySelector('#drawerBody .bsearch');
    if (x) {
      const has = !!UI.buildQuery;
      const btn = x.querySelector('.bs-x, .bs-k');
      if (btn) btn.outerHTML = has ? '<button class="bs-x" data-action="bsClear" title="Počisti">✕</button>' : '<kbd class="bs-k">/</kbd>';
      const tb = document.querySelector('#drawerBody .tierbar');
      if (tb) tb.style.display = has ? 'none' : '';
    }
    UI.lastHtml.drawerBody = null;
    $('drawerBody').scrollTop = 0;
  }

  A.slotTier = (d) => {
    UI.slotTier = +d.v || 0;
    try { localStorage.setItem('ct_slottier', String(UI.slotTier)); } catch (e) { /* */ }
    UI.refreshDrawer(true);
    const b = $('drawerBody');
    const head = b && b.querySelector('.tierbar');
    if (b && head) b.scrollTop = 0;
  };
  A.bsClear = () => {
    UI.buildQuery = '';
    const i = $('buildSearch');
    if (i) i.value = '';
    UI.refreshDrawer(true);
  };

  // tipkanje v iskalnik osveži le seznam (polje obdrži fokus)
  document.addEventListener('input', (e) => {
    if (!e.target || e.target.id !== 'buildSearch') return;
    UI.buildQuery = e.target.value;
    relist();
  });
  document.addEventListener('keydown', (e) => {
    const t = e.target;
    if (t && t.id === 'buildSearch') {
      if (e.key === 'Escape') { e.stopPropagation(); if (t.value) { A.bsClear(); } else t.blur(); }
      if (e.key === 'Enter') {
        const b = document.querySelector('#buildList .card:not(.locked) .cta[data-action="build"]');
        if (b) { t.blur(); A.build({ type: b.getAttribute('data-type') }); }
      }
      e.stopPropagation();
      return;
    }
    const typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
    if (typing || UI.drawer !== 'build') return;
    if (e.key === '/' || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f')) {
      const i = $('buildSearch');
      if (i) { e.preventDefault(); i.focus(); i.select(); }
    }
  }, true);

  // med tipkanjem periodično osveževanje ne sme zamenjati polja
  const baseSet = UI.setHtml;
  UI.setHtml = function (el, html, force) {
    const ae = document.activeElement;
    if (!force && el && ae && ae.tagName === 'INPUT' && el.contains(ae)) return;
    return baseSet.call(UI, el, html, force);
  };
  // ob vnovičnem izrisu ohrani fokus in kazalec iskalnika
  const baseRefresh = UI.refreshDrawer;
  UI.refreshDrawer = function (force) {
    const ae = document.activeElement;
    const had = ae && ae.id === 'buildSearch' ? [ae.selectionStart, ae.selectionEnd] : null;
    baseRefresh.call(UI, force);
    if (force && UI.drawer === 'build') {
      const tb = document.querySelector('#drawerBody .build-head .tabs');
      const on = tb && tb.querySelector('button.on');
      if (on && tb.scrollWidth > tb.clientWidth) tb.scrollLeft = Math.max(0, on.offsetLeft - (tb.clientWidth - on.offsetWidth) / 2);
    }
    if (had) { const i = $('buildSearch'); if (i && document.activeElement !== i) { i.focus(); try { i.setSelectionRange(had[0], had[1]); } catch (e) { /* */ } } }
  };

  // cela kartica je gumb (klik, ne drsenje): izbere napravo, kot bi pritisnil »Kupi«
  document.addEventListener('click', (e) => {
    const card = e.target.closest && e.target.closest('#drawerBody .card[data-card]');
    if (!card || e.target.closest('[data-action], a, input, select')) return;
    if (card.classList.contains('locked')) return;
    const btn = card.querySelector('.cta[data-action="build"]');
    if (!btn) return;
    CT.Audio && CT.Audio.play && CT.Audio.play('click');
    A.build({ type: btn.getAttribute('data-type') });
  });
})(window.CT);
