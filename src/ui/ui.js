/* =========================================================================
 * CASINO TYCOON — ogrodje vmesnika: HUD, predal, inšpektor, dnevnik,
 * obvestila, opisi, pasice, modalna okna in delegirani klici akcij.
 * ========================================================================= */
(function (CT) {
  'use strict';
  const CFG = CT.CFG;
  const U = CT.U;
  const Ev = CT.Events;

  const $ = (id) => document.getElementById(id);

  const UI = {
    game: null,
    drawer: null,
    buildTab: 'slots',
    confirmSell: null,
    confirmFire: null,
    logCollapsed: false,
    panels: {},
    acc: 0,
    accSlow: 0,
    lastHtml: {},
    actions: {},
    changes: {},
  };

  /** Zamenja vsebino le, če se je spremenila in uporabnik ne izbira v spustnem seznamu. */
  UI.setHtml = function (el, html, force) {
    if (!el) return;
    if (!force && UI.lastHtml[el.id] === html) return;
    const ae = document.activeElement;
    if (!force && ae && ae.tagName === 'SELECT' && el.contains(ae)) return;
    el.innerHTML = html;
    UI.lastHtml[el.id] = html;
  };

  UI.init = function (game) {
    UI.game = game;
    UI.renderHud(true);
    if (UI.renderHelperFab) { UI.renderHelperFab(); setInterval(UI.renderHelperFab, 4000); }
    UI.renderLog();

    // Gumbi reagirajo že ob pritisku (vsebina panelov se redno osvežuje)
    const fire = (el, data) => {
      const fn = UI.actions[data.action];
      if (fn) {
        CT.Audio.play('click');
        fn(data, el);
      }
    };
    let touchTap = null;
    let ghostGuard = null;
    document.addEventListener('pointerdown', (e) => {
      const el = e.target.closest('[data-action]');
      if (!el || el.disabled) return;
      if (e.button !== 0) return;
      CT.Audio.init();
      if (e.pointerType === 'touch' || e.pointerType === 'pen') {
        // dotik: dejanje se sproži šele ob dvigu prsta brez premika, da je mogoče seznam brez klika povleči
        touchTap = { el, data: Object.assign({}, el.dataset), x: e.clientX, y: e.clientY, id: e.pointerId };
        return;
      }
      e.preventDefault();
      fire(el, el.dataset);
    });
    document.addEventListener('pointermove', (e) => {
      if (touchTap && e.pointerId === touchTap.id && Math.hypot(e.clientX - touchTap.x, e.clientY - touchTap.y) > 9) touchTap = null;
    });
    document.addEventListener('pointerup', (e) => {
      if (!touchTap || e.pointerId !== touchTap.id) return;
      const t = touchTap;
      touchTap = null;
      ghostGuard = { el: t.el, x: e.clientX, y: e.clientY, at: performance.now() };
      fire(t.el, t.data);
    });
    // v5.4.2: brskalnik po dvigu prsta pošlje še »klik« na isto mesto. Če je dejanje medtem
    // spremenilo zaslon (npr. ✕ pri postavljanju znova odpre meni naprav), bi ta klik zadel
    // kartico pod prstom in takoj začel novo postavljanje. Tak zapoznel klik zavržemo.
    document.addEventListener('click', (e) => {
      const g = ghostGuard;
      if (!g) return;
      ghostGuard = null;
      if (performance.now() - g.at > 700 || Math.hypot(e.clientX - g.x, e.clientY - g.y) > 30) return;
      if (g.el.isConnected && g.el.contains(e.target)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
    }, true);
    document.addEventListener('pointercancel', () => { touchTap = null; });
    // brskalnik ob pomiku prsta sproži pointercancel/scroll: dejanje se ne izvede
    document.addEventListener('scroll', () => { touchTap = null; }, true);
    document.addEventListener('change', (e) => {
      const el = e.target.closest('[data-change]');
      if (!el) return;
      const fn = UI.changes[el.dataset.change];
      if (fn) fn(el.value, el.dataset, el);
    });

    Ev.on('log', () => UI.renderLog());
    Ev.on('toast', (t) => UI.toast(t.text, t.kind));
    Ev.on('goal', (e) => {
      const m = e.match, T = CT.Arena.TEAMS;
      const txt = T[m.h][1] + ' ' + m.hs + ':' + m.as + ' ' + T[m.a][1];
      if (CT.Game.viewFloor === 3) UI.banner('GOOOL! ⚽', e.team[0] + ' · ' + txt);
      else UI.toast('⚽ Gol v areni! ' + txt, 'win');
    });
    Ev.on('matchStart', (e) => UI.toast('📺 Prenos tekme se je začel: ' + CT.Arena.TEAMS[e.match.h][0] + ' – ' + CT.Arena.TEAMS[e.match.a][0], 'info'));
    Ev.on('jackpot', (e) => (!CT.Render.floatsBig() || e.network || e.amount >= CT.Render.bigThreshold(game.state)) && UI.banner(e.network ? 'TITAN MILLIONS!' : 'JACKPOT!', U.money(e.amount) + ' · ' + CFG.ITEMS[e.item.type].name + (e.network ? ' · izplača mreža' : '')));
    Ev.on('bigwin', (e) => { if (e.amount >= CFG.BANNER_MIN && (!CT.Render.floatsBig() || e.amount >= CT.Render.bigThreshold(game.state))) UI.banner('BIG WIN', U.money(-e.amount, { sign: true }) + ' · ' + CFG.ITEMS[e.item.type].name); });
    Ev.on('levelup', (e) => {
      UI.banner('NOVA RAVEN', e.name);
      const unlocked = Object.keys(CFG.ITEMS).filter((k) => CFG.ITEMS[k].level === e.level).map((k) => CFG.ITEMS[k].name);
      const zones = CFG.ZONES.filter((z) => z.level === e.level).map((z) => z.name);
      const list = unlocked.concat(zones);
      CT.Econ.log(game.state, '⭐ Nova raven ' + e.level + ': ' + e.name + '!' + (list.length ? ' Odklenjeno: ' + list.join(', ') + '.' : ''), 'win');
      if (e.level >= CFG.SITE_MIN_LEVEL) {
        CT.Econ.log(game.state, '🌍 Odprl se je svet! Kupiš lahko novo, 10× večjo lokacijo (Las Vegas, Macau, Dubaj) — klikni »Lokacija« v zgornji vrstici.', 'win');
        UI.toast('🌍 Na voljo: nove lokacije po svetu', 'win');
      }
      if (e.level >= 2) {
        CT.Econ.log(game.state, '⚙️ ' + (e.level === 2 ? 'Odklenjeno: izklop napisov dobitkov (Nastavitve). ' : '') + 'Pri izklopljenih napisih so zdaj prikazani le dobitki od ' + U.money(CT.Render.bigThreshold(game.state)) + ' naprej.', 'info');
      }
    });
    Ev.on('gameover', () => UI.gameOver());
  };

  /* ------------------------- HUD ------------------------- */

  UI.renderHud = function () {
    const g = UI.game;
    const s = g.state;
    const d = s.d;
    const lastHour = s.finance.hourly.length ? s.finance.hourly[s.finance.hourly.length - 1].net : 0;
    let today = 0;
    Object.keys(s.finance.today).forEach((k) => { if (CFG.CAPEX_CATS.indexOf(k) < 0) today += s.finance.today[k]; });
    let playing = 0;
    s.items.forEach((it) => {
      if (!CFG.ITEMS[it.type].game) return;
      it.seats.forEach((id) => { if (id != null) playing++; });
    });
    const day = Math.floor(s.clock / 1440) + 1;
    const sp = s.settings.speed;
    const cls = (v) => (v > 0 ? 'pos' : v < 0 ? 'neg' : '');
    const html =
      '<div class="hud-stats">' +
      '<div class="brand" data-action="landing" title="Domača stran"><b>CASINO TYCOON</b><small>Neon Luxury Resort</small></div>' +
      (() => {
        const L = UI.siteChip(s);
        return '<div class="stat site" data-action="sites" title="Lokacije: potuj, kupi novo, pasivni dohodek"><label>Lokacija' + (L.multi ? ' · ' + CT.Sites.count(s) : '') + '</label><div class="v" style="font-size:13px">' + L.icon + ' ' + U.esc(L.short) + '</div>' +
          '<div class="s">' + (L.multi ? 'pasivno ' + U.compact(L.passive) + '/h ▸' : CT.Sites.unlocked(s) ? '<span class="pos">nova lokacija ▸</span>' : 'svet ▸') + '</div></div>';
      })() +
      '<div class="stat cash" data-action="wallet" title="Odpri denarnico"><label>Gotovina</label><div class="v ' + (s.cash < 0 ? 'neg' : '') + '">' + U.money(s.cash) + '</div>' +
      (s.debt > 0 ? '<div class="s neg">Dolg ' + U.money(s.debt) + '</div>' : '<div class="s">Limit ' + U.compact(d.creditLimit) + '</div>') + '</div>' +
      '<div class="stat" data-action="calendar" style="cursor:pointer" title="Odpri koledar (K)"><label>' + U.esc(U.dateShort(day)) + ' · dan ' + day + '</label><div class="v">' + U.clock(s.clock) + '</div><div class="s">' + (s.unpaid ? '<span class="neg">osebje stavka</span>' : 'odprto 24/7') + '</div></div>' +
      '<div class="stat"><label>Neto / uro</label><div class="v ' + cls(lastHour) + '">' + U.money(lastHour, { sign: true }) + '</div><div class="s">zadnja ura</div></div>' +
      '<div class="stat opt3"><label>Danes</label><div class="v ' + cls(today) + '">' + U.money(today, { sign: true }) + '</div><div class="s">obratovanje</div></div>' +
      '<div class="stat opt1"><label>Gostje</label><div class="v">' + s.guests.length + '</div><div class="s">skupaj ' + U.num(s.stats.guestsTotal) + '</div></div>' +
      '<div class="stat opt1"><label>Igralna mesta</label><div class="v">' + playing + ' / ' + d.seats + '</div><div class="s">zasedenost</div></div>' +
      '<div class="stat opt2"><label>Prostor</label><div class="v">' + d.tilesUsed + ' / ' + d.tilesOwned + '</div><div class="s">polj</div></div>' +
      '<div class="stat lvl" data-action="levels" title="Pot do vrha: kako do višje ravni"><label>Raven ' + d.level + ' · <span class="lv-link">pot do vrha ▸</span></label><div class="v" style="font-size:13px">' + d.levelName + '</div>' +
      '<div class="lvlbar" title="Prestiž ' + Math.round(d.prestige) + (d.nextLevel ? ' / ' + d.nextLevel.prestige : '') + '"><i style="width:' + Math.round(d.levelProgress * 100) + '%"></i></div></div>' +
      '<div class="stat opt3"><label>Ugled</label><div class="v ' + (s.reputation < 40 ? 'neg' : s.reputation > 70 ? 'pos' : '') + '">' + Math.round(s.reputation) + ' %</div><div class="s">zadovoljstvo</div></div>' +
      '</div>' +
      '<div class="hud-ctrl">' +
      '<div class="seg">' +
      '<button data-action="speed" data-v="0" class="' + (sp === 0 ? 'on' : '') + '" title="Pavza (preslednica)">❚❚</button>' +
      '<button data-action="speed" data-v="1" class="' + (sp === 1 ? 'on' : '') + '" title="Hitrost 1x">1x</button>' +
      '<button data-action="speed" data-v="2" class="' + (sp === 2 ? 'on' : '') + '" title="Hitrost 2x">2x</button>' +
      '<button data-action="speed" data-v="3" class="' + (sp === 3 ? 'on' : '') + '" title="Hitrost 3x">3x</button>' +
      '</div>' +
      '<div class="seg" title="Zvok (tipka M)">' + CFG.SOUND_LEVELS.map((L, i) =>
        '<button data-action="soundLevel" data-v="' + i + '" class="snd' + (s.settings.soundLevel === i ? ' on' : '') + '" title="Zvok: ' + L.name + '">' + L.icon + '</button>').join('') + '</div>' +
      '<span data-rx-slot></span>' +
      '<div class="seg"><button data-action="mixer" title="Zvok in mešalnik">🎚️</button><button data-action="menu" title="Nastavitve">⚙️</button></div>' +
      '</div>';
    UI.setHtml($('hud'), html);
  };

  /* ------------------------- Dnevnik ------------------------- */

  UI.renderLog = function () {
    const s = UI.game.state;
    const items = s.log.slice(-30).reverse().map((e) =>
      '<li class="' + e.kind + '"><time>' + U.clock(e.t) + '</time>' + U.esc(e.text) + '</li>').join('');
    const el = $('log');
    if (s.settings.logHidden) {
      el.className = 'panel log-hidden';
      UI.setHtml(el, '<button class="log-pill" data-action="logShow" title="Pokaži dnevnik dogodkov">📜</button>');
      return;
    }
    el.className = 'panel' + (UI.logCollapsed ? ' collapsed' : '');
    UI.setHtml(el, '<div class="log-head"><span data-action="toggleLog" class="lh-t">Dnevnik dogodkov ' + (UI.logCollapsed ? '▴' : '▾') + '</span><button class="lh-full" data-action="logFull" title="Dnevnik na celi strani">⤢</button><button class="lh-x" data-action="logHide" title="Skrij dnevnik (ponovno ga prikažeš z 📜 ali v Nastavitvah)">✕</button></div><ul>' + items + '</ul>');
  };

  /* ------------------------- Dnevnik na celi strani (v5.0) ------------------------- */
  UI.logFilter = 'all';
  UI.logFullHtml = function (s) {
    const f = UI.logFilter;
    const groups = { all: 'Vsi dogodki', win: 'Dobitki in uspehi', warn: 'Opozorila', loss: 'Izgube in napake', info: 'Obvestila' };
    const match = (e) => f === 'all' || (f === 'loss' ? (e.kind === 'loss' || e.kind === 'error' || e.kind === 'neg') : e.kind === f);
    const list = s.log.slice().reverse().filter(match);
    const items = list.map((e) => '<li class="' + U.esc(e.kind || 'info') + '"><time>' + U.esc(U.dateShort(U.dayOf(e.t))) + ' · ' + U.clock(e.t) + '</time><span>' + U.esc(e.text) + '</span></li>').join('');
    return '<div class="modal-head"><h2>📜 Dnevnik dogodkov</h2><button class="icon-btn" data-action="closeModal" aria-label="Zapri">✕</button></div>' +
      '<div class="lf-filters">' + Object.keys(groups).map((k) => '<button class="btn' + (k === f ? ' primary' : ' ghost') + '" data-action="logFilter" data-v="' + k + '">' + groups[k] + '</button>').join('') + '</div>' +
      '<p class="note">Prikazanih je zadnjih ' + list.length + ' dogodkov. Najnovejši so na vrhu.</p>' +
      (items ? '<ul class="lf-list">' + items + '</ul>' : '<p class="empty">V tej skupini še ni dogodkov.</p>');
  };
  UI.openLogFull = function () { UI.modal(UI.logFullHtml(UI.game.state), 'logfull'); };
  UI.refreshLogFull = function () {
    const card = $('modalCard');
    if (!card) return;
    const sc = card.scrollTop;
    UI.setHtml(card, UI.logFullHtml(UI.game.state));
    card.scrollTop = sc;
  };

  /* ------------------------- Predal (meniji) ------------------------- */

  UI.openDrawer = function (name) {
    if (UI.drawer === name) return UI.closeDrawer();
    UI.drawer = name;
    $('drawer').classList.remove('hidden');
    document.body.classList.add('drawer-open');
    document.querySelectorAll('.dock-btn').forEach((b) => b.classList.toggle('on', b.dataset.panel === name));
    UI.refreshDrawer(true);
    $('drawerBody').scrollTop = 0;
  };

  UI.closeDrawer = function () {
    UI.drawer = null;
    $('drawer').classList.add('hidden');
    document.body.classList.remove('drawer-open');
    document.querySelectorAll('.dock-btn').forEach((b) => b.classList.remove('on'));
  };

  UI.refreshDrawer = function (force) {
    if (!UI.drawer) return;
    const p = UI.panels[UI.drawer];
    if (!p) return;
    $('drawerTitle').textContent = p.title;
    let html;
    try { html = p.html(UI.game.state, UI); } catch (e) {
      console.error(e);
      html = '<p class="empty">Tega menija trenutno ni mogoče prikazati (' + U.esc(String(e && e.message || e)) + ').</p>';
    }
    UI.setHtml($('drawerBody'), html, force);
  };

  /* ------------------------- Inšpektor ------------------------- */

  UI.refreshInspector = function (force) {
    const g = UI.game;
    const el = $('inspector');
    const it = g.selected != null ? CT.State.item(g.state, g.selected) : null;
    if (!it) {
      el.classList.add('hidden');
      return;
    }
    el.classList.remove('hidden');
    UI.setHtml(el, UI.inspectorHtml(g.state, it, UI), force);
  };

  /* ------------------------- Obvestila in pasice ------------------------- */

  UI.toast = function (text, kind) {
    const box = $('toasts');
    const t = document.createElement('div');
    t.className = 'toast ' + (kind || '');
    t.textContent = text;
    box.appendChild(t);
    while (box.children.length > 3) box.removeChild(box.firstChild);
    setTimeout(() => { if (t.parentNode) t.parentNode.removeChild(t); }, 4200);
  };

  UI.banner = function (title, sub) {
    const b = $('banner');
    b.innerHTML = '<div class="t">' + U.esc(title) + '</div><div class="s">' + U.esc(sub || '') + '</div>';
    b.classList.remove('hidden', 'show');
    void b.offsetWidth;
    b.classList.add('show');
    clearTimeout(UI._bannerT);
    UI._bannerT = setTimeout(() => b.classList.add('hidden'), 3500);
  };

  UI.hint = function (html) {
    const h = $('hint');
    if (!html) { h.classList.add('hidden'); return; }
    h.classList.remove('hidden');
    UI.setHtml(h, html);
  };

  UI.tooltip = function (html, x, y) {
    const t = $('tooltip');
    if (!html) { t.classList.add('hidden'); return; }
    t.classList.remove('hidden');
    UI.setHtml(t, html);
    const w = t.offsetWidth, h = t.offsetHeight;
    t.style.left = Math.min(window.innerWidth - w - 8, x + 16) + 'px';
    t.style.top = Math.min(window.innerHeight - h - 8, y + 16) + 'px';
  };

  /* ------------------------- Modalna okna ------------------------- */

  UI.modal = function (html, cls) {
    const m = $('modal');
    m.classList.remove('hidden');
    document.body.classList.add('modal-open');
    const c = $('modalCard');
    c.className = 'modal-card ' + (cls || '');
    UI.setHtml(c, html, true);
    UI.modalOpen = cls || 'generic';
  };

  UI.closeModal = function () {
    $('modal').classList.add('hidden');
    document.body.classList.remove('modal-open');
    UI.modalOpen = null;
  };

  UI.intro = function () {
    UI.modal(
      '<div class="intro"><h1>CASINO TYCOON</h1>' +
      '<p>Si novi direktor majhne igralnice. Imaš ' + U.money(CFG.START_CASH) + ', tri sadne avtomate in 30 polj prostora. Cilj: zrasti v legendo Monte Carla.</p>' +
      '<ol><li><b>Naprave</b> — postavi avtomate, ETG in live mize. Klik izbere, <kbd>R</kbd> obrne.</li>' +
      '<li><b>Prostor</b> — zakupi sosednja krila, ko ti zmanjka polj.</li>' +
      '<li><b>Tveganje</b> — vsaka igra ima hišno prednost, a dobitki gredo iz tvoje blagajne. Pazi na likvidnost!</li></ol>' +
      '<p>Gostje pridejo sami. Klikni napravo za podrobnosti, povleci za premik pogleda, kolešček za povečavo. Zvok in nastavitve najdeš levo spodaj (🔊 / ⚙️).</p>' +
      '<div class="btns" style="justify-content:flex-end;margin-top:14px"><button class="btn primary" data-action="introStart">Odpri vrata kazinoja ▸</button></div></div>',
      'small'
    );
  };

  /** Nastavitev napisov: odklene se na ravni 2, meja raste z ravnjo. */
  UI.floatSettingHtml = function () { return floatHtml() + UI.bubbleSettingHtml() + UI.logSettingHtml(); };
  UI.logSettingHtml = function () {
    const hid = !!UI.game.state.settings.logHidden;
    return '<div class="section-title">Dnevnik dogodkov</div><div class="row" style="flex-wrap:wrap"><div><div class="name">Okno z dnevnimi dogodki</div>' +
      '<div class="sub">Skrito okno ne zakriva mape; ostane le majhen gumb 📜 v desnem spodnjem kotu.</div></div>' +
      '<div class="seg"><button data-action="logShow" class="' + (hid ? '' : 'on') + '">Prikaži</button><button data-action="logHide" class="' + (hid ? 'on' : '') + '">Skrij</button></div></div>';
  };
  /** Nastavitev oblačkov (smeški, počutje) nad gosti. */
  UI.bubbleSettingHtml = function () {
    const s = UI.game.state;
    const cur = s.settings.bubbleMode || 'all';
    return '<div class="section-title">Smeški in počutje gostov</div><div class="row" style="flex-wrap:wrap"><div><div class="name">Oblački nad gosti</div>' +
      '<div class="sub">Ko je gostov veliko, oblački zakrijejo pogled. »Samo težave« pokaže le, ko gost išče WC, hrano, kadilnico ali mu zmanjka denarja.</div></div>' +
      '<div class="seg">' + [['all', 'Vsi'], ['problems', '⚠️ Samo težave'], ['off', 'Izklop']].map((q) => '<button data-action="bubbleMode" data-v="' + q[0] + '" class="' + (cur === q[0] ? 'on' : '') + '">' + q[1] + '</button>').join('') + '</div></div>';
  };
  function floatHtml() {
    const s = UI.game.state;
    const lvl = CT.State.unlockLevel(s);
    const thr = CT.Render.bigThreshold(s);
    let h = '<div class="section-title">Napisi dobitkov in izgub</div>';
    if (lvl < 2) {
      return h + '<div class="row"><div><div class="name">🔒 Zneski nad napravami</div><div class="sub">Izklop napisov se odklene na ravni 2 (Mestni kazino). Do takrat so prikazani vsi dobitki in izgube.</div></div></div>';
    }
    return h + '<div class="row" style="flex-wrap:wrap"><div><div class="name">Zneski nad napravami</div>' +
      '<div class="sub">»Samo največji« pokaže le dobitke in jackpote od <b>' + U.money(thr) + '</b> naprej. Meja raste z ravnjo: raven 2 → $10.000, raven 3 → $20.000, raven 4 → $50.000, raven 5 → $100.000.</div></div>' +
      '<div class="seg">' + [['all', 'Vsi'], ['big', '💰 Samo največji']].map((q) => '<button data-action="floatMode" data-v="' + q[0] + '" class="' + ((s.settings.floatMode || 'all') === q[0] ? 'on' : '') + '">' + q[1] + '</button>').join('') + '</div></div>';
  }

  UI.menu = function () {
    UI.modal(
      '<div class="modal-head"><h2>⚙️ Nastavitve</h2><button class="icon-btn" data-action="closeModal">✕</button></div>' +
      '<p class="note">Igra se samodejno shranjuje v brskalnik vsakih 15 sekund.</p>' +
      '<div class="btns"><button class="btn" data-action="saveNow">💾 Shrani zdaj</button>' +
      '<button class="btn primary" data-action="saveDialog">📤 Shrani s kodo / e-pošta / naloži</button>' +
      '<button class="btn" data-action="help">❔ Navodila</button>' +
      '<button class="btn" data-action="landing">🏛 Predstran</button>' +
      '<button class="btn danger" data-action="newGameAsk">↺ Nova igra</button></div>' +
      '<div class="btns" style="margin-top:8px"><button class="btn ghost" data-action="wallet">👛 Denarnica</button><button class="btn ghost" data-action="logFull">📜 Dnevnik dogodkov</button></div>' +
      '<div class="section-title">Jezik · Language</div>' +
      '<div class="seg" style="display:inline-flex" data-notr><button data-action="lang" data-v="sl" class="' + (CT.LANG === 'sl' ? 'on' : '') + '">🇸🇮 Slovenščina</button><button data-action="lang" data-v="en" class="' + (CT.LANG === 'en' ? 'on' : '') + '">🇬🇧 English</button></div>' +
      '<div class="section-title">Hitrost igre</div>' +
      '<div class="seg" style="display:inline-flex">' + [['❚❚ Pavza', 0], ['1x', 1], ['2x', 2], ['3x', 3]].map((x) =>
        '<button data-action="speedMenu" data-v="' + x[1] + '" class="' + (UI.game.state.settings.speed === x[1] ? 'on' : '') + '">' + x[0] + '</button>').join('') + '</div>' +
      '<div class="section-title">Grafika</div>' +
      '<div class="row" style="flex-wrap:wrap"><div><div class="name">Kakovost izrisa</div><div class="sub">HD riše v višji ločljivosti (ostrejše, a zahtevnejše za starejše računalnike)</div></div>' +
      '<div class="seg">' + [['hd', '✨ HD'], ['std', 'Standard']].map((q) => '<button data-action="quality" data-v="' + q[0] + '" class="' + ((CT.Render.quality || 'hd') === q[0] ? 'on' : '') + '">' + q[1] + '</button>').join('') + '</div></div>' +
      UI.floatSettingHtml() +
      '<div class="section-title">Zvok</div>' +
      '<div class="row" style="flex-wrap:wrap"><div><div class="name">Glasnost</div><div class="sub">Vsi zvoki so uglašeni v C-dur pentatoniko · tipka M</div></div>' +
      '<div class="seg">' + CFG.SOUND_LEVELS.map((L, i) => '<button data-action="soundLevel" data-v="' + i + '" class="' + (UI.game.state.settings.soundLevel === i ? 'on' : '') + '">' + L.icon + ' ' + L.name + '</button>').join('') + '</div></div>' +
      '<div class="btns" style="margin:4px 0 6px"><button class="btn" data-action="soundAllOn">🔊 Vključi vse zvoke</button><button class="btn" data-action="soundMusicOnly">🎷 Samo glasba</button><button class="btn ghost" data-action="soundAllOff">🔇 Izključi vse zvoke</button></div>' +
      '<button class="btn" style="width:100%;margin-top:2px;white-space:normal" data-action="mixer">🎚️ Zvočni mešalnik — paketi avtomatov in kategorije zvokov</button>' +
      (UI.mobile ? '<div class="section-title">Upravljanje z dotikom</div><p class="note">En prst premika pogled, dva prsta povečata ali pomanjšata. Tapni napravo za podrobnosti. Pri postavljanju tapni polje, nato potrdi z ✓. List menija pomanjšaš s tapom na ročko na vrhu.</p>' : '') +
      '<div class="section-title kbd-only">Bližnjice</div>' +
      '<p class="note kbd-only"><kbd>Preslednica</kbd> pavza · <kbd>1</kbd><kbd>2</kbd><kbd>3</kbd> hitrost · <kbd>R</kbd> obrni · <kbd>Esc</kbd> prekliči · <kbd>B</kbd> naprave · <kbd>S</kbd> statistika · <kbd>K</kbd> koledar · <kbd>M</kbd> zvok · <kbd>+</kbd><kbd>−</kbd> povečava · <kbd>H</kbd> na kazino · <kbd>F</kbd> celoten tloris · <kbd>Del</kbd> prodaj izbrano · puščice/WASD premik pogleda</p>',
      'small'
    );
  };

  /** Zvočni mešalnik: glasnost, paket zvokov avtomatov, kategorije, prednastavitve. */
  UI.mixer = function () {
    const st = UI.game.state.settings;
    const au = st.audio;
    const A = CT.Audio;
    const packs = A.PACK_ORDER.map((k) => {
      const p = A.PACKS[k];
      const sel = au.pack === k;
      return '<div class="row' + (sel ? ' selrow' : '') + '"><div style="flex:1"><div class="name">' + (sel ? '● ' : '') + U.esc(p.name) +
        ' <span class="tag' + (k === 'zen' ? ' gold' : '') + '">' + U.esc(p.tag) + '</span></div><div class="sub">' + U.esc(p.desc) + '</div></div>' +
        '<div class="btns">' + (k !== 'off' ? '<button class="btn ghost" data-action="soundPreview" data-k="' + k + '" title="Poslušaj">▶</button>' : '') +
        '<button class="btn ' + (sel ? 'primary' : '') + '" data-action="soundPack" data-k="' + k + '">' + (sel ? 'Izbran' : 'Izberi') + '</button></div></div>';
    }).join('');
    const cats = [
      ['slots', '🎰 Avtomati', 'Vrtenje valjev, dobitki, Big Win, jackpot (izbrani paket)'],
      ['stacker', '💵 Vplačila stackerjev', 'Bralnik bankovcev, ko gost vplača denar v avtomat ali ETG'],
      ['chips', '🪙 Žetoni in ruleta', 'Žetoni na živih mizah ob vsakem krogu, nakup žetonov, kroglica rulete'],
      ['finance', '💰 Prihodki in odhodki', 'Cha-ching ob dobičku, izplačila visokih dobitkov, računi serviserjev, plače osebja'],
      ['music', '🎷 Lounge glasba', 'Nežna glasba v ozadju'],
      ['ui', '🔔 Vmesnik in obvestila', 'Kliki, postavitev, nova raven, okvare, konec dne'],
    ].map((c) => '<div class="row"><div style="flex:1"><div class="name">' + c[1] + '</div><div class="sub">' + c[2] + '</div></div>' +
      '<div class="btns"><button class="btn ghost" data-action="soundPreview" data-k="' + (c[0] === 'slots' ? au.pack : c[0]) + '" title="Poslušaj">▶</button>' +
      '<button class="btn ' + (au[c[0]] ? 'primary' : 'ghost') + '" data-action="soundCat" data-k="' + c[0] + '">' + (au[c[0]] ? 'Vklopljeno' : 'Izklopljeno') + '</button></div></div>').join('');
    UI.modal(
      '<div class="modal-head"><h2>Zvočni mešalnik</h2><button class="icon-btn" data-action="closeModal">✕</button></div>' +
      '<div class="row" style="flex-wrap:wrap"><div><div class="name">Glasnost</div><div class="sub">Tipka M preklaplja stopnje</div></div><div class="seg">' +
      CFG.SOUND_LEVELS.map((L, i) => '<button data-action="soundLevel" data-v="' + i + '" class="' + (st.soundLevel === i ? 'on' : '') + '">' + L.icon + ' ' + L.name + '</button>').join('') + '</div></div>' +
      '<div class="section-title">Hitre nastavitve</div><div class="btns">' +
      '<button class="btn" data-action="soundPreset" data-k="all">Vse vklopljeno</button>' +
      '<button class="btn" data-action="soundPreset" data-k="money">Brez avtomatov: stackerji, žetoni, prihodki</button>' +
      '<button class="btn" data-action="soundPreset" data-k="calm">Mirno: glasba + prihodki</button></div>' +
      '<div class="section-title">Zvok avtomatov</div>' + packs +
      '<div class="section-title">Glasba v ozadju</div>' + CT.Music.ORDER.map((k) => {
        const tr = CT.Music.TRACKS[k];
        const sel = (au.track || 'riviera') === k;
        return '<div class="row' + (sel ? ' selrow' : '') + '"><div style="flex:1"><div class="name">' + (sel ? '● ' : '') + '🎵 ' + U.esc(tr.name) + '</div><div class="sub">' + U.esc(tr.desc) + '</div></div>' +
          '<div class="btns"><button class="btn ghost" data-action="soundPreview" data-k="music:' + k + '" title="Poslušaj">▶</button>' +
          '<button class="btn ' + (sel ? 'primary' : '') + '" data-action="musicTrack" data-k="' + k + '">' + (sel ? 'Izbrana' : 'Izberi') + '</button></div></div>';
      }).join('') +
      '<div class="section-title">Kategorije zvokov</div>' + cats +
      (st.soundLevel === 0 ? '<p class="note warnc">Glavna glasnost je izklopljena — za poslušanje izberi Tiho, Srednje ali Glasno.</p>' : ''),
      'mixer'
    );
  };

  /** Shrani / naloži igro s kodo (kopiraj, e-pošta, datoteka). */
  UI.saveDialog = async function () {
    const g = UI.game;
    const s = g.state;
    CT.Save.save(s);
    UI.modal('<div class="modal-head"><h2>💾 Shrani ali naloži igro</h2><button class="icon-btn" data-action="closeModal">✕</button></div><p class="note">Pripravljam kodo …</p>', 'small saveio');
    const code = await CT.Save.exportCode(s);
    UI._saveCode = code;
    const day = Math.floor(s.clock / 1440) + 1;
    const email = s.settings.email || '';
    const subject = 'CASINO TYCOON — shranjena igra (dan ' + day + ', ' + U.money(s.cash) + ')';
    const long = code.length > 1700;
    const body = long
      ? 'Moja shranjena igra CASINO TYCOON (dan ' + day + '). Koda je kopirana v odložišče — prilepi jo pod to vrstico (Ctrl+V):\n\n'
      : 'Moja shranjena igra CASINO TYCOON (dan ' + day + '). V igri izberi Nastavitve → Shrani ali naloži igro → Naloži iz kode in prilepi:\n\n' + code;
    const href = 'mailto:' + encodeURIComponent(email) + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
    UI.modal(
      '<div class="modal-head"><h2>💾 Shrani ali naloži igro</h2><button class="icon-btn" data-action="closeModal">✕</button></div>' +
      '<p class="note">Igra se samodejno shranjuje v ta brskalnik. S kodo spodaj pa jo lahko nadaljuješ kjerkoli — na drugem računalniku, telefonu ali brskalniku. Shrani jo na varno (npr. pošlji si jo po e-pošti). Neposredna povezava z Gmailom pride v eni od naslednjih verzij.</p>' +
      '<div class="section-title">Tvoja koda · dan ' + day + ' · ' + U.money(s.cash) + ' · ' + U.num(code.length) + ' znakov</div>' +
      '<textarea id="saveCode" class="codebox" readonly rows="4">' + U.esc(code) + '</textarea>' +
      '<div class="btns" style="margin-top:8px"><button class="btn primary" data-action="copyCode">📋 Kopiraj kodo</button>' +
      '<button class="btn" data-action="downloadCode">⬇ Prenesi datoteko</button></div>' +
      '<div class="section-title">Pošlji na e-pošto</div>' +
      '<div class="btns"><input id="saveEmail" class="inp" type="email" placeholder="tvoj@email.com" value="' + U.esc(email) + '" data-change="saveEmail">' +
      '<a class="btn" id="mailLink" href="' + href + '" data-copy-code="' + (long ? '1' : '') + '" target="_blank" rel="noopener">✉ Odpri e-pošto</a></div>' +
      '<p class="note">' + (long ? 'Koda je dolga, zato se ob kliku samodejno kopira — v e-pošti jo samo prilepi. ' : '') +
      'Če se e-poštni program ne odpre, kopiraj kodo in jo prilepi v e-pošto ročno.</p>' +
      '<div class="section-title">Naloži iz kode</div>' +
      '<textarea id="loadCode" class="codebox" rows="3" placeholder="Prilepi kodo, ki se začne s CT1."></textarea>' +
      '<div class="btns" style="margin-top:8px"><button class="btn primary" data-action="importCode">⤴ Naloži igro iz kode</button>' +
      '<label class="btn ghost" style="cursor:pointer">📂 Iz datoteke<input type="file" accept=".txt,.ctsave,text/plain" data-change="importFile" style="display:none"></label></div>' +
      '<p class="note warnc">Nalaganje zamenja trenutno igro.</p>',
      'small saveio'
    );
  };

  UI.copyText = async function (text) {
    try {
      await navigator.clipboard.writeText(text);
      UI.toast('Koda je kopirana v odložišče.', 'win');
      return true;
    } catch (e) {
      const ta = document.getElementById('saveCode');
      if (ta) { ta.focus(); ta.select(); }
      try {
        if (document.execCommand('copy')) { UI.toast('Koda je kopirana v odložišče.', 'win'); return true; }
      } catch (e2) { /* prezri */ }
      UI.toast('Kopiranje ni dovoljeno — koda je označena, kopiraj jo ročno (Ctrl+C).', 'warn');
      return false;
    }
  };

  // povezava za e-pošto: pred odprtjem kopiraj dolgo kodo
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[data-copy-code]');
    if (a && a.dataset.copyCode && UI._saveCode) UI.copyText(UI._saveCode);
  });

  UI.gameOver = function () {
    const s = UI.game.state;
    UI.modal(
      '<div class="intro"><h1>BANKROT</h1><p>Blagajna je bila predolgo v minusu, upniki so zaprli kazino. Največji izplačani dobitek: ' +
      U.money(s.stats.biggestWin) + ' (' + U.esc(s.stats.biggestWinWhere || '—') + '). Gostov skupaj: ' + U.num(s.stats.guestsTotal) + '.</p>' +
      '<div class="btns" style="justify-content:flex-end"><button class="btn primary" data-action="newGame">Začni znova</button></div></div>',
      'small'
    );
  };

  /** Gumbi nadstropij v navigacijskem panelu. */
  UI.renderFloors = function () {
    const el = document.getElementById('navFloors');
    if (!el) return;
    const s = UI.game.state;
    el.style.display = CFG.FLOORS.length < 2 ? 'none' : '';
    const html = '<small>Nadstropje</small>' + CFG.FLOORS.slice().reverse().map((f) => {
      const open = CT.Grid.floorOpen(s, f.id);
      const owned = CFG.ZONES.some((z) => (z.floor || 0) === f.id && s.zones.indexOf(z.id) >= 0);
      return '<button data-action="floor" data-f="' + f.id + '" class="' + (UI.game.viewFloor === f.id ? 'on' : '') + (open ? '' : ' locked') + '" title="' + U.esc(f.name) +
        (open ? '' : owned ? ' (dvigalo še ni povezano)' : ' (še zaklenjeno)') + '">' + f.short + (open ? '' : '<i>🔒</i>') + '</button>';
    }).join('');
    UI.setHtml(el, html);
    UI.renderCompass();
  };

  /** Kompas: kam kaže sever glede na trenutni pogled. */
  UI.renderCompass = function () {
    const el = $('navCompass');
    if (!el) return;
    const r = CT.Sprites.rot || 0;
    el.innerHTML = '<i style="transform:rotate(' + (-r * 90) + 'deg)">▲</i><small>' + (r * 90) + '°</small>';
  };

  UI.navZoom = function (z) {
    const p = Math.round(z * 100);
    if (p === UI._lastZoom) return;
    UI._lastZoom = p;
    const el = document.getElementById('navZoom');
    if (el) el.textContent = p + ' %';
  };

  /* ------------------------- Zanka osveževanja ------------------------- */

  UI.tick = function (dt) {
    UI.acc += dt;
    UI.accSlow += dt;
    if (UI.acc >= 0.25) {
      UI.acc = 0;
      UI.renderHud();
    }
    if (UI.accSlow >= 0.5) {
      UI.accSlow = 0;
      UI.refreshDrawer(false);
      UI.refreshInspector(false);
      UI.renderFloors();
      if (UI.modalOpen === 'stats' && UI.refreshStats) UI.refreshStats(false);
      if (UI.modalOpen === 'calendar' && UI.refreshCalendar) UI.refreshCalendar(false);
      if (UI.modalOpen === 'wallet' && UI.refreshWallet) UI.refreshWallet(false);
      if (UI.modalOpen === 'logfull' && UI.refreshLogFull) UI.refreshLogFull();
    }
  };

  CT.UI = UI;
})(window.CT);

