/* =========================================================================
 * CASINO TYCOON — izometrični Canvas renderer: kamera, tla, entitete,
 * gostje, oblački, plavajoči napisi, delci, predogled postavitve, ikone.
 * ========================================================================= */
(function (CT) {
  'use strict';
  const CFG = CT.CFG;
  const U = CT.U;
  const Grid = CT.Grid;
  const S = CT.Sprites;
  const Ev = CT.Events;
  const P = S.P;
  const HW = CFG.TILE_W / 2;
  const HH = CFG.TILE_H / 2;
  let MW = CFG.MAP_W, MH = CFG.MAP_H;

  const R = {
    canvas: null, ctx: null, w: 0, h: 0, dpr: 1,
    cam: { x: 0, y: 0, zoom: 1 },
    time: 0, shake: 0,
    floats: [], particles: [], smoke: [], anim: new Map(), viewFloor: 0,
    floorCache: null, iconCache: {},
    guestScreen: [],
  };

  const KIND_FLOOR = {
    gaming: ['#2a0f2e', '#311236', '#c04a8a'],
    vip: ['#1b1607', '#231c09', '#d4af37'],
    dining: ['#2c1a0e', '#342010', '#e0a050'],
    hotel: ['#101a30', '#142240', '#7fa8ff'],
    lounge: ['#1c2430', '#212b39', '#9ad1d4'],
    wellness: ['#7a5534', '#6c4a2d', '#f2d49b'],
    arena: ['#121a2e', '#0f1627', '#2f8cff'],
  };

  /* ------------------------- Kamera ------------------------- */

  R.init = function (canvas) {
    R.canvas = canvas;
    R.ctx = canvas.getContext('2d');
    R.resize();
    window.addEventListener('resize', R.resize);
    R.cam.zoom = U.clamp(Math.min(R.w / 900, R.h / 620), 0.7, 1.35);
    R.centerOn(8.5, 7);

    // napisi nad napravami: »all« = vsi zneski, »big« = le zelo veliki dobitki
    // Izklop napisov se odklene na ravni 2; meja »zelo velikega« dobitka raste z ravnjo.
    R.bigThreshold = function (s) {
      const lvl = CT.State.unlockLevel(s);
      return lvl >= 5 ? 100000 : lvl >= 4 ? 50000 : lvl >= 3 ? 20000 : 10000;
    };
    R.floatsBig = function () {
      const s = CT.Game && CT.Game.state;
      return !!(s && s.settings.floatMode === 'big' && CT.State.unlockLevel(s) >= 2);
    };
    const allFloats = () => !R.floatsBig();
    Ev.on('float', (f) => allFloats() && R.floats.push({ floor: f.floor || 0, x: f.x, y: f.y, z: f.z || 40, text: f.text, color: f.color || '#fff', t: 0, life: f.life || 2.4, size: f.size || 13 }));
    Ev.on('itemFloat', (e) => {
      if (!allFloats()) return;
      const fp = Grid.fp(e.item);
      R.floats.push({
        floor: e.item.floor || 0,
        x: fp.x + fp.w / 2, y: fp.y + fp.h / 2, z: 64, t: 0, life: 2.6, size: 12,
        text: U.money(e.value, { sign: true }), color: e.value >= 0 ? '#5dff9e' : '#ff6b7a',
      });
    });
    Ev.on('bigwin', (e) => {
      e.item._flash = R.time + (e.amount >= 1000 ? 4 : 2.2);
      const fp = Grid.fp(e.item);
      const big = e.amount >= 1000;
      if ((e.item.floor || 0) !== R.viewFloor) return;
      if (!allFloats() && e.amount < R.bigThreshold(CT.Game.state)) return;
      R.burst(fp.x + fp.w / 2, fp.y + fp.h / 2, 60, big ? 26 : 10, '#ffd34d');
      if (e.amount < 150) return;
      R.floats.push({
        floor: e.item.floor || 0,
        x: fp.x + fp.w / 2, y: fp.y + fp.h / 2, z: 80, t: 0, life: 3.2, size: big ? 16 : 13,
        text: U.money(-e.amount, { sign: true }) + ' ' + (e.label || 'BIG WIN').toUpperCase(), color: '#ffcf4d',
      });
    });
    Ev.on('jackpot', (e) => {
      e.item._flash = R.time + 10;
      const fp = Grid.fp(e.item);
      if ((e.item.floor || 0) !== R.viewFloor) return;
      if (!allFloats() && e.amount < R.bigThreshold(CT.Game.state)) return;
      R.burst(fp.x + fp.w / 2, fp.y + fp.h / 2, 80, 90, '#ffd34d');
      R.burst(fp.x + fp.w / 2, fp.y + fp.h / 2, 80, 40, '#ff4fa3');
      R.shake = 14;
    });
  };

  R.resize = function () {
    const dev = window.devicePixelRatio || 1;
    const touch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    R.dpr = R.quality === 'std' ? 1 : Math.min(touch ? 2 : 2.5, dev);
    R.w = window.innerWidth;
    R.h = window.innerHeight;
    R.canvas.width = Math.round(R.w * R.dpr);
    R.canvas.height = Math.round(R.h * R.dpr);
    R.canvas.style.width = R.w + 'px';
    R.canvas.style.height = R.h + 'px';
  };

  /** Po zamenjavi lokacije: nova velikost tlorisa, predpomnilnik tal se zavrže. */
  R.setMap = function () {
    MW = CFG.MAP_W; MH = CFG.MAP_H;
    R.floorCache = {};
    R.anim && R.anim.clear();
  };

  /** Mehak premik kamere do cilja (uporablja navigacijski panel). */
  R.flyTo = function (x, y, zoom) {
    R.camTarget = { x, y, zoom };
  };

  /** Prilagodi pogled, da je pravokotnik polj v celoti viden (z robom za vmesnik). */
  R.fitTiles = function (x0, y0, x1, y1, animate, maxZoom) {
    const pts = [P(x0, y0, 0), P(x1, y0, 0), P(x1, y1, 0), P(x0, y1, 0)];
    const minX = Math.min(...pts.map((p) => p[0])), maxX = Math.max(...pts.map((p) => p[0]));
    const minY = Math.min(...pts.map((p) => p[1])) - 70, maxY = Math.max(...pts.map((p) => p[1]));
    const I = R.inset || { l: 100, t: 80, r: 100, b: 110 };
    const availW = Math.max(160, R.w - I.l - I.r), availH = Math.max(160, R.h - I.t - I.b);
    const zoom = U.clamp(Math.min(availW / (maxX - minX), availH / (maxY - minY)), 0.45, maxZoom || 2.4);
    const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
    const x = I.l + availW / 2 - cx * zoom;
    const y = I.t + availH / 2 - cy * zoom;
    if (animate) R.flyTo(x, y, zoom);
    else { R.cam.x = x; R.cam.y = y; R.cam.zoom = zoom; }
  };

  /** Zaklenjena kamera: resort ne more odplavati iz pogleda, oddaljitev se ustavi pri celem tlorisu. */
  R.clampCam = function () {
    const I = R.inset || { l: 100, t: 80, r: 100, b: 110 };
    const cs = [P(0, 0, 0), P(MW, 0, 0), P(MW, MH, 0), P(0, MH, 0)];
    const mapW = Math.max(...cs.map((c) => c[0])) - Math.min(...cs.map((c) => c[0]));
    const mapH = Math.max(...cs.map((c) => c[1])) - Math.min(...cs.map((c) => c[1])) + 70;
    const availW = Math.max(160, R.w - I.l - I.r), availH = Math.max(160, R.h - I.t - I.b);
    const minZoom = Math.max(0.45, Math.min(availW / mapW, availH / mapH) * 0.85);
    const vx = I.l + availW / 2, vy = I.t + availH / 2;
    if (R.cam.zoom < minZoom) {
      // pomanjšaj okoli središča pogleda
      const f = minZoom / R.cam.zoom;
      R.cam.x = vx - (vx - R.cam.x) * f;
      R.cam.y = vy - (vy - R.cam.y) * f;
      R.cam.zoom = minZoom;
    }
    // središče pogleda mora ostati nad tlorisom
    const t = R.screenToTile(vx, vy);
    const cx = U.clamp(t.fx, -3, MW + 3), cy = U.clamp(t.fy, -3, MH + 3);
    if (cx !== t.fx || cy !== t.fy) {
      const p = P(cx, cy, 0);
      R.cam.x = vx - p[0] * R.cam.zoom;
      R.cam.y = vy - p[1] * R.cam.zoom;
    }
  };

  R.centerOn = function (tx, ty) {
    const p = P(tx, ty, 0);
    R.cam.x = R.w / 2 - p[0] * R.cam.zoom;
    R.cam.y = R.h / 2 - p[1] * R.cam.zoom;
  };

  R.pan = function (dx, dy) {
    R.camTarget = null;
    R.cam.x += dx;
    R.cam.y += dy;
  };

  R.zoomAt = function (mx, my, factor) {
    R.camTarget = null;
    const z0 = R.cam.zoom;
    const z1 = U.clamp(z0 * factor, 0.45, 2.4);
    R.cam.x = mx - ((mx - R.cam.x) * z1) / z0;
    R.cam.y = my - ((my - R.cam.y) * z1) / z0;
    R.cam.zoom = z1;
  };

  R.screenToWorld = (mx, my) => [(mx - R.cam.x) / R.cam.zoom, (my - R.cam.y) / R.cam.zoom];
  R.worldToScreen = (wx, wy) => [wx * R.cam.zoom + R.cam.x, wy * R.cam.zoom + R.cam.y];

  R.screenToTile = function (mx, my) {
    const w = R.screenToWorld(mx, my);
    const vx = (w[0] / HW + w[1] / HH) / 2;
    const vy = (w[1] / HH - w[0] / HW) / 2;
    const [fx, fy] = S.unrotXY(vx, vy);
    return { fx, fy, x: Math.floor(fx), y: Math.floor(fy) };
  };

  /** Gost pod kazalcem (za opis). */
  R.guestAt = function (mx, my) {
    let best = null, bd = 14 * 14;
    for (const e of R.guestScreen) {
      const dx = e.sx - mx, dy = e.sy - 14 * R.cam.zoom - my;
      const d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = e.g; }
    }
    return best;
  };

  R.burst = function (tx, ty, z, n, color) {
    const p = P(tx, ty, z);
    for (let i = 0; i < n; i++) {
      const a = U.rand(0, Math.PI * 2);
      const sp = U.rand(40, 170);
      R.particles.push({
        x: p[0], y: p[1], vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.6 - U.rand(80, 200),
        life: U.rand(0.9, 1.7), t: 0, r: U.rand(2, 3.6), color: U.chance(0.25) ? '#fff6c2' : color,
      });
    }
  };

  /* ------------------------- Tla (predpomnjena) ------------------------- */

  function floorExtent() {
    const cs = [P(0, 0, 0), P(MW, 0, 0), P(MW, MH, 0), P(0, MH, 0)];
    return {
      left: Math.min(...cs.map((c) => c[0])) - 3 * HW,
      right: Math.max(...cs.map((c) => c[0])) + 3 * HW,
      top: Math.min(...cs.map((c) => c[1])) - 70,
      bottom: Math.max(...cs.map((c) => c[1])) + 5 * HH,
    };
  }

  /** Predpomnilnik tal: majhen tloris = ena slika, velika lokacija = ploščice, ki se rišejo po potrebi. */
  function buildFloor(s, f) {
    const ex = floorExtent();
    const big = ex.right - ex.left > 1800 || ex.bottom - ex.top > 1000;
    const fc = { ver: floorVer(s, f), f, ex, big, chunks: {}, s };
    if (!big) {
      fc.sc = R.quality === 'std' ? 1.5 : Math.min(3, Math.max(2, R.dpr * 1.25));
      fc.cw = ex.right - ex.left; fc.ch = ex.bottom - ex.top;
      fc.cols = 1; fc.rows = 1;
      fc.chunks['0:0'] = makeChunk(fc, 0, 0);
    } else {
      fc.sc = bigScale();
      fc.cw = 1100; fc.ch = 700;
      fc.cols = Math.ceil((ex.right - ex.left) / fc.cw);
      fc.rows = Math.ceil((ex.bottom - ex.top) / fc.ch);
    }
    return fc;
  }

  /** Ločljivost tal pri velikih lokacijah glede na povečavo (da pomnilnik ostane omejen). */
  function bigScale() {
    const z = R.cam.zoom, q = R.quality === 'std' ? 0.75 : 1;
    return (z < 0.7 ? 1 : z < 1.1 ? 1.5 : 2) * q;
  }

  /** v4.9: takoj sprosti pomnilnik ploščic tal (Safari/Chrome na telefonu sicer hitro presežeta omejitev). */
  function freeFloor(cache) {
    if (!cache || typeof cache !== 'object') return;
    for (const k in cache) {
      const c = cache[k];
      if (c && c.chunks) for (const j in c.chunks) { const ch = c.chunks[j]; if (ch && ch.cv) { ch.cv.width = 0; ch.cv.height = 0; } }
    }
  }
  R.freeFloor = freeFloor;
  R.releaseMemory = function () {
    freeFloor(R.floorCache);
    R.floorCache = {};
    if (S.clearFaceCache) S.clearFaceCache();
    if (S.Bake) S.Bake.clear();
  };
  function makeChunk(fc, i, j) {
    const ex = fc.ex;
    const l = ex.left + i * fc.cw, t = ex.top + j * fc.ch;
    const r = fc.cols === 1 ? ex.right : Math.min(ex.right, l + fc.cw + 4);
    const b = fc.rows === 1 ? ex.bottom : Math.min(ex.bottom, t + fc.ch + 4);
    const sc = fc.sc;
    const cv = document.createElement('canvas');
    cv.width = Math.ceil((r - l) * sc);
    cv.height = Math.ceil((b - t) * sc);
    const ctx = cv.getContext('2d');
    ctx.setTransform(sc, 0, 0, sc, -l * sc, -t * sc);
    paintFloor(ctx, fc.s, fc.f, fc.big ? { l, t, r, b } : null);
    return { cv, left: l, top: t, w: cv.width / sc, h: cv.height / sc };
  }

  function paintFloor(ctx, s, f, rect) {
    const roof = CFG.FLOORS[f].theme === 'roof';
    // ali polje (x, y) seže v izrezek, ki ga rišemo (zidovi segajo do 60 px nad polje)
    const tvis = !rect ? () => true : (x, y) => {
      const c = P(x + 0.5, y + 0.5);
      return c[0] + HW >= rect.l - 6 && c[0] - HW <= rect.r + 6 && c[1] + HH + 6 >= rect.t && c[1] - HH - 66 <= rect.b;
    };
    // podlaga parcele
    S.poly(ctx, [P(-0.6, -0.6), P(MW + 0.6, -0.6), P(MW + 0.6, MH + 0.6), P(-0.6, MH + 0.6)], roof ? '#16202c' : f ? '#0d1220' : '#0b0e17', 'rgba(255,255,255,0.05)', 1);
    // rdeča preproga pred vhodom
    const E = CFG.ENTRANCE;
    for (let k = 1; k <= 3 && f === 0; k++) {
      S.poly(ctx, [P(E.x + 0.1, E.y + k), P(E.x + 0.9, E.y + k), P(E.x + 0.9, E.y + k + 1), P(E.x + 0.1, E.y + k + 1)], '#7a0f1f', '#d4af37', 0.7);
    }

    // v5.3: teksture tal — polja iste teksture v eni poti (tepih, marmor, parket …)
    const groups = {};
    const arenaT = [];
    const own = [];
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
      if (!tvis(x, y)) continue;
      const z = Grid.zoneAt(x, y, f);
      const owned = Grid.owned(s, x, y, f);
      const pts = [P(x, y), P(x + 1, y), P(x + 1, y + 1), P(x, y + 1)];
      if (owned) {
        own.push([x, y]);
        const tile = CT.Tiles ? CT.Tiles.at(s, f, x, y) : null;
        const key = tile ? 't:' + tile : 'k:' + z.kind;
        if (CT.Tex && CT.Tex.has(key)) (groups[key] || (groups[key] = [])).push([x, y]);
        else if (tile) CT.Tiles.draw(ctx, tile, x, y, pts);
        else { const pal = KIND_FLOOR[z.kind]; S.poly(ctx, pts, (x + y) % 2 ? pal[0] : pal[1], 'rgba(255,255,255,0.035)', 0.6); }
        if (!tile && z.kind === 'arena') arenaT.push([x, y]);
      } else if (z) {
        S.poly(ctx, pts, (x + y) % 2 ? '#10131c' : '#0e1119', 'rgba(255,255,255,0.03)', 0.5);
        const a = P(x, y + 1), b = P(x + 1, y);
        ctx.strokeStyle = 'rgba(255,255,255,0.025)';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
      }
    }
    for (const key in groups) CT.Tex.fillTiles(ctx, key, groups[key]);
    // komaj vidna mreža polj (pomaga pri postavljanju, ne kvari tepiha)
    if (own.length) {
      ctx.beginPath();
      for (const t of own) { const a = P(t[0], t[1]), b = P(t[0] + 1, t[1]), d = P(t[0], t[1] + 1); ctx.moveTo(d[0], d[1]); ctx.lineTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); }
      ctx.strokeStyle = 'rgba(255,255,255,0.035)'; ctx.lineWidth = 0.6; ctx.stroke();
    }
    for (const [x, y] of arenaT) {
      // kinodvorana: stopničaste vrste z LED lučkami ob prehodih
      if (y % 2 === 0) {
        ctx.strokeStyle = 'rgba(120,170,255,0.18)'; ctx.lineWidth = 1.2;
        line(ctx, P(x, y), P(x + 1, y));
      }
      if (x % 4 === 0) {
        const c = P(x + 0.08, y + 0.5);
        ctx.fillStyle = 'rgba(80,160,255,0.75)';
        ctx.beginPath(); ctx.ellipse(c[0], c[1], 1.4, 0.8, 0, 0, Math.PI * 2); ctx.fill();
      }
    }

    // obrobe con
    CFG.ZONES.forEach((z) => {
      if ((z.floor || 0) !== f) return;
      const own = s.zones.indexOf(z.id) >= 0;
      S.poly(ctx, [P(z.x, z.y), P(z.x + z.w, z.y), P(z.x + z.w, z.y + z.h), P(z.x, z.y + z.h)], null,
        own ? 'rgba(212,175,55,0.22)' : 'rgba(255,255,255,0.08)', own ? 1.2 : 0.8);
    });

    // v5.3: imena con na tleh (kot vtkan napis v tepih, ob sprednjem robu cone)
    if (s.settings && s.settings.zoneLabels !== false) zoneLabels(ctx, s, f, rect);

    // zadnje stene (S in Z rob zakupljenega prostora)
    const arena = CFG.FLOORS[f].theme === 'arena';
    const WALL = roof ? 16 : arena ? 58 : 44;
    // stene stojijo na robovih, ki so v trenutnem pogledu »zadaj« (zgoraj levo/desno)
    const Pv = S.Pv;
    const OFF = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };
    const DIRS = ['N', 'E', 'S', 'W'];
    const worldDir = (vd) => DIRS[(DIRS.indexOf(vd) - S.rot + 4) % 4];
    const open = (x, y, wd) => {
      if (f === 0 && x === E.x && y === E.y && wd === 'S') return true; // vhod
      const o = OFF[wd];
      return Grid.owned(s, x + o[0], y + o[1], f);
    };
    const vtile = (x, y) => { const c = S.rotXY(x + 0.5, y + 0.5); return [c[0] - 0.5, c[1] - 0.5]; };
    // v5.3: senca ob vznožju sten in topli krogi svetlobe stenskih svetilk na tleh
    if (!roof) {
      for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
        if (!Grid.owned(s, x, y, f) || !tvis(x, y)) continue;
        const [vx, vy] = vtile(x, y);
        const bn = !open(x, y, worldDir('N')), bw = !open(x, y, worldDir('W'));
        if (bn) floorShade(ctx, Pv(vx, vy), Pv(vx + 1, vy), Pv(vx + 1, vy + 0.45), Pv(vx, vy + 0.45), !arena && vx % 2 === 0 ? Pv(vx + 0.5, vy + 0.32) : null);
        if (bw) floorShade(ctx, Pv(vx, vy), Pv(vx, vy + 1), Pv(vx + 0.45, vy + 1), Pv(vx + 0.45, vy), !arena && vy % 2 === 0 ? Pv(vx + 0.32, vy + 0.5) : null);
      }
    }
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
      if (!Grid.owned(s, x, y, f) || !tvis(x, y)) continue;
      const z = Grid.zoneAt(x, y, f);
      const neon = KIND_FLOOR[z.kind][2];
      const [vx, vy] = vtile(x, y);
      const backN = !open(x, y, worldDir('N')), backW = !open(x, y, worldDir('W'));
      const nA = Pv(vx, vy), nB = Pv(vx + 1, vy), wB = Pv(vx, vy + 1);
      if (roof) {
        if (backN) glassRail(ctx, nA, nB);
        if (backW) glassRail(ctx, nA, wB);
        continue;
      }
      if (arena) {
        if (backN) arenaWall(ctx, nA, nB, WALL, '#121827', '#1a2236', vx);
        if (backW) arenaWall(ctx, nA, wB, WALL, '#0f1422', '#161d2e', vy);
        continue;
      }
      if (backN) wall(ctx, nA, nB, WALL, '#1d1626', '#251b30', neon, vx);
      if (backW) wall(ctx, nA, wB, WALL, '#17121f', '#1f1829', neon, vy);
    }
    // sprednji robovi — svetleča letvica (na strehi steklena ograja)
    ctx.lineWidth = 2;
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
      if (!Grid.owned(s, x, y, f) || !tvis(x, y)) continue;
      ctx.strokeStyle = roof ? 'rgba(190,230,255,0.6)' : 'rgba(212,175,55,0.55)';
      const [vx, vy] = vtile(x, y);
      if (!open(x, y, worldDir('S'))) line(ctx, Pv(vx, vy + 1), Pv(vx + 1, vy + 1));
      if (!open(x, y, worldDir('E'))) line(ctx, Pv(vx + 1, vy), Pv(vx + 1, vy + 1));
    }
    // vhodna preproga
    if (f === 0) S.poly(ctx, [P(E.x + 0.1, E.y + 0.1), P(E.x + 0.9, E.y + 0.1), P(E.x + 0.9, E.y + 1), P(E.x + 0.1, E.y + 1)], '#8a1426', '#d4af37', 0.8);
    // ploščad dvigala
    if (Grid.liftOn(s, f)) {
      const L = CFG.ELEVATOR;
      S.poly(ctx, [P(L.x + 0.06, L.y + 0.06), P(L.x + 0.94, L.y + 0.06), P(L.x + 0.94, L.y + 0.94), P(L.x + 0.06, L.y + 0.94)], '#2a2f3d', '#d4af37', 1.2);
      S.poly(ctx, [P(L.x + 0.3, L.y + 0.3), P(L.x + 0.7, L.y + 0.3), P(L.x + 0.7, L.y + 0.7), P(L.x + 0.3, L.y + 0.7)], 'rgba(245,197,107,0.18)', null);
    }

  }

  function floorVer(s, f) {
    return (s.loc || 'base') + ':' + f + ':' + S.rot + ':' + s._gridVer + ':' + s.zones.length + ':' + (s._tileVer || 0) + ':' + (s.settings && s.settings.zoneLabels === false ? 0 : 1);
  }

  /** Napis cone na tleh: besedilo leži v ravnini tal vzdolž sprednjega roba (v pogledu). */
  function zoneLabels(ctx, s, f, rect) {
    CFG.ZONES.forEach((zn) => {
      if ((zn.floor || 0) !== f || s.zones.indexOf(zn.id) < 0 || zn.w < 3 || zn.h < 2) return;
      const v = S.vrect({ x: zn.x, y: zn.y, w: zn.w, h: zn.h });
      // v pogledu: daljša stranica določi smer napisa (vzdolž vx ali vy)
      const alongX = v.w >= v.h;
      const len = alongX ? v.w : v.h;
      const o = alongX ? S.Pv(v.x + 0.5, v.y + v.h - 0.25, 0) : S.Pv(v.x + v.w - 0.25, v.y + v.h - 0.5, 0);
      if (rect) {
        const e = alongX ? S.Pv(v.x + v.w, v.y + v.h, 0) : S.Pv(v.x + v.w, v.y, 0);
        if (Math.max(o[0], e[0]) < rect.l - 40 || Math.min(o[0], e[0]) > rect.r + 40 || Math.max(o[1], e[1]) < rect.t - 40 || Math.min(o[1], e[1]) > rect.b + 40) return;
      }
      const name = String(CT.I18n.t(zn.name)).toUpperCase();
      ctx.save();
      // os x napisa = smer vzdolž roba, os y = proti gledalcu (v ravnini tal)
      if (alongX) ctx.transform(HW, HH, -HW, HH, o[0], o[1]);
      else ctx.transform(HW, -HH, HW, HH, o[0], o[1]);
      ctx.scale(1 / 40, 1 / 40);
      ctx.font = '700 20px "Playfair Display", Georgia, serif';
      const w = ctx.measureText(name).width;
      const maxW = (len - 1) * 40;
      if (w > maxW) { const k = maxW / w; ctx.scale(k, k); }
      ctx.textBaseline = 'alphabetic';
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillText(name, 1.2, 1.2);
      ctx.fillStyle = 'rgba(245,197,107,0.34)';
      ctx.fillText(name, 0, 0);
      ctx.restore();
    });
  }

  function glassRail(ctx, a, b) {
    const h = 16;
    S.poly(ctx, [a, b, [b[0], b[1] - h], [a[0], a[1] - h]], 'rgba(170,220,255,0.16)', 'rgba(200,235,255,0.35)', 0.6);
    ctx.strokeStyle = '#c9d6df';
    ctx.lineWidth = 1.4;
    line(ctx, [a[0], a[1] - h], [b[0], b[1] - h]);
  }

  function line(ctx, a, b) {
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
  }

  /** Stena arene: akustični paneli, modri LED trak, reflektorji. */
  function arenaWall(ctx, a, b, h, c1, c2, idx) {
    const g = ctx.createLinearGradient(0, a[1] - h, 0, a[1]);
    g.addColorStop(0, c2); g.addColorStop(1, c1);
    S.poly(ctx, [a, b, [b[0], b[1] - h], [a[0], a[1] - h]], g, 'rgba(0,0,0,0.35)', 0.6);
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1;
    for (let k = 1; k < 4; k++) {
      const t = k / 4;
      const x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t;
      line(ctx, [x, y - 4], [x, y - h * 0.82]);
    }
    ctx.strokeStyle = '#2f8cff'; ctx.globalAlpha = 0.7; ctx.lineWidth = 1.4;
    line(ctx, [a[0], a[1] - h * 0.86], [b[0], b[1] - h * 0.86]);
    ctx.globalAlpha = 0.35; ctx.lineWidth = 3;
    line(ctx, [a[0], a[1] - 2], [b[0], b[1] - 2]);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#39d353'; ctx.lineWidth = 1;
    line(ctx, [a[0], a[1] - h], [b[0], b[1] - h]);
    if (idx % 3 === 0) {
      const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2 - h * 0.93;
      ctx.fillStyle = '#d9e4ff';
      ctx.beginPath(); ctx.arc(mx, my, 2.2, 0, Math.PI * 2); ctx.fill();
      const gr = ctx.createRadialGradient(mx, my + 10, 0, mx, my + 10, 26);
      gr.addColorStop(0, 'rgba(200,220,255,0.25)'); gr.addColorStop(1, 'rgba(200,220,255,0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(mx - 2, my); ctx.lineTo(mx - 18, my + 36); ctx.lineTo(mx + 18, my + 36); ctx.lineTo(mx + 2, my); ctx.fill();
    }
  }

  /** Senca ob steni (pas od roba proti notranjosti) in topel krog svetilke. */
  function floorShade(ctx, a, b, c, d, lamp) {
    const m0 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], m1 = [(c[0] + d[0]) / 2, (c[1] + d[1]) / 2];
    const g = ctx.createLinearGradient(m0[0], m0[1], m1[0], m1[1]);
    g.addColorStop(0, 'rgba(0,0,0,0.42)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    S.poly(ctx, [a, b, c, d], g, null);
    if (lamp) {
      const gr = ctx.createRadialGradient(lamp[0], lamp[1], 0, lamp[0], lamp[1], 30);
      gr.addColorStop(0, 'rgba(255,205,130,0.20)'); gr.addColorStop(1, 'rgba(255,205,130,0)');
      ctx.save();
      ctx.translate(lamp[0], lamp[1]); ctx.scale(1, 0.5); ctx.translate(-lamp[0], -lamp[1]);
      ctx.fillStyle = gr;
      ctx.beginPath(); ctx.arc(lamp[0], lamp[1], 30, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }

  /** v5.3: stena z lesenim opažem, letvami, tapeto, zlatim vencem in stenskimi svetilkami. */
  function wall(ctx, a, b, h, c1, c2, neon, idx) {
    const at = (t, z) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - z];
    const g = ctx.createLinearGradient(0, a[1] - h, 0, a[1]);
    g.addColorStop(0, c2);
    g.addColorStop(1, c1);
    S.poly(ctx, [a, b, [b[0], b[1] - h], [a[0], a[1] - h]], g, 'rgba(0,0,0,0.3)', 0.6);
    // tapeta: tanke navpične proge
    ctx.strokeStyle = 'rgba(255,255,255,0.035)'; ctx.lineWidth = 0.8;
    ctx.beginPath();
    for (let k = 1; k < 8; k++) { const p = at(k / 8, h * 0.4), q = at(k / 8, h * 0.9); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); }
    ctx.stroke();
    // spodnji opaž s polji
    const wz = h * 0.36;
    const wg = ctx.createLinearGradient(0, a[1] - wz, 0, a[1]);
    wg.addColorStop(0, '#2a1d14'); wg.addColorStop(1, '#140d08');
    S.poly(ctx, [a, b, at(1, wz), at(0, wz)], wg, null);
    ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 0.7;
    for (let k = 0; k < 2; k++) {
      const t0 = k / 2 + 0.06, t1 = (k + 1) / 2 - 0.06;
      S.poly(ctx, [at(t0, 3), at(t1, 3), at(t1, wz - 3), at(t0, wz - 3)], 'rgba(255,255,255,0.03)', 'rgba(0,0,0,0.45)', 0.7);
      ctx.strokeStyle = 'rgba(255,220,170,0.12)';
      ctx.beginPath(); const p = at(t0, wz - 3), q = at(t1, wz - 3); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.stroke();
    }
    // letev (dado) in venec
    ctx.strokeStyle = '#b8932f'; ctx.lineWidth = 1.3;
    line(ctx, at(0, wz), at(1, wz));
    S.poly(ctx, [at(0, h), at(1, h), at(1, h - 4), at(0, h - 4)], 'rgba(0,0,0,0.35)', null);
    ctx.strokeStyle = '#d4af37';
    ctx.lineWidth = 1.6;
    line(ctx, [a[0], a[1] - h], [b[0], b[1] - h]);
    ctx.strokeStyle = 'rgba(255,240,200,0.5)'; ctx.lineWidth = 0.6;
    line(ctx, at(0, h - 4), at(1, h - 4));
    // neonski trak
    ctx.strokeStyle = neon;
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = 1.2;
    line(ctx, at(0, h * 0.7), at(1, h * 0.7));
    ctx.globalAlpha = 1;
    if (idx % 2 === 0) {
      // stenska svetilka: medeninast nosilec, senčnik in topel sij navzgor in navzdol
      const m = at(0.5, h * 0.6);
      const gr = ctx.createRadialGradient(m[0], m[1], 0, m[0], m[1], 22);
      gr.addColorStop(0, 'rgba(255,215,150,0.5)');
      gr.addColorStop(1, 'rgba(255,215,150,0)');
      ctx.fillStyle = gr;
      ctx.beginPath(); ctx.arc(m[0], m[1], 22, 0, Math.PI * 2); ctx.fill();
      const cone = ctx.createLinearGradient(0, m[1], 0, m[1] - 16);
      cone.addColorStop(0, 'rgba(255,220,160,0.28)'); cone.addColorStop(1, 'rgba(255,220,160,0)');
      ctx.fillStyle = cone;
      ctx.beginPath(); ctx.moveTo(m[0] - 2.5, m[1] - 2); ctx.lineTo(m[0] - 9, m[1] - 16); ctx.lineTo(m[0] + 9, m[1] - 16); ctx.lineTo(m[0] + 2.5, m[1] - 2); ctx.fill();
      ctx.fillStyle = '#c9a24a';
      ctx.fillRect(m[0] - 0.8, m[1], 1.6, 5);
      ctx.beginPath(); ctx.moveTo(m[0] - 3.2, m[1] + 1); ctx.lineTo(m[0] + 3.2, m[1] + 1); ctx.lineTo(m[0] + 2.2, m[1] - 3.5); ctx.lineTo(m[0] - 2.2, m[1] - 3.5); ctx.closePath();
      ctx.fillStyle = '#ffe2a8'; ctx.fill();
    }
  }

  /* ------------------------- Pogled naprave ------------------------- */

  function viewFor(s, it, gmap, dt) {
    const def = CFG.ITEMS[it.type];
    let a = R.anim.get(it.uid);
    if (!a) { a = { a: U.rand(0, 6), b: 0 }; R.anim.set(it.uid, a); }
    const spinning = it.active;
    a.a += dt * (spinning ? 1.7 : 0.25);
    a.b -= dt * (spinning ? 4.2 : 0.6);
    const occ = it.seats.map((id) => {
      const g = id != null ? gmap.get(id) : null;
      return !!g && (g.state === 'play' || g.state === 'eat');
    });
    let dealer = 'none';
    if (def.needsDealer && it.dealer) {
      const st = CT.State.staff(s, it.dealer);
      dealer = st && st.breakLeft <= 0 && !s.unpaid ? 'ok' : 'break';
    }
    let busy = false;
    if (it.type === 'kitchen') busy = s.guests.some((g) => g.state === 'eat');
    let sleeping = false;
    if (def.group === 'hotel' && it.seats.length) {
      const g = it.seats[0] != null ? gmap.get(it.seats[0]) : null;
      sleeping = !!g && g.state === 'sleep';
    }
    return {
      t: R.time + it.uid * 0.37, active: it.active, occ, dealer, ok: !it.status, busy, sleeping, level: it.level || 1,
      last: it.last, pool: def.jackpot && def.jackpot.network ? CT.Sim.wapPool(s) : it.pool, anim: a, flash: it._flash ? Math.max(0, it._flash - R.time) : 0,
    };
  }

  /* ------------------------- Glavno risanje ------------------------- */

  R.draw = function (s, dt, game) {
    const ctx = R.ctx;
    if (S.resetFaceBudget) S.resetFaceBudget();
    R.time += dt;
    const dpr = R.dpr;

    // ozadje: noč/dan
    const hour = (s.clock % 1440) / 60;
    const day = Math.max(0, Math.cos(((hour - 13) / 24) * Math.PI * 2));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.drawImage(screenLayer('bg' + (day > 0.3 ? 1 : 0), (c, w, h) => {
      const bg = c.createRadialGradient(w / 2, h * 0.45, 50, w / 2, h / 2, Math.max(w, h) * 0.8);
      bg.addColorStop(0, day > 0.3 ? '#1c2440' : '#141a33');
      bg.addColorStop(1, day > 0.3 ? '#0a0e1c' : '#04050b');
      c.fillStyle = bg;
      c.fillRect(0, 0, w, h);
    }), 0, 0, R.w, R.h);
    const VF0 = game.viewFloor || 0;
    if (CFG.FLOORS[VF0].theme === 'roof') drawSky(ctx, day);
    else drawBokeh(ctx, VF0);

    if (R.camTarget) {
      const k = 1 - Math.pow(0.0015, dt);
      const tg = R.camTarget;
      R.cam.x += (tg.x - R.cam.x) * k;
      R.cam.y += (tg.y - R.cam.y) * k;
      R.cam.zoom += (tg.zoom - R.cam.zoom) * k;
      if (Math.abs(tg.x - R.cam.x) < 0.5 && Math.abs(tg.y - R.cam.y) < 0.5 && Math.abs(tg.zoom - R.cam.zoom) < 0.002) {
        R.cam.x = tg.x; R.cam.y = tg.y; R.cam.zoom = tg.zoom; R.camTarget = null;
      }
    } else R.clampCam();
    let sx = 0, sy = 0;
    if (R.shake > 0) {
      sx = U.rand(-R.shake, R.shake);
      sy = U.rand(-R.shake, R.shake);
      R.shake = Math.max(0, R.shake - dt * 30);
    }
    const z = R.cam.zoom;
    ctx.setTransform(dpr * z, 0, 0, dpr * z, dpr * (R.cam.x + sx), dpr * (R.cam.y + sy));
    // v5.2: peka — merilo pogleda (izbira stopnje povečave) in proračun novih pek na sličico
    S.viewCtx = ctx;
    S.viewScale = dpr * z;
    S.viewMat = { a: dpr * z, e: dpr * (R.cam.x + sx), f: dpr * (R.cam.y + sy) };
    if (S.Bake) S.Bake.frame(S.viewScale, performance.now());

    // tla izbranega nadstropja
    const VF = game.viewFloor || 0;
    R.viewFloor = VF;
    if (!R.floorCache || typeof R.floorCache !== 'object' || R.floorCache.cv) R.floorCache = {};
    if (!R.floorCache[VF] || R.floorCache[VF].ver !== floorVer(s, VF)) { freeFloor(R.floorCache); R.floorCache = {}; R.floorCache[VF] = buildFloor(s, VF); }
    let fc = R.floorCache[VF];
    if (fc.big) {
      // velika lokacija: ločljivost tal sledi povečavi (z zamikom, da pinch-zoom ne utripa)
      const want = bigScale();
      if (want !== fc.sc) {
        fc.scWant = want;
        fc.scT = (fc.scT || 0) + dt;
        if (fc.scT > 0.45) { freeFloor(R.floorCache); R.floorCache = {}; R.floorCache[VF] = fc = buildFloor(s, VF); }
      } else fc.scT = 0;
    }
    if (!fc.big) {
      const ch = fc.chunks['0:0'];
      ctx.drawImage(ch.cv, ch.left, ch.top, ch.w, ch.h);
    } else {
      const a = R.screenToWorld(0, 0), b = R.screenToWorld(R.w, R.h);
      const ex = fc.ex;
      const i0 = Math.max(0, Math.floor((a[0] - ex.left) / fc.cw)), i1 = Math.min(fc.cols - 1, Math.floor((b[0] - ex.left) / fc.cw));
      const j0 = Math.max(0, Math.floor((a[1] - ex.top) / fc.ch)), j1 = Math.min(fc.rows - 1, Math.floor((b[1] - ex.top) / fc.ch));
      const keep = new Set();
      let built = 0;
      // v4.9: največ 2 novi ploščici na sličico (prej vse naenkrat → zastoj ob vrtenju)
      const need = [];
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const k = i + ':' + j;
        keep.add(k);
        if (!fc.chunks[k]) need.push([i, j, k]);
      }
      const ci = (i0 + i1) / 2, cj = (j0 + j1) / 2;
      need.sort((p, q) => (Math.abs(p[0] - ci) + Math.abs(p[1] - cj)) - (Math.abs(q[0] - ci) + Math.abs(q[1] - cj)));
      // v5.3: časovni proračun — druga ploščica le, če je prva zgrajena hitro (bogatejša tla so dražja za izris)
      const tc0 = performance.now();
      for (const n of need) { if (built >= 2 || (built >= 1 && performance.now() - tc0 > 9)) break; fc.chunks[n[2]] = makeChunk(fc, n[0], n[1]); built++; }
      R.chunkMs = built ? (performance.now() - tc0) / built : R.chunkMs;
      for (const k of keep) {
        const ch = fc.chunks[k];
        if (ch) ctx.drawImage(ch.cv, ch.left, ch.top, ch.w, ch.h);
      }
      // pomnilnik: ploščice izven pogleda se sproti sprostijo (ohrani le nekaj rezerve)
      const keys = Object.keys(fc.chunks);
      if (keys.length > keep.size + 4) keys.forEach((k) => { if (!keep.has(k)) { const ch = fc.chunks[k]; ch.cv.width = 0; ch.cv.height = 0; delete fc.chunks[k]; } });
    }
    // v4.9: rišemo samo, kar je na zaslonu (prej vseh ~600 naprav in gostov vsako sličico)
    const va = R.screenToWorld(-60, -60), vb = R.screenToWorld(R.w + 60, R.h + 60);
    const visMap = new Map();
    const inView = (x0, y0, w, h, up) => {
      const a = P(x0, y0, 0), b = P(x0 + w, y0, 0), c = P(x0 + w, y0 + h, 0), d = P(x0, y0 + h, 0);
      const minX = Math.min(a[0], b[0], c[0], d[0]), maxX = Math.max(a[0], b[0], c[0], d[0]);
      const minY = Math.min(a[1], b[1], c[1], d[1]) - up, maxY = Math.max(a[1], b[1], c[1], d[1]);
      return maxX >= va[0] && minX <= vb[0] && maxY >= va[1] && minY <= vb[1];
    };
    const itVis = (it) => {
      let v = visMap.get(it);
      if (v === undefined) { const fp = Grid.fp(it); v = inView(fp.x, fp.y, fp.w, fp.h, 380); visMap.set(it, v); }
      return v;
    };
    const ptVis = (x, y) => inView(x - 0.5, y - 0.5, 1, 1, 110);
    // barvni odsevi aktivnih naprav na tleh
    ctx.globalCompositeOperation = 'lighter';
    for (const it of s.items) {
      if ((it.floor || 0) !== VF || !it.active || !itVis(it)) continue;
      const def = CFG.ITEMS[it.type];
      if (!def.accent) continue;
      const fp = Grid.fp(it);
      const c = P(fp.x + fp.w / 2, fp.y + fp.h / 2, 0);
      const rad = 34 + (fp.w + fp.h) * 16;
      const pulse = 0.75 + 0.25 * Math.sin(R.time * 2 + it.uid);
      ctx.globalAlpha = Math.min(1, 0.16 * pulse * (1 + (it.level - 1) * 0.3));
      ctx.drawImage(blob(def.accent), c[0] - rad, c[1] - rad / 2, rad * 2, rad);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    // obroba izbrane cone (zakup)
    if (game.hoverZone && (Grid.zoneById(game.hoverZone).floor || 0) === VF) {
      const zz = Grid.zoneById(game.hoverZone);
      const pulse = 0.5 + 0.5 * Math.sin(R.time * 5);
      S.poly(ctx, [P(zz.x, zz.y), P(zz.x + zz.w, zz.y), P(zz.x + zz.w, zz.y + zz.h), P(zz.x, zz.y + zz.h)],
        'rgba(245,197,107,' + (0.06 + 0.06 * pulse).toFixed(3) + ')', 'rgba(245,197,107,0.9)', 2);
    }

    // izbrana naprava: obroba odtisa in sedežev
    const sel = game.selected != null ? CT.State.item(s, game.selected) : null;
    if (sel && (sel.floor || 0) === VF) {
      const fp = Grid.fp(sel);
      const pulse = 0.6 + 0.4 * Math.sin(R.time * 6);
      S.poly(ctx, [P(fp.x, fp.y), P(fp.x + fp.w, fp.y), P(fp.x + fp.w, fp.y + fp.h), P(fp.x, fp.y + fp.h)],
        'rgba(245,197,107,0.12)', 'rgba(245,197,107,' + pulse.toFixed(2) + ')', 2);
      Grid.seats(sel).forEach((st) => tileOutline(ctx, st.x, st.y, 'rgba(62,240,208,0.6)', 'rgba(62,240,208,0.08)'));
    }

    // predogled postavitve: polja
    const gh = game.ghost;
    if (gh) {
      const def = CFG.ITEMS[gh.type];
      const sz = Grid.size(def, gh.rot);
      for (let yy = gh.y; yy < gh.y + sz[1]; yy++) for (let xx = gh.x; xx < gh.x + sz[0]; xx++) {
        tileOutline(ctx, xx, yy, gh.ok ? 'rgba(93,255,158,0.9)' : 'rgba(255,90,110,0.95)', gh.ok ? 'rgba(93,255,158,0.18)' : 'rgba(255,90,110,0.22)');
      }
      (gh.seats || []).forEach((st) => tileOutline(ctx, st.x, st.y, 'rgba(62,240,208,0.9)', 'rgba(62,240,208,0.12)'));
      frontArrow(ctx, gh.x, gh.y, sz[0], sz[1], gh.rot);
    } else if (game.paint && game.hoverTile && Grid.inBounds(game.hoverTile.x, game.hoverTile.y)) {
      const td = CT.Tiles.def(game.paint);
      const ok = Grid.owned(s, game.hoverTile.x, game.hoverTile.y, VF);
      tileOutline(ctx, game.hoverTile.x, game.hoverTile.y, ok ? '#ffffff' : 'rgba(255,90,110,0.95)', ok ? td.base[0] : 'rgba(255,90,110,0.2)');
    } else if (game.hoverTile && Grid.inBounds(game.hoverTile.x, game.hoverTile.y)) {
      tileOutline(ctx, game.hoverTile.x, game.hoverTile.y, 'rgba(255,255,255,0.25)', null);
    }

    // nadgradnje: preproge in steklene ploščadi (pod vsemi entitetami)
    if (S.upFloor) {
      let nUp = 0;
      for (const it of s.items) if ((it.level || 1) >= 2 && (it.floor || 0) === VF && game.moving !== it.uid && itVis(it)) { S.upFloor(ctx, it, R.time); nUp++; }
      S.upBusy = nUp > 40 || R.quality === 'std';
    }

    // v5.3: prikaz na zemljevidu (gneča, zadovoljstvo, dobiček) — barvna polja pod napravami
    if (CT.Overlay && CT.Overlay.mode) CT.Overlay.drawUnder(ctx, s, VF, dt, itVis);

    // entitete (globinsko razvrščene)
    const gmap = new Map();
    for (const g of s.guests) gmap.set(g.id, g);
    const ents = [];
    const onFloor = (it) => (it.floor || 0) === VF;
    for (const it of s.items) {
      if (game.moving === it.uid || !onFloor(it) || !itVis(it)) continue;
      const fp = Grid.fp(it);
      ents.push({ d: S.dkp(fp.x + fp.w / 2, fp.y + fp.h / 2), it });
    }
    for (const g of s.guests) if (!g.hidden && (g.floor || 0) === VF && ptVis(g.x, g.y)) ents.push({ d: S.dkp(g.x, g.y) + (g.useKind === 'swim' ? 0.6 : 0), g });
    for (const it of s.items) {
      const t = it.broken && it.broken.tech;
      if (t && t.visible && it.broken.phase !== 'waiting' && (t.floor || 0) === VF && ptVis(t.x, t.y)) ents.push({ d: S.dkp(t.x, t.y) + 0.01, tech: t, working: it.broken.phase === 'repairing', it });
    }
    for (const t of s.techs || []) if ((t.floor || 0) === VF && ptVis(t.x, t.y)) ents.push({ d: S.dkp(t.x, t.y), tech: t });
    for (const st of s.staff) if (st.npc && (st.npc.floor || 0) === VF && !st.npc.hidden && ptVis(st.npc.x, st.npc.y)) ents.push({ d: S.dkp(st.npc.x, st.npc.y), npc: st });
    ents.sort((a, b) => a.d - b.d);
    if (S.Bake) S.Bake.startEntities(); // peka: časovni proračun za to sličico
    R.guestScreen.length = 0;
    for (const e of ents) {
      try {
      if (e.tech) drawTech(ctx, e.tech, e.working, e.it);
      else if (e.npc) drawNpc(ctx, e.npc);
      else if (e.it) {
        if (e.it.broken && !S.bakeDraw) {
          ctx.save();
          ctx.filter = 'grayscale(0.75) brightness(0.62)';
          S.drawItem(ctx, e.it, viewFor(s, e.it, gmap, dt));
          ctx.restore();
          brokenFx(ctx, e.it, dt);
        } else {
          // v5.2: pokvarjena naprava = pečena sivinska različica (S.bakeDraw), brez počasnega ctx.filter
          S.drawItem(ctx, e.it, viewFor(s, e.it, gmap, dt));
          if (e.it.broken) brokenFx(ctx, e.it, dt);
        }
      } else drawGuest(ctx, e.g, game);
      } catch (err) {
        // ena napaka v risbi ne podre celotne slike
        R.drawErrs = (R.drawErrs || 0) + 1;
        if (R.drawErrs < 4) { try { console.error(err); } catch (e2) { /* */ } }
        ctx.globalAlpha = 1; ctx.filter = 'none'; ctx.globalCompositeOperation = 'source-over';
      }
    }

    if (VF === 0) drawEntrance(ctx);
    if (Grid.liftOn(s, VF)) drawElevator(ctx, s, VF);
    if (CT.Overlay && CT.Overlay.mode) CT.Overlay.drawOver(ctx, s, VF, itVis, R);

    // predogled naprave
    if (gh) {
      ctx.globalAlpha = gh.ok ? 0.78 : 0.45;
      const fake = { uid: 9999, type: gh.type, x: gh.x, y: gh.y, rot: gh.rot, level: 1, seats: [], pool: 0 };
      const def = CFG.ITEMS[gh.type];
      S.drawItem(ctx, fake, { t: R.time, active: true, occ: new Array(def.seats || 0).fill(false), dealer: 'ok', ok: true, busy: false, last: null, pool: def.jackpot ? def.jackpot.seed : 0, anim: { a: R.time, b: -R.time * 2 } });
      ctx.globalAlpha = 1;
    }

    // prekrivni sloj: status naprav, zadnji rezultati
    for (const it of s.items) {
      if (!onFloor(it) || !itVis(it)) continue;
      const def = CFG.ITEMS[it.type];
      const fp = Grid.fp(it);
      const c = [fp.x + fp.w / 2, fp.y + fp.h / 2];
      if (it.broken) {
        const b = it.broken;
        const p = P(c[0], c[1], 74);
        const bounce = Math.abs(Math.sin(R.time * 3 + it.uid)) * 4;
        if (b.phase === 'repairing') {
          const prog = 1 - b.repair / Math.max(1, b.repairTotal);
          S.billboard(ctx, p[0], p[1] - 6, '🔧 ' + Math.round(prog * 100) + ' %', { size: 10, bg: 'rgba(20,24,36,0.92)', color: '#ffcf7a', border: 'rgba(255,140,26,0.8)' });
          ctx.fillStyle = 'rgba(255,255,255,0.12)';
          ctx.fillRect(p[0] - 24, p[1] + 6, 48, 4);
          ctx.fillStyle = '#ff8c1a';
          ctx.fillRect(p[0] - 24, p[1] + 6, 48 * U.clamp(prog, 0, 1), 4);
        } else {
          S.billboard(ctx, p[0], p[1] - bounce, '⚠ OKVARA', { size: 10, bg: '#c0392b', color: '#fff', radius: 8, glow: 'rgba(255,60,60,0.8)' });
        }
      } else if (it.status && (def.game || def.staffRole || def.service || def.group === 'hotel')) {
        const p = P(c[0], c[1], def.needsDealer ? 52 : 70);
        const bounce = Math.abs(Math.sin(R.time * 3 + it.uid)) * 4;
        const icon = it.status.indexOf('odmor') >= 0 ? '☕' : '!';
        S.billboard(ctx, p[0], p[1] - bounce, icon === '!' ? '!' : icon, { size: 13, bg: icon === '!' ? '#e0284f' : '#5a4220', color: '#fff', radius: 9, pad: 10 });
      } else if (it.last != null && s.clock - it.lastClock < 25 && (def.game === 'roulette' || def.game === 'baccarat')) {
        const p = P(c[0], c[1], def.needsDealer ? 48 : 56);
        let txt, bgc;
        if (def.game === 'roulette') {
          txt = String(it.last);
          bgc = it.last === 0 ? '#0a8a3a' : CT.Prob.GAMES.roulette.isRed(it.last) ? '#b3122e' : '#151515';
        } else {
          txt = it.last === 'B' ? 'BANKER' : it.last === 'P' ? 'PLAYER' : 'TIE';
          bgc = it.last === 'B' ? '#a3172b' : it.last === 'P' ? '#1d4fa8' : '#0a8a3a';
        }
        S.billboard(ctx, p[0], p[1], txt, { size: 10, bg: bgc, color: '#fff', border: 'rgba(255,215,120,0.8)', radius: 8 });
      }
    }

    // oblački gostov (nastavitev: vsi / samo težave / izklop)
    const bMode = s.settings.bubbleMode || 'all';
    for (const e of R.guestScreen) {
      if (bMode === 'off') break;
      const g = e.g;
      let icon = g.bubble ? g.bubble.icon : null;
      if (!icon && g.state === 'wander') icon = '🔍';
      if (!icon) continue;
      if (bMode === 'problems' && !PROBLEM_ICONS.has(icon)) continue;
      const wp = P(g.x, g.y, 0);
      drawBubble(ctx, wp[0], wp[1] - (g.state === 'play' || g.state === 'eat' ? 40 : 46), icon);
    }

    // zaklenjene cone: napisi
    CFG.ZONES.forEach((zn) => {
      if (s.zones.indexOf(zn.id) >= 0 || (zn.floor || 0) !== VF) return;
      const st = CT.Econ.zoneStatus(s, zn.id);
      const p = P(zn.x + zn.w / 2, zn.y + zn.h / 2, 6);
      if (st.available) {
        const pulse = 0.5 + 0.5 * Math.sin(R.time * 2.5);
        S.billboard(ctx, p[0], p[1] - 8, zn.name, { size: 11, bg: 'rgba(20,16,8,0.85)', color: '#f5c56b', border: 'rgba(245,197,107,' + (0.4 + 0.5 * pulse).toFixed(2) + ')' });
        S.billboard(ctx, p[0], p[1] + 14, (st.ok ? 'Zakupi · ' : 'Premalo · ') + U.money(zn.cost), { size: 10, bg: st.ok ? 'rgba(46,160,90,0.9)' : 'rgba(80,30,40,0.9)', color: '#fff' });
      } else {
        S.billboard(ctx, p[0], p[1], '🔒 ' + zn.name + ' · ' + st.reason, { size: 10, bg: 'rgba(12,14,22,0.8)', color: 'rgba(255,255,255,0.55)' });
      }
    });

    // dim pokvarjenih naprav
    for (let i = R.smoke.length - 1; i >= 0; i--) {
      const m = R.smoke[i];
      m.t += dt;
      if (m.t >= m.life) { R.smoke.splice(i, 1); continue; }
      const k = m.t / m.life;
      ctx.fillStyle = 'rgba(150,150,160,' + (0.35 * (1 - k)).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(m.x + Math.sin(m.t * 2) * 4, m.y - k * 40, m.r + k * 10, 0, Math.PI * 2); ctx.fill();
    }
    if (R.smoke.length > 80) R.smoke.splice(0, R.smoke.length - 80);
    // delci
    for (let i = R.particles.length - 1; i >= 0; i--) {
      const p = R.particles[i];
      p.t += dt;
      if (p.t >= p.life) { R.particles.splice(i, 1); continue; }
      p.vy += 420 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const a = 1 - p.t / p.life;
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.r * Math.abs(Math.cos(p.t * 9)) + 0.6, p.r, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // plavajoči napisi
    for (let i = R.floats.length - 1; i >= 0; i--) {
      const f = R.floats[i];
      f.t += dt;
      if (f.t >= f.life) { R.floats.splice(i, 1); continue; }
      if ((f.floor || 0) !== VF) continue;
      const p = P(f.x, f.y, f.z + f.t * 18);
      const a = Math.min(1, (f.life - f.t) / 0.6, f.t / 0.15);
      ctx.globalAlpha = a;
      ctx.font = 'bold ' + f.size + 'px system-ui, -apple-system, Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3.2;
      ctx.strokeStyle = 'rgba(0,0,0,0.85)';
      ctx.strokeText(f.text, p[0], p[1]);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, p[0], p[1]);
    }
    ctx.globalAlpha = 1;
    if (R.floats.length > 28) R.floats.splice(0, R.floats.length - 28);
    // vinjeta
    ctx.setTransform(R.dpr, 0, 0, R.dpr, 0, 0);
    ctx.drawImage(screenLayer('vig', (c, w, h) => {
      const vg = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.45, w / 2, h / 2, Math.max(w, h) * 0.78);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(0,0,0,0.42)');
      c.fillStyle = vg;
      c.fillRect(0, 0, w, h);
    }), 0, 0, R.w, R.h);
    if (R.particles.length > 400) R.particles.splice(0, R.particles.length - 400);
    // prehod ob vrtenju: prejšnja slika se zavrti in izgine
    if (R.rotFx) {
      const k = (performance.now() - R.rotFx.t0) / 480;
      if (k >= 1) { R.rotFx.snap.width = 0; R.rotFx.snap.height = 0; R.rotFx = null; }
      else {
        const e = 1 - Math.pow(1 - k, 3);
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = 1 - e;
        ctx.translate(R.canvas.width / 2, R.canvas.height / 2);
        ctx.rotate(R.rotFx.dir * e * Math.PI * 0.5);
        ctx.scale(1 - 0.12 * e, 1 - 0.12 * e);
        ctx.drawImage(R.rotFx.snap, -R.canvas.width / 2, -R.canvas.height / 2, R.canvas.width, R.canvas.height);
        ctx.restore();
      }
    }
    S.viewScale = 0;
    if (S.Bake) { S.Bake.left = Infinity; S.Bake.pLeft = Infinity; S.Bake.msLeft = Infinity; }
  };

  /** Zavrti pogled za ±90°; točka na sredini zaslona ostane na sredini. */
  R.rotateView = function (dir, animate) {
    const mid = R.screenToTile(R.w / 2, R.h / 2);
    if (R.rotFx && R.rotFx.snap) { R.rotFx.snap.width = 0; R.rotFx.snap.height = 0; R.rotFx = null; }
    if (animate !== false && R.canvas.width) {
      // v4.9: posnetek v polovični ločljivosti (4× manj pomnilnika), za prehod je dovolj
      const snap = document.createElement('canvas');
      snap.width = Math.ceil(R.canvas.width / 2); snap.height = Math.ceil(R.canvas.height / 2);
      snap.getContext('2d').drawImage(R.canvas, 0, 0, snap.width, snap.height);
      R.rotFx = { snap, dir, t0: performance.now() };
    }
    S.rot = (S.rot + dir + 4) % 4;
    freeFloor(R.floorCache);
    R.floorCache = {};
    R.camTarget = null;
    R.centerOn(mid.fx, mid.fy);
  };

  function drawTech(ctx, t, working, it) {
    const p = P(t.x, t.y, 0);
    S.person(ctx, p[0], p[1], { style: 'tech', skin: '#e0ac69', phase: R.time * 6, walking: !working, seated: false });
    if (working) {
      // ključ v roki, ki se premika
      const a = Math.sin(R.time * 10) * 0.6;
      ctx.save();
      ctx.translate(p[0] + 6, p[1] - 20);
      ctx.rotate(a - 0.6);
      ctx.fillStyle = '#c9d0d6';
      ctx.fillRect(0, -1.5, 9, 3);
      ctx.beginPath(); ctx.arc(10, 0, 3, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }

  /** Iskre med popravilom, dim pri pokvarjeni napravi. */
  function brokenFx(ctx, it, dt) {
    const fp = Grid.fp(it);
    const c = [fp.x + fp.w / 2, fp.y + fp.h / 2];
    const b = it.broken;
    if (b.phase === 'repairing') {
      if (U.chance(dt * 14)) {
        const p = P(c[0], c[1], U.rand(20, 40));
        for (let i = 0; i < 4; i++) {
          R.particles.push({ x: p[0] + U.rand(-6, 6), y: p[1], vx: U.rand(-90, 90), vy: U.rand(-160, -40), life: U.rand(0.25, 0.5), t: 0, r: 1.3, color: U.chance(0.5) ? '#fff3a0' : '#ffb347' });
        }
      }
    } else if (U.chance(dt * 4)) {
      const p = P(c[0] + U.rand(-0.2, 0.2), c[1], 50);
      R.smoke.push({ x: p[0], y: p[1], t: 0, life: 2.2, r: U.rand(4, 7) });
    }
  }

  function hexA(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a.toFixed(3) + ')';
  }

  /* Predpomnjene mehke luči in zaslonski sloji (gradienti so v programskem izrisu dragi). */
  const BLOBS = {};
  function blob(col) {
    if (BLOBS[col]) return BLOBS[col];
    const cv = document.createElement('canvas');
    cv.width = cv.height = 64;
    const c = cv.getContext('2d');
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, hexA(col, 1)); g.addColorStop(0.5, hexA(col, 0.45)); g.addColorStop(1, hexA(col, 0));
    c.fillStyle = g; c.fillRect(0, 0, 64, 64);
    return (BLOBS[col] = cv);
  }
  R.blob = blob;
  const LAYERS = {};
  function screenLayer(key, fn) {
    const w = Math.max(1, Math.round(R.w / 2)), h = Math.max(1, Math.round(R.h / 2));
    let e = LAYERS[key];
    if (!e || e.w !== w || e.h !== h) {
      const cv = document.createElement('canvas');
      cv.width = w; cv.height = h;
      fn(cv.getContext('2d'), w, h);
      e = LAYERS[key] = { cv, w, h };
    }
    return e.cv;
  }

  const BOKEH = Array.from({ length: 26 }, (_, i) => ({
    x: ((i * 173) % 1000) / 1000, y: ((i * 311) % 1000) / 1000, r: 30 + ((i * 47) % 70), c: ['#ff4fa3', '#f5c56b', '#3ef0d0', '#8a5cff'][i % 4], s: 0.3 + (i % 5) * 0.12,
  }));

  /** Mehke barvne luči v ozadju (občutek dvorane). */
  function drawBokeh(ctx, f) {
    for (const b of BOKEH) {
      const x = ((b.x + R.time * 0.004 * b.s) % 1) * R.w;
      const y = b.y * R.h + Math.sin(R.time * 0.3 * b.s + b.x * 9) * 12;
      ctx.globalAlpha = f === 1 ? 0.06 : 0.08;
      ctx.drawImage(blob(b.c), x - b.r, y - b.r, b.r * 2, b.r * 2);
    }
    ctx.globalAlpha = 1;
  }

  /** Nebo in morje za strešno teraso (dan/noč). */
  function drawSky(ctx, day) {
    const g = ctx.createLinearGradient(0, 0, 0, R.h);
    if (day > 0.3) {
      g.addColorStop(0, '#3d7cc9'); g.addColorStop(0.55, '#8fc3ea'); g.addColorStop(0.56, '#2a6f9a'); g.addColorStop(1, '#123a5c');
    } else {
      g.addColorStop(0, '#0a0f2c'); g.addColorStop(0.55, '#2c2d5e'); g.addColorStop(0.56, '#141c3a'); g.addColorStop(1, '#070a18');
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, R.w, R.h);
    if (day <= 0.3) {
      // v5.3: zvezde in luna nad strešno teraso
      for (let i = 0; i < 70; i++) {
        const x = ((i * 211) % 997) / 997 * R.w, y = ((i * 89) % 541) / 541 * R.h * 0.5;
        ctx.globalAlpha = 0.35 + 0.45 * Math.abs(Math.sin(R.time * 0.7 + i));
        ctx.fillStyle = i % 9 === 0 ? '#ffe9b0' : '#ffffff';
        ctx.fillRect(x, y, i % 7 === 0 ? 2 : 1.2, i % 7 === 0 ? 2 : 1.2);
      }
      ctx.globalAlpha = 1;
      const mx = R.w * 0.82, my = R.h * 0.14;
      ctx.drawImage(blob('#fff2c8'), mx - 60, my - 60, 120, 120);
      ctx.fillStyle = '#fff6dc';
      ctx.beginPath(); ctx.arc(mx, my, 14, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(200,190,160,0.35)';
      ctx.beginPath(); ctx.arc(mx - 4, my - 3, 3, 0, Math.PI * 2); ctx.arc(mx + 5, my + 4, 2.2, 0, Math.PI * 2); ctx.fill();
    }
    // obzorje z mestom in odsevi
    const hz = R.h * 0.555;
    ctx.fillStyle = day > 0.3 ? 'rgba(40,70,100,0.6)' : 'rgba(10,12,30,0.9)';
    for (let i = 0; i < 40; i++) {
      const bw = 14 + ((i * 37) % 30), bh = 8 + ((i * 53) % 40);
      const x = ((i * 97) % 100) / 100 * R.w;
      ctx.fillRect(x, hz - bh, bw, bh);
      if (day <= 0.3) {
        ctx.fillStyle = 'rgba(255,210,140,0.7)';
        ctx.fillRect(x + 3, hz - bh + 4, 2, 2);
        ctx.fillStyle = 'rgba(10,12,30,0.9)';
      }
    }
    for (let i = 0; i < 30; i++) {
      const y = hz + 6 + ((i * 29) % 100) / 100 * (R.h - hz);
      const x = ((i * 131 + R.time * 12) % (R.w + 100)) - 50;
      ctx.fillStyle = day > 0.3 ? 'rgba(255,255,255,0.18)' : 'rgba(255,210,150,0.12)';
      ctx.fillRect(x, y, 30 + (i % 4) * 14, 1);
    }
  }

  /** Puščica na tleh: kam bo obrnjena sprednja stran naprave (pred postavitvijo). */
  function frontArrow(ctx, x, y, w, h, rot) {
    const dv = [[0, 1], [1, 0], [0, -1], [-1, 0]][rot];
    const cx = x + w / 2, cy = y + h / 2;
    const reach = (dv[0] ? w : h) / 2;
    const tip = reach + 0.95, base = reach + 0.2;
    const px = -dv[1], py = dv[0];
    const pulse = 0.75 + 0.25 * Math.sin(R.time * 5);
    const pts = [
      P(cx + dv[0] * tip, cy + dv[1] * tip),
      P(cx + dv[0] * base + px * 0.42, cy + dv[1] * base + py * 0.42),
      P(cx + dv[0] * (base + 0.18), cy + dv[1] * (base + 0.18)),
      P(cx + dv[0] * base - px * 0.42, cy + dv[1] * base - py * 0.42),
    ];
    ctx.save();
    ctx.shadowColor = 'rgba(255,200,90,0.9)';
    ctx.shadowBlur = 10;
    S.poly(ctx, pts, 'rgba(255,205,96,' + (0.55 + 0.35 * pulse).toFixed(2) + ')', 'rgba(255,245,210,0.95)', 1.4);
    ctx.restore();
  }

  function tileOutline(ctx, x, y, stroke, fill) {
    S.poly(ctx, [P(x, y), P(x + 1, y), P(x + 1, y + 1), P(x, y + 1)], fill, stroke, 1.4);
  }

  function drawGuest(ctx, g, game) {
    const prof = CFG.PROFILES[g.type];
    const p = P(g.x, g.y, 0);
    if (g.useKind === 'swim' && g.state === 'use') {
      // plavalec: samo glava in valovi
      const bob = Math.sin(R.time * 3 + g.phase) * 1.5;
      ctx.strokeStyle = 'rgba(255,255,255,0.6)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(p[0], p[1] - 8, 9 + bob, 3.5, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = g.skin;
      ctx.beginPath(); ctx.arc(p[0], p[1] - 12 + bob, 4.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = prof.color;
      ctx.beginPath(); ctx.arc(p[0], p[1] - 13.5 + bob, 4.5, Math.PI, 0); ctx.fill();
      const sp0 = R.worldToScreen(p[0], p[1]);
      R.guestScreen.push({ g, sx: sp0[0], sy: sp0[1] });
      return;
    }
    const seated = g.state === 'play' || g.state === 'eat' || (g.state === 'use' && g.useKind !== 'cash');
    const walking = g.path && g.path.length > 0;
    S.person(ctx, p[0], p[1] - (g.state === 'use' && (g.useKind === 'sun' || g.useKind === 'rest') ? 6 : 0), {
      color: prof.color, skin: g.skin, seated, walking, phase: R.time * 6 + g.phase, type: g.type, seed: g.id,
      vip: g.type === 'whale' ? 'whale' : g.type === 'highroller' ? 'highroller' : null,
      scale: g.type === 'whale' ? 1.08 : 1,
    });
    if (game.hoverGuest === g.id) {
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.ellipse(p[0], p[1], 9, 4.5, 0, 0, Math.PI * 2); ctx.stroke();
    }
    const sp = R.worldToScreen(p[0], p[1]);
    R.guestScreen.push({ g, sx: sp[0], sy: sp[1] });
  }

  const PROBLEM_ICONS = new Set(['🚻', '🍔', '🚬', '💸', '😡', '😠', '😤', '🥱', '🔍', '💢']);
  function drawBubble(ctx, x, y, icon) {
    ctx.fillStyle = 'rgba(255,255,255,0.94)';
    S.roundRect(ctx, x - 11, y - 11, 22, 19, 7);
    ctx.fill();
    ctx.beginPath(); ctx.moveTo(x - 3, y + 7); ctx.lineTo(x + 3, y + 7); ctx.lineTo(x, y + 11); ctx.fill();
    ctx.font = '12px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#000';
    ctx.fillText(icon, x, y - 1);
  }

  function drawElevator(ctx, s, f) {
    const L = CFG.ELEVATOR;
    const a = P(L.x, L.y + 1, 0), b = P(L.x + 1, L.y + 1, 0);
    const h = 58;
    const lit = 0.6 + 0.4 * Math.sin(R.time * 2);
    ctx.fillStyle = 'rgba(170,210,255,0.08)';
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(b[0], b[1] - h); ctx.lineTo(a[0], a[1] - h); ctx.closePath(); ctx.fill();
    [a, b].forEach((p) => {
      ctx.fillStyle = '#c9d0d6';
      ctx.fillRect(p[0] - 2.5, p[1] - h, 5, h);
    });
    ctx.strokeStyle = '#d4af37';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(a[0], a[1] - h); ctx.lineTo(b[0], b[1] - h); ctx.stroke();
    const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - h - 10];
    const others = CFG.FLOORS.filter((fl) => fl.id !== f && Grid.liftOn(s, fl.id)).map((fl) => fl.short).join(' · ');
    S.billboard(ctx, m[0], m[1], '▲▼ DVIGALO' + (others ? ' → ' + others : ''), { size: 9, bg: '#0d1626', color: '#cfe6ff', border: 'rgba(160,210,255,' + lit.toFixed(2) + ')' });
  }

  function drawNpc(ctx, st) {
    const n = st.npc;
    const p = P(n.x, n.y, 0);
    S.person(ctx, p[0], p[1], { style: st.role === 'waiter' ? 'waiter' : st.role === 'technician' ? 'tech' : st.role === 'security' ? 'guard' : 'staff', skin: n.skin || '#e0ac69', phase: R.time * 6, walking: n.walking });
    if (st.role === 'waiter') {
      const tray = n.carry;
      ctx.fillStyle = '#d9dde2';
      ctx.beginPath(); ctx.ellipse(p[0] + 8, p[1] - 22, 6, 2.2, 0, 0, Math.PI * 2); ctx.fill();
      if (tray) {
        ctx.fillStyle = 'rgba(255,190,90,0.9)';
        ctx.fillRect(p[0] + 6, p[1] - 28, 2, 5);
        ctx.fillStyle = 'rgba(255,80,120,0.9)';
        ctx.fillRect(p[0] + 9, p[1] - 27, 2, 4);
      }
    }
    if (n.working) {
      const a = Math.sin(R.time * 10) * 0.6;
      ctx.save();
      ctx.translate(p[0] + 6, p[1] - 20);
      ctx.rotate(a - 0.6);
      ctx.fillStyle = '#c9d0d6';
      ctx.fillRect(0, -1.5, 9, 3);
      ctx.restore();
    }
  }

  function drawEntrance(ctx) {
    const E = CFG.ENTRANCE;
    const a = P(E.x, E.y + 1, 0), b = P(E.x + 1, E.y + 1, 0);
    const h = 52;
    [a, b].forEach((p) => {
      ctx.fillStyle = '#b8932f';
      ctx.fillRect(p[0] - 3, p[1] - h, 6, h);
      ctx.fillStyle = '#f5d17a';
      ctx.fillRect(p[0] - 3, p[1] - h, 2, h);
    });
    ctx.strokeStyle = '#d4af37';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(a[0], a[1] - h); ctx.lineTo(b[0], b[1] - h); ctx.stroke();
    const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - h - 10];
    S.billboard(ctx, m[0], m[1], 'VHOD', { size: 10, bg: '#140c06', color: '#f5d17a', border: '#d4af37', glow: 'rgba(245,197,107,0.7)' });
  }

  /* ------------------------- Ikone za meni ------------------------- */

  R.icon = function (type) {
    if (R.iconCache[type]) return R.iconCache[type];
    const rot = S.rot;
    S.rot = 0;
    S._rich = true;
    try { return makeIcon(type); } finally { S.rot = rot; S._rich = false; }
  };
  function makeIcon(type) {
    const def = CFG.ITEMS[type];
    const cv = document.createElement('canvas');
    cv.width = 168;
    cv.height = 132;
    const ctx = cv.getContext('2d');
    const w = def.size[0], h = def.size[1];
    const zc = ((S.BADGE_Z && S.BADGE_Z[def.style]) || 40) * 0.42;
    const c = P(w / 2, h / 2, Math.max(18, zc));
    const scale = Math.min(2.1, 140 / ((w + h) * HW), 118 / (zc * 2 + (w + h) * HH));
    ctx.setTransform(scale, 0, 0, scale, 84 - c[0] * scale, 70 - c[1] * scale);
    S.poly(ctx, [P(0, 0), P(w, 0), P(w, h), P(0, h)], 'rgba(255,255,255,0.06)', 'rgba(255,255,255,0.12)', 1);
    const it = { uid: 3, type, x: 0, y: 0, rot: 0, level: 1, pool: def.jackpot ? def.jackpot.seed : 0, seats: [] };
    // v5.3.2: ikona se nariše »kot pečena« — brez omejitve novih zaslonov na sličico,
    // sicer so ob odprtju menija z veliko avtomati zasloni ostali črni (in tako shranjeni v predpomnilnik)
    const bk = S._baking, dm = S.drawMode;
    S._baking = true; S.drawMode = 'all';
    try {
      (S.drawItemRaw || S.drawItem)(ctx, it, {
        icon: true, level: 1, t: 1.2, active: true, occ: new Array(def.seats || 0).fill(true), dealer: 'ok', ok: true, busy: true, sleeping: false,
        last: [6, 6, 6], pool: it.pool, anim: { a: 0.6, b: 2.2 },
      });
    } finally { S._baking = bk; S.drawMode = dm; }
    R.iconCache[type] = cv.toDataURL();
    return R.iconCache[type];
  }

  CT.Render = R;
})(window.CT);

