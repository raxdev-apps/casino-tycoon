/* =========================================================================
 * CASINO TYCOON v5.3 — teksture tal (kazino tepihi, marmor, parket, ploščice)
 * Vsaka tekstura je kvadratna slika 2 × 2 polj, narisana s kodo enkrat.
 * Na tla se nanese kot vzorec v prostoru polj (afina izometrična preslikava),
 * zato se pravilno skrajša, se ujema čez polja in se zavrti s kamero.
 * Polja iste teksture se zapolnijo z eno potjo (brez šivov med polji).
 * ========================================================================= */
(function (CT) {
  'use strict';
  const S = CT.Sprites;
  const TAU = Math.PI * 2;

  const X = {};
  const PATS = {};
  const IMGS = {};

  /** Ločljivost teksture na polje (nizka kakovost = pol). */
  const tp = () => ((CT.Render && CT.Render.quality) === 'std' ? 64 : 128);

  function rng(seed) {
    let t = seed >>> 0;
    return function () {
      t = (t + 0x6d2b79f5) | 0;
      let r = Math.imul(t ^ (t >>> 15), 1 | t);
      r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ------------------------- generatorji (W = 2 polji) ------------------------- */

  /** Kazino tepih: osnova, diagonalna mreža, medaljoni, vitice in drobne pike. */
  function carpet(c, W, o) {
    const T = W / 2;
    c.fillStyle = o.base; c.fillRect(0, 0, W, W);
    const r = rng(o.seed || 7);
    // tkanje: drobna šuma vlaken
    c.globalAlpha = 0.07;
    for (let i = 0; i < W * 6; i++) {
      c.fillStyle = r() < 0.5 ? '#000' : '#fff';
      c.fillRect(r() * W, r() * W, 1.2, 1.2);
    }
    c.globalAlpha = 1;
    // diagonalna mreža
    c.strokeStyle = o.line; c.lineWidth = T * 0.022; c.globalAlpha = o.lineA || 0.5;
    c.beginPath();
    for (let k = -2; k <= 2; k++) {
      c.moveTo(k * T, 0); c.lineTo(k * T + W, W);
      c.moveTo(k * T + W, 0); c.lineTo(k * T, W);
    }
    c.stroke();
    c.globalAlpha = 1;
    // medaljoni v središčih polj in na vozliščih
    const medal = (x, y, s, col, col2) => {
      c.save(); c.translate(x, y);
      c.fillStyle = col;
      for (let k = 0; k < 4; k++) {
        c.rotate(TAU / 4);
        c.beginPath(); c.ellipse(0, -s * 0.42, s * 0.16, s * 0.34, 0, 0, TAU); c.fill();
      }
      c.fillStyle = col2;
      c.beginPath(); c.arc(0, 0, s * 0.17, 0, TAU); c.fill();
      c.strokeStyle = col; c.lineWidth = s * 0.05;
      c.beginPath(); c.arc(0, 0, s * 0.62, 0, TAU); c.stroke();
      c.restore();
    };
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
      medal(i * T + T / 2, j * T + T / 2, T * 0.42, o.motif, o.motif2);
    }
    for (let j = 0; j <= 2; j++) for (let i = 0; i <= 2; i++) medal(i * T, j * T, T * 0.22, o.motif2, o.motif);
    // vitice med medaljoni
    c.strokeStyle = o.motif2; c.lineWidth = T * 0.03; c.globalAlpha = 0.75;
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
      const cx = i * T + T / 2, cy = j * T + T / 2;
      for (let k = 0; k < 4; k++) {
        const a = k * TAU / 4 + TAU / 8;
        c.beginPath();
        c.arc(cx + Math.cos(a) * T * 0.36, cy + Math.sin(a) * T * 0.36, T * 0.09, a, a + Math.PI * 1.4);
        c.stroke();
      }
    }
    c.globalAlpha = 1;
    // pike svetlobe (Vegas)
    if (o.confetti) {
      for (let i = 0; i < 26; i++) {
        c.fillStyle = o.confetti[i % o.confetti.length];
        c.globalAlpha = 0.85;
        const x = r() * W, y = r() * W;
        c.beginPath(); c.arc(x, y, T * (0.018 + r() * 0.02), 0, TAU); c.fill();
      }
      c.globalAlpha = 1;
    }
  }

  /** Marmorne plošče: 4 plošče z žilami, fuge ali zlati vložek. */
  function marble(c, W, o) {
    const T = W / 2;
    const r = rng(o.seed || 11);
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
      const x0 = i * T, y0 = j * T;
      const g = c.createLinearGradient(x0, y0, x0 + T, y0 + T);
      g.addColorStop(0, o.base[(i + j) % 2]); g.addColorStop(1, o.base2 || o.base[(i + j + 1) % 2]);
      c.fillStyle = g; c.fillRect(x0, y0, T, T);
      // oblaki
      c.globalAlpha = 0.12;
      for (let k = 0; k < 5; k++) {
        const rg = c.createRadialGradient(x0 + r() * T, y0 + r() * T, 0, x0 + r() * T, y0 + r() * T, T * (0.3 + r() * 0.4));
        rg.addColorStop(0, o.cloud); rg.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = rg; c.fillRect(x0, y0, T, T);
      }
      c.globalAlpha = 1;
      // žile
      c.save(); c.beginPath(); c.rect(x0, y0, T, T); c.clip();
      for (let k = 0; k < 3; k++) {
        c.strokeStyle = o.vein; c.globalAlpha = k ? 0.35 : 0.8;
        c.lineWidth = T * (k ? 0.006 : 0.012);
        c.beginPath();
        let x = x0 - 4, y = y0 + r() * T;
        c.moveTo(x, y);
        for (let s = 0; s < 6; s++) {
          const nx = x + T / 5 + (r() - 0.3) * T * 0.1, ny = y + (r() - 0.5) * T * 0.35;
          c.quadraticCurveTo(x + (nx - x) / 2 + (r() - 0.5) * T * 0.15, y + (ny - y) / 2 + (r() - 0.5) * T * 0.2, nx, ny);
          x = nx; y = ny;
        }
        c.stroke();
      }
      c.restore();
      c.globalAlpha = 1;
      // fuga
      c.strokeStyle = o.joint; c.lineWidth = T * (o.gold ? 0.025 : 0.012);
      c.strokeRect(x0 + c.lineWidth / 2, y0 + c.lineWidth / 2, T - c.lineWidth, T - c.lineWidth);
    }
    if (o.gold) {
      // zlat križec na stičišču
      c.fillStyle = o.joint;
      const d = T * 0.07;
      [[0, 0], [T, 0], [0, T], [T, T], [W, 0], [0, W], [W, T], [T, W], [W, W]].forEach((p) => {
        c.beginPath(); c.moveTo(p[0], p[1] - d); c.lineTo(p[0] + d, p[1]); c.lineTo(p[0], p[1] + d); c.lineTo(p[0] - d, p[1]); c.fill();
      });
    }
  }

  /** Parket (ribja kost) ali deske terase z letnicami. */
  function wood(c, W, o) {
    const T = W / 2;
    const r = rng(o.seed || 23);
    c.fillStyle = o.base[0]; c.fillRect(0, 0, W, W);
    const plank = (x, y, w, h, vertical) => {
      const tone = o.base[(r() * o.base.length) | 0];
      const g = vertical ? c.createLinearGradient(x, y, x + w, y) : c.createLinearGradient(x, y, x, y + h);
      g.addColorStop(0, tone); g.addColorStop(0.5, S.shade(tone, 0.06)); g.addColorStop(1, S.shade(tone, -0.08));
      c.fillStyle = g; c.fillRect(x, y, w, h);
      // letnice
      c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
      c.strokeStyle = o.grain; c.lineWidth = Math.max(0.6, T * 0.006); c.globalAlpha = 0.5;
      const n = 3 + ((r() * 3) | 0);
      for (let k = 0; k < n; k++) {
        c.beginPath();
        if (vertical) {
          const gx = x + w * (0.15 + 0.7 * r());
          c.moveTo(gx, y); c.bezierCurveTo(gx + w * 0.2, y + h * 0.3, gx - w * 0.2, y + h * 0.7, gx + w * 0.05, y + h);
        } else {
          const gy = y + h * (0.15 + 0.7 * r());
          c.moveTo(x, gy); c.bezierCurveTo(x + w * 0.3, gy + h * 0.2, x + w * 0.7, gy - h * 0.2, x + w, gy + h * 0.05);
        }
        c.stroke();
      }
      if (r() < 0.25) { c.globalAlpha = 0.4; c.beginPath(); c.ellipse(x + w * r(), y + h * r(), T * 0.03, T * 0.015, vertical ? Math.PI / 2 : 0, 0, TAU); c.stroke(); }
      c.restore();
      c.globalAlpha = 1;
      c.strokeStyle = o.joint; c.lineWidth = Math.max(0.8, T * 0.01);
      c.strokeRect(x, y, w, h);
    };
    if (o.herring) {
      // pleten parket: kvadrati ½ polja s tremi deskami, izmenično vodoravno in navpično
      const q = T / 2, d = q / 3;
      for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
        const vert = (i + j) % 2 === 1;
        for (let k = 0; k < 3; k++) {
          if (vert) plank(i * q + k * d, j * q, d, q, true);
          else plank(i * q, j * q + k * d, q, d, false);
        }
      }
    } else {
      const n = o.planks || 4, h = W / (n * 2);
      for (let j = 0; j < n * 2; j++) {
        const off = (j % 2) * T * 0.6;
        for (let x = -off; x < W; x += T * 1.2) plank(x, j * h, T * 1.2, h, false);
      }
    }
  }

  /** Ploščice (mozaik, skrilavec, teraco). */
  function tiles(c, W, o) {
    const n = o.n || 3, T = W / 2, s = T / n;
    const r = rng(o.seed || 31);
    c.fillStyle = o.joint; c.fillRect(0, 0, W, W);
    for (let j = 0; j < n * 2; j++) for (let i = 0; i < n * 2; i++) {
      const col = o.base[(r() * o.base.length) | 0];
      const g = c.createLinearGradient(i * s, j * s, i * s + s, j * s + s);
      g.addColorStop(0, S.shade(col, 0.08)); g.addColorStop(1, S.shade(col, -0.08));
      c.fillStyle = g;
      const pad = s * (o.pad || 0.06);
      c.fillRect(i * s + pad, j * s + pad, s - 2 * pad, s - 2 * pad);
      if (o.speck) {
        c.fillStyle = o.speck;
        for (let k = 0; k < 6; k++) c.fillRect(i * s + r() * s, j * s + r() * s, s * 0.04, s * 0.04);
      }
    }
  }

  /** Plišast hotelski tepih z damastom. */
  function damask(c, W, o) {
    const T = W / 2;
    c.fillStyle = o.base; c.fillRect(0, 0, W, W);
    const r = rng(o.seed || 41);
    c.globalAlpha = 0.06;
    for (let i = 0; i < W * 5; i++) { c.fillStyle = r() < 0.5 ? '#000' : '#fff'; c.fillRect(r() * W, r() * W, 1.3, 1.3); }
    c.globalAlpha = 1;
    c.fillStyle = o.motif;
    const leaf = (x, y, s) => {
      c.save(); c.translate(x, y);
      c.beginPath();
      c.moveTo(0, -s); c.bezierCurveTo(s * 0.7, -s * 0.5, s * 0.5, s * 0.4, 0, s);
      c.bezierCurveTo(-s * 0.5, s * 0.4, -s * 0.7, -s * 0.5, 0, -s);
      c.fill();
      c.globalCompositeOperation = 'destination-out';
      c.beginPath(); c.ellipse(0, 0, s * 0.18, s * 0.5, 0, 0, TAU); c.fill();
      c.globalCompositeOperation = 'source-over';
      c.restore();
    };
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
      leaf(i * T + T / 2, j * T + T / 2, T * 0.36);
      leaf(i * T, j * T, T * 0.16);
      leaf(i * T + T, j * T + T, T * 0.16);
      leaf(i * T + T, j * T, T * 0.16);
      leaf(i * T, j * T + T, T * 0.16);
    }
    if (o.border) { c.strokeStyle = o.border; c.lineWidth = T * 0.02; c.globalAlpha = 0.5; c.strokeRect(0, 0, W, W); c.globalAlpha = 1; }
  }

  /* ------------------------- seznam tekstur ------------------------- */
  // privzeta tla po vrsti cone (umirjena, da so kupljena tla še vedno lepša) in kupljena tla (Tiles)
  const DEFS = {
    'k:gaming': (c, W) => carpet(c, W, { base: '#2b1030', line: '#6d2a62', lineA: 0.55, motif: '#5c2356', motif2: '#a2487f', seed: 3 }),
    'k:vip': (c, W) => marble(c, W, { base: ['#17150e', '#1c190f'], base2: '#121009', cloud: '#5a4a20', vein: '#8a7438', joint: '#8f7426', gold: true, seed: 5 }),
    'k:dining': (c, W) => wood(c, W, { base: ['#3a2414', '#432a17', '#33200f', '#3e2715'], grain: '#21140a', joint: 'rgba(15,8,3,0.7)', herring: true, seed: 9 }),
    'k:hotel': (c, W) => damask(c, W, { base: '#121c36', motif: '#1c2a4f', border: '#2c3e70', seed: 12 }),
    'k:lounge': (c, W) => tiles(c, W, { base: ['#1d2532', '#212a38', '#1a212d', '#242e3d'], joint: '#10151d', n: 2, speck: 'rgba(255,255,255,0.06)', seed: 14 }),
    'k:wellness': (c, W) => wood(c, W, { base: ['#7a5534', '#6c4a2d', '#82593a', '#734f30'], grain: '#4a2f18', joint: 'rgba(40,22,8,0.75)', planks: 4, seed: 16 }),
    'k:arena': (c, W) => tiles(c, W, { base: ['#121a2e', '#0f1627', '#131c31'], joint: '#0a0f1c', n: 1, pad: 0.015, seed: 18 }),
    't:carpetRed': (c, W) => carpet(c, W, { base: '#6e0f22', line: '#a83a3f', lineA: 0.6, motif: '#c79a3c', motif2: '#f0cf75', seed: 21 }),
    't:carpetRoyal': (c, W) => carpet(c, W, { base: '#13235a', line: '#2c4590', lineA: 0.6, motif: '#b8934a', motif2: '#e9cd7a', seed: 22 }),
    't:carpetVegas': (c, W) => carpet(c, W, { base: '#2b0f3a', line: '#6b2c8a', lineA: 0.7, motif: '#ff4fa3', motif2: '#ffd34d', confetti: ['#ff4fa3', '#ffd34d', '#3ef0d0', '#8a5cff'], seed: 23 }),
    't:carpetEmerald': (c, W) => carpet(c, W, { base: '#0c3b2e', line: '#1e6b52', lineA: 0.6, motif: '#c7a34d', motif2: '#f0d98a', seed: 24 }),
    't:marbleWhite': (c, W) => marble(c, W, { base: ['#ece9e2', '#e1ddd4'], base2: '#d6d1c7', cloud: '#ffffff', vein: '#8c8781', joint: 'rgba(255,255,255,0.9)', seed: 25 }),
    't:marbleBlack': (c, W) => marble(c, W, { base: ['#17171b', '#1f1f25'], base2: '#101013', cloud: '#55555f', vein: '#d4af37', joint: '#d4af37', gold: true, seed: 26 }),
    't:parquet': (c, W) => wood(c, W, { base: ['#8a5a32', '#7c5029', '#94623a', '#83552e'], grain: '#4f3016', joint: 'rgba(45,24,8,0.6)', herring: true, seed: 27 }),
    't:deck': (c, W) => wood(c, W, { base: ['#a3713f', '#966636', '#ab7845', '#9b6a39'], grain: '#5f3c1a', joint: 'rgba(55,32,12,0.8)', planks: 4, seed: 28 }),
    't:mosaic': (c, W) => tiles(c, W, { base: ['#2f8fb8', '#3aa0c9', '#2a7fa6', '#47b0d6', '#e8f4f8'], joint: '#d9eef5', n: 5, pad: 0.07, seed: 29 }),
  };
  X.has = (key) => !!DEFS[key];

  /** Slika teksture (W × W, W = 2 polji). */
  X.image = function (key) {
    const W = tp() * 2;
    const e = IMGS[key];
    if (e && e.width === W) return e;
    const fn = DEFS[key];
    if (!fn) return null;
    const cv = document.createElement('canvas');
    cv.width = cv.height = W;
    fn(cv.getContext('2d'), W);
    IMGS[key] = cv;
    delete PATS[key];
    return cv;
  };

  /** Vzorec v prostoru polj (1 enota = 1 polje); vezan na kontekst, zato po ključu + kontekstu. */
  X.pattern = function (ctx, key) {
    const img = X.image(key);
    if (!img) return null;
    const pat = ctx.createPattern(img, 'repeat');
    if (pat && pat.setTransform) pat.setTransform(new DOMMatrix([2 / img.width, 0, 0, 2 / img.width, 0, 0]));
    return pat;
  };

  /** Afina preslikava prostora polj → svet (upošteva vrtenje kamere). */
  X.tileMatrix = function () {
    const o = S.P(0, 0, 0), a = S.P(1, 0, 0), b = S.P(0, 1, 0);
    return [a[0] - o[0], a[1] - o[1], b[0] - o[0], b[1] - o[1], o[0], o[1]];
  };

  /** Zapolni seznam polj [[x, y], …] s teksturo v eni poti. */
  X.fillTiles = function (ctx, key, list, tint) {
    if (!list.length) return false;
    const pat = X.pattern(ctx, key);
    if (!pat) return false;
    const m = X.tileMatrix();
    ctx.save();
    ctx.transform(m[0], m[1], m[2], m[3], m[4], m[5]);
    ctx.beginPath();
    for (let i = 0; i < list.length; i++) ctx.rect(list[i][0], list[i][1], 1, 1);
    ctx.fillStyle = pat;
    ctx.fill();
    if (tint) { ctx.fillStyle = tint; ctx.fill(); }
    ctx.restore();
    return true;
  };

  X.clear = function () { for (const k in IMGS) { IMGS[k].width = 0; delete IMGS[k]; } for (const k in PATS) delete PATS[k]; };

  CT.Tex = X;
})(window.CT);
