/* =========================================================================
 * CASINO TYCOON — krmilnik igre: zanka, način postavljanja, izbira,
 * vnos (miška, dotik, tipkovnica) in samodejno shranjevanje.
 * ========================================================================= */
(function (CT) {
  'use strict';
  const CFG = CT.CFG;
  const U = CT.U;
  const Grid = CT.Grid;
  const State = CT.State;
  const Econ = CT.Econ;
  const R = CT.Render;
  const UI = CT.UI;

  const Game = {
    state: null,
    ghost: null,
    moving: null,
    selected: null,
    hoverTile: null,
    hoverZone: null,
    hoverGuest: null,
    flashUntil: 0,
    lastRot: 0,
    viewFloor: 0,
    paint: null,
    paintRun: null,
    mouse: { x: 0, y: 0, inside: false },
  };

  /* ------------------------- Zagon ------------------------- */

  Game._errs = 0;
  Game._errT = -1e9;
  /** Napaka v zanki ne ustavi igre: zabeleži se, igralec dobi največ eno obvestilo na 20 s. */
  Game.reportError = function (err) {
    Game._errs++;
    try { console.error(err); } catch (e) { /* */ }
    const now = performance.now();
    if (now - Game._errT > 20000) {
      Game._errT = now;
      try { UI.toast('⚠️ Prišlo je do napake — igra teče naprej. Če se ponavlja, shrani igro in osveži stran.', 'error'); } catch (e) { /* */ }
    }
  };

  Game.boot = function () {
    const loaded = CT.Save.load();
    Game.state = loaded || State.create();
    Game.state._ready = true;
    const canvas = document.getElementById('world');
    try { R.quality = localStorage.getItem('ct_quality') || 'hd'; } catch (e) { R.quality = 'hd'; }
    R.init(canvas);
    UI.init(Game);
    UI.layout();
    UI.renderMbar();
    applyAudio();
    bindInput(canvas);
    bindNav();
    UI.renderFloors();
    if (loaded) {
      Econ.log(Game.state, 'Igra naložena. Dobrodošel nazaj, direktor!', 'info');
      if (Game.state.gameOver) UI.gameOver();
    } else {
      Econ.log(Game.state, 'Kazino je odprt! Prvi gostje že prihajajo.', 'info');
    }
    Game.showLanding(!loaded);
    let last = performance.now();
    let saveAcc = 0;
    function frame(now) {
      requestAnimationFrame(frame);
      try {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const s = Game.state;
      if (!s.gameOver && s.settings.speed > 0) {
        let gm = dt * CFG.GAME_MIN_PER_SEC * s.settings.speed;
        while (gm > 0) {
          const step = Math.min(gm, 0.5);
          CT.Sim.step(s, step);
          gm -= step;
        }
      }
      keyPan(dt);
      navStep(dt);
      UI.navZoom(R.cam.zoom);
      CT.Audio.ambientTick(dt, s);
      if (Game.flashUntil && now > Game.flashUntil) { Game.flashUntil = 0; Game.hoverZone = null; }
      R.draw(s, dt, Game);
      UI.tick(dt);
      saveAcc += dt;
      if (saveAcc > 15) {
        saveAcc = 0;
        CT.Save.save(s);
      }
      } catch (err) { Game.reportError(err); }
    }
    requestAnimationFrame(frame);
    window.addEventListener('beforeunload', () => CT.Save.save(Game.state));
    document.addEventListener('visibilitychange', () => { if (document.hidden) { CT.Save.save(Game.state); if (R.releaseMemory) R.releaseMemory(); } });
    canvas.addEventListener('contextrestored', () => { if (R.releaseMemory) R.releaseMemory(); });
    window.addEventListener('pagehide', () => { try { CT.Save.save(Game.state); } catch (e) { /* */ } });
  };

  function applyAudio() {
    const st = Game.state.settings;
    // pogled: shranjena smer vrtenja
    CT.Sprites.rot = (st.viewRot | 0) % 4;
    R.floorCache = {};
    if (st.soundLevel === undefined) {
      // pretvorba starejših shranjenih nastavitev
      const v = st.volume === undefined ? 0.6 : st.volume;
      st.soundLevel = st.sound === false ? 0 : v <= 0.4 ? 1 : v <= 0.75 ? 2 : 3;
    }
    const L = CFG.SOUND_LEVELS[st.soundLevel];
    st.sound = st.soundLevel > 0;
    st.volume = L.vol;
    if (!st.audio) {
      st.audio = { pack: 'fruit', track: 'jazz', slots: false, stacker: false, chips: false, finance: false, music: st.music !== false, ui: false };
    }
    if (!CT.Audio.PACKS[st.audio.pack]) st.audio.pack = 'fruit';
    if (!CT.Music.TRACKS[st.audio.track]) st.audio.track = 'jazz';
    CT.Audio.setEnabled(st.sound);
    CT.Audio.setConfig(st.audio);
    CT.Audio.setVolume(L.vol);
  }

  /** Predstran. fresh = ni shranjene igre (stanje je že novo). */
  Game.showLanding = function (fresh) {
    const resume = Game.state.settings.speed || 1;
    Game.state.settings.speed = 0;
    UI.closeModal();
    CT.Landing.show((choice) => {
      if (choice === 'new') {
        if (fresh) UI.intro();
        else Game.newGame();
      } else {
        Game.setSpeed(resume);
        if (Game.state.gameOver) UI.gameOver();
      }
      fresh = false;
    });
  };

  /** Zamenja trenutno igro z naloženim stanjem (uvoz kode). */
  Game.loadState = function (st) {
    Game.state = st;
    Game.state._ready = true;
    applyAudio();
    Game.cancel();
    Game.viewFloor = 0;
    Game.select(null);
    R.floorCache = null;
    R.anim.clear();
    R.floats.length = 0;
    R.particles.length = 0;
    R.smoke.length = 0;
    UI.lastHtml = {};
    UI.closeDrawer();
    UI.closeModal();
    UI.renderFloors();
    UI.renderLog();
    CT.Save.save(st);
    if (CT.Landing.isOpen()) CT.Landing.hide();
    st.settings.speed = 1;
    Game.navHome();
    Econ.log(st, 'Igra naložena iz kode. Dobrodošel nazaj, direktor!', 'info');
  };

  Game.newGame = function () {
    CT.Save.clear();
    Game.state = State.create();
    Game.state._ready = true;
    applyAudio();
    Game.cancel();
    Game.viewFloor = 0;
    Game.select(null);
    UI.renderFloors();
    R.floorCache = null;
    R.anim.clear();
    R.floats.length = 0;
    R.particles.length = 0;
    R.smoke.length = 0;
    R.centerOn(8.5, 7);
    UI.lastHtml = {};
    UI.closeDrawer();
    Econ.log(Game.state, 'Nova igra. Kazino je odprt!', 'info');
    UI.renderLog();
    Game.state.settings.speed = 0;
    UI.intro();
  };

  /* ------------------------- Akcije ------------------------- */

  Game.setSpeed = function (n) {
    if (Game.state.gameOver) return;
    Game.state.settings.speed = n;
  };

  /** Glasnost: 0 = izklop, 1 = tiho, 2 = srednje, 3 = glasno. */
  Game.setSoundLevel = function (n) {
    const st = Game.state.settings;
    st.soundLevel = Math.max(0, Math.min(3, n | 0));
    applyAudio();
    if (st.soundLevel > 0) {
      CT.Audio.init();
      CT.Audio.play('coin');
    }
    UI.toast('Zvok: ' + CFG.SOUND_LEVELS[st.soundLevel].name, 'win');
    UI.renderHud();
    if (UI.modalOpen === 'small' && document.querySelector('#modalCard [data-action=soundLevel]')) UI.menu();
    if (UI.modalOpen === 'mixer') UI.mixer();
  };

  /** Spremeni nastavitve mešalnika (paket ali kategorije). */
  Game.setAudio = function (patch) {
    Object.assign(Game.state.settings.audio, patch);
    applyAudio();
  };

  Game.toggleSound = function () {
    const st = Game.state.settings;
    Game.setSoundLevel((st.soundLevel + 1) % 4);
  };

  Game.startPlace = function (type) {
    const def = CFG.ITEMS[type];
    if (def.level > State.unlockLevel(Game.state)) return;
    Game.moving = null;
    Game.ghost = { type, rot: Game.lastRot, x: 0, y: 0, ok: false, reason: '', seats: [] };
    if (Game.hoverTile) Game.updateGhost(Game.hoverTile);
    document.getElementById('world').classList.add('placing');
    UI.hideForPlace();
    touchPlaceStart();
  };

  /** Način polaganja tal. */
  Game.startPaint = function (id) {
    Game.ghost = null;
    Game.moving = null;
    Game.paint = id;
    document.getElementById('world').classList.add('placing');
    if (!UI.mobile) UI.hint('<b>' + U.esc(CT.Tiles.def(id).name) + '</b> · klikni ali povleci po tleh · <kbd>Esc</kbd> / desni klik konča');
    UI.hideForPlace();
    touchPlaceStart();
  };

  function paintAt(tile) {
    const r = CT.Tiles.paint(Game.state, Game.viewFloor, tile.x, tile.y, Game.paint);
    const run = Game.paintRun || (Game.paintRun = { n: 0, cost: 0, poor: false });
    if (r.ok) {
      run.n++;
      run.cost += r.cost;
      CT.Audio.play('click');
    } else if (r.reason === 'Premalo gotovine' && !run.poor) {
      run.poor = true;
      UI.toast('Premalo gotovine za tla.', 'error');
    }
  }

  function endPaintRun() {
    const run = Game.paintRun;
    Game.paintRun = null;
    if (!run || !run.n) return;
    State.derive(Game.state);
    const d = CT.Tiles.def(Game.paint);
    Econ.log(Game.state, (Game.paint === 'erase' ? 'Odstranjena tla: ' : 'Položena tla: ') + run.n + ' polj · ' + d.name + (run.cost ? ' (' + U.money(-run.cost, { sign: true }) + ')' : ''), 'buy');
    CT.Audio.play('place');
  }

  Game.startMove = function (uid) {
    const it = State.item(Game.state, uid);
    if (!it) return;
    Game.moving = uid;
    Game.ghost = { type: it.type, rot: it.rot, x: it.x, y: it.y, ok: true, reason: '', seats: Grid.seats(it) };
    document.getElementById('world').classList.add('placing');
    touchPlaceStart(true);
    if (CFG.FLOORS.some((f) => f.id !== (it.floor || 0) && Grid.floorOpen(Game.state, f.id))) {
      UI.toast('Premikaš napravo. Lahko zamenjaš tudi nadstropje (gumbi nadstropij levo spodaj ali PageUp/PageDown) in jo postaviš tam.', 'info');
    }
  };

  /** Telefon: predogled se pokaže na sredini pogleda, list se pomanjša, prikaže se vrstica s potrditvijo. */
  function touchPlaceStart(keepPos) {
    if (!UI.mobile) { if (UI.renderPlacebar) UI.renderPlacebar(); return; }
    Game.ghostTapped = false;
    Game.ghostTile = null;
    if (Game.ghost) {
      const t = keepPos ? { x: Game.ghost.x, y: Game.ghost.y } : R.screenToTile(R.w / 2, R.h * 0.42);
      Game.ghostTile = t;
      Game.updateGhost(t);
      Game.ghostTapped = true;
    }
    UI.setSheetMin(true);
    UI.renderPlacebar();
  }

  Game.rotate = function (step) {
    if (!Game.ghost) return;
    Game.setRot(Game.ghost.rot + (step || 1));
  };
  /** Neposredna izbira smeri sprednje strani (0 = S, 1 = E, 2 = N, 3 = W) pred postavitvijo. */
  Game.setRot = function (r) {
    if (!Game.ghost) return;
    Game.ghost.rot = ((r % 4) + 4) % 4;
    if (!Game.moving) Game.lastRot = Game.ghost.rot;
    if (UI.mobile && Game.ghostTile) Game.updateGhost(Game.ghostTile);
    else if (Game.hoverTile) Game.updateGhost(Game.hoverTile);
    if (UI.renderPlacebar) UI.renderPlacebar();
    CT.Audio.play('click');
  };

  Game.cancel = function () {
    Game.ghost = null;
    Game.moving = null;
    Game.paint = null;
    document.getElementById('world').classList.remove('placing');
    UI.hint(null);
    UI.refreshDrawer(true);
    if (UI.renderPlacebar) UI.renderPlacebar();
    if (UI.restoreAfterPlace) UI.restoreAfterPlace();
  };

  Game.updateGhost = function (tile) {
    const g = Game.ghost;
    const s = Game.state;
    const def = CFG.ITEMS[g.type];
    const sz = Grid.size(def, g.rot);
    g.x = tile.x - Math.floor((sz[0] - 1) / 2);
    g.y = tile.y - Math.floor((sz[1] - 1) / 2);
    const chk = Grid.canPlace(s, g.type, g.x, g.y, g.rot, Game.moving, Game.viewFloor);
    g.ok = chk.ok;
    g.reason = chk.reason;
    g.seats = chk.seats || Grid.seatsFor(g.type, g.x, g.y, g.rot);
    if (g.ok && !Game.moving && s.cash < def.cost) {
      g.ok = false;
      g.reason = 'Premalo gotovine (' + U.money(def.cost) + ')';
    }
  };

  Game.select = function (uid) {
    Game.selected = uid;
    const it = uid != null ? State.item(Game.state, uid) : null;
    if (it && (it.floor || 0) !== Game.viewFloor) { Game.viewFloor = it.floor || 0; UI.renderFloors(); }
    UI.confirmSell = null;
    UI.refreshInspector(true);
    if (UI.mobile && it) {
      // naprava naj bo vidna nad spodnjim listom
      UI.setSheetMin(false);
      const sz = Grid.size(CFG.ITEMS[it.type], it.rot);
      R.centerOn(it.x + sz[0] / 2, it.y + sz[1] / 2);
      R.pan(0, -R.h * (UI.mobileLand ? 0 : 0.3));
      if (UI.mobileLand) R.pan(-R.w * 0.22, 0);
    }
  };

  Game.flashZone = function (id) {
    Game.hoverZone = id;
    Game.flashUntil = performance.now() + 2600;
  };

  function itemAt(s, x, y) {
    for (let i = s.items.length - 1; i >= 0; i--) {
      if ((s.items[i].floor || 0) !== Game.viewFloor) continue;
      const fp = Grid.fp(s.items[i]);
      if (x >= fp.x && x < fp.x + fp.w && y >= fp.y && y < fp.y + fp.h) return s.items[i];
    }
    return null;
  }

  Game.click = function (tile, shift) {
    const s = Game.state;
    if (Game.ghost) {
      Game.updateGhost(tile);
      const g = Game.ghost;
      if (Game.moving) {
        const r = Econ.moveItem(s, Game.moving, g.x, g.y, g.rot, Game.viewFloor);
        if (!r.ok) return UI.toast(r.reason, 'error');
        const uid = Game.moving;
        Game.cancel();
        Game.select(uid);
      } else {
        const r = Econ.buyItem(s, g.type, g.x, g.y, g.rot, Game.viewFloor);
        if (!r.ok) return UI.toast(r.reason, 'error');
        Game.updateGhost(tile);
        const def = CFG.ITEMS[g.type];
        if (def.cost > 20000 && !shift) {
          Game.cancel();
          Game.select(r.item.uid);
        }
      }
      return;
    }
    const it = itemAt(s, tile.x, tile.y);
    if (it) return Game.select(it.uid);
    const z = Grid.zoneAt(tile.x, tile.y, Game.viewFloor);
    if (z && s.zones.indexOf(z.id) < 0) {
      UI.openDrawer('space');
      Game.flashZone(z.id);
      return;
    }
    Game.select(null);
  };

  /* ------------------------- Vnos ------------------------- */

  /* ------------------------- Navigacija pogleda ------------------------- */

  /** Vrni pogled na zakupljeni del kazinoja. */
  Game.navHome = function () {
    let zs = Game.state.zones.map((id) => Grid.zoneById(id)).filter((z) => (z.floor || 0) === Game.viewFloor);
    if (!zs.length) zs = CFG.ZONES.filter((z) => (z.floor || 0) === Game.viewFloor);
    const x0 = Math.min(...zs.map((z) => z.x)), y0 = Math.min(...zs.map((z) => z.y));
    const x1 = Math.max(...zs.map((z) => z.x + z.w)), y1 = Math.max(...zs.map((z) => z.y + z.h));
    R.fitTiles(x0, y0, x1, y1, true, 1.45);
  };
  /** Preklop nadstropja v pogledu. */
  Game.setFloor = function (f) {
    if (f < 0 || f >= CFG.FLOORS.length) return;
    Game.viewFloor = f;
    Game.select(null);
    Game.hoverZone = null;
    UI.renderFloors();
    UI.toast(CFG.FLOORS[f].name + (Grid.floorOpen(Game.state, f) ? '' : ' — še zaprto (zakupi cone z dvigalom)'), Grid.floorOpen(Game.state, f) ? 'win' : 'warn');
    Game.navHome();
    if (Game.ghost) Game.updateGhost(Game.hoverTile || { x: 0, y: 0 });
  };

  /** Vrtenje celotnega resorta za 90° (dir = +1 v smeri urinega kazalca, −1 nasprotno). */
  Game.rotateView = function (dir) {
    R.rotateView(dir);
    Game.state.settings.viewRot = CT.Sprites.rot;
    UI.renderCompass && UI.renderCompass();
    CT.Audio.play('click');
  };

  Game.navFit = function () {
    R.fitTiles(0, 0, CFG.MAP_W, CFG.MAP_H, true);
  };

  const navHold = { dir: null };
  function navStep(dt) {
    const d = navHold.dir;
    if (!d) return;
    const sp = 560 * dt;
    if (d === 'up') R.pan(0, sp);
    else if (d === 'down') R.pan(0, -sp);
    else if (d === 'left') R.pan(sp, 0);
    else if (d === 'right') R.pan(-sp, 0);
    else if (d === 'zin') R.zoomAt(R.w / 2, R.h / 2, 1 + 1.6 * dt);
    else if (d === 'zout') R.zoomAt(R.w / 2, R.h / 2, 1 / (1 + 1.6 * dt));
  }
  function bindNav() {
    const nav = document.getElementById('nav');
    const stop = () => { navHold.dir = null; nav.querySelectorAll('.held').forEach((b) => b.classList.remove('held')); };
    nav.addEventListener('pointerdown', (e) => {
      const b = e.target.closest('[data-hold]');
      if (!b) return;
      e.preventDefault();
      CT.Audio.init();
      navHold.dir = b.dataset.hold;
      b.classList.add('held');
      // kratek klik = en korak
      if (navHold.dir === 'zin') R.zoomAt(R.w / 2, R.h / 2, 1.12);
      else if (navHold.dir === 'zout') R.zoomAt(R.w / 2, R.h / 2, 1 / 1.12);
      else navStep(0.06);
      b.setPointerCapture(e.pointerId);
    });
    nav.addEventListener('pointerup', stop);
    nav.addEventListener('pointercancel', stop);
    window.addEventListener('blur', stop);
  }

  const keys = new Set();
  function keyPan(dt) {
    let dx = 0, dy = 0;
    const sp = 520 * dt;
    if (keys.has('ArrowLeft') || keys.has('a')) dx += sp;
    if (keys.has('ArrowRight') || keys.has('d')) dx -= sp;
    if (keys.has('ArrowUp') || keys.has('w')) dy += sp;
    if (keys.has('ArrowDown')) dy -= sp;
    if (dx || dy) R.pan(dx, dy);
  }

  function tooltipFor(s, mx, my, tile) {
    if (Game.ghost) return null;
    const g = R.guestAt(mx, my);
    Game.hoverGuest = g ? g.id : null;
    if (g) {
      const p = CFG.PROFILES[g.type];
      return '<b>' + p.name + '</b>' + (g.room != null ? ' · hotelski gost' : '') +
        '<br>Bankroll ' + U.money(g.bankroll) + ' (ob prihodu ' + U.money(g.start) + ')' +
        '<br>Razpoloženje ' + Math.round(g.mood) + ' % · Lakota ' + Math.round(Math.min(100, g.hunger)) + ' % · Energija ' + Math.round(Math.max(0, g.energy)) + ' %' +
        '<br><i>' + U.esc(g.status) + '</i>';
    }
    const it = itemAt(s, tile.x, tile.y);
    if (it) {
      const def = CFG.ITEMS[it.type];
      return '<b>' + U.esc(def.name) + '</b><br>' + (it.status ? '<span class="neg">⚠ ' + U.esc(it.status) + '</span>' : it.active ? 'V igri' : 'Klikni za podrobnosti');
    }
    const z = Grid.zoneAt(tile.x, tile.y, Game.viewFloor);
    if (z && s.zones.indexOf(z.id) < 0) {
      const st = Econ.zoneStatus(s, z.id);
      return '<b>' + z.name + '</b><br>' + z.w * z.h + ' polj · ' + U.money(z.cost) + ' · najem ' + U.money(z.rent) + '/uro<br>' + (st.ok ? 'Klikni za zakup' : U.esc(st.reason));
    }
    return null;
  }

  function bindInput(canvas) {
    let down = null;
    const pts = new Map();
    let pinch = null;
    const two = () => { const v = [...pts.values()]; return { d: Math.hypot(v[0].x - v[1].x, v[0].y - v[1].y) || 1, mx: (v[0].x + v[1].x) / 2, my: (v[0].y + v[1].y) / 2 }; };

    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    canvas.addEventListener('pointerdown', (e) => {
      CT.Audio.init();
      canvas.setPointerCapture(e.pointerId);
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size >= 2) {
        // dva prsta: povečava in premik, brez klika
        pinch = two();
        if (down) { down.moved = true; down.painting = false; down.pinched = true; }
        return;
      }
      down = { x: e.clientX, y: e.clientY, button: e.button, moved: false, shift: e.shiftKey, touch: e.pointerType === 'touch' };
      if (Game.paint && e.button === 0) {
        down.painting = true;
        paintAt(R.screenToTile(e.clientX, e.clientY));
      }
    });

    canvas.addEventListener('pointermove', (e) => {
      if (pts.has(e.pointerId)) pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && pts.size >= 2) {
        const n = two();
        R.zoomAt(n.mx, n.my, n.d / pinch.d);
        R.pan(n.mx - pinch.mx, n.my - pinch.my);
        pinch = n;
        if (Game.updateNavZoom) Game.updateNavZoom();
        return;
      }
      if (down && down.pinched) return;
      Game.mouse.x = e.clientX;
      Game.mouse.y = e.clientY;
      if (down && down.painting) {
        const t = R.screenToTile(e.clientX, e.clientY);
        Game.hoverTile = t;
        paintAt(t);
        return;
      }
      if (down) {
        const dx = e.clientX - down.x, dy = e.clientY - down.y;
        if (!down.moved && Math.hypot(dx, dy) > 6) {
          down.moved = true;
          canvas.classList.add('panning');
        }
        if (down.moved) {
          R.pan(e.movementX || dx - (down.lx || 0), e.movementY || dy - (down.ly || 0));
          down.lx = dx;
          down.ly = dy;
        }
      }
      const tile = R.screenToTile(e.clientX, e.clientY);
      Game.hoverTile = tile;
      if (Game.ghost && !UI.mobile && e.pointerType !== 'touch') {
        Game.updateGhost(tile);
        const def = CFG.ITEMS[Game.ghost.type];
        UI.hint('<b>' + U.esc(def.name) + '</b> · ' + (Game.moving ? 'premik' : U.money(def.cost)) + ' · ' +
          (Game.ghost.ok ? '<span class="pos">lahko postaviš</span>' : '<span class="bad">' + U.esc(Game.ghost.reason) + '</span>') +
          ' · <kbd>R</kbd> / smerni gumbi spodaj obrnejo · klik postavi · <kbd>Esc</kbd> / desni klik prekliči');
      }
      if (!Game.flashUntil) {
        const z = Grid.zoneAt(tile.x, tile.y, Game.viewFloor);
        Game.hoverZone = z && Game.state.zones.indexOf(z.id) < 0 && !Game.ghost ? z.id : null;
      }
      UI.tooltip(down && down.moved || e.pointerType === 'touch' ? null : tooltipFor(Game.state, e.clientX, e.clientY, tile), e.clientX, e.clientY);
    });

    const release = (e) => {
      pts.delete(e.pointerId);
      if (pts.size < 2) pinch = null;
    };
    canvas.addEventListener('pointercancel', (e) => { release(e); if (!pts.size) down = null; canvas.classList.remove('panning'); });
    canvas.addEventListener('pointerup', (e) => {
      release(e);
      if (!down) return;
      if (down.pinched) { if (!pts.size) down = null; return; }
      const d = down;
      down = null;
      canvas.classList.remove('panning');
      if (d.painting) { endPaintRun(); return; }
      if (d.moved) return;
      const tile = R.screenToTile(e.clientX, e.clientY);
      if (d.button === 2) {
        if (Game.ghost || Game.paint) Game.cancel();
        else Game.select(null);
        return;
      }
      if (d.button === 0) {
        if (UI.mobile && Game.ghost) {
          // telefon: tap le premakne predogled, potrdi se z gumbom ✓
          Game.ghostTile = tile;
          Game.updateGhost(tile);
          Game.ghostTapped = true;
          UI.renderPlacebar();
          return;
        }
        Game.click(tile, d.shift);
      }
    });

    canvas.addEventListener('pointerleave', () => {
      UI.tooltip(null);
      Game.hoverGuest = null;
    });

    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      R.zoomAt(e.clientX, e.clientY, e.deltaY < 0 ? 1.12 : 1 / 1.12);
    }, { passive: false });

    window.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA')) return;
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      keys.add(k);
      if (k === 'Escape') {
        if (Game.ghost || Game.paint) Game.cancel();
        else if (UI.modalOpen && UI.modalOpen !== 'small') UI.closeModal();
        else if (Game.selected != null) Game.select(null);
        else if (UI.drawer) UI.closeDrawer();
      } else if (k === 'r') Game.rotate(e.shiftKey ? -1 : 1);
      else if (k === ' ') {
        e.preventDefault();
        const s = Game.state.settings;
        if (s.speed > 0) { Game._prevSpeed = s.speed; Game.setSpeed(0); } else Game.setSpeed(Game._prevSpeed || 1);
      } else if (k === '1' || k === '2' || k === '3') Game.setSpeed(+k);
      else if (k === 'b') UI.openDrawer('build');
      else if (k === 'q') Game.rotateView(-1);
      else if (k === 'e') Game.rotateView(1);
      else if (k === 'm') Game.toggleSound();
      else if (k === 'h') Game.navHome();
      else if (k === 'pageup' || k === 'PageUp' || k === '.') Game.setFloor(Game.viewFloor + 1);
      else if (k === 'pagedown' || k === 'PageDown' || k === ',') Game.setFloor(Game.viewFloor - 1);
      else if (k === 'f') Game.navFit();
      else if (k === '+' || k === '=') R.zoomAt(R.w / 2, R.h / 2, 1.15);
      else if (k === '-' || k === '_') R.zoomAt(R.w / 2, R.h / 2, 1 / 1.15);
      else if (k === 'k') { if (UI.modalOpen === 'calendar') UI.closeModal(); else UI.openCalendar(); }
      else if (k === 's' && !keys.has('Control')) { if (UI.modalOpen === 'stats') UI.closeModal(); else UI.openStats(); }
      else if ((k === 'Delete' || k === 'Backspace') && Game.selected != null) UI.actions.sell({ uid: Game.selected });
    });
    window.addEventListener('keyup', (e) => keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key));
    window.addEventListener('blur', () => keys.clear());
  }

  CT.Game = Game;
  window.addEventListener('DOMContentLoaded', Game.boot);
})(window.CT);

