/* =========================================================================
 * CASINO TYCOON — postavitev za telefone (v3.2)
 * Kompakten HUD, spodnja vrstica z zavihki, meniji kot spodnji listi,
 * gumbi za potrditev postavitve, pinch-zoom in stisnjen dnevnik.
 * Namizna postavitev ostane nespremenjena.
 * ========================================================================= */
(function (CT) {
  'use strict';
  const CFG = CT.CFG;
  const U = CT.U;
  const UI = CT.UI;
  const A = UI.actions;
  const $ = (id) => document.getElementById(id);

  const Sites = () => CT.Sites;
  UI.mobile = false;
  UI.sheetMin = false;

  /** Telefon = ozek zaslon ali nizek zaslon (ležeče). */
  UI.layout = function () {
    const w = window.innerWidth, h = window.innerHeight;
    const mob = w <= 820 || h <= 520;
    const land = mob && w > h;
    const changed = mob !== UI.mobile || land !== UI.mobileLand;
    UI.mobile = mob;
    UI.mobileLand = land;
    document.body.classList.toggle('m', mob);
    document.body.classList.toggle('m-land', land);
    document.body.classList.toggle('m-port', mob && !land);
    CT.Render.inset = !mob ? null : land ? { l: 74, t: 58, r: 112, b: 10 } : { l: 8, t: 76, r: 60, b: 84 };
    if (changed && UI.game) {
      if (UI.game.navHome) setTimeout(() => UI.game.navHome(), 60);
      UI.lastHtml = {};
      UI.renderHud(true);
      UI.renderMbar();
      UI.refreshDrawer(true);
      UI.refreshInspector(true);
    }
  };

  /* ------------------------- kompakten HUD ------------------------- */

  const desktopHud = UI.renderHud;
  UI.renderHud = function (force) {
    if (!UI.mobile) return desktopHud(force);
    const s = UI.game.state, d = s.d;
    const lastHour = s.finance.hourly.length ? s.finance.hourly[s.finance.hourly.length - 1].net : 0;
    let playing = 0;
    s.items.forEach((it) => { if (CFG.ITEMS[it.type].game) it.seats.forEach((id) => { if (id != null) playing++; }); });
    const day = Math.floor(s.clock / 1440) + 1;
    const sp = s.settings.speed;
    const live = CT.Arena && CT.Arena.live(s) ? s.stats.match : null;
    const cls = (v) => (v > 0 ? 'pos' : v < 0 ? 'neg' : '');
    const html =
      '<button class="mh-logo" data-action="landing" aria-label="Domača stran">CT</button>' +
      '<div class="mh-cash" data-action="wallet">' +
      '<b class="' + (s.cash < 0 ? 'neg' : '') + '">' + U.money(s.cash) + '</b>' +
      '<small class="' + cls(lastHour) + '">' + U.money(lastHour, { sign: true }) + '/h</small>' +
      '</div>' +
      '<div class="mh-mid" data-action="calendar">' +
      '<b>' + U.clock(s.clock) + '</b>' +
      '<small><span class="mh-lvl" data-action="sites">' + UI.siteChip(s).icon + '</span> <span class="mh-lvl" data-action="levels">⭐ ' + d.level + '</span> D' + day + ' · 👥 ' + s.guests.length + (CT.Sites.count(s) > 1 ? '' : ' · 🎰 ' + playing + '/' + d.seats) + (s.unpaid ? ' · <span class="neg">stavka</span>' : '') + '</small>' +
      '<div class="lvlbar"><i style="width:' + Math.round(d.levelProgress * 100) + '%"></i></div>' +
      '</div>' +
      (live ? '<div class="mh-live" data-action="floor" data-f="3">⚽ ' + CT.Arena.TEAMS[live.h][1] + ' ' + live.hs + ':' + live.as + ' ' + CT.Arena.TEAMS[live.a][1] + '</div>' : '') +
      '<div class="mh-ctrl">' +
      '<button class="mh-btn' + (sp === 0 ? ' on' : '') + '" data-action="pauseToggle" aria-label="Pavza">' + (sp === 0 ? '▶' : '❚❚') + '</button>' +
      '<button class="mh-btn spd" data-action="speedCycle" aria-label="Hitrost">' + (sp === 0 ? (UI.lastSpeed || 1) : sp) + 'x</button>' +
      '<button class="mh-btn" data-action="soundCycle" aria-label="Zvok">' + CFG.SOUND_LEVELS[s.settings.soundLevel].icon + '</button>' +
      '<span data-rx-slot></span>' +
      '</div>';
    UI.setHtml($('hud'), html, force);
  };

  A.pauseToggle = () => {
    const s = UI.game.state;
    if (s.settings.speed === 0) UI.game.setSpeed(UI.lastSpeed || 1);
    else { UI.lastSpeed = s.settings.speed; UI.game.setSpeed(0); }
    UI.renderHud(true);
  };
  A.speedCycle = () => {
    const s = UI.game.state;
    const cur = s.settings.speed || UI.lastSpeed || 1;
    const next = cur >= 3 ? 1 : cur + 1;
    UI.lastSpeed = next;
    UI.game.setSpeed(next);
    UI.renderHud(true);
  };
  A.soundCycle = () => {
    const s = UI.game.state;
    UI.game.setSoundLevel((s.settings.soundLevel + 1) % CFG.SOUND_LEVELS.length);
    UI.toast('Zvok: ' + CFG.SOUND_LEVELS[s.settings.soundLevel].name, 'info');
    UI.renderHud(true);
  };

  /* ------------------------- spodnja vrstica ------------------------- */

  const TABS = [
    ['build', '🎰', 'Gradi'],
    ['space', '🗺️', 'Prostor'],
    ['staff', '🤵', 'Osebje'],
    ['facilities', '🏨', 'Resort'],
    ['more', '☰', 'Več'],
  ];
  UI.renderMbar = function () {
    const el = $('mbar');
    if (!el) return;
    UI.setHtml(el, TABS.map((t) =>
      '<button class="mb-btn' + (UI.drawer === t[0] ? ' on' : '') + '" data-action="drawer" data-panel="' + t[0] + '"><span>' + t[1] + '</span><small>' + t[2] + '</small></button>').join(''));
  };

  // »Več«: vse ostalo na enem mestu
  UI.panels.more = {
    title: 'Več',
    html: (s) => {
      const btn = (act, ic, name, sub, extra) =>
        '<button class="more-btn" data-action="' + act + '"' + (extra || '') + '><span>' + ic + '</span><b>' + name + '</b><small>' + sub + '</small></button>';
      return '<div class="more-grid">' +
        btn('helper', '💡', 'Pomočnik', 'namigi, kaj naj narediš naprej') +
        btn('sites', '🌍', 'Lokacije', Sites().count(s) > 1 ? Sites().count(s) + ' lokacije · potuj' : s.d.level >= 5 ? 'kupi novo lokacijo' : 'odpre se na ravni 5') +
        (CT.Venue && CT.Venue.stageTier(s) ? btn('program', '🎤', 'Program', CT.Venue.next(s) && CT.Venue.next(s).act ? CT.Venue.next(s).act.name : 'izberi nocojšnji nastop') : '') +
        btn('levels', '⭐', 'Pot do vrha', 'raven ' + s.d.level + ' · kaj sledi') +
        btn('calendar', '📅', 'Koledar', 'dobiček po dnevih') +
        btn('stats', '📊', 'Statistika', 'tveganje in naprave') +
        btn('goals', '🏆', 'Cilji', 'dosežki, izzivi in nagrade') +
        btn('finance', '👛', 'Finance', 'mesečno poročilo, jackpoti, rezerva') +
        btn('drawer', '📜', 'Dnevnik', 'vsi dogodki', ' data-panel="log"') +
        btn('mixer', '🔊', 'Zvok', 'glasba in mešalnik') +
        btn('saveDialog', '💾', 'Shrani', 'koda / e-pošta') +
        btn('menu', '⚙️', 'Nastavitve', 'grafika, nova igra') +
        '</div>' +
        '<p class="note">Namig: z dvema prstoma povečaš ali pomanjšaš pogled, z enim ga premikaš. Tapni napravo za podrobnosti.</p>';
    },
  };
  UI.panels.log = {
    title: 'Dnevnik dogodkov',
    html: (s) => '<ul class="mlog">' + s.log.slice(-80).reverse().map((e) =>
      '<li class="' + e.kind + '"><time>' + U.clock(e.t) + '</time>' + U.esc(e.text) + '</li>').join('') + '</ul>',
  };

  const openDrawer = UI.openDrawer;
  UI.openDrawer = function (name) {
    if (UI.mobile && UI.game.selected != null && UI.drawer !== name) UI.game.select(null);
    if (UI.mobile && UI.drawer === name && UI.sheetMin) { UI.setSheetMin(false); return; }
    openDrawer(name);
    UI.setSheetMin(false);
    UI.renderMbar();
  };
  const closeDrawer = UI.closeDrawer;
  UI.closeDrawer = function () {
    closeDrawer();
    UI.setSheetMin(false);
    UI.renderMbar();
  };

  /** Pomanjšan list: vidi se le glava, zemljevid je prost. */
  UI.setSheetMin = function (v) {
    UI.sheetMin = !!v;
    document.body.classList.toggle('sheet-min', UI.sheetMin);
  };
  A.sheetToggle = () => UI.setSheetMin(!UI.sheetMin);

  // Inšpektor: na telefonu zapre predal (en list naenkrat) in doda ročko
  const refreshInspector = UI.refreshInspector;
  UI.refreshInspector = function (force) {
    if (UI.mobile && UI.game && UI.game.selected != null && UI.drawer && !UI.game.ghost) {
      closeDrawer();
      UI.renderMbar();
    }
    refreshInspector(force);
    const el = $('inspector');
    document.body.classList.toggle('insp-open', !!(el && !el.classList.contains('hidden')));
  };
  const inspHtml = UI.inspectorHtml;
  UI.inspectorHtml = function (s, it, ui) {
    const h = inspHtml(s, it, ui);
    return UI.mobile ? '<div class="sheet-grip" data-action="sheetToggle"></div>' + h : h;
  };

  /* ------------------------- postavljanje z dotikom ------------------------- */

  /** Smeri sprednje strani, kot jih vidiš na zaslonu (upošteva vrtenje pogleda). */
  const ARW = { '1,1': '↘', '1,-1': '↗', '-1,1': '↙', '-1,-1': '↖' };
  const ORDER = ['↖', '↗', '↘', '↙'];
  const DV = [[0, 1], [1, 0], [0, -1], [-1, 0]];
  UI.rotArrows = function () {
    const S = CT.Sprites;
    const out = {};
    for (let r = 0; r < 4; r++) {
      const a = S.P(50, 50), b = S.P(50 + DV[r][0], 50 + DV[r][1]);
      out[r] = ARW[Math.sign(b[0] - a[0]) + ',' + Math.sign(b[1] - a[1])] || '•';
    }
    return out;
  };
  function dirPad(g) {
    const arr = UI.rotArrows();
    const byGlyph = {};
    Object.keys(arr).forEach((r) => { byGlyph[arr[r]] = +r; });
    return '<div class="pb-dirs" role="group" aria-label="Smer naprave">' +
      ORDER.map((gl) => {
        const r = byGlyph[gl];
        if (r == null) return '';
        return '<button class="pb-dir' + (g.ghost.rot === r ? ' on' : '') + '" data-action="placeDir" data-r="' + r + '" title="Sprednja stran ' + gl + '">' + gl + '</button>';
      }).join('') +
      '<button class="pb-dir spin" data-action="placeRotate" title="Obrni za 90° (R)">⟳</button></div>';
  }

  /** Vrstica postavitve: smer naprave (4 strani) pred postavitvijo; na telefonu tudi potrditev. */
  UI.renderPlacebar = function () {
    const el = $('placebar');
    if (!el) return;
    const g = UI.game;
    const on = !!(g.ghost || g.paint);
    document.body.classList.toggle('m-placing', on && UI.mobile);
    document.body.classList.toggle('placing-on', on);
    if (!on) { el.classList.add('hidden'); return; }
    el.classList.remove('hidden');
    let html;
    if (g.paint) {
      const d = CT.Tiles.def(g.paint);
      html = '<div class="pb-row"><div class="pb-info"><b>' + U.esc(d.name) + '</b><small>' + (UI.mobile ? 'Povleci s prstom po tleh' : 'Klikni ali povleci po tleh') + '</small></div>' +
        '<button class="pb-btn ok" data-action="placeCancel">✓ Končaj</button></div>';
    } else {
      const def = CFG.ITEMS[g.ghost.type];
      const placed = UI.mobile ? g.ghostTapped : true;
      const status = !placed ? '<small>Tapni polje na tleh</small>'
        : g.ghost.ok ? '<small class="pos">Lahko postaviš' + (UI.mobile ? '' : ' · klikni na tla') + '</small>'
        : '<small class="bad">' + U.esc(g.ghost.reason || 'Premakni nad zakupljena tla') + '</small>';
      const ic = '<img class="pb-ic" alt="" src="' + CT.Render.icon(g.ghost.type) + '">';
      const info = '<div class="pb-info"><b>' + U.esc(def.name) + (g.moving ? '' : ' · <span class="gold">' + U.money(def.cost) + '</span>') + '</b>' + status + '</div>';
      const dirs = '<div class="pb-dirwrap"><small>Sprednja stran</small>' + dirPad(g) + '</div>';
      const cancel = '<button class="pb-btn no" data-action="placeCancel" aria-label="Prekliči" title="Prekliči (Esc)">✕</button>';
      const ok = UI.mobile ? '<button class="pb-btn ok"' + (placed && g.ghost.ok ? '' : ' disabled') + ' data-action="placeConfirm">✓ ' + (g.moving ? 'Premakni' : 'Postavi') + '</button>' : '';
      html = UI.mobile
        ? '<div class="pb-row">' + ic + info + cancel + ok + '</div><div class="pb-row">' + dirs + '</div>'
        : '<div class="pb-row">' + ic + info + dirs + cancel + '</div>';
    }
    UI.setHtml(el, html);
  };
  A.placeDir = (d) => { UI.game.setRot(+d.r); };
  A.placeRotate = () => { UI.game.rotate(); };
  A.placeCancel = () => { UI.game.cancel(); UI.setSheetMin(false); UI.renderPlacebar(); };
  A.placeConfirm = () => {
    const g = UI.game;
    if (!g.ghost || !g.ghostTile) return;
    const wasMoving = !!g.moving;
    g.click(g.ghostTile, true);
    if (!g.ghost) { UI.setSheetMin(false); }
    else if (!wasMoving) g.ghostTapped = true;
    UI.renderPlacebar();
    if (wasMoving && !g.ghost) UI.setSheetMin(false);
  };

  /* ------------------------- dnevnik na telefonu: kratek trak ------------------------- */

  CT.Events.on('log', (e) => {
    if (!UI.mobile) return;
    if (UI.drawer === 'log') UI.refreshDrawer();
    const el = $('mticker');
    if (!el || !e || !e.text) return;
    if (!/win|warn|loss/.test(e.kind || '') && !/GOOOL|Nova raven|TITAN|okvar|pokvar/i.test(e.text)) return;
    if (CT.Render.floatsBig() && !/GOOOL|Nova raven|TITAN|JACKPOT|okvar|pokvar/i.test(e.text)) return;
    el.className = 'show ' + (e.kind || '');
    el.textContent = e.text;
    clearTimeout(UI._tickT);
    UI._tickT = setTimeout(() => { el.className = ''; }, 3600);
  });

  // redno osveževanje vrstice s potrditvijo (gotovina, razlog)
  const tick = UI.tick;
  UI.tick = function (dt) {
    tick(dt);
    UI._pbAcc = (UI._pbAcc || 0) + dt;
    if (UI._pbAcc > 0.4) {
      UI._pbAcc = 0;
      if (UI.game.ghost || UI.game.paint) {
        if (UI.mobile && UI.game.ghost && UI.game.ghostTile) UI.game.updateGhost(UI.game.ghostTile);
        UI.renderPlacebar();
      }
    }
  };

  window.addEventListener('resize', () => UI.layout());
  window.addEventListener('orientationchange', () => setTimeout(() => UI.layout(), 120));
})(window.CT);

