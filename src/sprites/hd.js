/* =========================================================================
 * CASINO TYCOON v3 — HD grafika
 * Avtomati petih proizvajalcev, avtomatske rulete petih razredov in nove
 * podrobne postave. Statični deli (simboli, grafike zaslonov, kolesa rulet,
 * mize za stave) se izrišejo enkrat v predpomnilnik in nato le preslikajo
 * na izometrične ploskve — zato je slika ostra in hkrati hitra.
 * ========================================================================= */
(function (CT) {
  'use strict';
  const CFG = CT.CFG;
  const S = CT.Sprites;
  const D = S.D;
  const P = S.P, box = S.box, poly = S.poly, shade = S.shade, rr = S.roundRect;
  const HW = CFG.TILE_W / 2;
  const ISO_R = Math.SQRT2;
  const TAU = Math.PI * 2;

  const glow = (ctx, c, b) => { ctx.shadowColor = c; ctx.shadowBlur = b; };
  const noGlow = (ctx) => { ctx.shadowBlur = 0; };
  const vis = (fr) => S.visDir(fr.dir);

  /* ------------------------- geometrija v lokalnem okviru ------------------------- */

  function lbox(ctx, fr, lu0, lv0, lu1, lv1, z0, h, color, opt) {
    box(ctx, fr.rect(lu0, lv0, lu1, lv1), z0, h, color, opt);
  }
  /** Ravnina: u vzdolž širine, v navzgor; globina gre od lv0 (spodaj) do lv1 (zgoraj). */
  function lface(fr, lu0, lu1, lv0, lv1, z0, z1) {
    return (u, v) => {
      const p = fr.pt(lu0 + (lu1 - lu0) * u, lv0 + (lv1 - lv0) * v);
      return P(p[0], p[1], z0 + (z1 - z0) * v);
    };
  }
  /** Vodoravna ravnina na višini z (u vzdolž širine, v v globino). */
  function lflat(fr, lu0, lu1, lv0, lv1, z) {
    return (u, v) => {
      const p = fr.pt(lu0 + (lu1 - lu0) * u, lv0 + (lv1 - lv0) * v);
      return P(p[0], p[1], z);
    };
  }
  const sub = (f, u0, v0, u1, v1) => (u, v) => f(u0 + (u1 - u0) * u, v0 + (v1 - v0) * v);
  function fquad(ctx, f, fill, stroke, lw) {
    poly(ctx, [f(0, 0), f(1, 0), f(1, 1), f(0, 1)], fill, stroke, lw);
  }
  /** 2D risba (0..W × 0..H, y navzdol) preslikana na ploskev f. */
  function onFace(ctx, f, W, H, fn) {
    const o = f(0, 1), a = f(1, 1), b = f(0, 0);
    ctx.save();
    ctx.transform((a[0] - o[0]) / W, (a[1] - o[1]) / W, (b[0] - o[0]) / H, (b[1] - o[1]) / H, o[0], o[1]);
    fn(ctx);
    ctx.restore();
  }
  /* predpomnilnik ploskev: risba se obnovi le, ko se spremeni žig (stamp) */
  const FC = new Map();
  const FS = 1.6;
  // v4.9: predpomnilnik z omejitvijo pomnilnika (LRU) namesto brisanja vsega naenkrat
  let fcBytes = 0;
  // v4.9: proračun na sličico — ob vrtenju/premiku se nove slike ustvarijo postopoma, ne vse v eni sličici
  let fcNew = 0, fcRe = 0;
  S.resetFaceBudget = () => { fcNew = 0; fcRe = 0; };
  S.clearFaceCache = () => { for (const e of FC.values()) fcFree(e); FC.clear(); fcBytes = 0; };
  const FC_MAX_N = 1400;
  // v5.2: skupna meja pomnilnika z pečenimi slikami (bake.js); zasloni obdržijo vsaj četrtino meje
  const fcOver = () => { const lim = S.memLimit ? S.memLimit() : 72e6; return fcBytes + (S.bakeBytes ? S.bakeBytes() : 0) > lim && fcBytes > lim * 0.25; };
  S.faceBytes = () => fcBytes;
  function fcFree(e) { fcBytes -= e.cv.width * e.cv.height * 4; e.cv.width = 0; e.cv.height = 0; }
  function cached(key, W, H, stamp, fn) {
    let e = FC.get(key);
    if (e && (e.W !== W || e.H !== H)) { FC.delete(key); fcFree(e); e = null; }
    if (!e) {
      if (fcNew >= 28 && !S._baking) return null;
      fcNew++;
      e = { cv: document.createElement('canvas'), stamp: null, W, H };
      e.cv.width = Math.ceil(W * FS); e.cv.height = Math.ceil(H * FS);
      fcBytes += e.cv.width * e.cv.height * 4;
      FC.set(key, e);
      // najstarejši (najdlje nerabljeni) vnosi gredo ven, pomnilnik se sprosti takoj
      for (const [k, old] of FC) {
        if (!fcOver() && FC.size <= FC_MAX_N) break;
        if (old === e) break;
        FC.delete(k); fcFree(old);
      }
    } else { FC.delete(key); FC.set(key, e); }
    if (e.stamp !== stamp && (e.stamp === null || fcRe < 40 || S._baking)) {
      if (e.stamp !== null) fcRe++;
      const c = e.cv.getContext('2d');
      c.setTransform(FS, 0, 0, FS, 0, 0);
      c.clearRect(0, 0, W, H);
      fn(c);
      e.stamp = stamp;
    }
    return e.cv;
  }
  function cface(ctx, f, key, W, H, stamp, fn) {
    const cv = cached(key, W, H, stamp, fn);
    if (cv) onFace(ctx, f, W, H, (c) => c.drawImage(cv, 0, 0, W, H));
  }
  /** Žig za valje: med vrtenjem ~14 sličic/s, sicer le ob novem krogu. */
  function rstamp(v, on, seed, n) {
    const cycle = 2.6;
    const ph = (v.t + seed * 0.37) % cycle;
    const round = Math.floor((v.t + seed * 0.37) / cycle);
    const fl = v.flash ? 'F' + Math.floor(v.t * 8) : '';
    if (on && ph < 0.8 + n * 0.16 + 0.05) return 'S' + Math.floor(v.t * 10) + fl;
    return 'R' + round + (on ? 1 : 0) + fl;
  }
  /** Valji kot ločena (manjša) predpomnjena ploskev znotraj ploskve f (W×H). */
  function reelFace(ctx, f, W, H, x, y, w, h, key, n, rows, th, v, on, seed) {
    const g = sub(f, x / W, 1 - (y + h) / H, (x + w) / W, 1 - y / H);
    S.dyn(ctx, (ctx) => cface(ctx, g, key + 'r', w, h, rstamp(v, on, seed, n), (c) => reels(c, 0, 0, w, h, n, rows, th, v.t, on, seed, v.flash)));
  }
  /** Svetleč trak (brez dragega shadowBlur). */
  function strip(ctx, f, u0, v0, u1, v1, col, a) {
    ctx.globalAlpha = a * 0.35;
    fquad(ctx, sub(f, u0 - 0.02, v0, u1 + 0.02, v1), col);
    ctx.globalAlpha = a;
    fquad(ctx, sub(f, u0, v0, u1, v1), col);
    ctx.globalAlpha = 1;
  }
  function img(ctx, f, cv) {
    onFace(ctx, f, cv.width, cv.height, (c) => c.drawImage(cv, 0, 0));
  }
  function mk(w, h, fn) {
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    fn(cv.getContext('2d'), w, h);
    return cv;
  }
  const hash = (a, b) => {
    let h = (a * 374761393 + b * 668265263) | 0;
    h = (h ^ (h >>> 13)) * 1274126177;
    return (h ^ (h >>> 16)) >>> 0;
  };

  /* ------------------------- simboli na valjih ------------------------- */

  function lingrad(c, x0, y0, x1, y1, stops) {
    const g = c.createLinearGradient(x0, y0, x1, y1);
    stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
    return g;
  }
  function ball(c, x, y, r, col) {
    const g = c.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
    g.addColorStop(0, shade(col, 0.55));
    g.addColorStop(0.55, col);
    g.addColorStop(1, shade(col, -0.45));
    c.fillStyle = g;
    c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
  }
  function star(c, x, y, r1, r2, n) {
    c.beginPath();
    for (let i = 0; i < n * 2; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / n;
      const r = i % 2 ? r2 : r1;
      c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    c.closePath();
  }
  function letter(c, t, col, size) {
    c.font = '900 ' + (size || 40) + 'px Georgia, "Times New Roman", serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineWidth = 5; c.strokeStyle = '#1a0d00'; c.strokeText(t, 0, 2);
    c.fillStyle = lingrad(c, 0, -20, 0, 20, [shade(col, 0.6), col, shade(col, -0.4)]);
    c.fillText(t, 0, 2);
  }

  const SYMDRAW = {
    cherry(c) {
      c.strokeStyle = '#2e7d32'; c.lineWidth = 3; c.lineCap = 'round';
      c.beginPath(); c.moveTo(-10, 4); c.quadraticCurveTo(-6, -14, 6, -22); c.moveTo(11, 9); c.quadraticCurveTo(10, -8, 6, -22); c.stroke();
      c.fillStyle = '#43a047'; c.beginPath(); c.ellipse(13, -20, 9, 4, -0.4, 0, TAU); c.fill();
      ball(c, -10, 10, 11, '#d0021b'); ball(c, 11, 14, 11, '#e0102b');
    },
    lemon(c) {
      c.fillStyle = lingrad(c, -20, -16, 20, 16, ['#fff59d', '#fdd835', '#c79a00']);
      c.beginPath(); c.ellipse(0, 0, 23, 16, -0.25, 0, TAU); c.fill();
      c.beginPath(); c.ellipse(-22, 5, 4, 3, 0, 0, TAU); c.ellipse(22, -5, 4, 3, 0, 0, TAU); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.5)'; c.beginPath(); c.ellipse(-6, -7, 8, 3, -0.3, 0, TAU); c.fill();
    },
    plum(c) {
      ball(c, 0, 4, 19, '#6a1b9a');
      c.strokeStyle = '#5d4037'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, -14); c.lineTo(3, -24); c.stroke();
      c.fillStyle = '#66bb6a'; c.beginPath(); c.ellipse(10, -20, 8, 4, -0.5, 0, TAU); c.fill();
    },
    grape(c) {
      const pts = [[-12, -10], [0, -10], [12, -10], [-6, 0], [6, 0], [-12, 0], [12, 0], [0, 10], [-6, 19], [6, 10], [0, 22]];
      pts.forEach((p) => ball(c, p[0], p[1], 7, '#7b1fa2'));
      c.fillStyle = '#43a047'; c.beginPath(); c.ellipse(4, -21, 10, 4, 0.3, 0, TAU); c.fill();
    },
    melon(c) {
      c.save();
      c.beginPath(); c.ellipse(0, 0, 24, 18, 0, 0, TAU); c.clip();
      c.fillStyle = '#2e7d32'; c.fillRect(-26, -20, 52, 40);
      c.fillStyle = '#81c784';
      for (let i = -3; i <= 3; i++) { c.beginPath(); c.ellipse(i * 7, 0, 2.2, 18, 0, 0, TAU); c.fill(); }
      c.fillStyle = 'rgba(255,255,255,0.25)'; c.beginPath(); c.ellipse(-8, -8, 10, 4, -0.3, 0, TAU); c.fill();
      c.restore();
    },
    orange(c) { ball(c, 0, 2, 20, '#fb8c00'); c.fillStyle = '#43a047'; c.beginPath(); c.ellipse(4, -18, 8, 4, 0.3, 0, TAU); c.fill(); },
    seven(c) {
      c.font = '900 56px Georgia, "Times New Roman", serif';
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.lineWidth = 7; c.strokeStyle = '#ffd54f'; c.strokeText('7', 0, 3);
      c.lineWidth = 3; c.strokeStyle = '#5d0000'; c.strokeText('7', 0, 3);
      c.fillStyle = lingrad(c, 0, -24, 0, 24, ['#ff8a80', '#e53935', '#8e0000']);
      c.fillText('7', 0, 3);
    },
    bar(c) {
      c.fillStyle = '#111'; rr(c, -26, -12, 52, 24, 5); c.fill();
      c.strokeStyle = '#ffd54f'; c.lineWidth = 2.5; c.stroke();
      c.font = '900 17px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillStyle = '#fff'; c.fillText('BAR', 0, 1);
    },
    bell(c) {
      c.fillStyle = lingrad(c, -20, 0, 20, 0, ['#8d6e00', '#ffe082', '#ffca28', '#8d6e00']);
      c.beginPath(); c.moveTo(-20, 14); c.quadraticCurveTo(-18, -22, 0, -22); c.quadraticCurveTo(18, -22, 20, 14); c.closePath(); c.fill();
      c.fillRect(-23, 12, 46, 5);
      ball(c, 0, 20, 5, '#a1887f');
    },
    star(c) {
      c.fillStyle = lingrad(c, 0, -24, 0, 24, ['#fff9c4', '#ffd600', '#ff8f00']);
      star(c, 0, 2, 26, 11, 5); c.fill();
      c.strokeStyle = '#b26a00'; c.lineWidth = 2; c.stroke();
    },
    diamond(c) {
      c.fillStyle = '#4dd0e1';
      c.beginPath(); c.moveTo(-24, -6); c.lineTo(-12, -20); c.lineTo(12, -20); c.lineTo(24, -6); c.lineTo(0, 24); c.closePath(); c.fill();
      c.fillStyle = '#b2ebf2'; c.beginPath(); c.moveTo(-24, -6); c.lineTo(-12, -20); c.lineTo(-4, -6); c.closePath(); c.fill();
      c.fillStyle = '#e0f7fa'; c.beginPath(); c.moveTo(-4, -6); c.lineTo(4, -20); c.lineTo(12, -20); c.lineTo(10, -6); c.closePath(); c.fill();
      c.fillStyle = '#0097a7'; c.beginPath(); c.moveTo(10, -6); c.lineTo(24, -6); c.lineTo(0, 24); c.closePath(); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.9)'; star(c, -10, -12, 6, 1.5, 4); c.fill();
    },
    crown(c) {
      c.fillStyle = lingrad(c, 0, -20, 0, 18, ['#fff59d', '#ffc107', '#a86f00']);
      c.beginPath(); c.moveTo(-24, 16); c.lineTo(-26, -12); c.lineTo(-12, 2); c.lineTo(0, -20); c.lineTo(12, 2); c.lineTo(26, -12); c.lineTo(24, 16); c.closePath(); c.fill();
      c.strokeStyle = '#7a4f00'; c.lineWidth = 2; c.stroke();
      ball(c, 0, 8, 5, '#e53935'); ball(c, -14, 9, 4, '#1e88e5'); ball(c, 14, 9, 4, '#43a047');
    },
    gemR(c) { gem(c, '#e53935'); },
    gemG(c) { gem(c, '#43a047'); },
    gemB(c) { gem(c, '#1e88e5'); },
    gemP(c) { gem(c, '#8e24aa'); },
    coin(c) {
      ball(c, 0, 0, 22, '#ffb300');
      c.strokeStyle = '#a86f00'; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, 16, 0, TAU); c.stroke();
      c.font = '900 24px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillStyle = '#7a4f00'; c.fillText('$', 0, 1);
    },
    dragon(c) {
      ball(c, 0, 0, 23, '#c62828');
      c.strokeStyle = '#ffd54f'; c.lineWidth = 3; c.beginPath(); c.arc(0, 0, 19, 0, TAU); c.stroke();
      c.lineWidth = 4; c.lineCap = 'round';
      c.beginPath(); c.moveTo(-10, -10); c.bezierCurveTo(12, -14, -12, 12, 10, 10); c.stroke();
      c.fillStyle = '#ffd54f'; c.beginPath(); c.arc(-10, -10, 3.5, 0, TAU); c.fill();
    },
    ankh(c) {
      c.strokeStyle = lingrad(c, 0, -24, 0, 24, ['#fff59d', '#ffc107', '#a86f00']); c.lineWidth = 6; c.lineCap = 'round';
      c.beginPath(); c.ellipse(0, -12, 7, 10, 0, 0, TAU); c.moveTo(0, -2); c.lineTo(0, 24); c.moveTo(-15, 2); c.lineTo(15, 2); c.stroke();
    },
    eye(c) {
      c.fillStyle = '#fff8e1'; c.beginPath(); c.moveTo(-24, 0); c.quadraticCurveTo(0, -20, 24, 0); c.quadraticCurveTo(0, 16, -24, 0); c.fill();
      ball(c, 0, -1, 9, '#1565c0'); c.fillStyle = '#111'; c.beginPath(); c.arc(0, -1, 4, 0, TAU); c.fill();
      c.strokeStyle = '#ffc107'; c.lineWidth = 3;
      c.beginPath(); c.moveTo(-24, 0); c.quadraticCurveTo(0, -20, 24, 0); c.moveTo(-4, 10); c.lineTo(-8, 24); c.stroke();
    },
    pyramid(c) {
      c.fillStyle = '#ffca28'; c.beginPath(); c.moveTo(0, -22); c.lineTo(-26, 20); c.lineTo(0, 20); c.closePath(); c.fill();
      c.fillStyle = '#c78f00'; c.beginPath(); c.moveTo(0, -22); c.lineTo(26, 20); c.lineTo(0, 20); c.closePath(); c.fill();
      c.strokeStyle = 'rgba(80,50,0,0.4)'; c.lineWidth = 1;
      for (let i = 1; i < 5; i++) { const y = -22 + i * 8.4; c.beginPath(); c.moveTo(-i * 5.2, y); c.lineTo(i * 5.2, y); c.stroke(); }
    },
    sun(c) {
      c.fillStyle = '#ffb300';
      for (let i = 0; i < 12; i++) { c.save(); c.rotate((i * Math.PI) / 6); c.beginPath(); c.moveTo(-3, -16); c.lineTo(0, -27); c.lineTo(3, -16); c.fill(); c.restore(); }
      ball(c, 0, 0, 15, '#ff7043');
    },
    cactus(c) {
      c.fillStyle = '#2e7d32'; c.strokeStyle = '#1b5e20'; c.lineWidth = 2;
      rr(c, -6, -24, 12, 48, 6); c.fill(); c.stroke();
      rr(c, -20, -10, 8, 18, 4); c.fill(); rr(c, 12, -16, 8, 18, 4); c.fill();
      c.fillRect(-16, 4, 12, 6); c.fillRect(4, -2, 12, 6);
    },
    titan(c) {
      c.fillStyle = lingrad(c, 0, -24, 0, 24, ['#64b5f6', '#0d47a1', '#071d47']);
      c.beginPath(); c.moveTo(-20, -22); c.lineTo(20, -22); c.lineTo(20, 4); c.quadraticCurveTo(20, 18, 0, 26); c.quadraticCurveTo(-20, 18, -20, 4); c.closePath(); c.fill();
      c.strokeStyle = '#ffd54f'; c.lineWidth = 3; c.stroke();
      c.font = '900 30px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillStyle = '#ffd54f'; c.fillText('T', 0, 1);
    },
    ball(c) {
      ball(c, 0, 0, 22, '#f5f5f5');
      c.fillStyle = '#111';
      star(c, 0, 0, 7, 7 * Math.cos(Math.PI / 5), 5); c.fill();
      [[0, -16], [15, -5], [9, 13], [-9, 13], [-15, -5]].forEach((p) => { c.beginPath(); c.arc(p[0], p[1], 4, 0, TAU); c.fill(); });
    },
    trophy(c) {
      c.fillStyle = lingrad(c, -20, 0, 20, 0, ['#a86f00', '#ffe082', '#ffc107', '#a86f00']);
      c.beginPath(); c.moveTo(-16, -22); c.lineTo(16, -22); c.quadraticCurveTo(16, 4, 0, 8); c.quadraticCurveTo(-16, 4, -16, -22); c.fill();
      c.fillRect(-3, 6, 6, 10); c.fillRect(-12, 16, 24, 6);
      c.strokeStyle = '#ffc107'; c.lineWidth = 3;
      c.beginPath(); c.arc(-17, -12, 6, Math.PI * 0.5, Math.PI * 1.5); c.stroke();
      c.beginPath(); c.arc(17, -12, 6, -Math.PI * 0.5, Math.PI * 0.5); c.stroke();
    },
    /* v5.3.1: simboli novih tem */
    clover(c) {
      c.fillStyle = '#2e9d4a';
      [[0, -11], [11, 0], [0, 11], [-11, 0]].forEach((p) => { c.beginPath(); c.arc(p[0] * 0.9 - 5, p[1] * 0.9 - 5, 9, 0, TAU); c.arc(p[0] * 0.9 + 5, p[1] * 0.9 + 5, 9, 0, TAU); c.fill(); });
      ball(c, 0, 0, 7, '#43c463');
      c.strokeStyle = '#1b6a2f'; c.lineWidth = 3.5; c.lineCap = 'round';
      c.beginPath(); c.moveTo(4, 6); c.quadraticCurveTo(10, 18, 16, 24); c.stroke();
    },
    horseshoe(c) {
      c.strokeStyle = lingrad(c, -22, 0, 22, 0, ['#8d6e63', '#e0e0e0', '#9e9e9e']); c.lineWidth = 9; c.lineCap = 'round';
      c.beginPath(); c.arc(0, -2, 16, Math.PI * 0.85, Math.PI * 2.15); c.stroke();
      c.fillStyle = '#5d4037';
      [-0.9, -0.45, 0, 0.45, 0.9].forEach((k) => { const a = -Math.PI / 2 + k * 1.6; c.beginPath(); c.arc(Math.cos(a) * 16, -2 + Math.sin(a) * 16, 1.6, 0, TAU); c.fill(); });
    },
    pearl(c) {
      c.fillStyle = '#5e35b1'; c.beginPath(); c.ellipse(0, 8, 24, 10, 0, 0, TAU); c.fill();
      ball(c, 0, -2, 15, '#f3f0ff');
      c.fillStyle = 'rgba(255,255,255,0.95)'; c.beginPath(); c.arc(-5, -8, 4, 0, TAU); c.fill();
    },
    shell(c) {
      c.fillStyle = lingrad(c, 0, -22, 0, 22, ['#ffccbc', '#ff8a65', '#d84315']);
      c.beginPath(); c.moveTo(0, 22); c.lineTo(-24, -6); c.quadraticCurveTo(0, -30, 24, -6); c.closePath(); c.fill();
      c.strokeStyle = 'rgba(120,40,10,0.55)'; c.lineWidth = 2;
      for (let i = -3; i <= 3; i++) { c.beginPath(); c.moveTo(0, 22); c.lineTo(i * 7, -16 + Math.abs(i) * 2.5); c.stroke(); }
    },
    planet(c) {
      ball(c, 0, 0, 15, '#7e57c2');
      c.strokeStyle = '#ffd54f'; c.lineWidth = 3.5;
      c.beginPath(); c.ellipse(0, 0, 26, 8, -0.35, 0, TAU); c.stroke();
      c.fillStyle = 'rgba(255,255,255,0.35)'; c.beginPath(); c.arc(-5, -6, 4, 0, TAU); c.fill();
    },
    rocket(c) {
      c.fillStyle = '#ff7043'; c.beginPath(); c.moveTo(-6, 14); c.lineTo(0, 26); c.lineTo(6, 14); c.fill();
      c.fillStyle = lingrad(c, -9, 0, 9, 0, ['#b0bec5', '#ffffff', '#90a4ae']);
      c.beginPath(); c.moveTo(0, -26); c.quadraticCurveTo(12, -10, 9, 14); c.lineTo(-9, 14); c.quadraticCurveTo(-12, -10, 0, -26); c.fill();
      c.fillStyle = '#e53935'; c.beginPath(); c.moveTo(-9, 4); c.lineTo(-17, 18); c.lineTo(-9, 14); c.fill(); c.beginPath(); c.moveTo(9, 4); c.lineTo(17, 18); c.lineTo(9, 14); c.fill();
      ball(c, 0, -6, 5, '#29b6f6');
    },
    mask(c) {
      c.fillStyle = lingrad(c, -24, 0, 24, 0, ['#ffd54f', '#ff4081', '#7c4dff']);
      c.beginPath(); c.moveTo(-24, -6); c.quadraticCurveTo(-12, -18, 0, -8); c.quadraticCurveTo(12, -18, 24, -6); c.quadraticCurveTo(20, 14, 0, 6); c.quadraticCurveTo(-20, 14, -24, -6); c.fill();
      c.fillStyle = '#1a0f24'; c.beginPath(); c.ellipse(-10, -4, 6, 3.5, 0.2, 0, TAU); c.ellipse(10, -4, 6, 3.5, -0.2, 0, TAU); c.fill();
      c.strokeStyle = '#ffd54f'; c.lineWidth = 2; c.beginPath(); c.moveTo(18, -12); c.quadraticCurveTo(24, -26, 14, -26); c.stroke();
    },
    lotus(c) {
      c.fillStyle = '#f48fb1';
      for (let i = -2; i <= 2; i++) { c.save(); c.rotate(i * 0.42); c.beginPath(); c.moveTo(0, 12); c.quadraticCurveTo(-9, -6, 0, -22); c.quadraticCurveTo(9, -6, 0, 12); c.fill(); c.restore(); }
      c.fillStyle = '#ffd54f'; c.beginPath(); c.arc(0, 8, 4, 0, TAU); c.fill();
      c.fillStyle = '#2e7d32'; c.beginPath(); c.ellipse(0, 18, 22, 5, 0, 0, TAU); c.fill();
    },
    A(c) { letter(c, 'A', '#e53935'); },
    K(c) { letter(c, 'K', '#1e88e5'); },
    Q(c) { letter(c, 'Q', '#8e24aa'); },
    J(c) { letter(c, 'J', '#43a047'); },
  };
  function gem(c, col) {
    c.fillStyle = col;
    c.beginPath();
    for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + (i * Math.PI) / 3; c.lineTo(Math.cos(a) * 21, Math.sin(a) * 21); }
    c.closePath(); c.fill();
    c.fillStyle = shade(col, 0.45);
    c.beginPath();
    for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + (i * Math.PI) / 3; c.lineTo(Math.cos(a) * 11, Math.sin(a) * 11); }
    c.closePath(); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.7)'; c.beginPath(); c.ellipse(-6, -8, 5, 2.5, -0.5, 0, TAU); c.fill();
  }

  const SYM = {};
  function symImg(k) {
    if (!SYM[k]) SYM[k] = mk(64, 64, (c) => { c.translate(32, 32); (SYMDRAW[k] || SYMDRAW.star)(c); });
    return SYM[k];
  }

  const THEMES = {
    fruit: { syms: ['cherry', 'lemon', 'plum', 'melon', 'grape', 'orange', 'seven', 'bell'], bg: ['#2a0f4d', '#120624'], reel: 'classic', t1: '#ffd54f', t2: '#ff5252' },
    sevens: { syms: ['seven', 'bar', 'star', 'cherry', 'bell', 'seven', 'melon'], bg: ['#0d2b6b', '#061235'], reel: 'classic', t1: '#ff8a65', t2: '#ffeb3b' },
    neon: { syms: ['diamond', 'seven', 'star', 'gemP', 'gemB', 'bar', 'A', 'K'], bg: ['#16063a', '#05010f'], reel: 'video', t1: '#00f5d4', t2: '#ff4fd8' },
    sunset: { syms: ['sun', 'cactus', 'gemR', 'coin', 'A', 'K', 'Q', 'J'], bg: ['#ff8f00', '#4a148c'], reel: 'video', t1: '#fff3e0', t2: '#ffb300' },
    dragon: { syms: ['dragon', 'coin', 'gemR', 'gemG', 'A', 'K', 'Q', 'J'], bg: ['#8e0000', '#2b0000'], reel: 'video', t1: '#ffd54f', t2: '#ff8a65' },
    egypt: { syms: ['ankh', 'eye', 'pyramid', 'gemB', 'coin', 'A', 'K', 'Q'], bg: ['#0d2847', '#03101f'], reel: 'video', t1: '#ffd54f', t2: '#ffe082' },
    diamond: { syms: ['diamond', 'crown', 'gemB', 'gemP', 'seven', 'bar', 'star'], bg: ['#0a1f4d', '#020817'], reel: 'video', t1: '#e3f2fd', t2: '#7fd8ff' },
    vault: { syms: ['coin', 'diamond', 'crown', 'seven', 'bar', 'gemR', 'star'], bg: ['#3a0d55', '#12021f'], reel: 'video', t1: '#ffd54f', t2: '#fdcb6e' },
    sport: { syms: ['ball', 'trophy', 'seven', 'star', 'coin', 'A', 'K'], bg: ['#0b2d6b', '#03101f'], reel: 'video', t1: '#39d353', t2: '#ffffff' },
    titan: { syms: ['titan', 'seven', 'bar', 'crown', 'diamond', 'star', 'bell'], bg: ['#0b2d6b', '#020a1f'], reel: 'classic', t1: '#ffd54f', t2: '#ff5252' },
    irish: { syms: ['clover', 'horseshoe', 'coin', 'seven', 'bell', 'A', 'K', 'Q'], bg: ['#0f5a2e', '#03200f'], reel: 'video', t1: '#c8ff9e', t2: '#ffd54f' },
    ocean: { syms: ['pearl', 'shell', 'gemB', 'coin', 'A', 'K', 'Q', 'J'], bg: ['#006d8f', '#021a33'], reel: 'video', t1: '#e0f7ff', t2: '#4dd0e1' },
    space: { syms: ['planet', 'rocket', 'star', 'gemP', 'diamond', 'A', 'K', 'Q'], bg: ['#1a0b4d', '#02010d'], reel: 'video', t1: '#e1d5ff', t2: '#7c4dff' },
    carnival: { syms: ['mask', 'gemR', 'star', 'coin', 'crown', 'A', 'K', 'Q'], bg: ['#6a0d55', '#1c0219'], reel: 'video', t1: '#fff0b3', t2: '#ff4081' },
    lotus: { syms: ['lotus', 'dragon', 'coin', 'gemG', 'gemR', 'A', 'K', 'Q'], bg: ['#5a0f2e', '#1a0410'], reel: 'video', t1: '#ffe0f0', t2: '#ffd54f' },
  };

  /* ------------------------- grafike na zaslonih ------------------------- */

  const ART = {};
  function titleOf(def) {
    const n = def.name.replace(/^(Starline|Aurelia|Danubia|Silverline)\s+/, '');
    return n.toUpperCase();
  }
  function fitText(c, text, maxW, size, font) {
    let s = size;
    do { c.font = font.replace('{s}', s); s -= 1; } while (c.measureText(text).width > maxW && s > 8);
  }
  function titleText(c, text, x, y, maxW, size, th) {
    fitText(c, text, maxW, size, '900 {s}px Georgia, "Times New Roman", serif');
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineJoin = 'round';
    c.lineWidth = 6; c.strokeStyle = 'rgba(0,0,0,0.75)'; c.strokeText(text, x, y);
    c.lineWidth = 2.5; c.strokeStyle = th.t2; c.strokeText(text, x, y);
    c.fillStyle = lingrad(c, 0, y - size / 2, 0, y + size / 2, ['#ffffff', th.t1, shade(th.t1, -0.35)]);
    c.fillText(text, x, y);
  }
  /** Grafika zgornjega zaslona (tema + naslov), 200×120. */
  function artFor(type) {
    if (ART[type]) return ART[type];
    const def = CFG.ITEMS[type];
    const th = THEMES[def.theme] || THEMES.fruit;
    ART[type] = mk(200, 120, (c, W, H) => {
      c.fillStyle = lingrad(c, 0, 0, 0, H, [th.bg[0], th.bg[1]]);
      c.fillRect(0, 0, W, H);
      const t = def.theme;
      if (t === 'sunset') {
        ball(c, 100, 78, 34, '#ffca28');
        c.fillStyle = '#3e1a12';
        c.beginPath(); c.moveTo(0, 120); c.lineTo(0, 86); c.lineTo(30, 70); c.lineTo(55, 84); c.lineTo(90, 64); c.lineTo(125, 88); c.lineTo(160, 72); c.lineTo(200, 90); c.lineTo(200, 120); c.fill();
      } else if (t === 'neon') {
        c.strokeStyle = 'rgba(255,79,216,0.55)'; c.lineWidth = 1;
        for (let i = 0; i < 12; i++) { c.beginPath(); c.moveTo(100 + (i - 6) * 8, 80); c.lineTo(100 + (i - 6) * 40, 120); c.stroke(); }
        for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(0, 84 + i * i * 2.2); c.lineTo(200, 84 + i * i * 2.2); c.stroke(); }
        c.fillStyle = '#05010f';
        [[10, 40], [30, 55], [48, 30], [70, 50], [128, 36], [150, 58], [170, 26], [188, 48]].forEach((b) => c.fillRect(b[0], b[1] + 20, 16, 80));
        c.fillStyle = 'rgba(0,245,212,0.8)';
        for (let i = 0; i < 40; i++) c.fillRect(10 + ((i * 37) % 185), 62 + ((i * 53) % 18), 2, 2);
      } else if (t === 'dragon') {
        c.strokeStyle = 'rgba(255,213,79,0.25)'; c.lineWidth = 2;
        for (let i = 0; i < 8; i++) { c.beginPath(); c.arc(100, 70, 12 + i * 12, 0, TAU); c.stroke(); }
        c.save(); c.translate(100, 76); c.scale(1.4, 1.4); SYMDRAW.dragon(c); c.restore();
      } else if (t === 'egypt') {
        c.fillStyle = 'rgba(255,255,255,0.7)';
        for (let i = 0; i < 30; i++) c.fillRect((i * 67) % 200, (i * 29) % 60, 1.5, 1.5);
        c.save(); c.translate(60, 92); c.scale(1.2, 1.2); SYMDRAW.pyramid(c); c.restore();
        c.save(); c.translate(140, 98); c.scale(0.9, 0.9); SYMDRAW.pyramid(c); c.restore();
      } else if (t === 'diamond' || t === 'vault') {
        for (let i = 0; i < 18; i++) {
          c.fillStyle = 'rgba(255,255,255,' + (0.3 + (i % 3) * 0.2) + ')';
          star(c, (i * 47) % 200, 50 + ((i * 31) % 70), 4, 1, 4); c.fill();
        }
        c.save(); c.translate(100, 82); c.scale(1.3, 1.3); (t === 'vault' ? SYMDRAW.coin : SYMDRAW.diamond)(c); c.restore();
      } else if (t === 'irish') {
        c.save(); c.translate(100, 80); for (let i = 0; i < 7; i++) { c.strokeStyle = ['#e53935', '#ff9800', '#ffeb3b', '#43a047', '#1e88e5', '#3949ab', '#8e24aa'][i]; c.lineWidth = 4; c.beginPath(); c.arc(0, 40, 84 - i * 5, Math.PI, 0); c.stroke(); } c.restore();
        c.save(); c.translate(56, 88); SYMDRAW.clover(c); c.restore();
        c.save(); c.translate(146, 92); SYMDRAW.coin(c); c.restore();
      } else if (t === 'ocean') {
        for (let i = 0; i < 6; i++) { c.strokeStyle = 'rgba(180,240,255,' + (0.12 + i * 0.04) + ')'; c.lineWidth = 2; c.beginPath(); for (let x = 0; x <= 200; x += 10) { const y = 60 + i * 10 + Math.sin(x / 18 + i) * 4; x ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke(); }
        c.save(); c.translate(100, 88); c.scale(1.2, 1.2); SYMDRAW.pearl(c); c.restore();
      } else if (t === 'space') {
        for (let i = 0; i < 40; i++) { c.fillStyle = 'rgba(255,255,255,' + (0.3 + (i % 4) * 0.18) + ')'; c.fillRect((i * 53) % 200, (i * 37) % 120, 1.6, 1.6); }
        c.save(); c.translate(70, 86); SYMDRAW.planet(c); c.restore();
        c.save(); c.translate(140, 84); c.rotate(0.5); SYMDRAW.rocket(c); c.restore();
      } else if (t === 'carnival') {
        for (let i = 0; i < 26; i++) { c.fillStyle = ['#ffd54f', '#ff4081', '#7c4dff', '#00e5ff'][i % 4]; c.fillRect((i * 41) % 200, 48 + (i * 29) % 70, 3, 6); }
        c.save(); c.translate(100, 86); c.scale(1.4, 1.4); SYMDRAW.mask(c); c.restore();
      } else if (t === 'lotus') {
        c.strokeStyle = 'rgba(255,213,79,0.22)'; c.lineWidth = 2;
        for (let i = 0; i < 6; i++) { c.beginPath(); c.arc(100, 120, 20 + i * 18, Math.PI, 0); c.stroke(); }
        c.save(); c.translate(100, 88); c.scale(1.3, 1.3); SYMDRAW.lotus(c); c.restore();
      } else if (t === 'titan') {
        const g = c.createRadialGradient(100, 80, 5, 100, 80, 110);
        g.addColorStop(0, 'rgba(255,213,79,0.55)'); g.addColorStop(1, 'rgba(255,213,79,0)');
        c.fillStyle = g; c.fillRect(0, 0, W, H);
        c.save(); c.translate(100, 84); c.scale(1.2, 1.2); SYMDRAW.titan(c); c.restore();
      } else {
        // fruit / sevens: žarki
        c.save(); c.translate(100, 80);
        for (let i = 0; i < 16; i++) { c.rotate(Math.PI / 8); c.fillStyle = i % 2 ? 'rgba(255,255,255,0.06)' : 'rgba(255,215,0,0.1)'; c.beginPath(); c.moveTo(0, 0); c.lineTo(-20, -140); c.lineTo(20, -140); c.fill(); }
        c.restore();
        c.save(); c.translate(70, 84); (t === 'sevens' ? SYMDRAW.seven : SYMDRAW.cherry)(c); c.restore();
        c.save(); c.translate(130, 84); (t === 'sevens' ? SYMDRAW.star : SYMDRAW.melon)(c); c.restore();
      }
      titleText(c, titleOf(def), 100, 30, 186, 30, th);
      c.strokeStyle = 'rgba(255,255,255,0.15)'; c.lineWidth = 2; c.strokeRect(1, 1, W - 2, H - 2);
    });
    return ART[type];
  }

  const RBG = {};
  function reelBg(th) {
    const k = th.bg[0] + th.reel;
    if (!RBG[k]) {
      RBG[k] = mk(16, 64, (c) => {
        c.fillStyle = th.reel === 'classic' ? lingrad(c, 0, 0, 0, 64, ['#b8b8b8', '#ffffff', '#ffffff', '#b8b8b8']) : lingrad(c, 0, 0, 0, 64, [th.bg[1], shade(th.bg[0], -0.2), th.bg[1]]);
        c.fillRect(0, 0, 16, 64);
      });
    }
    return RBG[k];
  }
  let REEL_SHADE = null;
  function reelShade() {
    if (!REEL_SHADE) REEL_SHADE = mk(16, 64, (c) => { c.fillStyle = lingrad(c, 0, 0, 0, 64, ['rgba(0,0,0,0.55)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.55)']); c.fillRect(0, 0, 16, 64); });
    return REEL_SHADE;
  }

  /** Valji: n stolpcev × rows vrstic v pravokotniku (x,y,w,h). */
  function reels(c, x, y, w, h, n, rows, th, t, spin, seed, flash) {
    const classic = th.reel === 'classic';
    c.fillStyle = '#05060a';
    c.fillRect(x - 2, y - 2, w + 4, h + 4);
    const cw = w / n, ch = h / rows;
    const cycle = 2.6;
    const round = Math.floor((t + seed * 0.37) / cycle);
    const ph = (t + seed * 0.37) % cycle;
    for (let i = 0; i < n; i++) {
      const rx = x + i * cw + 1;
      const spinning = spin && ph < 0.8 + i * 0.16;
      c.save();
      c.beginPath(); c.rect(rx, y, cw - 2, h); c.clip();
      c.drawImage(reelBg(th), rx, y, cw - 2, h);
      const off = spinning ? ((t * 7.3 + i * 0.37) % 1) : 0;
      const shift = spinning ? Math.floor(t * 7.3 + i * 0.37) : 0;
      if (spinning) c.globalAlpha = 0.7;
      for (let r = -1; r <= rows; r++) {
        const k = th.syms[hash(round * 7 + i, r - shift + 50 + seed) % th.syms.length];
        const sz = Math.min(cw, ch) * 0.86;
        const sy = y + (r + off) * ch + (ch - sz * (spinning ? 1.35 : 1)) / 2;
        c.drawImage(symImg(k), rx + (cw - 2 - sz) / 2, sy, sz, sz * (spinning ? 1.35 : 1));
      }
      c.globalAlpha = 1;
      // senca na vrhu in dnu valja
      c.drawImage(reelShade(), rx, y, cw - 2, h);
      c.restore();
    }
    // dobitna linija
    const win = !spin || ph > 0.8 + n * 0.16 ? hash(round, seed) % 5 === 0 : false;
    if (win || flash) {
      c.strokeStyle = flash ? 'hsl(' + ((t * 400) % 360) + ',100%,60%)' : th.t1;
      c.lineWidth = 3;
      c.strokeRect(x + 1, y + ch * Math.floor(rows / 2) + 1, w - 2, ch - 2);
    }
  }

  /* ------------------------- deli kabineta ------------------------- */

  function trimFace(ctx, f, lvl, t) {
    if (lvl < 2) return;
    const col = lvl >= 3 ? '#e8f4ff' : '#f5c84c';
    if (lvl >= 3) fquad(ctx, f, null, 'rgba(191,227,255,0.35)', 4);
    fquad(ctx, f, null, col, 1.6);
    if (lvl >= 3) {
      // mirna kromirana letev (brez utripanja)
      fquad(ctx, sub(f, 0.05, 0.015, 0.95, 0.045), '#cfe3f5');
    }
  }
  function crownAt(ctx, p, lvl, t) {
    if (lvl < 2 || lvl >= 3) return;
    ctx.fillStyle = lvl >= 3 ? '#f0f8ff' : '#f5c84c';
    ctx.beginPath();
    ctx.moveTo(p[0] - 7, p[1]); ctx.lineTo(p[0] - 7, p[1] - 6); ctx.lineTo(p[0] - 3.5, p[1] - 3); ctx.lineTo(p[0], p[1] - 9);
    ctx.lineTo(p[0] + 3.5, p[1] - 3); ctx.lineTo(p[0] + 7, p[1] - 6); ctx.lineTo(p[0] + 7, p[1]); ctx.closePath();
    ctx.fill();
    if (lvl >= 3) {
      ctx.fillStyle = '#9fd8ff';
      ctx.beginPath(); ctx.arc(p[0], p[1] - 10.5, 2, 0, TAU); ctx.fill();
    }
    noGlow(ctx);
  }
  /** Pult z gumbi pred zaslonom. */
  function deck(ctx, fr, lu0, lu1, lv0, lv1, z, color, btnCols, on, t) {
    lbox(ctx, fr, lu0, lv0, lu1, lv1, z - 4, 4, color);
    const f = lflat(fr, lu0, lu1, lv0, lv1, z);
    const n = btnCols.length;
    S.dyn(ctx, (ctx) => {
    for (let k = 0; k < n; k++) {
      const p = f((k + 0.5) / n, 0.45);
      const lit = on && (k === n - 1 || Math.sin(t * 5 + k) > 0.4);
      const rx = k === n - 1 ? 2.6 : 1.9;
      if (lit) {
        ctx.globalAlpha = 0.35; ctx.fillStyle = btnCols[k];
        ctx.beginPath(); ctx.ellipse(p[0], p[1], rx * 2, rx, 0, 0, TAU); ctx.fill();
        ctx.globalAlpha = 1;
      }
      ctx.fillStyle = lit ? btnCols[k] : shade(btnCols[k], -0.45);
      ctx.beginPath(); ctx.ellipse(p[0], p[1], rx, rx * 0.54, 0, 0, TAU); ctx.fill();
    }
    });
  }
  /** Stol pred avtomatom (kromirana noga, usnjen sedež). */
  function stool(ctx, fr, lu, lv, col) {
    const p = fr.pt(lu, lv);
    const a = P(p[0], p[1], 0), b = P(p[0], p[1], 9);
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(a[0], a[1], 5, 2.5, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#b9c2cc'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    ctx.fillStyle = shade(col, -0.35); ctx.beginPath(); ctx.ellipse(b[0], b[1] + 1, 5, 2.5, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(b[0], b[1], 5, 2.5, 0, 0, TAU); ctx.fill();
  }
  function brandPlate(c, W, H, text, col, bg) {
    c.fillStyle = bg; c.fillRect(0, 0, W, H);
    c.font = '800 ' + Math.round(H * 0.5) + 'px Arial, sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = col; c.fillText(text, W / 2, H / 2 + 1);
  }

  /* ------------------------- 1) Starline (osnovni) ------------------------- */

  function cabStar(ctx, fr, i, def, v, idx, seed, key) {
    const on = v.active && v.occ[idx];
    const th = THEMES[def.theme] || THEMES.fruit;
    const lvl = v.level || 1;
    const L = i + 0.12, R = i + 0.88;
    if (!vis(fr)) deck(ctx, fr, L + 0.02, R - 0.02, 0.06, 0.22, 17, shade(def.color, -0.3), ['#ff5252', '#ffd54f', '#69f0ae', '#ffffff'], on, v.t);
    lbox(ctx, fr, i + 0.1, 0.16, i + 0.9, 0.86, 0, 5, '#15161c');
    lbox(ctx, fr, L, 0.2, R, 0.84, 5, 32, def.color, { mat: 'lacquer', top: shade(def.color, 0.25) });
    const f = lface(fr, L, R, 0.2, 0.2, 5, 37);
    if (vis(fr)) {
      // spodnja vrata z znamko in koritom za kovance
      cface(ctx, sub(f, 0.06, 0.04, 0.94, 0.3), 'door' + def.color, 120, 40, 1, (c) => {
        c.fillStyle = lingrad(c, 0, 0, 0, 40, [shade(def.color, -0.15), shade(def.color, -0.45)]);
        c.fillRect(0, 0, 120, 40);
        c.fillStyle = '#0b0b0f'; c.fillRect(30, 26, 60, 10);
        c.fillStyle = '#ffd54f'; star(c, 20, 13, 7, 3, 5); c.fill();
        c.font = '900 13px Arial, sans-serif'; c.textAlign = 'left'; c.textBaseline = 'middle';
        c.fillStyle = '#fff'; c.fillText('STARLINE', 32, 13);
      });
      // zaslon z valji
      fquad(ctx, sub(f, 0.06, 0.4, 0.94, 0.96), '#0a0a0e');
      S.dyn(ctx, (ctx) => {
        cface(ctx, sub(f, 0.1, 0.44, 0.9, 0.92), key + 's', 120, 90, rstamp(v, on, seed, 3), (c) => {
          c.fillStyle = th.bg[1]; c.fillRect(0, 0, 120, 90);
          reels(c, 4, 18, 112, 68, 3, 3, th, v.t, on, seed, v.flash);
          c.fillStyle = th.bg[0]; c.fillRect(0, 0, 120, 16);
          c.font = '900 11px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
          c.fillStyle = th.t1; c.fillText(titleOf(def), 60, 8.5);
        });
        if (on) { ctx.globalCompositeOperation = 'lighter'; fquad(ctx, sub(f, 0.1, 0.44, 0.9, 0.92), 'rgba(255,255,255,0.05)'); ctx.globalCompositeOperation = 'source-over'; }
      });
      trimFace(ctx, f, lvl, v.t);
    }
    if (vis(fr)) deck(ctx, fr, L + 0.02, R - 0.02, 0.06, 0.22, 17, shade(def.color, -0.3), ['#ff5252', '#ffd54f', '#69f0ae', '#ffffff'], on, v.t);
    // vrh z lučmi
    lbox(ctx, fr, L + 0.04, 0.3, R - 0.04, 0.78, 37, 10 + (lvl >= 2 ? 3 : 0), '#111318');
    if (vis(fr)) {
      const ft = lface(fr, L + 0.04, R - 0.04, 0.3, 0.3, 37, 47 + (lvl >= 2 ? 3 : 0));
      const cols = ['#ff3b3b', '#ffd54f', '#2ecc71', '#3d8bff'];
      const act = on || v.flash ? Math.floor(v.t * 4) % 4 : -1;
      S.dyn(ctx, (ctx) => cface(ctx, ft, key + 't', 100, 40, act + (v.flash ? 'f' : ''), (c) => {
        c.fillStyle = '#0c0d12'; c.fillRect(0, 0, 100, 40);
        cols.forEach((col, k) => {
          const x = 14 + k * 24;
          if (k === act || v.flash) { c.shadowColor = col; c.shadowBlur = 14; }
          c.fillStyle = k === act || v.flash ? col : shade(col, -0.55);
          rr(c, x - 9, 6, 18, 28, 5); c.fill();
          c.shadowBlur = 0;
          c.fillStyle = 'rgba(255,255,255,0.35)'; rr(c, x - 6, 8, 5, 12, 2); c.fill();
        });
      }));
    }
    const cp = fr.pt((L + R) / 2, 0.55);
    crownAt(ctx, P(cp[0], cp[1], 47 + (lvl >= 2 ? 3 : 0)), lvl, v.t);
  }

  /* ------------------------- 2) Aurelia (srednji) ------------------------- */

  function cabAurelia(ctx, fr, i, def, v, idx, seed, key) {
    const on = v.active && v.occ[idx];
    const th = THEMES[def.theme] || THEMES.neon;
    const lvl = v.level || 1;
    const L = i + 0.12, R = i + 0.88, H = 46;
    if (!vis(fr)) deck(ctx, fr, L + 0.02, R - 0.02, 0.06, 0.22, 17, '#1a1a22', ['#ffd54f', '#ff5252', '#40c4ff', '#69f0ae'], on, v.t);
    lbox(ctx, fr, i + 0.1, 0.14, i + 0.9, 0.88, 0, 6, '#121218');
    lbox(ctx, fr, L, 0.2, R, 0.86, 6, H, def.color, { mat: 'lacquer', top: shade(def.color, 0.2) });
    const f = lface(fr, L, R, 0.2, 0.2, 6, 6 + H);
    if (vis(fr)) {
      cface(ctx, f, key + 'f', 100, 160, 1, (c) => {
        c.fillStyle = lingrad(c, 0, 0, 100, 0, [shade(def.color, -0.35), def.color, shade(def.color, 0.15), def.color, shade(def.color, -0.35)]);
        c.fillRect(0, 0, 100, 160);
        // zgornji zaslon (grafika)
        c.fillStyle = '#050507'; c.fillRect(9, 6, 82, 52);
        c.drawImage(artFor(def._type), 11, 8, 78, 48);
        // spodnji zaslon (5 valjev)
        c.fillStyle = '#050507'; c.fillRect(9, 62, 82, 46);
        // vrata
        c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(10, 128, 80, 28);
        c.font = '800 10px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillStyle = def.accent; c.fillText('AURELIA', 50, 142);
      });
      reelFace(ctx, f, 100, 160, 12, 65, 76, 40, key, 5, 3, th, v, on, seed);
      S.dyn(ctx, (ctx) => {
        const la = on ? 0.6 + 0.4 * Math.sin(v.t * 6) : 0.35;
        strip(ctx, f, 0.02, 0.04, 0.06, 0.97, def.accent, la);
        strip(ctx, f, 0.94, 0.04, 0.98, 0.97, def.accent, la);
      });
      trimFace(ctx, f, lvl, v.t);
      // ločni vrh (napis) nad ohišjem
      const fa = lface(fr, L, R, 0.22, 0.22, 6 + H, 6 + H + 18 + (lvl >= 2 ? 3 : 0));
      S.dyn(ctx, (ctx) => cface(ctx, fa, key + 'a', 100, 40, (on ? 1 : 0) + ':' + lvl, (c) => {
        c.beginPath(); c.moveTo(0, 40); c.lineTo(0, 22); c.quadraticCurveTo(50, -14, 100, 22); c.lineTo(100, 40); c.closePath();
        c.fillStyle = lingrad(c, 0, 0, 0, 40, [shade(def.accent, -0.1), shade(def.color, -0.3)]);
        if (on || lvl >= 3) { c.shadowColor = def.accent; c.shadowBlur = 16; }
        c.fill(); c.shadowBlur = 0;
        c.strokeStyle = lvl >= 3 ? '#e8f4ff' : lvl >= 2 ? '#f5c84c' : shade(def.accent, 0.3); c.lineWidth = 2.5; c.stroke();
        titleText(c, titleOf(def), 50, 25, 84, 15, th);
      }));
    }
    if (vis(fr)) deck(ctx, fr, L + 0.02, R - 0.02, 0.06, 0.22, 17, '#1a1a22', ['#ffd54f', '#ff5252', '#40c4ff', '#69f0ae'], on, v.t);
    const cp = fr.pt((L + R) / 2, 0.3);
    crownAt(ctx, P(cp[0], cp[1], 6 + H + 20), lvl, v.t);
  }

  /* ------------------------- 3) Danubia (premium) ------------------------- */

  function cabDanubia(ctx, fr, i, def, v, idx, seed, key) {
    const on = v.active && v.occ[idx];
    const th = THEMES[def.theme] || THEMES.dragon;
    const lvl = v.level || 1;
    const L = i + 0.08, R = i + 0.92, H = 54;
    if (!vis(fr)) deck(ctx, fr, L + 0.03, R - 0.03, 0.05, 0.22, 22, '#9aa3ad', ['#ffffff', '#ffd54f', '#ff5252', '#40c4ff', '#69f0ae', '#ffd54f'], on, v.t);
    lbox(ctx, fr, i + 0.06, 0.12, i + 0.94, 0.9, 0, 6, '#8d96a3', { mat: 'metal', top: '#c9d1da' });
    lbox(ctx, fr, L, 0.2, R, 0.88, 6, H, def.color, { mat: 'lacquer', top: '#2a2e38' });
    const f = lface(fr, L, R, 0.2, 0.2, 6, 6 + H);
    if (vis(fr)) {
      cface(ctx, f, key + 'f', 100, 180, 1, (c) => {
        c.fillStyle = lingrad(c, 0, 0, 0, 180, ['#2a2e38', '#0b0c10', '#16181f']);
        c.fillRect(0, 0, 100, 180);
        // kromirane stranice z LED
        const chrome = lingrad(c, 0, 0, 8, 0, ['#5d6670', '#f4f7fa', '#8d96a3']);
        c.fillStyle = chrome; c.fillRect(0, 0, 8, 180);
        c.save(); c.translate(100, 0); c.scale(-1, 1); c.fillStyle = chrome; c.fillRect(0, 0, 8, 180); c.restore();
        // zgornji 27" zaslon
        c.fillStyle = '#000'; c.fillRect(12, 6, 76, 62);
        c.drawImage(artFor(def._type), 13, 7, 74, 60);
        // spodnji 27" zaslon
        c.fillStyle = '#000'; c.fillRect(12, 72, 76, 62);
        // zaslon na dotik / logotip
        c.fillStyle = '#0d0f14'; c.fillRect(12, 140, 76, 34);
        c.font = '800 10px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillStyle = '#c9d1da'; c.fillText('DANUBIA', 50, 150);
        c.fillStyle = def.accent; c.fillRect(30, 158, 40, 2);
        // odsev na steklu
        c.fillStyle = 'rgba(255,255,255,0.06)';
        c.beginPath(); c.moveTo(12, 6); c.lineTo(52, 6); c.lineTo(22, 70); c.lineTo(12, 70); c.fill();
      });
      reelFace(ctx, f, 100, 180, 14, 76, 72, 54, key, 5, 3, th, v, on, seed);
      S.dyn(ctx, (ctx) => {
        const pa = on ? 0.55 + 0.45 * Math.sin(v.t * 4 + idx) : 0.3;
        strip(ctx, f, 0.08, 0.03, 0.105, 0.97, def.accent, pa);
        strip(ctx, f, 0.895, 0.03, 0.92, 0.97, def.accent, pa);
      });
      trimFace(ctx, f, lvl, v.t);
    }
    if (vis(fr)) deck(ctx, fr, L + 0.03, R - 0.03, 0.05, 0.22, 22, '#9aa3ad', ['#ffffff', '#ffd54f', '#ff5252', '#40c4ff', '#69f0ae', '#ffd54f'], on, v.t);
  }

  /* ------------------------- 4) Silverline (vrhunski, ukrivljen portretni zaslon) ------------------------- */

  function cabSilver(ctx, fr, i, def, v, idx, seed, key) {
    const on = v.active && v.occ[idx];
    const th = THEMES[def.theme] || THEMES.diamond;
    const lvl = v.level || 1;
    const L = i + 0.1, R = i + 0.9;
    if (!vis(fr)) deck(ctx, fr, L, R, 0.03, 0.2, 18, '#2b3140', ['#e3f2fd', '#7fd8ff', '#ffd54f', '#7fd8ff', '#ffffff'], on, v.t);
    lbox(ctx, fr, i + 0.06, 0.1, i + 0.94, 0.92, 0, 5, '#20242e');
    // ohišje (brušen aluminij)
    lbox(ctx, fr, L, 0.36, R, 0.9, 5, 64, '#7c8592', { mat: 'metal', top: '#b9c2cc' });
    lbox(ctx, fr, L, 0.16, R, 0.4, 5, 15, def.color);
    // ukrivljen zaslon: spodaj spredaj, zgoraj nagnjen nazaj
    const f = lface(fr, L + 0.03, R - 0.03, 0.18, 0.4, 20, 74);
    if (vis(fr)) {
      const pulse = 0.55 + 0.45 * Math.sin(v.t * 2.5 + idx);
      S.dyn(ctx, (ctx) => {
        ctx.globalAlpha = on ? 0.25 + 0.2 * pulse : 0.15;
        fquad(ctx, sub(f, -0.1, -0.06, 1.1, 1.06), def.accent);
        ctx.globalAlpha = 1;
        fquad(ctx, sub(f, -0.04, -0.03, 1.04, 1.03), on ? def.accent : shade(def.accent, -0.4));
      });
      cface(ctx, f, key + 'f', 100, 200, 1, (c) => {
        c.fillStyle = '#000'; c.fillRect(0, 0, 100, 200);
        c.drawImage(artFor(def._type), 2, 2, 96, 78);
        c.fillStyle = lingrad(c, 0, 0, 100, 0, ['rgba(0,0,0,0.45)', 'rgba(255,255,255,0.08)', 'rgba(255,255,255,0)', 'rgba(0,0,0,0.45)']);
        c.fillRect(0, 0, 100, 84);
        c.font = '800 9px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(30, 186, 40, 12);
        c.fillStyle = '#e3f2fd'; c.fillText('SILVERLINE', 50, 192.5);
      });
      reelFace(ctx, f, 100, 200, 4, 86, 92, 96, key, 5, 4, th, v, on, seed);
      // odsev na ukrivljenem steklu
      S.dyn(ctx, (ctx) => {
        ctx.globalAlpha = 0.05 + 0.05 * pulse;
        poly(ctx, [f(0.18, 1), f(0.34, 1), f(0.2, 0), f(0.08, 0)], '#ffffff');
        ctx.globalAlpha = 1;
      });
      trimFace(ctx, f, lvl, v.t);
    }
    if (vis(fr)) deck(ctx, fr, L, R, 0.03, 0.2, 18, '#2b3140', ['#e3f2fd', '#7fd8ff', '#ffd54f', '#7fd8ff', '#ffffff'], on, v.t);
    const cp = fr.pt((L + R) / 2, 0.5);
    crownAt(ctx, P(cp[0], cp[1], 76), lvl, v.t);
  }

  /* ------------------------- 5) Titan Millions (mrežni jackpot) ------------------------- */

  function cabTitan(ctx, fr, i, def, v, idx, seed, key) {
    const on = v.active && v.occ[idx];
    const th = THEMES.titan;
    const lvl = v.level || 1;
    const L = i + 0.08, R = i + 0.92, H = 50;
    if (!vis(fr)) deck(ctx, fr, L + 0.02, R - 0.02, 0.05, 0.22, 20, '#d4af37', ['#ff5252', '#ffd54f', '#ffd54f', '#ff5252'], on, v.t);
    lbox(ctx, fr, i + 0.05, 0.1, i + 0.95, 0.92, 0, 7, '#d4af37', { mat: 'gold', top: '#f5d17a' });
    lbox(ctx, fr, L, 0.2, R, 0.88, 7, H, def.color, { mat: 'lacquer', top: shade(def.color, 0.25) });
    const f = lface(fr, L, R, 0.2, 0.2, 7, 7 + H);
    if (vis(fr)) {
      cface(ctx, f, key + 'f', 100, 160, 1, (c) => {
        c.fillStyle = lingrad(c, 0, 0, 100, 0, ['#061a40', '#0e3f91', '#061a40']);
        c.fillRect(0, 0, 100, 160);
        c.strokeStyle = '#ffd54f'; c.lineWidth = 3; c.strokeRect(3, 3, 94, 154);
        // klasični valji (3 × 1, veliki simboli)
        c.fillStyle = '#000'; c.fillRect(10, 52, 80, 50);
        c.drawImage(artFor(def._type), 10, 8, 80, 40);
        // tabela izplačil
        c.fillStyle = '#04102b'; c.fillRect(10, 108, 80, 44);
        c.font = '700 8px Arial, sans-serif'; c.textAlign = 'left'; c.textBaseline = 'middle';
        [['T T T', 'MREŽNI JACKPOT'], ['7 7 7', '1000 ×'], ['BAR BAR', '100 ×']].forEach((r, k) => {
          c.fillStyle = k === 0 ? '#ffd54f' : '#e3f2fd';
          c.fillText(r[0], 14, 117 + k * 13);
          c.textAlign = 'right'; c.fillText(r[1], 86, 117 + k * 13); c.textAlign = 'left';
        });
      });
      reelFace(ctx, f, 100, 160, 12, 54, 76, 46, key, 3, 1, th, v, on, seed);
      trimFace(ctx, f, lvl, v.t);
    }
    if (vis(fr)) deck(ctx, fr, L + 0.02, R - 0.02, 0.05, 0.22, 20, '#d4af37', ['#ff5252', '#ffd54f', '#ffd54f', '#ff5252'], on, v.t);
  }

  /** Velik ločni napis z mrežnim jackpotom nad banko Titan. */
  function titanMarquee(ctx, fr, def, v) {
    const W = fr.W;
    // stebra
    [0.15, W - 0.15].forEach((lu) => {
      const p = fr.pt(lu, 0.6);
      const a = P(p[0], p[1], 57), b = P(p[0], p[1], 84);
      ctx.strokeStyle = '#c9d1da'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    });
    lbox(ctx, fr, 0.05, 0.45, W - 0.05, 0.75, 82, 6, '#0b2d6b', { top: '#d4af37' });
    if (!vis(fr)) return;
    const f = lface(fr, 0.02, W - 0.02, 0.45, 0.45, 88, 138);
    const pool = Math.floor(v.pool || def.jackpot.seed);
    S.dyn(ctx, (ctx) => cface(ctx, f, 'marq' + fr.dir + Math.round(fr.pt(0, 0)[0] * 10) + ':' + fr.pt(0, 0)[1], 300, 100, Math.floor(v.t * 4), (c) => {
      c.beginPath(); c.moveTo(0, 100); c.lineTo(0, 46); c.quadraticCurveTo(150, -40, 300, 46); c.lineTo(300, 100); c.closePath();
      c.fillStyle = lingrad(c, 0, 0, 0, 100, ['#1565c0', '#0b2d6b', '#041533']);
      c.fill();
      c.lineWidth = 5; c.strokeStyle = '#d4af37'; c.stroke();
      // tekoče žarnice po robu
      for (let k = 0; k <= 26; k++) {
        const u = k / 26;
        const x = u * 300, y = 46 - 86 * 2 * u * (1 - u) * 1.0 + (u === 0 || u === 1 ? 0 : 0);
        const lit = (k + Math.floor(v.t * 4)) % 3 === 0;
        c.fillStyle = lit ? '#fff6c2' : '#a8811f';
        if (lit) { c.fillStyle = 'rgba(255,230,128,0.35)'; c.beginPath(); c.arc(x, y + 3, 6, 0, TAU); c.fill(); c.fillStyle = '#fff6c2'; }
        c.beginPath(); c.arc(x, y + 3, 3.2, 0, TAU); c.fill();
      }
      titleText(c, 'TITAN MILLIONS', 150, 32, 200, 26, THEMES.titan);
      // LED števec
      c.fillStyle = '#080000'; rr(c, 40, 52, 220, 38, 6); c.fill();
      c.strokeStyle = '#d4af37'; c.lineWidth = 2; c.stroke();
      const txt = '$' + pool.toLocaleString('en-US');
      c.font = '700 30px "Courier New", monospace';
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillStyle = 'rgba(255,40,40,0.15)'; c.fillText('$88,888,888', 150, 72);
      c.fillStyle = 'rgba(255,40,40,0.35)'; c.fillText(txt, 151, 73); c.fillText(txt, 149, 71);
      c.fillStyle = '#ff3b3b'; c.fillText(txt, 150, 72);
    }));
  }

  /** Skupni napis nad banko/parom (Danubia, Silverline). */
  function bankSign(ctx, fr, def, v, z, style) {
    const W = fr.W;
    lbox(ctx, fr, 0.08, 0.42, W - 0.08, 0.72, z, 14, style === 'silver' ? '#2a1838' : '#0c0d12', { top: style === 'silver' ? '#d4af37' : '#2a2e38' });
    if (!vis(fr)) return;
    const f = lface(fr, 0.08, W - 0.08, 0.42, 0.42, z, z + 14);
    const th = THEMES[def.theme] || THEMES.dragon;
    const pool = def.jackpot ? Math.floor(v.pool || def.jackpot.seed) : 0;
    const bst = Math.floor(v.t * 4) + ':' + (def.jackpot ? Math.round((0.6 + 0.4 * Math.sin(v.t * 4)) * 4) : 0) + (v.flash ? 'F' + Math.floor(v.t * 8) : '');
    S.dyn(ctx, (ctx) => cface(ctx, f, 'sign' + def._type + fr.dir + fr.pt(0, 0).join(','), 100 * W, 40, bst, (c) => {
      const w = 100 * W;
      c.fillStyle = lingrad(c, 0, 0, 0, 40, [shade(th.bg[0], 0.1), th.bg[1]]);
      c.fillRect(0, 0, w, 40);
      if (def.jackpot && !def.jackpot.network) {
        const pulse = 0.6 + 0.4 * Math.sin(v.t * 4);
        c.font = '800 12px Arial, sans-serif'; c.textAlign = 'left'; c.textBaseline = 'middle';
        c.fillStyle = th.t1; c.fillText(titleOf(def), 8, 12);
        c.fillStyle = '#080000'; rr(c, 8, 20, w - 16, 17, 3); c.fill();
        c.font = '700 14px "Courier New", monospace'; c.textAlign = 'center';
        c.shadowColor = '#ffcc33'; c.shadowBlur = 8 * pulse;
        c.fillStyle = '#ffd34d'; c.fillText('JACKPOT $' + Math.floor(v.pool || def.jackpot.seed).toLocaleString('en-US'), w / 2, 29);
        c.shadowBlur = 0;
      } else {
        titleText(c, titleOf(def), w / 2, 21, w - 16, 22, th);
      }
      c.strokeStyle = style === 'silver' ? '#d4af37' : def.accent; c.lineWidth = 2; c.strokeRect(1, 1, w - 2, 38);
      if (v.flash) { c.fillStyle = 'hsla(' + ((v.t * 300) % 360) + ',100%,60%,0.35)'; c.fillRect(0, 0, w, 40); }
    }));
  }

  function slotStyle(fn, opt) {
    return (ctx, it, def, fr, v, els) => {
      def._type = it.type;
      for (let i = 0; i < fr.W; i++) {
        const r = fr.rect(i + 0.05, 0.08, i + 0.95, 0.9);
        const seed = (it.uid * 7 + i * 13) % 97;
        const key = it.uid + ':' + i + ':' + it.type + ':' + (v.level || 1);
        els.push([S.dkr(r), () => fn(ctx, fr, i, def, v, i, seed, key)]);
        if (v.occ && !v.icon) {
          // v5.2: stol (pri zasedenem avtomatu) je premični del; vnos je vedno na istem mestu (plasti peke)
          const sp = fr.pt(i + 0.5, -0.45);
          els.push([S.dkp(sp[0], sp[1]) - 0.1, () => S.dyn(ctx, (ctx) => { if (v.occ[i]) stool(ctx, fr, i + 0.5, -0.45, opt && opt.stool || '#7a1020'); })]);
        }
      }
      if (opt && opt.sign) els.push([99, () => opt.sign(ctx, fr, def, v)]);
    };
  }

  /* ------------------------- 6) Mega zasloni (v4.2): pokončni, ukrivljeni, dvojni ------------------------- */

  /** Mavrični LED trak, ki teče po robu (cenen: brez shadowBlur). */
  function ledChase(ctx, f, u0, u1, t, on, n) {
    S.dyn(ctx, (ctx) => {
      for (let k = 0; k < n; k++) {
        const v0 = k / n, v1 = (k + 0.7) / n;
        const hue = ((t * (on ? 160 : 50) + k * 28) % 360) | 0;
        fquad(ctx, sub(f, u0, v0, u1, v1), 'hsl(' + hue + ',95%,' + (on ? 62 : 48) + '%)');
      }
    });
  }
  function megaScreen(c, def, th, W, y0, y1, label, t) {
    // pokončni zaslon: zgoraj grafika igre, spodaj valji (rišemo posebej), pas z dobitki
    c.fillStyle = '#020205'; c.fillRect(6, y0, W - 12, y1 - y0);
    c.drawImage(artFor(def._type), 8, y0 + 2, W - 16, (y1 - y0) * 0.34);
    const g = c.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.34, 'rgba(0,0,0,0)'); g.addColorStop(0.36, th.bg[1]); g.addColorStop(1, th.bg[0]);
    c.fillStyle = g; c.fillRect(8, y0 + 2, W - 16, y1 - y0 - 4);
    titleText(c, label, W / 2, y0 + (y1 - y0) * 0.39, W - 24, 13, th);
    // pas z mini/maxi jackpoti
    const by = y1 - 22;
    [['GRAND', '#ffd54f'], ['MAJOR', '#ff5252'], ['MINI', '#40c4ff']].forEach((p, k) => {
      const x = 10 + k * ((W - 20) / 3), w = (W - 20) / 3 - 3;
      c.fillStyle = 'rgba(0,0,0,0.6)'; rr(c, x, by, w, 16, 3); c.fill();
      c.strokeStyle = p[1]; c.lineWidth = 1.2; c.stroke();
      c.font = '800 7px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillStyle = p[1]; c.fillText(p[0], x + w / 2, by + 8.5);
    });
  }
  function cabMega(ctx, fr, i, def, v, idx, seed, key) {
    const on = v.active && v.occ[idx];
    const th = THEMES[def.theme] || THEMES.neon;
    const lvl = v.level || 1;
    const kind = def.mega || 'portrait';
    const L = i + 0.1, R = i + 0.9;
    const H = kind === 'dual' ? 78 : 70;
    const body = def.color, trim = def.accent;
    if (!vis(fr)) deck(ctx, fr, L + 0.02, R - 0.02, 0.04, 0.24, 22, '#14151c', ['#40c4ff', '#ffd54f', '#ff5252', '#69f0ae', '#ffd54f'], on, v.t);
    lbox(ctx, fr, i + 0.06, 0.1, i + 0.94, 0.92, 0, 8, '#0d0e14', { top: '#2a2c36' });
    lbox(ctx, fr, L, 0.22, R, 0.9, 8, H, body, { mat: 'lacquer', top: shade(body, 0.25) });
    const f = lface(fr, L, R, 0.22, 0.22, 8, 8 + H);
    if (vis(fr)) {
      const label = titleOf(def).replace(/^(VERTEX|LUMINA|COLOSSUS)\s+/, '');
      cface(ctx, f, key + 'f', 100, 220, 1 + ':' + kind, (c) => {
        c.fillStyle = lingrad(c, 0, 0, 100, 0, [shade(body, -0.5), body, shade(body, -0.2), body, shade(body, -0.5)]);
        c.fillRect(0, 0, 100, 220);
        if (kind === 'dual') {
          megaScreen(c, def, th, 100, 6, 104, label, 0);
          c.fillStyle = '#020205'; c.fillRect(6, 110, 88, 84);
          c.fillStyle = lingrad(c, 0, 110, 0, 194, [th.bg[0], th.bg[1]]); c.fillRect(8, 112, 84, 80);
        } else {
          megaScreen(c, def, th, 100, 6, 196, label, 0);
        }
        c.fillStyle = 'rgba(0,0,0,0.5)'; c.fillRect(10, 200, 80, 16);
        c.font = '800 8px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillStyle = trim; c.fillText((def.brand || '').toUpperCase(), 50, 208);
      });
      if (kind === 'dual') reelFace(ctx, f, 100, 220, 12, 118, 76, 68, key, 5, 3, th, v, on, seed);
      else reelFace(ctx, f, 100, 220, 10, 92, 80, 76, key, 5, 4, th, v, on, seed);
      // sijaj ukrivljenega stekla
      ctx.globalAlpha = 0.1;
      fquad(ctx, sub(f, 0.08, 0.12, 0.3, 0.97), '#ffffff');
      ctx.globalAlpha = 1;
      ledChase(ctx, f, 0.0, 0.04, v.t, on, 10);
      ledChase(ctx, f, 0.96, 1.0, v.t + 1.3, on, 10);
      trimFace(ctx, f, lvl, v.t);
    }
    // vrh: ukrivljen zaslon nazaj (curve) ali svetleč napis (portrait/dual)
    const zt = 8 + H;
    if (kind === 'curve') {
      const fc = lface(fr, L, R, 0.22, 0.62, zt, zt + 30);
      lbox(ctx, fr, L, 0.62, R, 0.9, zt, 26, shade(body, -0.2), { top: shade(body, 0.1) });
      if (vis(fr)) {
        S.dyn(ctx, (ctx) => cface(ctx, fc, key + 'c', 100, 70, (on ? 1 : 0) + ':' + lvl + ':' + Math.floor(v.t * 2), (c) => {
          c.fillStyle = '#020205'; c.fillRect(0, 0, 100, 70);
          c.drawImage(artFor(def._type), 3, 3, 94, 64);
          c.fillStyle = 'rgba(0,0,0,0.45)'; c.fillRect(3, 44, 94, 22);
          const pool = 10000 + ((seed * 977) % 9000) + Math.floor(v.t * 3) % 100;
          c.font = '700 13px "Courier New", monospace'; c.textAlign = 'center'; c.textBaseline = 'middle';
          c.fillStyle = th.t1; c.fillText('$' + pool.toLocaleString('en-US') + '.' + String((Math.floor(v.t * 30) % 100)).padStart(2, '0'), 50, 55);
        }));
        ledChase(ctx, fc, 0, 0.04, v.t + 0.6, on, 5);
        ledChase(ctx, fc, 0.96, 1, v.t + 1.9, on, 5);
      }
    } else {
      lbox(ctx, fr, L + 0.04, 0.3, R - 0.04, 0.82, zt, 4, '#0c0d12');
      const ft = lface(fr, L + 0.02, R - 0.02, 0.3, 0.3, zt + 4, zt + 22);
      if (vis(fr)) S.dyn(ctx, (ctx) => cface(ctx, ft, key + 't', 100, 40, (on ? 1 : 0) + ':' + Math.floor(v.t * 3), (c) => {
        c.fillStyle = lingrad(c, 0, 0, 0, 40, [shade(trim, -0.2), shade(body, -0.4)]);
        rr(c, 0, 0, 100, 40, 10); c.fill();
        c.strokeStyle = trim; c.lineWidth = 2; c.stroke();
        for (let k = 0; k < 9; k++) {
          c.fillStyle = (k + Math.floor(v.t * 3)) % 3 === 0 ? '#fff7c8' : shade(trim, -0.3);
          c.beginPath(); c.arc(8 + k * 10.5, 4, 1.8, 0, TAU); c.fill();
        }
        titleText(c, (def.brand || '').split(' ')[0].toUpperCase(), 50, 23, 86, 15, th);
      }));
    }
    if (vis(fr)) deck(ctx, fr, L + 0.02, R - 0.02, 0.04, 0.24, 22, '#14151c', ['#40c4ff', '#ffd54f', '#ff5252', '#69f0ae', '#ffd54f'], on, v.t);
    const cp = fr.pt((L + R) / 2, 0.4);
    crownAt(ctx, P(cp[0], cp[1], zt + (kind === 'curve' ? 34 : 26)), lvl, v.t);
  }

  /** Ogromen skupni video wall nad banko mega avtomatov (Colossus). */
  function megaWall(ctx, fr, def, v) {
    const W = fr.W;
    const z0 = def.style === 'cabCurveBank' ? Math.round(118 * (def.curveSize || 1)) + 26 : def.mega === 'curve' ? 116 : 108;
    [0.12, W - 0.12].forEach((lu) => {
      const p = fr.pt(lu, 0.75);
      const a = P(p[0], p[1], 0), b = P(p[0], p[1], z0 + 4);
      ctx.strokeStyle = '#3a3f4c'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    });
    lbox(ctx, fr, 0.02, 0.6, W - 0.02, 0.9, z0, 6, '#0b0c12', { top: '#2a2c36' });
    if (!vis(fr)) return;
    const f = lface(fr, 0.02, W - 0.02, 0.6, 0.6, z0 + 6, z0 + 6 + 20 + W * 9);
    const th = THEMES[def.theme] || THEMES.vault;
    const pool = Math.floor(v.pool || (def.jackpot ? def.jackpot.seed : 50000));
    const k = 'mw' + fr.dir + Math.round(fr.pt(0, 0)[0] * 10) + ':' + fr.pt(0, 0)[1];
    S.dyn(ctx, (ctx) => cface(ctx, f, k, 80 * W, 34 + W * 14, Math.floor(v.t * 5), (c) => {
      const Wc = 80 * W, Hc = 34 + W * 14;
      c.fillStyle = '#020206'; c.fillRect(0, 0, Wc, Hc);
      // valovanje svetlobe po celotni steni
      for (let x = 0; x < Wc; x += 8) {
        const hue = ((x * 0.8 + v.t * 90) % 360) | 0;
        c.fillStyle = 'hsla(' + hue + ',90%,' + (30 + 18 * Math.sin(x * 0.05 + v.t * 3)).toFixed(0) + '%,0.85)';
        c.fillRect(x, 0, 7, Hc);
      }
      c.fillStyle = 'rgba(0,0,0,0.45)'; c.fillRect(0, 0, Wc, Hc);
      c.drawImage(artFor(def._type), Wc / 2 - Hc * 0.9, 2, Hc * 1.8, Hc - 4);
      titleText(c, titleOf(def), Wc / 2, Hc * 0.28, Wc * 0.8, 20, th);
      c.fillStyle = '#080000'; rr(c, Wc / 2 - 80, Hc * 0.52, 160, 26, 6); c.fill();
      c.strokeStyle = th.t1; c.lineWidth = 2; c.stroke();
      c.font = '700 20px "Courier New", monospace'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillStyle = '#ff3b3b'; c.fillText('$' + pool.toLocaleString('en-US'), Wc / 2, Hc * 0.52 + 14);
      c.strokeStyle = 'rgba(255,255,255,0.15)'; c.lineWidth = 1;
      for (let x = 80; x < Wc; x += 80) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, Hc); c.stroke(); }
    }));
    fquad(ctx, f, null, '#d4af37', 2);
  }

  D.cabMega = slotStyle(cabMega, { stool: '#14151c' });
  D.cabMegaBank = slotStyle(cabMega, { stool: '#14151c', sign: megaWall });
  Object.assign(S.BADGE_Z, { cabMega: 118, cabMegaBank: 160 });

  /* ------------------------- 7) Pravi ukrivljeni zaslon (v4.3, stil novejših evropskih kabin) ------------------------- */

  /** Profil krivulje: s∈[0,1] → [globina (polje), višina (px)]. Spodaj skoraj vodoraven, zgoraj navpičen. */
  const CURVE = (function () {
    const N = 12, pts = [[0, 0]];
    let d = 0, z = 0;
    for (let k = 0; k < N; k++) {
      const th = ((14 + 76 * ((k + 0.5) / N)) * Math.PI) / 180;
      d += Math.cos(th); z += Math.sin(th);
      pts.push([d, z]);
    }
    return pts.map((p) => [p[0] / d, p[1] / z]);
  })();
  function curveAt(s, dep0, depLen, z0, zLen) {
    const x = s * (CURVE.length - 1), k = Math.min(CURVE.length - 2, Math.floor(x)), t = x - k;
    const a = CURVE[k], b = CURVE[k + 1];
    return [dep0 + depLen * (a[0] + (b[0] - a[0]) * t), z0 + zLen * (a[1] + (b[1] - a[1]) * t)];
  }
  /** Predpomnjeno sliko (W×H) nariše po ukrivljeni ploskvi v pasovih. */
  function drawCurved(ctx, fr, L, R, cv, W, H, geo, slices) {
    for (let k = 0; k < slices; k++) {
      const s0 = k / slices, s1 = Math.min(1, (k + 1.04) / slices);
      const f = (u, vv) => {
        const g = curveAt(s0 + (s1 - s0) * vv, geo[0], geo[1], geo[2], geo[3]);
        const p = fr.pt(L + (R - L) * u, g[0]);
        return P(p[0], p[1], g[1]);
      };
      const sy = (1 - s1) * H, sh = (s1 - s0) * H;
      onFace(ctx, f, W, sh, (c) => c.drawImage(cv, 0, sy * FS, cv.width, sh * FS, 0, 0, W, sh));
    }
  }
  /** Igra na zaslonu: navadno (grafika + 5×3) ali bonus čez cel zaslon (6×5 z 40 linijami). */
  function curveContent(c, def, th, W, H, v, on, seed, bonus) {
    c.fillStyle = '#010104'; c.fillRect(0, 0, W, H);
    if (!bonus) {
      c.drawImage(artFor(def._type), 4, 4, W - 8, H * 0.36);
      const g = c.createLinearGradient(0, H * 0.3, 0, H * 0.42);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, '#010104');
      c.fillStyle = g; c.fillRect(4, H * 0.3, W - 8, H * 0.12);
      titleText(c, titleOf(def).replace(/^(ALPENMATIC|VERTEX)\s+/, ''), W / 2, H * 0.4, W - 16, 14, th);
      // jackpot lestvica
      [['GRAND', '#ffd54f'], ['MAJOR', '#ff5252'], ['MINOR', '#69f0ae'], ['MINI', '#40c4ff']].forEach((p, k) => {
        const x = 6 + k * ((W - 12) / 4), w = (W - 12) / 4 - 2, y = H * 0.45;
        c.fillStyle = 'rgba(0,0,0,0.7)'; rr(c, x, y, w, 14, 3); c.fill();
        c.strokeStyle = p[1]; c.lineWidth = 1; c.stroke();
        c.font = '800 6px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillStyle = p[1]; c.fillText(p[0], x + w / 2, y + 7.5);
      });
      reels(c, 6, H * 0.52, W - 12, H * 0.4, 5, 3, th, v.t, on, seed, v.flash);
      return;
    }
    // BONUS: valji čez cel zaslon
    const top = 22, h = H - top - 16;
    const glow = c.createLinearGradient(0, 0, 0, H);
    glow.addColorStop(0, shade(th.t2, -0.3)); glow.addColorStop(1, th.bg[1]);
    c.fillStyle = glow; c.fillRect(0, 0, W, H);
    reels(c, 4, top, W - 8, h, 6, 5, th, v.t, false, seed + Math.floor(v.t / 9), false);
    // linije: 40 dobitnih linij čez vse valje, prižigajo se postopoma
    const n = 6, rows = 5, cw = (W - 8) / n, ch = h / rows;
    const ph = ((v.t + seed) % 9) / 9;
    const lines = Math.min(40, Math.floor(ph * 60));
    c.lineJoin = 'round';
    for (let k = 0; k < lines; k++) {
      c.strokeStyle = 'hsla(' + ((k * 37 + v.t * 60) % 360 | 0) + ',100%,60%,0.85)';
      c.lineWidth = k === lines - 1 ? 2.6 : 1.3;
      c.beginPath();
      for (let i = 0; i < n; i++) {
        const r = hash(k * 13 + seed, i * 7 + 3) % rows;
        const x = 4 + cw * (i + 0.5), y = top + ch * (r + 0.5);
        if (i === 0) c.moveTo(2, y); c.lineTo(x, y);
        if (i === n - 1) c.lineTo(W - 2, y);
      }
      c.stroke();
    }
    // napis in števec
    c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillRect(0, 0, W, top);
    titleText(c, 'FREE GAMES ' + (1 + Math.floor(ph * 10)) + '/10', W / 2, top / 2 + 1, W - 10, 12, th);
    c.fillStyle = 'rgba(0,0,0,0.65)'; c.fillRect(0, H - 16, W, 16);
    c.font = '800 9px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = '#ffe27a'; c.fillText('WIN $' + Math.floor(ph * 4800 + (seed * 37) % 400).toLocaleString('en-US') + ' · ' + lines + ' LINIJ', W / 2, H - 8);
  }
  function cabCurve(ctx, fr, i, def, v, idx, seed, key) {
    const on = v.active && v.occ[idx];
    const th = THEMES[def.theme] || THEMES.diamond;
    const lvl = v.level || 1;
    const L = i + 0.1, R = i + 0.9;
    const big = def.curveSize || 1;              // 1 = 43", 1.25 = 65"
    const zTop = Math.round(118 * big);
    const geo = [0.16, 0.5, 30, zTop - 30];       // globina od, dolžina, višina od, dolžina
    const body = def.color, trim = def.accent;
    // podnožje in zadnje ohišje
    lbox(ctx, fr, i + 0.05, 0.1, i + 0.95, 0.94, 0, 6, '#0b0c12', { top: '#262833' });
    lbox(ctx, fr, L, 0.14, R, 0.92, 6, 22, body, { mat: 'lacquer', top: shade(body, 0.2) });
    lbox(ctx, fr, L + 0.04, 0.6, R - 0.04, 0.92, 28, zTop - 28, shade(body, -0.35), { mat: 'lacquer', top: shade(body, -0.1) });
    // gumbni pult pred zaslonom
    deck(ctx, fr, L + 0.03, R - 0.03, 0.05, 0.2, 30, '#14151c', ['#40c4ff', '#ffd54f', '#ff5252', '#69f0ae', '#ffd54f'], on, v.t);
    if (vis(fr)) {
      const bonus = on && (v.flash || Math.floor((v.t + seed * 1.7) / 9) % 4 === 0);
      const W = 100, H = 240;
      const stamp = (bonus ? 'B' + Math.floor(v.t * 8) : rstamp(v, on, seed, 5)) + ':' + lvl;
      // okvir (rahlo večji) in zaslon
      const frameGeo = [geo[0] - 0.02, geo[1] + 0.03, geo[2] - 3, geo[3] + 6];
      for (let k = 0; k < 10; k++) {
        const s0 = k / 10, s1 = (k + 1.04) / 10;
        const f = (u, vv) => { const g = curveAt(s0 + (s1 - s0) * vv, frameGeo[0], frameGeo[1], frameGeo[2], frameGeo[3]); const p = fr.pt(L - 0.03 + (R - L + 0.06) * u, g[0]); return P(p[0], p[1], g[1]); };
        fquad(ctx, f, lvl >= 3 ? '#dfe8f2' : lvl >= 2 ? '#c9a24a' : '#1a1b22');
      }
      S.dyn(ctx, (ctx) => {
        const cv = cached(key + 'cv', W, H, stamp, (c) => curveContent(c, def, th, W, H, v, on, seed, bonus));
        if (cv) drawCurved(ctx, fr, L, R, cv, W, H, geo, 10);
      });
      // steklen odsev po krivini
      ctx.globalAlpha = 0.12;
      for (let k = 6; k < 10; k++) {
        const s0 = k / 10, s1 = (k + 1) / 10;
        const f = (u, vv) => { const g = curveAt(s0 + (s1 - s0) * vv, geo[0], geo[1], geo[2], geo[3]); const p = fr.pt(L + (R - L) * (0.06 + 0.3 * u), g[0]); return P(p[0], p[1], g[1]); };
        fquad(ctx, f, '#ffffff');
      }
      ctx.globalAlpha = 1;
      // LED robova, ki sledita krivini
      S.dyn(ctx, (ctx) => [L - 0.03, R + 0.01].forEach((u0, side) => {
        for (let k = 0; k < 10; k++) {
          const s0 = k / 10, s1 = (k + 0.8) / 10;
          const f = (u, vv) => { const g = curveAt(s0 + (s1 - s0) * vv, frameGeo[0], frameGeo[1], frameGeo[2], frameGeo[3]); const p = fr.pt(u0 + 0.02 * u, g[0]); return P(p[0], p[1], g[1]); };
          const hue = ((v.t * (on ? 150 : 40) + k * 30 + side * 90) % 360) | 0;
          fquad(ctx, f, bonus ? 'hsl(' + hue + ',100%,62%)' : on ? 'hsl(' + hue + ',90%,58%)' : trim);
        }
      }));
      // napisni panel na vrhu
      const ft = lface(fr, L, R, 0.66, 0.66, zTop + 2, zTop + 22);
      lbox(ctx, fr, L, 0.66, R, 0.9, zTop, 2, '#0c0d12');
      S.dyn(ctx, (ctx) => cface(ctx, ft, key + 'tp', 100, 30, (on ? 1 : 0) + ':' + lvl + ':' + Math.floor(v.t * 3) % 3, (c) => {
        c.fillStyle = lingrad(c, 0, 0, 0, 30, [shade(trim, -0.15), shade(body, -0.45)]);
        rr(c, 0, 0, 100, 30, 8); c.fill();
        c.strokeStyle = lvl >= 3 ? '#e8f4ff' : lvl >= 2 ? '#f5c84c' : trim; c.lineWidth = 2; c.stroke();
        titleText(c, (def.brand || '').split(' ')[0].toUpperCase(), 50, 16, 88, 15, th);
      }));
    }
    const cp = fr.pt((L + R) / 2, 0.75);
    crownAt(ctx, P(cp[0], cp[1], zTop + 28), lvl, v.t);
  }
  D.cabCurve = slotStyle(cabCurve, { stool: '#14151c' });
  D.cabCurveBank = slotStyle(cabCurve, { stool: '#14151c', sign: megaWall });
  Object.assign(S.BADGE_Z, { cabCurve: 150, cabCurveBank: 175 });

  D.cabStar = slotStyle(cabStar, { stool: '#8a1426' });
  D.cabAurelia = slotStyle(cabAurelia, { stool: '#4a1f6b' });
  D.cabDanubia = slotStyle(cabDanubia, { stool: '#1b1d24', sign: (ctx, fr, def, v) => bankSign(ctx, fr, def, v, 60, 'dark') });
  D.cabSilver = slotStyle(cabSilver, { stool: '#22324d' });
  D.cabSilverBank = slotStyle(cabSilver, { stool: '#3a1f4d', sign: (ctx, fr, def, v) => bankSign(ctx, fr, def, v, 80, 'silver') });
  D.cabTitan = slotStyle(cabTitan, { stool: '#0b2d6b', sign: titanMarquee });
  Object.assign(S.BADGE_Z, { cabStar: 66, cabAurelia: 84, cabDanubia: 88, cabSilver: 92, cabSilverBank: 108, cabTitan: 146 });

  /* =========================================================================
   * Avtomatske rulete
   * ========================================================================= */

  const WHEEL_ORDER = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
  const REDS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
  const WHEELS = {};
  /** Kolo rulete od zgoraj (256 px), z oštevilčenimi žepi. */
  function wheelImg(kind) {
    if (WHEELS[kind]) return WHEELS[kind];
    const wood = kind === 'wood';
    WHEELS[kind] = mk(256, 256, (c) => {
      c.translate(128, 128);
      const rim = wood ? ['#3e1d0b', '#7a3e1a', '#4a230e'] : kind === 'lux' ? ['#e8e8ec', '#ffffff', '#b9bcc4'] : kind === 'cheap' ? ['#2b2d33', '#4a4d55', '#1d1f24'] : ['#1a1d26', '#3a4050', '#11131a'];
      // zunanja skleda
      let g = c.createRadialGradient(0, 0, 90, 0, 0, 127);
      g.addColorStop(0, rim[1]); g.addColorStop(0.5, rim[0]); g.addColorStop(1, rim[2]);
      c.fillStyle = g; c.beginPath(); c.arc(0, 0, 127, 0, TAU); c.fill();
      if (wood) {
        c.strokeStyle = 'rgba(30,10,0,0.35)'; c.lineWidth = 1;
        for (let r = 100; r < 127; r += 3) { c.beginPath(); c.arc(0, 0, r, 0, TAU); c.stroke(); }
      }
      c.strokeStyle = kind === 'lux' || wood ? '#d4af37' : '#7f8794'; c.lineWidth = 3;
      c.beginPath(); c.arc(0, 0, 124, 0, TAU); c.stroke();
      // tir za kroglico
      g = c.createRadialGradient(0, 0, 92, 0, 0, 112);
      g.addColorStop(0, wood ? '#5a2d12' : '#2c303a'); g.addColorStop(1, wood ? '#a0602a' : '#5d6470');
      c.fillStyle = g; c.beginPath(); c.arc(0, 0, 112, 0, TAU); c.fill();
      // žepi
      const step = TAU / 37;
      for (let i = 0; i < 37; i++) {
        const n = WHEEL_ORDER[i];
        c.fillStyle = n === 0 ? '#0a8a3a' : REDS.has(n) ? '#b3122e' : '#131313';
        c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 92, i * step, (i + 1) * step); c.closePath(); c.fill();
        c.save();
        c.rotate((i + 0.5) * step + Math.PI / 2);
        c.font = '700 11px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillStyle = '#fff'; c.fillText(String(n), 0, -82);
        c.restore();
      }
      // pregrade
      c.strokeStyle = '#d9c27a'; c.lineWidth = 1.2;
      for (let i = 0; i < 37; i++) { const a = i * step; c.beginPath(); c.moveTo(Math.cos(a) * 52, Math.sin(a) * 52); c.lineTo(Math.cos(a) * 74, Math.sin(a) * 74); c.stroke(); }
      c.beginPath(); c.arc(0, 0, 74, 0, TAU); c.stroke();
      // stožec
      g = c.createRadialGradient(-14, -14, 4, 0, 0, 56);
      if (wood) { g.addColorStop(0, '#c98a4a'); g.addColorStop(0.6, '#7a3e1a'); g.addColorStop(1, '#3e1d0b'); }
      else { g.addColorStop(0, '#fff6d0'); g.addColorStop(0.5, '#c9a24a'); g.addColorStop(1, '#6d5217'); }
      c.fillStyle = g; c.beginPath(); c.arc(0, 0, 52, 0, TAU); c.fill();
      // križ (turret)
      c.strokeStyle = wood ? '#e8c46a' : '#f5e6b0'; c.lineWidth = 5; c.lineCap = 'round';
      c.beginPath(); c.moveTo(-34, 0); c.lineTo(34, 0); c.moveTo(0, -34); c.lineTo(0, 34); c.stroke();
      [[-34, 0], [34, 0], [0, -34], [0, 34]].forEach((p) => ball(c, p[0], p[1], 5, '#e8c46a'));
      ball(c, 0, 0, 11, '#e8c46a');
    });
    return WHEELS[kind];
  }
  function wheelHD(ctx, tx, ty, z, rT, angle, ballA, kind) {
    const p = P(tx, ty, z);
    const rx = rT * HW * ISO_R;
    ctx.save();
    ctx.translate(p[0], p[1]);
    ctx.scale(1, 0.5);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.arc(0, 4, rx + 2, 0, TAU); ctx.fill();
    ctx.save();
    ctx.rotate(angle);
    ctx.drawImage(wheelImg(kind), -rx, -rx, rx * 2, rx * 2);
    ctx.restore();
    const br = rx * 0.8;
    const bx = Math.cos(ballA) * br, by = Math.sin(ballA) * br;
    const g = ctx.createRadialGradient(bx - 1, by - 1, 0.3, bx, by, rx * 0.06 + 1);
    g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#b8bcc4');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(bx, by, Math.max(1.6, rx * 0.055), 0, TAU); ctx.fill();
    ctx.restore();
  }
  function dome(ctx, tx, ty, z, rT, h, tint, rimCol) {
    const p = P(tx, ty, z);
    const rx = rT * HW * ISO_R;
    const g = ctx.createRadialGradient(p[0] - rx * 0.35, p[1] - h * 0.7, 2, p[0], p[1] - h * 0.3, rx * 1.2);
    g.addColorStop(0, 'rgba(255,255,255,0.42)');
    g.addColorStop(0.5, tint || 'rgba(160,220,255,0.10)');
    g.addColorStop(1, 'rgba(160,220,255,0.04)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(p[0], p[1], rx, rx / 2, 0, 0, Math.PI);
    ctx.lineTo(p[0] - rx, p[1]);
    ctx.bezierCurveTo(p[0] - rx, p[1] - h * 1.3, p[0] + rx, p[1] - h * 1.3, p[0] + rx, p[1]);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(p[0] - rx * 0.6, p[1] - h * 0.55);
    ctx.quadraticCurveTo(p[0] - rx * 0.3, p[1] - h * 0.95, p[0] + rx * 0.1, p[1] - h * 0.98);
    ctx.stroke();
    if (rimCol) { ctx.strokeStyle = rimCol; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(p[0], p[1], rx, rx / 2, 0, 0, TAU); ctx.stroke(); }
  }

  const LAYOUTS = {};
  /** Igralna miza na zaslonu terminala (zeleno polje s številkami). */
  function layoutImg(kind) {
    if (LAYOUTS[kind]) return LAYOUTS[kind];
    const felt = kind === 'wood' ? '#0b5a33' : kind === 'lux' ? '#0d3b2a' : kind === 'cheap' ? '#1b3a7a' : '#0e5a3a';
    LAYOUTS[kind] = mk(160, 80, (c) => {
      c.fillStyle = '#05070a'; c.fillRect(0, 0, 160, 80);
      c.fillStyle = felt; c.fillRect(3, 3, 154, 74);
      c.fillStyle = '#0a8a3a'; c.fillRect(6, 10, 12, 42);
      c.font = '700 7px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillStyle = '#fff'; c.fillText('0', 12, 31);
      for (let col = 0; col < 12; col++) for (let row = 0; row < 3; row++) {
        const n = col * 3 + (3 - row);
        const x = 19 + col * 11, y = 10 + row * 14;
        c.fillStyle = REDS.has(n) ? '#b3122e' : '#111';
        c.fillRect(x + 0.5, y + 0.5, 10, 13);
        c.fillStyle = '#fff'; c.fillText(String(n), x + 5.5, y + 7.5);
      }
      c.strokeStyle = 'rgba(255,255,255,0.7)'; c.lineWidth = 0.6;
      c.strokeRect(6, 10, 145, 42);
      ['1-18', 'EVEN', '◆', '◆', 'ODD', '19-36'].forEach((t, k) => {
        const x = 19 + k * 22;
        c.fillStyle = t === '◆' ? (k === 2 ? '#b3122e' : '#111') : 'rgba(0,0,0,0.25)';
        c.fillRect(x + 0.5, 55, 21, 12);
        c.fillStyle = '#fff'; c.fillText(t === '◆' ? '' : t, x + 11, 61.5);
      });
      c.strokeRect(19, 55, 132, 12);
      c.font = '700 6px Arial, sans-serif'; c.fillStyle = 'rgba(255,255,255,0.75)';
      c.fillText('KREDIT 250   STAVA 10', 80, 73);
    });
    return LAYOUTS[kind];
  }

  /** Terminal igralca (spredaj: nagnjen zaslon, ki ga vidimo). */
  function rlTerminal(ctx, fr, i, lv0, lv1, cfg, v, on, front) {
    const L = i + 0.1, R = i + 0.9;
    const z = cfg.termH;
    if (cfg.wood) {
      lbox(ctx, fr, L, Math.min(lv0, lv1), R, Math.max(lv0, lv1), 0, z, '#5a2d12', { mat: 'wood', top: '#7a3e1a' });
    } else lbox(ctx, fr, L, Math.min(lv0, lv1), R, Math.max(lv0, lv1), 0, z, cfg.term, { mat: 'lacquer', top: shade(cfg.term, 0.2) });
    if (!front || !vis(fr)) {
      // zadnja vrsta: vidimo hrbet in zgornji rob zaslona
      const a = Math.min(lv0, lv1), b = Math.max(lv0, lv1);
      S.dyn(ctx, (ctx) => lbox(ctx, fr, L + 0.04, a + 0.04, R - 0.04, b - 0.04, z, 5, on ? shade(cfg.accent, -0.2) : '#1b1f28'));
      return;
    }
    // nagnjen zaslon s stavno mizo
    const f = lface(fr, L + 0.02, R - 0.02, lv0 + 0.02, lv0 + 0.3, z, z + 9);
    fquad(ctx, sub(f, -0.03, -0.06, 1.03, 1.06), cfg.bezel || '#0c0e13');
    const k = on ? Math.floor(v.t / 3 + i * 1.7) % 12 : -1;
    S.dyn(ctx, (ctx) => cface(ctx, f, 'term' + cfg.wheel + ':' + k, 160, 80, 1, (c) => {
      c.drawImage(layoutImg(cfg.wheel), 0, 0, 160, 80);
      if (!on) { c.fillStyle = 'rgba(0,0,0,0.45)'; c.fillRect(0, 0, 160, 80); return; }
      c.strokeStyle = cfg.accent; c.lineWidth = 3; c.strokeRect(1.5, 1.5, 157, 77);
      [[40 + (k * 37) % 100, 24], [30 + (k * 53) % 110, 38]].forEach((p, j) => {
        c.fillStyle = j ? '#ffd54f' : '#e53935';
        c.beginPath(); c.arc(p[0], p[1], 4.5, 0, TAU); c.fill();
        c.strokeStyle = '#fff'; c.lineWidth = 1; c.setLineDash([2, 2]); c.stroke(); c.setLineDash([]);
      });
    }));
    if (cfg.leather) {
      // usnjen naslon za roke z medeninastimi žeblički
      lbox(ctx, fr, L, lv0 - 0.06, R, lv0 + 0.04, z - 3, 4, cfg.leather, { mat: 'leather', top: shade(cfg.leather, 0.15) });
    }
  }

  function rouletteDevice(cfg) {
    return (ctx, it, def, fr, v, els) => {
      const W = fr.W, Dd = fr.D;
      const base = fr.rect(0.04, 0.04, W - 0.04, Dd - 0.04);
      els.push([-50, () => {
        box(ctx, base, 0, cfg.baseH, cfg.base, { top: cfg.baseTop || shade(cfg.base, 0.15) });
        if (cfg.wood && vis(fr)) {
          const f = lface(fr, 0.04, W - 0.04, 0.04, 0.04, 0, cfg.baseH);
          cface(ctx, f, 'grain', 200, 20, 1, (c) => {
            c.strokeStyle = 'rgba(30,10,0,0.35)'; c.lineWidth = 1;
            for (let k = 0; k < 6; k++) { c.beginPath(); c.moveTo(0, 3 + k * 3); c.bezierCurveTo(60, k * 3, 120, 6 + k * 3, 200, 3 + k * 3); c.stroke(); }
          });
        }
        if (cfg.plaque && vis(fr)) {
          const pf = lface(fr, W / 2 - 0.55, W / 2 + 0.55, 0.04, 0.04, 1.5, cfg.baseH - 1.5);
          cface(ctx, pf, 'plq' + cfg.plaque[0], 120, 20, 1, (c) => {
            c.fillStyle = cfg.plaque[1]; rr(c, 0, 0, 120, 20, 4); c.fill();
            c.strokeStyle = cfg.plaque[2]; c.lineWidth = 1.5; c.stroke();
            c.font = '800 12px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
            c.fillStyle = cfg.plaque[2]; c.fillText(cfg.plaque[0], 60, 10.5);
          });
        }
        if (cfg.trim) {
          if (v.active && cfg.glowTrim) glow(ctx, cfg.trim, 10);
          S.topQuad(ctx, base, cfg.baseH, 0.01, null, cfg.trim, 1.5);
          noGlow(ctx);
        }
        // sij pod napravo je aditiven (lighter) na tla pod njo — ne sme se peči na prozorno plast
        if (cfg.underglow) S.dyn(ctx, (ctx) => {
          ctx.globalCompositeOperation = 'lighter';
          const c = fr.pt(W / 2, Dd / 2);
          const p = P(c[0], c[1], 0);
          const g = ctx.createRadialGradient(p[0], p[1], 0, p[0], p[1], 30 * W);
          g.addColorStop(0, cfg.underglow); g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(p[0], p[1], 30 * W, 15 * W, 0, 0, TAU); ctx.fill();
          ctx.globalCompositeOperation = 'source-over';
        });
      }]);
      for (let i = 0; i < W; i++) {
        const rf = fr.rect(i + 0.1, 0.06, i + 0.9, 0.44);
        const rb = fr.rect(i + 0.1, Dd - 0.44, i + 0.9, Dd - 0.06);
        const onF = v.active && v.occ[i];
        const onB = v.active && v.occ[W + i];
        els.push([S.dkr(rf) + 0.5, () => rlTerminal(ctx, fr, i, 0.06, 0.44, cfg, v, onF, true)]);
        els.push([S.dkr(rb) + 0.5, () => rlTerminal(ctx, fr, i, Dd - 0.44, Dd - 0.06, cfg, v, onB, false)]);
      }
      const c = fr.pt(W / 2, Dd / 2);
      els.push([S.dkp(c[0], c[1]) + 0.4, () => {
        const rT = cfg.wheelR;
        const z0 = cfg.baseH;
        // podstavek kolesa
        const a = P(c[0], c[1], z0), b = P(c[0], c[1], z0 + cfg.wheelZ);
        const rx = (rT + 0.08) * HW * ISO_R;
        ctx.fillStyle = cfg.housing;
        ctx.beginPath();
        ctx.ellipse(a[0], a[1], rx, rx / 2, 0, 0, Math.PI);
        ctx.lineTo(b[0] - rx, b[1]);
        ctx.ellipse(b[0], b[1], rx, rx / 2, 0, Math.PI, 0, true);
        ctx.closePath();
        ctx.fill();
        if (cfg.wood) {
          ctx.strokeStyle = 'rgba(30,10,0,0.35)'; ctx.lineWidth = 0.8;
          for (let k = 1; k < 4; k++) { const y = a[1] + (b[1] - a[1]) * k / 4; ctx.beginPath(); ctx.ellipse(a[0], y, rx, rx / 2, 0, 0.2, Math.PI - 0.2); ctx.stroke(); }
        }
        if (cfg.ring) S.dyn(ctx, (ctx) => {
          // animiran LED obroč
          for (let k = 0; k < 24; k++) {
            const ang = (k / 24) * Math.PI;
            const x = b[0] + Math.cos(ang) * rx, y = b[1] + Math.sin(ang) * rx / 2 + 2;
            const lit = (k + Math.floor(v.t * 12)) % 6 < 3;
            ctx.fillStyle = lit && v.active ? cfg.ring : shade(cfg.ring, -0.6);
            ctx.beginPath(); ctx.arc(x, y, lit && v.active ? 1.8 : 1.3, 0, TAU); ctx.fill();
          }
        });
        if (cfg.trim) { ctx.strokeStyle = cfg.trim; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.ellipse(b[0], b[1], rx, rx / 2, 0, 0, TAU); ctx.stroke(); }
        S.dyn(ctx, (ctx) => wheelHD(ctx, c[0], c[1], z0 + cfg.wheelZ + 0.5, rT, v.anim.a, v.anim.b, cfg.wheel));
        dome(ctx, c[0], c[1], z0 + cfg.wheelZ, rT + 0.04, cfg.domeH, cfg.domeTint, cfg.domeRim);
        if (cfg.extra) cfg.extra(ctx, fr, def, v, c);
      }]);
    };
  }

  /** Zaslon z zadnjimi številkami (na drogu za kolesom). */
  function statsBoard(ctx, fr, def, v, c, opt) {
    const W = fr.W, Dd = fr.D;
    const lu = W / 2, lvB = Dd - 0.5;
    const base = fr.pt(lu, lvB);
    const p0 = P(base[0], base[1], opt.z0), p1 = P(base[0], base[1], opt.z1 - 2);
    ctx.strokeStyle = opt.pole; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.stroke();
    if (!vis(fr)) { lbox(ctx, fr, lu - opt.w / 2, lvB - 0.05, lu + opt.w / 2, lvB + 0.05, opt.z1, opt.h, '#111'); return; }
    lbox(ctx, fr, lu - opt.w / 2, lvB - 0.03, lu + opt.w / 2, lvB + 0.05, opt.z1, opt.h, opt.frame, { top: opt.frame });
    const f = lface(fr, lu - opt.w / 2, lu + opt.w / 2, lvB - 0.03, lvB - 0.03, opt.z1, opt.z1 + opt.h);
    const nums = [];
    const k = Math.floor(v.t / 4);
    for (let j = 0; j < 8; j++) nums.push(WHEEL_ORDER[hash(k - j, def.cost) % 37]);
    S.dyn(ctx, (ctx) => cface(ctx, f, 'stb' + def.cost + fr.dir + fr.pt(0, 0).join(','), 200, 70, k, (cc) => {
      cc.fillStyle = '#04060a'; cc.fillRect(0, 0, 200, 70);
      cc.fillStyle = opt.titleBg; cc.fillRect(0, 0, 200, 18);
      cc.font = '800 12px Arial, sans-serif'; cc.textAlign = 'center'; cc.textBaseline = 'middle';
      cc.fillStyle = opt.titleCol; cc.fillText(opt.title, 100, 9.5);
      nums.forEach((n, j) => {
        const x = 14 + j * 24.5;
        cc.fillStyle = n === 0 ? '#0a8a3a' : REDS.has(n) ? '#c0152f' : '#222';
        cc.beginPath(); cc.arc(x, 36, j === 0 ? 11 : 9, 0, TAU); cc.fill();
        if (j === 0) { cc.strokeStyle = '#fff'; cc.lineWidth = 1.5; cc.stroke(); }
        cc.fillStyle = '#fff'; cc.font = '700 ' + (j === 0 ? 11 : 9) + 'px Arial, sans-serif'; cc.fillText(String(n), x, 36.5);
      });
      cc.font = '700 8px Arial, sans-serif';
      cc.fillStyle = '#ff6b6b'; cc.fillText('VROČE ' + nums.slice(0, 3).join(' · '), 55, 60);
      cc.fillStyle = '#6bb5ff'; cc.fillText('HLADNE ' + nums.slice(5, 8).join(' · '), 150, 60);
    }));
  }

  D.rlGold = rouletteDevice({
    base: '#2b2e35', baseH: 7, trim: '#ff4d4d', term: '#3a3f48', termH: 14, accent: '#3d8bff',
    housing: '#24272e', wheel: 'cheap', wheelR: 0.48, wheelZ: 7, domeH: 14, domeTint: 'rgba(200,220,255,0.08)',
    plaque: ['GOLDSPIN', '#2a0c0c', '#ff6b6b'],
  });
  D.rlZoom = rouletteDevice({
    base: '#0e3f45', baseH: 8, trim: '#00e5ff', glowTrim: true, term: '#163b40', termH: 15, accent: '#00e5ff',
    housing: '#123338', wheel: 'std', plaque: ['ZOOMLINE', '#06262a', '#00e5ff'], wheelR: 0.6, wheelZ: 10, domeH: 20, domeRim: 'rgba(0,229,255,0.6)',
  });
  D.rlSpin = rouletteDevice({
    base: '#0d0f15', baseH: 9, baseTop: '#1b1f2a', trim: '#3d8bff', glowTrim: true, term: '#121620', termH: 16, accent: '#3d8bff',
    housing: '#0b0d12', wheel: 'std', plaque: ['SPINMASTER', '#05070c', '#6aa8ff'], wheelR: 0.62, wheelZ: 11, domeH: 22, ring: '#3d8bff', domeRim: 'rgba(61,139,255,0.7)',
    extra: (ctx, fr, def, v, c) => statsBoard(ctx, fr, def, v, c, { z0: 9, z1: 46, h: 20, w: 1.6, pole: '#5d6470', frame: '#11141b', titleBg: '#0d2b5c', titleCol: '#9cc8ff', title: 'SPINMASTER PRO' }),
  });
  D.rlLux = rouletteDevice({
    base: '#e9ebf0', baseH: 10, baseTop: '#ffffff', trim: '#d4af37', term: '#f2f3f6', termH: 17, accent: '#d4af37', bezel: '#d4af37',
    housing: '#f4f4f6', wheel: 'lux', plaque: ['INTALUX', '#ffffff', '#b8862f'], wheelR: 0.7, wheelZ: 12, domeH: 30, domeTint: 'rgba(255,240,200,0.10)', domeRim: '#d4af37',
    underglow: 'rgba(255,200,90,0.20)',
    extra: (ctx, fr, def, v, c) => {
      statsBoard(ctx, fr, def, v, c, { z0: 10, z1: 54, h: 24, w: 2.4, pole: '#d4af37', frame: '#f4f4f6', titleBg: '#2a2112', titleCol: '#f5d17a', title: 'INTALUX · GRAND STAR' });
      // zlata krona nad kupolo
      const p = P(c[0], c[1], 10 + 12 + 30 * 1.05);
      ctx.fillStyle = '#f5c84c'; glow(ctx, '#ffd86b', 8);
      ctx.beginPath(); ctx.ellipse(p[0], p[1], 8, 3, 0, 0, TAU); ctx.fill();
      noGlow(ctx);
    },
  });
  D.rlRoyal = rouletteDevice({
    base: '#5a2d12', baseH: 11, baseTop: '#7a3e1a', trim: '#e8c46a', term: '#5a2d12', termH: 17, accent: '#e8c46a', bezel: '#b8862f',
    housing: '#6b3516', wheel: 'wood', wheelR: 0.78, wheelZ: 11, domeH: 26, domeTint: 'rgba(255,230,190,0.07)', domeRim: '#e8c46a',
    wood: true, leather: '#1f4d36', plaque: ['ROYAL OAK', '#2a1608', '#e8c46a'], underglow: 'rgba(255,190,110,0.16)',
    extra: (ctx, fr, def, v, c) => {
      // medeninasta svetilka s toplo lučjo nad kolesom
      const W = fr.W, Dd = fr.D;
      const bp = fr.pt(W / 2, Dd - 0.35);
      const a = P(bp[0], bp[1], 11), b = P(bp[0], bp[1], 78);
      ctx.strokeStyle = '#c9a24a'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
      const lp = P(c[0], c[1], 78);
      ctx.quadraticCurveTo((b[0] + lp[0]) / 2, b[1] - 10, lp[0], lp[1]);
      ctx.stroke();
      const g = ctx.createRadialGradient(lp[0], lp[1] + 30, 2, lp[0], lp[1] + 30, 60);
      g.addColorStop(0, 'rgba(255,214,150,0.22)'); g.addColorStop(1, 'rgba(255,214,150,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(lp[0] - 6, lp[1] + 4); ctx.lineTo(lp[0] - 44, lp[1] + 60); ctx.lineTo(lp[0] + 44, lp[1] + 60); ctx.lineTo(lp[0] + 6, lp[1] + 4); ctx.fill();
      ctx.fillStyle = '#1f5c3d'; ctx.beginPath(); ctx.moveTo(lp[0] - 12, lp[1] + 6); ctx.lineTo(lp[0] - 6, lp[1] - 2); ctx.lineTo(lp[0] + 6, lp[1] - 2); ctx.lineTo(lp[0] + 12, lp[1] + 6); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#e8c46a'; ctx.lineWidth = 1; ctx.stroke();
      glow(ctx, '#ffd28a', 10); ctx.fillStyle = '#fff1cc'; ctx.beginPath(); ctx.ellipse(lp[0], lp[1] + 6, 10, 2.5, 0, 0, TAU); ctx.fill(); noGlow(ctx);
    },
  });
  Object.assign(S.BADGE_Z, { rlGold: 52, rlZoom: 60, rlSpin: 76, rlLux: 86, rlRoyal: 92 });

  /* =========================================================================
   * HD postave
   * ========================================================================= */

  const HAIRS = ['#1b1210', '#2b1d14', '#4a2c17', '#6b3e1e', '#a0662f', '#d8b25a', '#e9d3a0', '#8c8c8c', '#b23a1e'];
  function lookFor(seed, type) {
    const h = hash(seed || 1, 77);
    const female = h % 2 === 0;
    return {
      female,
      hair: HAIRS[(h >>> 3) % HAIRS.length],
      style: (h >>> 7) % 4,
      pants: ['#1d2233', '#2c3e50', '#3b3b3b', '#4a5d7a', '#5d4037', '#c8b99a'][(h >>> 10) % 6],
      shoes: ['#111', '#3e2723', '#f5f5f5'][(h >>> 13) % 3],
      dress: female && (type === 'whale' || type === 'highroller' ? (h >>> 15) % 3 !== 0 : (h >>> 15) % 3 === 0),
      glasses: (h >>> 17) % 7 === 0,
      bag: female && (h >>> 19) % 3 === 0,
    };
  }

  S.person = function (ctx, x, y, o) {
    const sc = o.scale || 1;
    const st = o.style || 'guest';
    const lk = lookFor(o.seed || (x * 7 + y * 13) | 0, o.type);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sc, sc);
    // senca
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath(); ctx.ellipse(0, 0, 8, 3.8, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(0, 0, 5, 2.4, 0, 0, TAU); ctx.fill();

    const seated = !!o.seated;
    const ph = o.phase || 0;
    const bob = o.walking ? Math.abs(Math.sin(ph * 2)) * 1.1 : 0;
    const sw = o.walking ? Math.sin(ph * 2) * 2.4 : 0;
    const lift = seated ? 5 : 0;
    const by = -24 + lift - bob;

    // barve oblačil
    let top = o.color || '#5dade2', legs = lk.pants, accent = null;
    if (st === 'dealer') { top = '#f7f7f7'; legs = '#111'; }
    else if (st === 'waiter') { top = '#f7f7f7'; legs = '#111'; }
    else if (st === 'cook') { top = '#f4f4f4'; legs = '#2b2b2b'; }
    else if (st === 'tech') { top = '#ff8c1a'; legs = '#2b3a55'; }
    else if (st === 'staff') { top = '#1b1b1f'; legs = '#1b1b1f'; }
    else if (o.vip === 'whale') { top = '#111216'; legs = '#111216'; accent = '#d4af37'; }
    else if (o.vip === 'highroller') { top = '#2b2f3a'; legs = '#22252e'; accent = o.color; }
    const dress = st === 'guest' && lk.dress && !seated;

    // noge
    if (!seated) {
      if (dress) {
        const dc = o.vip === 'whale' ? '#7b0f2a' : o.vip === 'highroller' ? '#111' : top;
        ctx.fillStyle = dc;
        ctx.beginPath(); ctx.moveTo(-4.5, by + 12); ctx.lineTo(4.5, by + 12); ctx.lineTo(6.5 + sw * 0.2, -2); ctx.lineTo(-6.5 + sw * 0.2, -2); ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.beginPath(); ctx.moveTo(1, by + 12); ctx.lineTo(4.5, by + 12); ctx.lineTo(6.5 + sw * 0.2, -2); ctx.lineTo(2 + sw * 0.2, -2); ctx.closePath(); ctx.fill();
        if (o.vip === 'whale') { ctx.fillStyle = 'rgba(255,255,255,0.5)'; for (let k = 0; k < 5; k++) ctx.fillRect(-4 + ((k * 7) % 9), by + 14 + k * 2, 0.9, 0.9); }
        ctx.fillStyle = o.skin || '#f1c27d';
        ctx.fillRect(-2.6, -2, 1.6, 1.6); ctx.fillRect(1, -2, 1.6, 1.6);
      } else {
        ctx.lineCap = 'round';
        ctx.strokeStyle = shade(legs, -0.15); ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(1.9, by + 13); ctx.lineTo(1.9 - sw, -1.5); ctx.stroke();
        ctx.strokeStyle = legs;
        ctx.beginPath(); ctx.moveTo(-1.9, by + 13); ctx.lineTo(-1.9 + sw, -1.5); ctx.stroke();
        ctx.fillStyle = st === 'guest' ? lk.shoes : '#0d0d0d';
        ctx.beginPath(); ctx.ellipse(-1.9 + sw, -0.8, 2.1, 1.2, 0, 0, TAU); ctx.ellipse(1.9 - sw, -0.8, 2.1, 1.2, 0, 0, TAU); ctx.fill();
      }
    } else {
      // sedeča: stegna proti gledalcu
      ctx.fillStyle = legs;
      rr(ctx, -5, by + 12, 10, 5, 2); ctx.fill();
      ctx.strokeStyle = legs; ctx.lineWidth = 2.8; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-2.5, by + 16); ctx.lineTo(-2.8, -2); ctx.moveTo(2.5, by + 16); ctx.lineTo(2.8, -2); ctx.stroke();
    }

    // trup
    ctx.fillStyle = top;
    ctx.beginPath();
    ctx.moveTo(-6, by + 2.5); ctx.quadraticCurveTo(-6.2, by, -3.5, by - 0.4);
    ctx.lineTo(3.5, by - 0.4); ctx.quadraticCurveTo(6.2, by, 6, by + 2.5);
    ctx.lineTo(5, by + 14); ctx.lineTo(-5, by + 14); ctx.closePath();
    ctx.fill();
    // senca na desni in svetloba na levi strani trupa
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath(); ctx.moveTo(1.8, by - 0.4); ctx.lineTo(3.5, by - 0.4); ctx.quadraticCurveTo(6.2, by, 6, by + 2.5); ctx.lineTo(5, by + 14); ctx.lineTo(1.6, by + 14); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath(); ctx.moveTo(-6, by + 2.5); ctx.quadraticCurveTo(-6.2, by, -3.5, by - 0.4); ctx.lineTo(-2.4, by - 0.4); ctx.lineTo(-3.4, by + 14); ctx.lineTo(-5, by + 14); ctx.closePath(); ctx.fill();
    if (S.rich()) {
      // v5.3: svetla ramena, temnejši rob oblačila (pečeno enkrat na videz)
      const tg = ctx.createLinearGradient(0, by - 0.5, 0, by + 14);
      tg.addColorStop(0, 'rgba(255,255,255,0.16)'); tg.addColorStop(0.45, 'rgba(255,255,255,0)'); tg.addColorStop(1, 'rgba(0,0,0,0.22)');
      ctx.fillStyle = tg;
      ctx.beginPath();
      ctx.moveTo(-6, by + 2.5); ctx.quadraticCurveTo(-6.2, by, -3.5, by - 0.4);
      ctx.lineTo(3.5, by - 0.4); ctx.quadraticCurveTo(6.2, by, 6, by + 2.5);
      ctx.lineTo(5, by + 14); ctx.lineTo(-5, by + 14); ctx.closePath();
      ctx.fill();
    }

    // podrobnosti oblačil
    if (st === 'dealer') {
      ctx.fillStyle = '#16161a';
      ctx.beginPath(); ctx.moveTo(-5.6, by + 2); ctx.lineTo(-1, by + 6); ctx.lineTo(-1.2, by + 14); ctx.lineTo(-5, by + 14); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(5.6, by + 2); ctx.lineTo(1, by + 6); ctx.lineTo(1.2, by + 14); ctx.lineTo(5, by + 14); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#c0392b'; ctx.beginPath(); ctx.moveTo(-2.4, by + 0.4); ctx.lineTo(0, by + 1.4); ctx.lineTo(2.4, by + 0.4); ctx.lineTo(2.4, by + 2.6); ctx.lineTo(0, by + 1.6); ctx.lineTo(-2.4, by + 2.6); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#d4af37'; ctx.fillRect(2.4, by + 5, 2, 1);
    } else if (st === 'waiter') {
      ctx.fillStyle = '#111'; ctx.fillRect(-5, by + 8, 10, 6.5);
      ctx.fillStyle = '#111'; ctx.beginPath(); ctx.moveTo(-1.6, by + 0.6); ctx.lineTo(0, by + 1.5); ctx.lineTo(1.6, by + 0.6); ctx.lineTo(1.6, by + 2.2); ctx.lineTo(0, by + 1.5); ctx.lineTo(-1.6, by + 2.2); ctx.fill();
    } else if (st === 'tech') {
      ctx.fillStyle = '#2b3a55'; ctx.fillRect(-5, by + 9, 10, 5);
      ctx.fillStyle = '#e8ff5a'; ctx.fillRect(-5.6, by + 4.5, 11.2, 1.4); ctx.fillRect(-5.4, by + 7.5, 10.8, 1.1);
    } else if (st === 'cook') {
      ctx.fillStyle = '#d9d9d9'; for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.arc(-1.2, by + 3 + k * 3, 0.7, 0, TAU); ctx.arc(1.2, by + 3 + k * 3, 0.7, 0, TAU); ctx.fill(); }
    } else if (st === 'staff') {
      ctx.fillStyle = '#f5f5f5'; ctx.beginPath(); ctx.moveTo(-1.8, by - 0.2); ctx.lineTo(0, by + 5); ctx.lineTo(1.8, by - 0.2); ctx.fill();
      ctx.fillStyle = '#1b1b1f'; ctx.fillRect(-0.5, by + 0.5, 1, 4);
      ctx.fillStyle = '#d4af37'; ctx.fillRect(2.4, by + 4, 2.2, 1.2);
    } else if (o.vip === 'whale') {
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(-2.2, by - 0.2); ctx.lineTo(0, by + 7); ctx.lineTo(2.2, by - 0.2); ctx.fill();
      ctx.fillStyle = '#d4af37'; ctx.beginPath(); ctx.moveTo(-2.4, by + 0.3); ctx.lineTo(0, by + 1.3); ctx.lineTo(2.4, by + 0.3); ctx.lineTo(2.4, by + 2.4); ctx.lineTo(0, by + 1.5); ctx.lineTo(-2.4, by + 2.4); ctx.fill();
      ctx.strokeStyle = 'rgba(212,175,55,0.7)'; ctx.lineWidth = 0.6;
      ctx.beginPath(); ctx.moveTo(-2.2, by - 0.2); ctx.lineTo(-3.5, by + 8); ctx.moveTo(2.2, by - 0.2); ctx.lineTo(3.5, by + 8); ctx.stroke();
    } else if (o.vip === 'highroller') {
      ctx.fillStyle = '#e8e8e8'; ctx.beginPath(); ctx.moveTo(-2, by - 0.2); ctx.lineTo(0, by + 6); ctx.lineTo(2, by - 0.2); ctx.fill();
      ctx.fillStyle = accent || '#c0392b'; ctx.fillRect(-0.6, by + 0.6, 1.2, 5);
    } else if (o.type === 'tourist') {
      // turist: majica z napisom, fotoaparat
      ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fillRect(-2.6, by + 4, 5.2, 1.2);
      ctx.strokeStyle = '#3b2a20'; ctx.lineWidth = 0.7; ctx.beginPath(); ctx.moveTo(-4.5, by + 0.5); ctx.lineTo(3, by + 8); ctx.stroke();
      ctx.fillStyle = '#222'; rr(ctx, 1.4, by + 7.4, 4, 3, 0.8); ctx.fill();
      ctx.fillStyle = '#7fb8ff'; ctx.beginPath(); ctx.arc(3.4, by + 8.9, 0.9, 0, TAU); ctx.fill();
    } else if (o.type === 'enthusiast') {
      // jopica z zadrgo, kartica igralca na vrvici
      ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(0, by); ctx.lineTo(0, by + 14); ctx.stroke();
      ctx.strokeStyle = '#e53935'; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(-2, by); ctx.lineTo(-0.5, by + 7); ctx.lineTo(1.5, by); ctx.stroke();
      ctx.fillStyle = '#ffd54f'; ctx.fillRect(-1.8, by + 6.5, 2.6, 1.8);
    }

    // roke
    const skin = o.skin || '#f1c27d';
    const sleeve = st === 'tech' ? '#ff8c1a' : st === 'dealer' || st === 'waiter' || st === 'cook' ? '#f7f7f7' : top;
    const armSw = o.walking ? sw * 0.9 : 0;
    ctx.lineCap = 'round';
    const arm = (side) => {
      const sx = side * 5.6, sy = by + 1.8;
      let ex, ey;
      if (seated) { ex = side * 3.2; ey = by + 10; }
      else if (st === 'waiter' && side > 0) { ex = 7.5; ey = by - 2; }
      else { ex = side * 6.4 - armSw * side; ey = by + 12; }
      ctx.strokeStyle = shade(sleeve, side > 0 ? -0.25 : 0);
      ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo((sx + ex) / 2, (sy + ey) / 2); ctx.lineTo(ex, ey); ctx.stroke();
      ctx.fillStyle = skin;
      ctx.beginPath(); ctx.arc(ex, ey + 0.6, 1.4, 0, TAU); ctx.fill();
      if (o.vip === 'whale' && side < 0) { ctx.fillStyle = '#ffd700'; ctx.fillRect(ex - 1.3, ey - 1.6, 2.6, 1); }
    };
    arm(-1); arm(1);
    if (st === 'waiter') {
      // pladenj s kozarci
      ctx.fillStyle = '#c9d1da';
      ctx.beginPath(); ctx.ellipse(7.5, by - 3, 5, 1.6, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,200,80,0.9)'; ctx.fillRect(5.6, by - 7, 1.6, 3.6);
      ctx.fillStyle = 'rgba(255,90,140,0.85)'; ctx.fillRect(8.2, by - 6.5, 1.6, 3.2);
    }
    if (st === 'tech' && !seated) {
      ctx.fillStyle = '#c62828'; rr(ctx, -9.5, by + 11, 5, 3.6, 0.8); ctx.fill();
      ctx.fillStyle = '#222'; ctx.fillRect(-8.2, by + 10.2, 2.4, 0.9);
    }
    if (st === 'guest' && lk.bag && !seated) {
      ctx.fillStyle = o.vip === 'whale' ? '#d4af37' : '#5d2a42';
      rr(ctx, 5.4, by + 8, 3.6, 3, 0.8); ctx.fill();
    }

    // glava
    const hy = by - 4.8;
    ctx.fillStyle = skin;
    ctx.fillRect(-1.3, by - 1.6, 2.6, 2.2);
    ctx.fillStyle = shade(skin, -0.12);
    ctx.beginPath(); ctx.ellipse(0, hy, 4.3, 4.7, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = skin;
    ctx.beginPath(); ctx.ellipse(-0.5, hy - 0.4, 3.6, 4.1, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = shade(skin, -0.15);
    ctx.beginPath(); ctx.arc(-4.2, hy + 0.4, 1, 0, TAU); ctx.arc(4.2, hy + 0.4, 1, 0, TAU); ctx.fill();
    // obraz
    ctx.fillStyle = '#2a1a12';
    ctx.fillRect(-1.9, hy + 0.1, 1, 1.1); ctx.fillRect(0.9, hy + 0.1, 1, 1.1);
    ctx.fillStyle = 'rgba(150,60,50,0.6)'; ctx.fillRect(-0.9, hy + 2.5, 1.8, 0.6);
    if (S.rich()) { ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.beginPath(); ctx.ellipse(-2, hy - 1.2, 1.1, 1.5, -0.4, 0, TAU); ctx.fill(); }
    if (lk.glasses && st === 'guest') {
      ctx.strokeStyle = '#111'; ctx.lineWidth = 0.6;
      ctx.strokeRect(-2.6, hy - 0.3, 2, 1.7); ctx.strokeRect(0.6, hy - 0.3, 2, 1.7);
    }

    // lasje / pokrivala
    if (st === 'cook') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-3.8, hy - 7, 7.6, 4.6);
      ctx.beginPath(); ctx.arc(-2, hy - 8, 2.8, 0, TAU); ctx.arc(2, hy - 8, 2.8, 0, TAU); ctx.arc(0, hy - 9.4, 3, 0, TAU); ctx.fill();
    } else if (st === 'tech') {
      ctx.fillStyle = '#1f4fa0';
      ctx.beginPath(); ctx.arc(0, hy - 1.4, 4.6, Math.PI, 0); ctx.fill();
      ctx.fillRect(-0.5, hy - 2, 7, 1.6);
      ctx.fillStyle = '#ffd54f'; ctx.fillRect(-1, hy - 4.5, 2, 1.5);
    } else {
      const hc = st === 'guest' ? (o.hair || lk.hair) : (o.hair || '#2b1d14');
      ctx.fillStyle = hc;
      const female = st === 'guest' ? lk.female : st === 'waiter' ? false : false;
      ctx.beginPath(); ctx.ellipse(0, hy - 2, 4.6, 3.2, 0, Math.PI, 0); ctx.fill();
      ctx.fillRect(-4.6, hy - 2, 1.3, 2.6); ctx.fillRect(3.3, hy - 2, 1.3, 2.6);
      if (female) {
        const s2 = lk.style;
        if (s2 === 0) { ctx.fillRect(-4.8, hy - 2, 2, 8); ctx.fillRect(2.8, hy - 2, 2, 8); }
        else if (s2 === 1) { ctx.beginPath(); ctx.arc(0, hy - 5.6, 2.4, 0, TAU); ctx.fill(); }
        else if (s2 === 2) { ctx.beginPath(); ctx.ellipse(4.3, hy + 1.5, 1.6, 4, 0.3, 0, TAU); ctx.fill(); }
        else { ctx.fillRect(-4.8, hy - 2, 2, 5); ctx.fillRect(2.8, hy - 2, 2, 5); }
      } else if (lk.style === 3 && st === 'guest') {
        ctx.fillStyle = shade(skin, 0.1); ctx.beginPath(); ctx.ellipse(0, hy - 3, 3.3, 1.8, 0, Math.PI, 0); ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.beginPath(); ctx.ellipse(-1.4, hy - 3.6, 2, 0.8, -0.3, 0, TAU); ctx.fill();
    }
    if (o.vip === 'whale') {
      ctx.fillStyle = '#ffd700';
      ctx.beginPath();
      const cy = hy - 6.2;
      ctx.moveTo(-3.6, cy + 2); ctx.lineTo(-3.6, cy - 1.8); ctx.lineTo(-1.8, cy); ctx.lineTo(0, cy - 2.6);
      ctx.lineTo(1.8, cy); ctx.lineTo(3.6, cy - 1.8); ctx.lineTo(3.6, cy + 2); ctx.closePath();
      ctx.fill();
      noGlow(ctx);
    }
    ctx.restore();
  };

  /* =========================================================================
   * Športna arena: veliko LED platno, športni terminali, VIP fotelji
   * ========================================================================= */

  const ARENA = () => CT.Arena;
  const gameState = () => (CT.Game && CT.Game.state) || null;

  /** Kratek opis tekme za izris (ali null). */
  function matchInfo() {
    const s = gameState(), A = ARENA();
    if (!s || !A || !s.stats || !s.stats.match) return null;
    const m = s.stats.match;
    const T = A.TEAMS;
    return {
      live: !!m.live, h: T[m.h], a: T[m.a], hs: m.hs, as: m.as, min: A.minute(m), t: m.t,
      goal: m.live && m.lastGoal && s.clock - m.lastGoal < 4 ? m.goals[m.goals.length - 1] : null,
      ended: !m.live, endedAgo: m.ended ? s.clock - m.ended : 999,
    };
  }
  function nextText() {
    const s = gameState(), A = ARENA();
    if (!s || !A) return '';
    const n = A.next(s);
    if (!n) return '';
    const hh = Math.floor(n.min / 60), mm = n.min % 60;
    const today = n.day === CT.U.dayOf(s.clock);
    return (today ? 'DANES ' : 'JUTRI ') + hh + ':' + String(mm).padStart(2, '0');
  }

  /** Prenos tekme: igrišče, igralci, žoga, rezultat (320×170). */
  function broadcast(c, W, H, t, mi) {
    // igrišče v perspektivi
    c.fillStyle = '#0a1a0f'; c.fillRect(0, 0, W, H);
    const top = 30, bot = H - 6, inset = 46;
    const X = (u, v) => [inset * (1 - v) + (W - inset * (1 - v)) * 0 + u * (W - 2 * inset * (1 - v)) + inset * (1 - v) * 0, top + v * (bot - top)];
    const pt = (u, v) => { const l = inset * (1 - v); return [l + u * (W - 2 * l), top + v * (bot - top)]; };
    for (let k = 0; k < 10; k++) {
      const a = pt(0, k / 10), b = pt(1, k / 10), cc = pt(1, (k + 1) / 10), d = pt(0, (k + 1) / 10);
      c.fillStyle = k % 2 ? '#2e8b3a' : '#34a043';
      c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.lineTo(cc[0], cc[1]); c.lineTo(d[0], d[1]); c.fill();
    }
    c.strokeStyle = 'rgba(255,255,255,0.85)'; c.lineWidth = 1.3;
    const ln = (pts) => { c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.stroke(); };
    ln([pt(0.03, 0.02), pt(0.97, 0.02), pt(0.97, 0.98), pt(0.03, 0.98), pt(0.03, 0.02)]);
    ln([pt(0.5, 0.02), pt(0.5, 0.98)]);
    const cc0 = pt(0.5, 0.5);
    c.beginPath(); c.ellipse(cc0[0], cc0[1], 26, 13, 0, 0, TAU); c.stroke();
    ln([pt(0.03, 0.25), pt(0.16, 0.25), pt(0.16, 0.75), pt(0.03, 0.75)]);
    ln([pt(0.97, 0.25), pt(0.84, 0.25), pt(0.84, 0.75), pt(0.97, 0.75)]);
    // igralci in žoga
    const bu = 0.5 + 0.36 * Math.sin(t * 0.37) + 0.08 * Math.sin(t * 1.7);
    const bv = 0.5 + 0.32 * Math.sin(t * 0.53 + 1);
    const hc = mi ? mi.h[2] : '#2f8cff', ac = mi ? mi.a[2] : '#e53935';
    for (let k = 0; k < 22; k++) {
      const home = k < 11;
      const base = [(home ? 0.12 : 0.88) + (home ? 1 : -1) * ((k % 11) % 4) * 0.12, 0.15 + ((k * 37) % 11) / 13];
      let u = base[0] + (bu - 0.5) * 0.55 + 0.03 * Math.sin(t * 1.3 + k);
      let v = base[1] + (bv - 0.5) * 0.35 + 0.03 * Math.cos(t * 1.1 + k * 2);
      u = Math.max(0.04, Math.min(0.96, u)); v = Math.max(0.05, Math.min(0.95, v));
      const p = pt(u, v);
      const sz = 2.2 + v * 1.6;
      c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.ellipse(p[0], p[1] + 1, sz, sz * 0.4, 0, 0, TAU); c.fill();
      c.fillStyle = home ? hc : ac; c.fillRect(p[0] - sz * 0.6, p[1] - sz * 2.4, sz * 1.2, sz * 1.8);
      c.fillStyle = '#f1c27d'; c.beginPath(); c.arc(p[0], p[1] - sz * 2.8, sz * 0.5, 0, TAU); c.fill();
    }
    const bp = pt(bu, bv);
    c.fillStyle = '#fff'; c.beginPath(); c.arc(bp[0], bp[1] - 2, 2.2, 0, TAU); c.fill();
    // rezultat v kotu
    c.fillStyle = 'rgba(5,10,25,0.88)'; c.fillRect(8, 6, 150, 20);
    c.font = '800 12px Arial, sans-serif'; c.textBaseline = 'middle'; c.textAlign = 'left';
    if (mi) {
      c.fillStyle = mi.h[2]; c.fillRect(8, 6, 4, 20);
      c.fillStyle = '#fff'; c.fillText(mi.h[1] + '  ' + mi.hs + ' – ' + mi.as + '  ' + mi.a[1], 16, 16.5);
      c.fillStyle = '#39d353'; c.fillRect(118, 8, 38, 16);
      c.fillStyle = '#04120a'; c.textAlign = 'center'; c.fillText(mi.min === null ? 'HT' : mi.min + '\'', 137, 16.5);
    }
    c.fillStyle = '#e53935'; c.fillRect(W - 46, 8, 38, 14);
    c.fillStyle = '#fff'; c.font = '800 9px Arial, sans-serif'; c.textAlign = 'center'; c.fillText('● LIVE', W - 27, 15.5);
  }

  function screenContent(c, W, H, t) {
    const mi = matchInfo();
    if (mi && mi.live && mi.min !== null) {
      broadcast(c, W, H, t, mi);
      if (mi.goal) {
        const team = mi.goal.home ? mi.h : mi.a;
        c.fillStyle = 'rgba(0,0,0,0.45)'; c.fillRect(0, 0, W, H);
        c.save(); c.translate(W / 2, H / 2); const k = 1 + 0.08 * Math.sin(t * 12); c.scale(k, k);
        c.font = '900 54px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.lineWidth = 8; c.strokeStyle = team[2]; c.strokeText('GOOOL!', 0, -10);
        c.fillStyle = '#fff'; c.fillText('GOOOL!', 0, -10);
        c.font = '800 16px Arial, sans-serif'; c.fillText(team[0].toUpperCase() + '  ' + mi.hs + ':' + mi.as, 0, 32);
        c.restore();
      }
      return;
    }
    // polčas, konec ali promocija
    const g = c.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#071a3d'); g.addColorStop(1, '#03070f');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.strokeStyle = 'rgba(47,140,255,0.25)'; c.lineWidth = 1;
    for (let k = 0; k < 14; k++) { const x = ((k * 30 + t * 20) % (W + 60)) - 30; c.beginPath(); c.moveTo(x, 0); c.lineTo(x - 40, H); c.stroke(); }
    c.textAlign = 'center'; c.textBaseline = 'middle';
    if (mi && (mi.live || mi.endedAgo < 30)) {
      c.font = '800 14px Arial, sans-serif'; c.fillStyle = '#39d353';
      c.fillText(mi.live ? 'POLČAS' : 'KONČNI REZULTAT', W / 2, 34);
      c.font = '900 30px Arial, sans-serif'; c.fillStyle = '#fff';
      c.fillText(mi.h[1] + '  ' + mi.hs + ' : ' + mi.as + '  ' + mi.a[1], W / 2, 76);
      c.font = '600 12px Arial, sans-serif'; c.fillStyle = '#9cc8ff';
      c.fillText(mi.h[0] + '  –  ' + mi.a[0], W / 2, 106);
      c.fillText(mi.live ? 'Stave za 2. polčas so odprte' : 'Stave na naslednjo tekmo že sprejemamo', W / 2, 130);
    } else {
      c.font = '900 30px Georgia, serif';
      c.lineWidth = 5; c.strokeStyle = '#0b2d6b'; c.strokeText('ŠPORTNA ARENA', W / 2, 58);
      c.fillStyle = '#ffffff'; c.fillText('ŠPORTNA ARENA', W / 2, 58);
      c.font = '700 12px Arial, sans-serif'; c.fillStyle = '#39d353';
      c.fillText('CASINO TYCOON · PRENOSI V ŽIVO', W / 2, 86);
      const nt = nextText();
      c.font = '800 16px Arial, sans-serif'; c.fillStyle = '#ffd54f';
      c.fillText(nt ? 'NASLEDNJI PRENOS: ' + nt : 'PRENOSI VSAK DAN', W / 2, 118);
      c.font = '600 11px Arial, sans-serif'; c.fillStyle = '#9cc8ff';
      c.fillText('1 · X · 2  —  kvote v živo na terminalih', W / 2, 142);
    }
  }

  D.bigScreen = (ctx, it, def, fr, v, els) => {
    const W = fr.W;
    // svetloba platna na tleh pred njim
    if (!v.icon && CT.Render && CT.Render.blob) {
      els.push([-60, () => S.dyn(ctx, (ctx) => {
        const c = fr.pt(W / 2, -1.6);
        const p = P(c[0], c[1], 0);
        const mi = matchInfo();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = mi && mi.live ? 0.32 : 0.18;
        const rad = W * HW * 1.3;
        ctx.drawImage(CT.Render.blob(mi && mi.live ? '#4cff7a' : '#2f8cff'), p[0] - rad, p[1] - rad / 2, rad * 2, rad);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      })]);
    }
    const r = fr.rect(0, 0, W, 1);
    els.push([S.dkr(r) + 0.5, () => {
      // nosilni stebri (paličje)
      [0.25, W - 0.25].forEach((lu) => {
        lbox(ctx, fr, lu - 0.12, 0.4, lu + 0.12, 0.64, 0, 14, '#2a3140');
        const p = fr.pt(lu, 0.52);
        const a = P(p[0], p[1], 14), b = P(p[0], p[1], 20);
        ctx.strokeStyle = '#8d96a3'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
      });
      lbox(ctx, fr, 0.02, 0.34, W - 0.02, 0.7, 18, 66, '#0b0f1a', { top: '#1a2236' });
      if (!vis(fr)) return;
      const f = lface(fr, 0.02, W - 0.02, 0.34, 0.34, 18, 84);
      const fs = sub(f, 0.012, 0.03, 0.988, 0.97);
      const mi = matchInfo();
      const live = mi && mi.live && mi.min !== null;
      const st = (live ? 'L' + Math.floor(v.t * 6) : 'P' + Math.floor(v.t * 2)) + (mi ? mi.hs + ':' + mi.as + (mi.goal ? 'G' : '') + (mi.live ? 1 : 0) + mi.endedAgo : '') + nextText();
      S.dyn(ctx, (ctx) => {
        cface(ctx, fs, 'screen' + it.uid, 320, 170, st, (c) => screenContent(c, 320, 170, v.t));
        // svetleč rob platna
        fquad(ctx, f, null, live ? 'rgba(76,255,122,0.55)' : 'rgba(47,140,255,0.6)', 1.6);
      });
      // ime arene na vrhu
      const fl = lface(fr, W / 2 - 1.1, W / 2 + 1.1, 0.34, 0.34, 84, 92);
      cface(ctx, fl, 'arenaLogo', 140, 20, 1, (c) => {
        c.fillStyle = '#0b2d6b'; rr(c, 0, 0, 140, 20, 5); c.fill();
        c.strokeStyle = '#39d353'; c.lineWidth = 1.5; c.stroke();
        c.font = '800 11px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillStyle = '#ffffff'; c.fillText('⚽ ARENA LIVE', 70, 10.5);
      });
    }]);
  };

  /** Zaslon s kvotami (terminal) 100×120. */
  function oddsScreen(c, W, H, t, seed) {
    const s = gameState(), A = ARENA();
    const mi = matchInfo();
    c.fillStyle = '#06101f'; c.fillRect(0, 0, W, H);
    c.fillStyle = '#0b2d6b'; c.fillRect(0, 0, W, 16);
    c.font = '800 9px Arial, sans-serif'; c.textAlign = 'left'; c.textBaseline = 'middle';
    c.fillStyle = '#39d353'; c.fillText(mi && mi.live ? '● V ŽIVO' : 'STAVE', 5, 8.5);
    c.fillStyle = '#fff'; c.textAlign = 'right'; c.fillText('1   X   2', W - 5, 8.5);
    const T = A ? A.TEAMS : [];
    for (let r = 0; r < 5; r++) {
      const y = 22 + r * 19;
      let hT, aT, sc = '';
      if (r === 0 && mi && mi.live) { hT = mi.h; aT = mi.a; sc = mi.hs + ':' + mi.as; }
      else { hT = T[(seed + r * 3) % T.length]; aT = T[(seed + r * 5 + 1) % T.length]; }
      if (!hT || !aT) continue;
      c.fillStyle = r === 0 && mi && mi.live ? 'rgba(57,211,83,0.15)' : r % 2 ? '#0a1730' : '#081326';
      c.fillRect(2, y - 7, W - 4, 17);
      c.textAlign = 'left'; c.fillStyle = '#e3f2fd'; c.font = '700 8px Arial, sans-serif';
      c.fillText(hT[1] + '–' + aT[1] + (sc ? ' ' + sc : ''), 5, y + 1.5);
      const tk = Math.floor(t / 2.5 + r);
      [0, 1, 2].forEach((k) => {
        const o = (1.4 + ((hash(tk, r * 3 + k + seed) % 260) / 100)).toFixed(2);
        const x = W - 41 + k * 13;
        const hot = hash(tk, r + k) % 7 === 0;
        c.fillStyle = hot ? '#39d353' : '#13284a'; c.fillRect(x - 6, y - 5, 12.5, 12);
        c.fillStyle = hot ? '#04120a' : '#ffd54f'; c.font = '700 6px Arial, sans-serif'; c.textAlign = 'center';
        c.fillText(o, x, y + 1.5);
      });
    }
    c.fillStyle = '#0f1f3a'; c.fillRect(0, H - 14, W, 14);
    c.fillStyle = '#9cc8ff'; c.font = '700 7px Arial, sans-serif'; c.textAlign = 'center';
    c.fillText('LISTEK: 3 STAVE · KVOTA 7,45', W / 2, H - 6.5);
  }

  function cabBet(ctx, fr, i, def, v, idx, seed, key) {
    const on = v.active && v.occ[idx];
    const lvl = v.level || 1;
    const L = i + 0.1, R = i + 0.9, H = 44;
    if (!vis(fr)) deck(ctx, fr, L + 0.02, R - 0.02, 0.06, 0.24, 17, '#13284a', ['#39d353', '#ffd54f', '#2f8cff', '#ff5252'], on, v.t);
    lbox(ctx, fr, i + 0.08, 0.14, i + 0.92, 0.88, 0, 5, '#1a2236');
    lbox(ctx, fr, L, 0.22, R, 0.86, 5, H, def.color, { mat: 'lacquer', top: '#16263f' });
    const f = lface(fr, L, R, 0.22, 0.22, 5, 5 + H);
    if (vis(fr)) {
      const mi = matchInfo();
      const tk = Math.floor(v.t / 2.5) + (mi ? mi.hs * 7 + mi.as + (mi.live ? 100 : 0) : 0);
      S.dyn(ctx, (ctx) => cface(ctx, sub(f, 0.08, 0.28, 0.92, 0.95), key + 'o', 100, 120, tk + (on ? 'a' : 'b'), (c) => {
        oddsScreen(c, 100, 120, v.t, seed);
        if (!on) { c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(0, 0, 100, 120); }
      }));
      cface(ctx, sub(f, 0.08, 0.04, 0.92, 0.24), 'betdoor', 100, 30, 1, (c) => {
        c.fillStyle = '#0a1426'; c.fillRect(0, 0, 100, 30);
        c.font = '800 10px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillStyle = '#39d353'; c.fillText('⚽ SPORTSBOOK', 50, 11);
        c.fillStyle = '#05070c'; c.fillRect(30, 20, 40, 5);
      });
      S.dyn(ctx, (ctx) => {
        const la = on ? 0.6 + 0.4 * Math.sin(v.t * 3 + idx) : 0.3;
        strip(ctx, f, 0.02, 0.05, 0.05, 0.97, def.accent, la);
        strip(ctx, f, 0.95, 0.05, 0.98, 0.97, def.accent, la);
      });
      trimFace(ctx, f, lvl, v.t);
    }
    if (vis(fr)) deck(ctx, fr, L + 0.02, R - 0.02, 0.06, 0.24, 17, '#13284a', ['#39d353', '#ffd54f', '#2f8cff', '#ff5252'], on, v.t);
    const cp = fr.pt((L + R) / 2, 0.55);
    crownAt(ctx, P(cp[0], cp[1], 5 + H + 2), lvl, v.t);
  }

  /** VIP fotelj: nizka konzola z zaslonom na roki + usnjen naslanjač na sedežu. */
  function cabRecliner(ctx, fr, i, def, v, idx, seed, key) {
    const on = v.active && v.occ[idx];
    const lvl = v.level || 1;
    lbox(ctx, fr, i + 0.3, 0.45, i + 0.7, 0.75, 0, 12, '#1a1410', { top: '#2a1f18' });
    // zaslon na nosilni roki, nagnjen proti igralcu
    const f = lface(fr, i + 0.16, i + 0.84, 0.2, 0.42, 14, 30);
    lbox(ctx, fr, i + 0.46, 0.4, i + 0.54, 0.5, 12, 4, '#8d96a3');
    if (vis(fr)) {
      fquad(ctx, sub(f, -0.04, -0.05, 1.04, 1.05), lvl >= 2 ? '#d4af37' : '#11151d');
      const mi = matchInfo();
      const live = mi && mi.live && mi.min !== null;
      const st = live ? 'L' + Math.floor(v.t * 4) + mi.hs + mi.as + (mi.goal ? 'G' : '') : 'O' + Math.floor(v.t / 2.5) + (on ? 1 : 0);
      S.dyn(ctx, (ctx) => cface(ctx, f, key + 'm', 128, 80, st, (c) => {
        if (live) {
          c.save(); c.scale(128 / 320, 80 / 170); broadcast(c, 320, 170, v.t, mi); c.restore();
        } else oddsScreen(c, 128, 80, v.t, seed);
        if (!on) { c.fillStyle = 'rgba(0,0,0,0.4)'; c.fillRect(0, 0, 128, 80); }
      }));
      trimFace(ctx, f, lvl, v.t);
    }
  }
  /** Usnjen naslanjač na mestu igralca (vedno viden). */
  function armchair(ctx, fr, lu, lv, col, lvl) {
    const rs = fr.rect(lu - 0.36, lv - 0.32, lu + 0.36, lv + 0.32);
    box(ctx, rs, 0, 7, shade(col, -0.25), { top: col });
    // naslonjala za roke
    box(ctx, fr.rect(lu - 0.4, lv - 0.32, lu - 0.28, lv + 0.32), 7, 4, shade(col, -0.1), { top: shade(col, 0.15) });
    box(ctx, fr.rect(lu + 0.28, lv - 0.32, lu + 0.4, lv + 0.32), 7, 4, shade(col, -0.1), { top: shade(col, 0.15) });
    // nizek naslon (ne zakriva gosta)
    box(ctx, fr.rect(lu - 0.36, lv - 0.34, lu + 0.36, lv - 0.22), 7, 6, shade(col, -0.05), { top: shade(col, 0.2) });
    if (lvl >= 2) {
      const p = fr.pt(lu, lv);
      const a = P(p[0], p[1], 0);
      ctx.strokeStyle = lvl >= 3 ? '#e8f4ff' : '#d4af37'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(a[0], a[1], 13, 6.5, 0, 0, TAU); ctx.stroke();
    }
  }

  D.betTerminal = slotStyle(cabBet, { stool: '#13284a' });
  D.betRecliner = (ctx, it, def, fr, v, els) => {
    def._type = it.type;
    const key = it.uid + ':0:' + it.type + ':' + (v.level || 1);
    const r = fr.rect(0.1, 0.2, 0.9, 0.85);
    const seed = (it.uid * 7) % 97;
    els.push([S.dkr(r), () => cabRecliner(ctx, fr, 0, def, v, 0, seed, key)]);
    if (!v.icon) {
      const sp = fr.pt(0.5, -0.45);
      els.push([S.dkp(sp[0], sp[1]) - 0.12, () => armchair(ctx, fr, 0.5, -0.45, def.color === '#2a1a12' ? '#5a2d16' : def.color, v.level || 1)]);
    } else {
      els.push([S.dkr(r) - 1, () => armchair(ctx, fr, 0.5, -0.45, '#5a2d16', 1)]);
    }
  };
  Object.assign(S.BADGE_Z, { bigScreen: 96, betTerminal: 70, betRecliner: 40 });

  /* ------------------------- izvoz ------------------------- */
  S.wheelHD = wheelHD;
  S.symImg = symImg;
  S.artFor = artFor;
  S.THEMES = THEMES;
  S.lookFor = lookFor;
  S.hdReady = true;
})(window.CT);

