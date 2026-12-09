/* =========================================================================
 * CASINO TYCOON — proceduralni izometrični sprite-i (brez zunanjih slik)
 * Vsaka naprava se riše v lokalnem okviru (Grid.frame), zato je risanje
 * neodvisno od rotacije. Vidni stranici sta S (levo spodaj) in E (desno spodaj).
 * ========================================================================= */
(function (CT) {
  'use strict';
  const CFG = CT.CFG;
  const Grid = CT.Grid;
  const HW = CFG.TILE_W / 2;
  const HH = CFG.TILE_H / 2;
  const ISO_R = Math.SQRT2;

  const S = {};

  /* ---------- Vrtenje pogleda (v3.3): 0–3 = 0°, 90°, 180°, 270° ----------
   * Svet (x, y) se pred projekcijo zavrti okoli tlorisa. Kvadri in ploskve se
   * rišejo v zavrtenem prostoru, zato so vidne stranice vedno pravilne. */
  S.rot = 0;
  let MW = CFG.MAP_W, MH = CFG.MAP_H;
  /** Po zamenjavi lokacije: nova velikost tlorisa (vrtenje poteka okoli njegovega središča). */
  S.setMap = function () { MW = CFG.MAP_W; MH = CFG.MAP_H; };
  function rx(x, y) { const r = S.rot; return r === 0 ? x : r === 1 ? MH - y : r === 2 ? MW - x : y; }
  function ry(x, y) { const r = S.rot; return r === 0 ? y : r === 1 ? x : r === 2 ? MH - y : MW - x; }
  S.rotXY = (x, y) => [rx(x, y), ry(x, y)];
  /** Iz zavrtenih koordinat nazaj v svetovne. */
  S.unrotXY = function (vx, vy) {
    const r = S.rot;
    return r === 0 ? [vx, vy] : r === 1 ? [vy, MH - vx] : r === 2 ? [MW - vx, MH - vy] : [MW - vy, vx];
  };
  function Pv(vx, vy, z) {
    return [(vx - vy) * HW, (vx + vy) * HH - (z || 0)];
  }
  function P(tx, ty, z) {
    return Pv(rx(tx, ty), ry(tx, ty), z);
  }
  S.P = P;
  S.Pv = Pv;
  /** Pravokotnik v zavrtenem prostoru. */
  function vrect(r) {
    if (S.rot === 0) return r;
    const a = S.rotXY(r.x, r.y), b = S.rotXY(r.x + r.w, r.y + r.h);
    const x = Math.min(a[0], b[0]), y = Math.min(a[1], b[1]);
    return { x, y, w: Math.abs(b[0] - a[0]), h: Math.abs(b[1] - a[1]) };
  }
  S.vrect = vrect;
  const DIRS = ['N', 'E', 'S', 'W'];
  /** Smer (N/E/S/W) v svetu → smer na zaslonu. */
  S.vdir = (dir) => (S.rot === 0 ? dir : DIRS[(DIRS.indexOf(dir) + S.rot) % 4]);
  S.visDir = (dir) => { const d = S.vdir(dir); return d === 'S' || d === 'E'; };
  /** Ključi globinskega razvrščanja v zavrtenem prostoru. */
  S.dkp = (x, y) => rx(x, y) + ry(x, y);
  S.dkr = (r) => { const v = vrect(r); return v.x + v.y; };

  /* ------------------------- Barve ------------------------- */
  const shadeCache = new Map();
  function shade(hex, amt) {
    const key = hex + amt;
    const c = shadeCache.get(key);
    if (c) return c;
    const n = parseInt(hex.slice(1), 16);
    let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    if (amt >= 0) { r += (255 - r) * amt; g += (255 - g) * amt; b += (255 - b) * amt; }
    else { r *= 1 + amt; g *= 1 + amt; b *= 1 + amt; }
    const out = 'rgb(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ')';
    shadeCache.set(key, out);
    return out;
  }
  S.shade = shade;

  /* ------------------------- Primitivi ------------------------- */
  function poly(ctx, pts, fill, stroke, lw) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1; ctx.stroke(); }
  }
  S.poly = poly;

  function inset(r, k) {
    return { x: r.x + r.w * k, y: r.y + r.h * k, w: r.w * (1 - 2 * k), h: r.h * (1 - 2 * k) };
  }
  S.inset = inset;

  /** Kvader na pravokotniku polj r, od višine z0 do z0+hgt. */
  function box(ctx, r, z0, hgt, color, opt) {
    r = vrect(r);
    const P = Pv;
    const o = opt || {};
    const top = o.top || shade(color, 0.16);
    const left = o.left || shade(color, -0.12);
    const right = o.right || shade(color, -0.36);
    const z1 = z0 + hgt;
    const edge = o.edge === undefined ? 'rgba(0,0,0,0.28)' : o.edge;
    poly(ctx, [P(r.x, r.y + r.h, z0), P(r.x + r.w, r.y + r.h, z0), P(r.x + r.w, r.y + r.h, z1), P(r.x, r.y + r.h, z1)], left, edge, 0.6);
    poly(ctx, [P(r.x + r.w, r.y + r.h, z0), P(r.x + r.w, r.y, z0), P(r.x + r.w, r.y, z1), P(r.x + r.w, r.y + r.h, z1)], right, edge, 0.6);
    poly(ctx, [P(r.x, r.y, z1), P(r.x + r.w, r.y, z1), P(r.x + r.w, r.y + r.h, z1), P(r.x, r.y + r.h, z1)], top, o.topEdge || edge, 0.6);
    const rich = S.rich() && !o.flat;
    if (rich && hgt >= 4 && (r.w + r.h) > 0.25) {
      // v5.3: svetloba (en vir zgoraj levo): svetlejši vrh, stranice temnejše proti tlom, sijoč sprednji rob
      const fl = (u, v) => P(r.x + u * r.w, r.y + r.h, z0 + v * hgt);
      const fr = (u, v) => P(r.x + r.w, r.y + r.h - u * r.h, z0 + v * hgt);
      const ft = (u, v) => P(r.x + u * r.w, r.y + r.h - v * r.h, z1);
      shadeFace(ctx, fl, 0.15, 0.34);
      shadeFace(ctx, fr, 0.05, 0.40);
      const a = ft(0, 1), b = ft(1, 0);
      const g = ctx.createLinearGradient(a[0], a[1], b[0], b[1]);
      g.addColorStop(0, 'rgba(255,255,255,0.2)'); g.addColorStop(1, 'rgba(0,0,0,0.1)');
      poly(ctx, [ft(0, 0), ft(1, 0), ft(1, 1), ft(0, 1)], g, null);
      const mt = o.mat === undefined ? autoMat(color) : o.mat;
      if (mt) { matFace(ctx, fl, mt, 0); matFace(ctx, fr, mt, 1); matFace(ctx, ft, mt, 2, true); }
      const c0 = P(r.x + r.w, r.y + r.h, z0), c1 = P(r.x + r.w, r.y + r.h, z1);
      ctx.strokeStyle = 'rgba(255,255,255,0.26)';
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(...P(r.x, r.y + r.h, z1)); ctx.lineTo(...c1); ctx.lineTo(...P(r.x + r.w, r.y, z1));
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      ctx.beginPath(); ctx.moveTo(...c0); ctx.lineTo(...c1); ctx.stroke();
    } else if (S.hd && hgt >= 5 && !o.flat) {
      // HD: mehko senčenje ob tleh (ambient occlusion) in svetla obroba zgornjih robov
      // dva prosojna pasova namesto gradienta (bistveno hitreje)
      const c0 = P(r.x + r.w, r.y + r.h, z0), c1 = P(r.x + r.w, r.y + r.h, z1);
      const za = z0 + Math.min(hgt * 0.4, 4), zb = z0 + Math.min(hgt * 0.5, 9);
      ctx.fillStyle = 'rgba(0,0,0,0.16)';
      for (const zz of [za, zb]) {
        ctx.beginPath();
        ctx.moveTo(...P(r.x, r.y + r.h, z0)); ctx.lineTo(...c0); ctx.lineTo(...P(r.x + r.w, r.y, z0));
        ctx.lineTo(...P(r.x + r.w, r.y, zz)); ctx.lineTo(...P(r.x + r.w, r.y + r.h, zz)); ctx.lineTo(...P(r.x, r.y + r.h, zz)); ctx.closePath();
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.20)';
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(...P(r.x, r.y + r.h, z1)); ctx.lineTo(...c1); ctx.lineTo(...P(r.x + r.w, r.y, z1));
      ctx.moveTo(...c0); ctx.lineTo(...c1);
      ctx.stroke();
    }
  }

  /** v5.3.1: material iz barve, kadar ga risba ne poda (kovina, zlato, les, lak). */
  const MATC = new Map();
  function autoMat(hex) {
    if (typeof hex !== 'string' || hex[0] !== '#') return null;
    let m = MATC.get(hex);
    if (m !== undefined) return m;
    let h = hex.slice(1);
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    const n = parseInt(h, 16);
    const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    const sat = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
    let hue = 0;
    if (d) hue = mx === r ? ((g - b) / d + 6) % 6 * 60 : mx === g ? ((b - r) / d + 2) * 60 : ((r - g) / d + 4) * 60;
    if (sat < 0.16 && l > 0.32 && l < 0.85) m = 'metal';
    else if (hue >= 36 && hue <= 54 && sat > 0.45 && l > 0.35 && l < 0.72) m = 'gold';
    else if (hue >= 12 && hue <= 38 && sat > 0.25 && l > 0.08 && l < 0.42) m = 'wood';
    else if (l < 0.85) m = 'lacquer';
    else m = null;
    MATC.set(hex, m);
    return m;
  }
  S.autoMat = autoMat;

  /* ---------- v5.3: svetloba in materiali ----------
   * Bogato senčenje se nariše samo ob peki (S._baking) in za ikone (S._rich) — draga risba
   * se tako izvede enkrat na videz, med igro pa se le kopira. */
  S._rich = false;
  // nizka kakovost (Standard): brez dodatnega senčenja, peka je hitrejša
  S.rich = () => S._rich || (S._baking && (!CT.Render || CT.Render.quality !== 'std'));
  /** Navpična ploskev f(u, v): svetlejša zgoraj, temnejša pri tleh. */
  function shadeFace(ctx, f, hi, lo) {
    const a = f(0.5, 1), b = f(0.5, 0);
    const g = ctx.createLinearGradient(a[0], a[1], b[0], b[1]);
    g.addColorStop(0, 'rgba(255,255,255,' + hi + ')');
    g.addColorStop(0.55, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,' + lo + ')');
    poly(ctx, [f(0, 0), f(1, 0), f(1, 1), f(0, 1)], g, null);
  }
  S.shadeFace = shadeFace;
  /** Material na ploskvi f(u, v) (u vzdolž, v navzgor ali v globino):
   *  metal | chrome | wood | glass | lacquer | velvet | marble | leather */
  function matFace(ctx, f, mat, seed, flat) {
    const q = [f(0, 0), f(1, 0), f(1, 1), f(0, 1)];
    let g;
    if (mat === 'metal' || mat === 'chrome' || mat === 'gold') {
      // brušena kovina: sij v pasu, ki teče navpično (na vrhu diagonalno)
      const a = flat ? f(0, 0) : f(0, 0.5), b = flat ? f(1, 1) : f(1, 0.5);
      g = ctx.createLinearGradient(a[0], a[1], b[0], b[1]);
      const k = mat === 'chrome' ? 1.4 : 1;
      const hi = mat === 'gold' ? '255,240,190' : '255,255,255';
      g.addColorStop(0, 'rgba(0,0,0,' + (0.14 * k).toFixed(2) + ')');
      g.addColorStop(0.28, 'rgba(' + hi + ',' + (0.30 * k).toFixed(2) + ')');
      g.addColorStop(0.4, 'rgba(' + hi + ',0.04)');
      if (mat === 'chrome') { g.addColorStop(0.7, 'rgba(255,255,255,0.22)'); g.addColorStop(0.78, 'rgba(255,255,255,0)'); }
      g.addColorStop(1, 'rgba(0,0,0,' + (0.18 * k).toFixed(2) + ')');
      poly(ctx, q, g, null);
    } else if (mat === 'lacquer' || mat === 'leather') {
      const a = f(0, 1), b = f(1, 0);
      g = ctx.createLinearGradient(a[0], a[1], b[0], b[1]);
      const k = mat === 'leather' ? 0.5 : 1;
      g.addColorStop(0, 'rgba(255,255,255,' + (0.26 * k).toFixed(2) + ')');
      g.addColorStop(0.35, 'rgba(255,255,255,0)');
      g.addColorStop(1, 'rgba(0,0,0,' + (0.12 * k).toFixed(2) + ')');
      poly(ctx, q, g, null);
    } else if (mat === 'glass') {
      ctx.save();
      ctx.globalAlpha = 0.22;
      poly(ctx, [f(0.12, 0), f(0.3, 0), f(0.55, 1), f(0.37, 1)], '#ffffff', null);
      ctx.globalAlpha = 0.12;
      poly(ctx, [f(0.42, 0), f(0.48, 0), f(0.73, 1), f(0.67, 1)], '#ffffff', null);
      ctx.restore();
    } else if (mat === 'velvet') {
      const c = f(0.45, 0.55), e = f(1, 0);
      const rr = Math.max(4, Math.hypot(e[0] - c[0], e[1] - c[1]));
      g = ctx.createRadialGradient(c[0], c[1], 0, c[0], c[1], rr);
      g.addColorStop(0, 'rgba(255,255,255,0.10)'); g.addColorStop(0.6, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.28)');
      poly(ctx, q, g, null);
    } else if (mat === 'wood') {
      ctx.save();
      ctx.strokeStyle = 'rgba(40,20,5,0.28)';
      ctx.lineWidth = 0.45;
      const n = 5;
      for (let k = 0; k < n; k++) {
        const v0 = (k + 0.5) / n + (((seed * 7 + k * 13) % 5) - 2) * 0.03;
        ctx.beginPath();
        for (let j = 0; j <= 8; j++) {
          const u = j / 8;
          const p = flat ? f(v0 + Math.sin(u * 5 + k + seed) * 0.03, u) : f(u, v0 + Math.sin(u * 6 + k * 2 + seed) * 0.025);
          if (j) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]);
        }
        ctx.stroke();
      }
      ctx.restore();
    } else if (mat === 'marble') {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 0.5;
      for (let k = 0; k < 2; k++) {
        const a = f(0, 0.2 + k * 0.5), b = f(0.4, 0.5 + k * 0.2), c = f(1, 0.35 + k * 0.4);
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo(b[0], b[1], c[0], c[1]); ctx.stroke();
      }
      ctx.restore();
    }
  }
  S.matFace = matFace;
  S.box = box;
  S.hd = true;

  /** Parametrizacija vidne stranice kvadra (u vzdolž, v navzgor). null = skrita stran. */
  function face(r, dir, z0, hgt) {
    r = vrect(r);
    dir = S.vdir(dir);
    const P = Pv;
    if (dir === 'S') return (u, v) => P(r.x + u * r.w, r.y + r.h, z0 + v * hgt);
    if (dir === 'E') return (u, v) => P(r.x + r.w, r.y + r.h - u * r.h, z0 + v * hgt);
    return null;
  }
  S.face = face;

  function quadOn(ctx, f, u0, v0, u1, v1, fill, stroke) {
    poly(ctx, [f(u0, v0), f(u1, v0), f(u1, v1), f(u0, v1)], fill, stroke, 0.7);
  }
  S.quadOn = quadOn;

  function topQuad(ctx, r, z, k, fill, stroke, lw) {
    const q = inset(r, k || 0);
    poly(ctx, [P(q.x, q.y, z), P(q.x + q.w, q.y, z), P(q.x + q.w, q.y + q.h, z), P(q.x, q.y + q.h, z)], fill, stroke, lw);
  }
  S.topQuad = topQuad;

  /** Izometrični krog (elipsa) s polmerom v poljih. */
  function isoEllipse(ctx, tx, ty, z, rT, fill, stroke, lw) {
    const p = P(tx, ty, z);
    const rx = rT * HW * ISO_R;
    ctx.beginPath();
    ctx.ellipse(p[0], p[1], rx, rx / 2, 0, 0, Math.PI * 2);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1; ctx.stroke(); }
  }
  S.isoEllipse = isoEllipse;

  function cylinder(ctx, tx, ty, z0, z1, rT, side, top) {
    const a = P(tx, ty, z0), b = P(tx, ty, z1);
    const rx = rT * HW * ISO_R;
    ctx.beginPath();
    ctx.ellipse(a[0], a[1], rx, rx / 2, 0, 0, Math.PI);
    ctx.lineTo(b[0] - rx, b[1]);
    ctx.ellipse(b[0], b[1], rx, rx / 2, 0, Math.PI, 0, true);
    ctx.closePath();
    ctx.fillStyle = side;
    ctx.fill();
    if (S.rich() && rx > 1.5) {
      // v5.3: zaobljen sij (svetloba z leve) na plašču valja
      const g = ctx.createLinearGradient(a[0] - rx, 0, a[0] + rx, 0);
      g.addColorStop(0, 'rgba(0,0,0,0.18)'); g.addColorStop(0.28, 'rgba(255,255,255,0.24)');
      g.addColorStop(0.45, 'rgba(255,255,255,0.02)'); g.addColorStop(1, 'rgba(0,0,0,0.34)');
      ctx.fillStyle = g;
      ctx.fill();
    }
    isoEllipse(ctx, tx, ty, z1, rT, top);
    if (S.rich() && rx > 1.5 && top) {
      const g = ctx.createRadialGradient(b[0] - rx * 0.3, b[1] - rx * 0.12, 0, b[0], b[1], rx);
      g.addColorStop(0, 'rgba(255,255,255,0.16)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      isoEllipse(ctx, tx, ty, z1, rT, g);
    }
  }
  S.cylinder = cylinder;

  function glow(ctx, color, blur) {
    ctx.shadowColor = color;
    ctx.shadowBlur = blur;
  }
  function noGlow(ctx) {
    ctx.shadowBlur = 0;
  }

  const OPP = { S: 'N', N: 'S', E: 'W', W: 'E' };
  const SYMBOLS = ['#e63946', '#ffd166', '#06d6a0', '#118ab2', '#ef476f', '#f4a261', '#9b5de5'];

  /* ------------------------- Osebe ------------------------- */
  /** Postava: guest | dealer | cook | staff. (x,y) = zaslonske koordinate tal. */
  S.person = function (ctx, x, y, o) {
    const sc = o.scale || 1;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sc, sc);
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 7, 3.4, 0, 0, Math.PI * 2);
    ctx.fill();
    const seated = !!o.seated;
    const bob = o.walking ? Math.sin(o.phase * 2) * 1.2 : 0;
    const lift = seated ? 5 : 0;
    if (!seated) {
      const sw = o.walking ? Math.sin(o.phase * 2) * 2.2 : 0;
      ctx.strokeStyle = o.legs || '#1d2233';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-2, -10); ctx.lineTo(-2 + sw, -1);
      ctx.moveTo(2, -10); ctx.lineTo(2 - sw, -1);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#2a2335';
      ctx.fillRect(-6, -9, 12, 4);
    }
    const by = -24 + lift + bob;
    let body = o.color || '#5dade2';
    if (o.style === 'dealer' || o.style === 'waiter') body = '#f5f5f5';
    if (o.style === 'cook') body = '#f0f0f0';
    if (o.style === 'tech') body = '#ff8c1a';
    if (o.style === 'guard') body = '#1c2a4a';
    ctx.fillStyle = body;
    roundRect(ctx, -5.5, by, 11, 15, 4);
    ctx.fill();
    if (o.style === 'dealer') {
      ctx.fillStyle = '#111';
      ctx.fillRect(-5.5, by + 3, 3.4, 12);
      ctx.fillRect(2.1, by + 3, 3.4, 12);
      ctx.fillStyle = '#c0392b';
      ctx.fillRect(-2, by + 1, 4, 2);
    } else if (o.style === 'waiter') {
      ctx.fillStyle = '#111';
      ctx.fillRect(-5.5, by + 8, 11, 7);
      ctx.fillStyle = '#111';
      ctx.fillRect(-1.5, by + 1, 3, 1.6);
    } else if (o.style === 'tech') {
      ctx.fillStyle = '#2b3a55';
      ctx.fillRect(-5.5, by + 9, 11, 6);
      ctx.fillStyle = '#fff36b';
      ctx.fillRect(-5.5, by + 4, 11, 1.6);
    } else if (o.style === 'guard') {
      ctx.fillStyle = '#0e1630';
      ctx.fillRect(-5.5, by + 9, 11, 6);
      ctx.fillStyle = '#e8c547';
      ctx.fillRect(-5.5, by + 3, 11, 1.4);
      ctx.fillStyle = '#9fd3ff';
      ctx.fillRect(2, by + 6, 3, 2);
    } else if (o.style === 'staff') {
      ctx.fillStyle = '#1b1b1b';
      ctx.fillRect(-5.5, by + 6, 11, 9);
      ctx.fillStyle = '#d4af37';
      ctx.fillRect(-1, by + 1, 2, 5);
    } else if (o.vip === 'whale') {
      ctx.fillStyle = '#d4af37';
      ctx.fillRect(-1, by + 1, 2, 9);
    } else if (o.vip === 'highroller') {
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(-5.5, by + 9, 11, 6);
    }
    // glava
    ctx.fillStyle = o.skin || '#f1c27d';
    ctx.beginPath();
    ctx.arc(0, by - 4.5, 4.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = o.style === 'cook' ? '#ffffff' : o.style === 'tech' ? '#1f4fa0' : o.style === 'guard' ? '#0e1630' : o.hair || '#2b1d14';
    if (o.style === 'cook') {
      ctx.fillRect(-4, by - 13, 8, 6);
    } else if (o.style === 'guard') {
      ctx.beginPath();
      ctx.arc(0, by - 6, 4.9, Math.PI, 0);
      ctx.fill();
      ctx.fillRect(-1, by - 7, 7, 1.8);
    } else if (o.style === 'tech') {
      ctx.beginPath();
      ctx.arc(0, by - 6, 4.9, Math.PI, 0);
      ctx.fill();
      ctx.fillRect(0, by - 7, 7, 1.8);
    } else {
      ctx.beginPath();
      ctx.arc(0, by - 5.5, 4.7, Math.PI, 0);
      ctx.fill();
    }
    if (o.vip === 'whale') {
      ctx.fillStyle = '#ffd700';
      ctx.beginPath();
      ctx.moveTo(-4, by - 9); ctx.lineTo(-4, by - 13); ctx.lineTo(-2, by - 11); ctx.lineTo(0, by - 14);
      ctx.lineTo(2, by - 11); ctx.lineTo(4, by - 13); ctx.lineTo(4, by - 9); ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  };

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  S.roundRect = roundRect;

  /** Napis/billboard poravnan z zaslonom. */
  S.billboard = function (ctx, x, y, text, o) {
    const opt = o || {};
    ctx.font = (opt.bold === false ? '' : 'bold ') + (opt.size || 11) + 'px system-ui, -apple-system, Segoe UI, sans-serif';
    const w = ctx.measureText(text).width + (opt.pad || 10);
    const h = (opt.size || 11) + 8;
    if (opt.glow) glow(ctx, opt.glow, 10);
    ctx.fillStyle = opt.bg || 'rgba(10,12,22,0.88)';
    roundRect(ctx, x - w / 2, y - h / 2, w, h, opt.radius === undefined ? 5 : opt.radius);
    ctx.fill();
    noGlow(ctx);
    if (opt.border) {
      ctx.strokeStyle = opt.border;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.fillStyle = opt.color || '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + 0.5);
  };

  /* ------------------------- Deli naprav ------------------------- */

  function cabinet(ctx, r, dir, def, v, o) {
    const a = def.accent;
    const on = v.active && v.occ[o.idx];
    box(ctx, r, 0, 5, '#1b1d28');
    const b = inset(r, 0.04);
    box(ctx, b, 5, o.h, def.color, { mat: 'lacquer' });
    const f = face(b, dir, 5, o.h);
    if (f) {
      quadOn(ctx, f, 0.08, 0.36, 0.92, 0.95, '#07080d');
      quadOn(ctx, f, 0.13, 0.43, 0.87, 0.88, on ? '#1f3260' : '#121a2c');
      for (let k = 0; k < 3; k++) {
        const u0 = 0.17 + k * 0.235;
        quadOn(ctx, f, u0, 0.5, u0 + 0.2, 0.81, on ? '#f6f2e6' : '#9aa0ad');
        const si = (k * 3 + o.seed + (on ? Math.floor(v.t * 13 + k * 2.3) : 0)) % SYMBOLS.length;
        quadOn(ctx, f, u0 + 0.05, 0.58, u0 + 0.15, 0.73, SYMBOLS[si]);
      }
      quadOn(ctx, f, 0.05, 0.25, 0.95, 0.33, shade(a, -0.35));
      quadOn(ctx, f, 0.62, 0.27, 0.8, 0.31, on ? a : shade(a, -0.4));
      quadOn(ctx, f, 0.0, 0.03, 1, 0.09, on ? a : shade(a, -0.45));
    }
    const lvl = v.level || 1;
    if (lvl >= 2) {
      // zlat (st. 2) ali platinast (st. 3) okvir ohišja in zaslona
      const trim = lvl >= 3 ? '#e8f4ff' : '#f5c84c';
      if (lvl >= 3) glow(ctx, '#bfe3ff', 8);
      poly(ctx, [P(b.x, b.y + b.h, 5), P(b.x + b.w, b.y + b.h, 5), P(b.x + b.w, b.y + b.h, 5 + o.h), P(b.x, b.y + b.h, 5 + o.h)], null, trim, 1.4);
      poly(ctx, [P(b.x + b.w, b.y + b.h, 5), P(b.x + b.w, b.y, 5), P(b.x + b.w, b.y, 5 + o.h), P(b.x + b.w, b.y + b.h, 5 + o.h)], null, trim, 1.4);
      noGlow(ctx);
      if (f) quadOn(ctx, f, 0.08, 0.36, 0.92, 0.95, null, trim);
      if (lvl >= 3 && f) {
        // LED veriga ob dnu, ki teče
        for (let k = 0; k < 8; k++) {
          const hue = ((v.t * 120 + k * 45) % 360) | 0;
          quadOn(ctx, f, 0.06 + k * 0.115, 0.12, 0.12 + k * 0.115, 0.18, 'hsl(' + hue + ',95%,62%)');
        }
      }
    }
    const tp = inset(b, o.topper === 'sign' ? 0.02 : 0.14);
    const topH = (o.topper === 'sign' ? 12 : 7) + (lvl >= 2 ? 4 : 0);
    if (on || lvl >= 3) glow(ctx, a, 16 + lvl * 4);
    box(ctx, tp, 5 + o.h, topH, on || lvl >= 2 ? a : shade(a, -0.35));
    noGlow(ctx);
    if (o.topper === 'sign') {
      const ft = face(tp, dir, 5 + o.h, topH);
      if (ft) quadOn(ctx, ft, 0.1, 0.25, 0.9, 0.75, on ? '#fff' : shade(a, -0.1));
    }
    if (lvl >= 2) {
      // krona na vrhu: st. 2 zlata, st. 3 z diamantom
      const c = [tp.x + tp.w / 2, tp.y + tp.h / 2];
      const p = P(c[0], c[1], 5 + o.h + topH);
      ctx.fillStyle = lvl >= 3 ? '#f0f8ff' : '#f5c84c';
      if (lvl >= 3) glow(ctx, '#9ad8ff', 12);
      ctx.beginPath();
      ctx.moveTo(p[0] - 7, p[1]); ctx.lineTo(p[0] - 7, p[1] - 6); ctx.lineTo(p[0] - 3.5, p[1] - 3); ctx.lineTo(p[0], p[1] - 9);
      ctx.lineTo(p[0] + 3.5, p[1] - 3); ctx.lineTo(p[0] + 7, p[1] - 6); ctx.lineTo(p[0] + 7, p[1]); ctx.closePath();
      ctx.fill();
      if (lvl >= 3) {
        ctx.fillStyle = 'hsl(' + ((v.t * 90) % 360 | 0) + ',90%,65%)';
        ctx.beginPath(); ctx.arc(p[0], p[1] - 10.5, 2, 0, Math.PI * 2); ctx.fill();
      }
      noGlow(ctx);
    }
  }

  function terminal(ctx, r, dir, def, v, on) {
    box(ctx, r, 8, 16, '#232a3a');
    const f = face(r, dir, 8, 16);
    if (f) S.dyn(ctx, (ctx) => {
      if (on) glow(ctx, def.accent, 10);
      quadOn(ctx, f, 0.12, 0.3, 0.88, 0.9, on ? def.accent : '#1a2433');
      noGlow(ctx);
      if (on) quadOn(ctx, f, 0.2, 0.45, 0.5, 0.75, 'rgba(255,255,255,0.55)');
    });
  }

  function wheel(ctx, tx, ty, z, rT, angle, ballA, small) {
    const p = P(tx, ty, z);
    const rx = rT * HW * ISO_R;
    ctx.save();
    ctx.translate(p[0], p[1]);
    ctx.scale(1, 0.5);
    ctx.fillStyle = '#4a2f16';
    ctx.beginPath(); ctx.arc(0, 0, rx + 3, 0, Math.PI * 2); ctx.fill();
    const n = small ? 18 : 37;
    const step = (Math.PI * 2) / n;
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = i === 0 ? '#0a8a3a' : i % 2 ? '#b3122e' : '#151515';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, rx, angle + i * step, angle + (i + 1) * step);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#c9a24a';
    ctx.beginPath(); ctx.arc(0, 0, rx * 0.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#7a5a22';
    for (let i = 0; i < 4; i++) {
      const a = angle * 1 + (i * Math.PI) / 2;
      ctx.fillRect(Math.cos(a) * rx * 0.25 - 1.5, Math.sin(a) * rx * 0.25 - 1.5, 3, 3);
    }
    ctx.fillStyle = '#f0e0a0';
    ctx.beginPath(); ctx.arc(0, 0, rx * 0.14, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(Math.cos(ballA) * rx * 0.84, Math.sin(ballA) * rx * 0.84, small ? 1.8 : 2.6, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  const PIPS = {
    1: [[0.5, 0.5]], 2: [[0.28, 0.28], [0.72, 0.72]], 3: [[0.25, 0.25], [0.5, 0.5], [0.75, 0.75]],
    4: [[0.28, 0.28], [0.72, 0.28], [0.28, 0.72], [0.72, 0.72]],
    5: [[0.25, 0.25], [0.75, 0.25], [0.5, 0.5], [0.25, 0.75], [0.75, 0.75]],
    6: [[0.28, 0.22], [0.72, 0.22], [0.28, 0.5], [0.72, 0.5], [0.28, 0.78], [0.72, 0.78]],
  };
  function die(ctx, tx, ty, z, sz, val) {
    const r = { x: tx - sz / 2, y: ty - sz / 2, w: sz, h: sz };
    box(ctx, r, z, sz * 22, '#f7f3ea', { edge: 'rgba(0,0,0,0.35)' });
    const zt = z + sz * 22;
    ctx.fillStyle = val === 1 || val === 4 ? '#c0392b' : '#1a1a1a';
    (PIPS[val] || PIPS[1]).forEach((pp) => {
      const p = P(r.x + pp[0] * sz, r.y + pp[1] * sz, zt);
      ctx.beginPath(); ctx.ellipse(p[0], p[1], 1.6, 0.9, 0, 0, Math.PI * 2); ctx.fill();
    });
  }

  function chips(ctx, tx, ty, z, n, colors) {
    for (let i = 0; i < n; i++) {
      const p = P(tx, ty, z + i * 1.6);
      ctx.fillStyle = shade(colors[i % colors.length], -0.3);
      ctx.beginPath(); ctx.ellipse(p[0], p[1] + 0.8, 4.2, 2.1, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = colors[i % colors.length];
      ctx.beginPath(); ctx.ellipse(p[0], p[1], 4.2, 2.1, 0, 0, Math.PI * 2); ctx.fill();
    }
  }

  function card(ctx, fr, lu, lv, z, red) {
    const q = [fr.pt(lu - 0.07, lv - 0.1), fr.pt(lu + 0.07, lv - 0.1), fr.pt(lu + 0.07, lv + 0.1), fr.pt(lu - 0.07, lv + 0.1)];
    poly(ctx, q.map((p) => P(p[0], p[1], z)), '#fbfbf6', 'rgba(0,0,0,0.3)', 0.5);
    const c = fr.pt(lu, lv);
    const p = P(c[0], c[1], z);
    ctx.fillStyle = red ? '#c0392b' : '#111';
    ctx.fillRect(p[0] - 1, p[1] - 1, 2, 2);
  }

  /* ------------------------- Sprite-i po slogih ------------------------- */
  const D = {};

  D.slotSmall = (ctx, it, def, fr, v, els) => {
    els.push([0, () => cabinet(ctx, fr.rect(0.1, 0.14, 0.9, 0.86), fr.dir, def, v, { h: 38, idx: 0, seed: it.uid % 7 })]);
  };
  D.slotTall = (ctx, it, def, fr, v, els) => {
    els.push([0, () => cabinet(ctx, fr.rect(0.08, 0.1, 0.92, 0.9), fr.dir, def, v, { h: 52, idx: 0, seed: it.uid % 7, topper: 'sign' })]);
  };
  D.slotCurved = (ctx, it, def, fr, v, els) => {
    for (let i = 0; i < fr.W; i++) {
      const r = fr.rect(i + 0.05, 0.08, i + 0.95, 0.9);
      els.push([S.dkr(r), () => cabinet(ctx, r, fr.dir, def, v, { h: 56, idx: i, seed: (it.uid + i) % 7 })]);
    }
    els.push([99, () => {
      const r = fr.rect(0.08, 0.3, fr.W - 0.08, 0.7);
      const on = v.active;
      if (on) glow(ctx, def.accent, 18);
      box(ctx, r, 61, 10, on ? def.accent : shade(def.accent, -0.4));
      noGlow(ctx);
      const c = fr.pt(fr.W / 2, 0.5);
      const p = P(c[0], c[1], 78);
      S.billboard(ctx, p[0], p[1], def.name.split(' ')[0].toUpperCase(), { size: 9, bg: 'rgba(0,0,0,0.75)', color: def.accent, pad: 8 });
    }]);
  };
  D.slotBank = (ctx, it, def, fr, v, els) => {
    for (let i = 0; i < fr.W; i++) {
      const r = fr.rect(i + 0.04, 0.08, i + 0.96, 0.92);
      els.push([S.dkr(r), () => cabinet(ctx, r, fr.dir, def, v, { h: 50, idx: i, seed: (it.uid + i * 2) % 7 })]);
    }
    els.push([99, () => {
      const r = fr.rect(0.05, 0.25, fr.W - 0.05, 0.75);
      glow(ctx, def.accent, 20);
      box(ctx, r, 55, 16, def.color);
      noGlow(ctx);
      const c = fr.pt(fr.W / 2, 0.5);
      const p = P(c[0], c[1], 92);
      const pulse = 0.6 + 0.4 * Math.sin(v.t * 4);
      S.billboard(ctx, p[0], p[1], 'JACKPOT ' + CT.U.money(Math.floor(v.pool || def.jackpot.seed)), {
        size: 12, bg: 'rgba(8,6,16,0.92)', color: def.accent, border: def.accent, glow: 'rgba(255,215,120,' + pulse.toFixed(2) + ')', pad: 14,
      });
    }]);
  };

  D.etgPod = (ctx, it, def, fr, v, els) => {
    for (let i = 0; i < fr.W; i++) {
      const r = fr.rect(i + 0.1, 0.12, i + 0.9, 0.88);
      els.push([S.dkr(r), () => {
        const on = v.active && v.occ[i];
        box(ctx, r, 0, 8, '#151821');
        const b = inset(r, 0.05);
        box(ctx, b, 8, 30, def.color);
        const f = face(b, fr.dir, 8, 30);
        if (f) {
          quadOn(ctx, f, 0.08, 0.3, 0.92, 0.95, '#06080c');
          S.dyn(ctx, (ctx) => {
            if (on) glow(ctx, def.accent, 12);
            quadOn(ctx, f, 0.13, 0.38, 0.87, 0.88, on ? '#0f5132' : '#0b1f17');
            noGlow(ctx);
            quadOn(ctx, f, 0.22, 0.5, 0.42, 0.8, '#f8f8f2');
            quadOn(ctx, f, 0.5, 0.5, 0.7, 0.8, '#f8f8f2');
            quadOn(ctx, f, 0.0, 0.03, 1, 0.1, on ? def.accent : shade(def.accent, -0.5));
          });
        }
        S.dyn(ctx, (ctx) => box(ctx, inset(b, 0.2), 38, 4, on ? def.accent : '#2d3a2f'));
      }]);
    }
  };

  function etgBase(ctx, it, def, fr, v, els, center) {
    const base = fr.rect(0.03, 0.03, fr.W - 0.03, fr.D - 0.03);
    els.push([-50, () => {
      box(ctx, base, 0, 8, '#141925');
      if (v.active) glow(ctx, def.accent, 12);
      topQuad(ctx, base, 8, 0.02, null, def.accent, 1.2);
      noGlow(ctx);
    }]);
    const back = OPP[fr.dir];
    for (let i = 0; i < fr.W; i++) {
      const rf = fr.rect(i + 0.12, 0.06, i + 0.88, 0.42);
      const rb = fr.rect(i + 0.12, fr.D - 0.42, i + 0.88, fr.D - 0.06);
      const onF = v.active && v.occ[i];
      const onB = v.active && v.occ[fr.W + i];
      els.push([S.dkr(rf) + 0.5, () => terminal(ctx, rf, fr.dir, def, v, onF)]);
      els.push([S.dkr(rb) + 0.5, () => terminal(ctx, rb, back, def, v, onB)]);
    }
    const c = fr.pt(fr.W / 2, fr.D / 2);
    els.push([S.dkp(c[0], c[1]) + 0.4, () => center(c)]);
  }

  D.etgRoulette = (ctx, it, def, fr, v, els) => {
    etgBase(ctx, it, def, fr, v, els, (c) => {
      cylinder(ctx, c[0], c[1], 8, 18, 0.72, '#1e2533', '#2a3346');
      wheel(ctx, c[0], c[1], 19, 0.62, v.anim.a, v.anim.b, false);
      const p = P(c[0], c[1], 26);
      const g = ctx.createRadialGradient(p[0] - 10, p[1] - 10, 2, p[0], p[1], 46);
      g.addColorStop(0, 'rgba(255,255,255,0.35)');
      g.addColorStop(1, 'rgba(140,220,255,0.06)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(p[0], p[1] - 4, 40, 26, 0, Math.PI, 0);
      ctx.ellipse(p[0], p[1] - 4, 40, 20, 0, 0, Math.PI);
      ctx.fill();
    });
  };

  D.etgDice = (ctx, it, def, fr, v, els) => {
    etgBase(ctx, it, def, fr, v, els, (c) => {
      cylinder(ctx, c[0], c[1], 8, 18, 0.72, '#3a1616', '#5a1e1e');
      isoEllipse(ctx, c[0], c[1], 18.5, 0.6, '#0e4d2a');
      S.dyn(ctx, (ctx) => {
        const rolling = v.active && v.t % 3 < 0.9;
        const last = v.last || [3, 5, 6];
        const offs = [[-0.22, -0.05], [0.18, -0.16], [0.02, 0.2]];
        offs.forEach((o, i) => {
          const val = rolling ? 1 + Math.floor((v.t * 11 + i * 7) % 6) : last[i];
          const j = rolling ? Math.sin(v.t * 30 + i) * 0.05 : 0;
          die(ctx, c[0] + o[0] + j, c[1] + o[1], 18 + (rolling ? Math.abs(Math.sin(v.t * 12 + i)) * 10 : 0), 0.22, val);
        });
        const p = P(c[0], c[1], 26);
        ctx.fillStyle = 'rgba(255,220,180,0.10)';
        ctx.beginPath();
        ctx.ellipse(p[0], p[1] - 4, 40, 26, 0, Math.PI, 0);
        ctx.ellipse(p[0], p[1] - 4, 40, 20, 0, 0, Math.PI);
        ctx.fill();
      });
    });
  };

  function liveTable(ctx, it, def, fr, v, els, variant) {
    const W = fr.W, Dd = fr.D;
    const tableR = fr.rect(0.12, 0.04, W - 0.12, Dd - 0.6);
    const dp = fr.pt(W / 2, Dd - 0.3);
    const tc = fr.pt(W / 2, (Dd - 0.6) / 2);
    const fz = 16;
    const fp = (lu, lv) => { const t = fr.pt(lu, lv); return P(t[0], t[1], fz + 0.5); };

    if (v.dealer === 'ok') {
      els.push([S.dkp(dp[0], dp[1]), () => {
        const p = P(dp[0], dp[1], 0);
        S.person(ctx, p[0], p[1], { style: 'dealer', skin: '#e0ac69', hair: '#1a1410', phase: v.t });
      }]);
    }
    els.push([S.dkp(tc[0], tc[1]) + 0.3, () => {
      const lvl = v.level || 1;
      box(ctx, tableR, 0, fz, lvl >= 3 ? '#14131c' : lvl >= 2 ? '#5a2410' : '#3b2414', { mat: lvl >= 3 ? 'lacquer' : 'wood', top: lvl >= 3 ? '#1e1d2a' : lvl >= 2 ? '#3a170a' : '#2a190d' });
      if (lvl >= 2) {
        // pas pod robom mize: zlat (2) ali LED (3)
        const band = lvl >= 3 ? '#cfe3f5' : '#e2b24a';
        topQuad(ctx, tableR, fz - 4, 0, null, band, lvl >= 3 ? 2.6 : 2);
      }
      const felt = inset(tableR, 0.05);
      topQuad(ctx, felt, fz + 0.2, 0, lvl >= 3 ? S.shade(def.color, 0.18) : def.color, null);
      if (S.rich()) { const fv = vrect(felt); matFace(ctx, (u, v) => Pv(fv.x + u * fv.w, fv.y + fv.h - v * fv.h, fz + 0.25), 'velvet', 0, true); }
      if (lvl >= 2) {
        // emblem na suknu
        const ec = fr.pt(W / 2, (Dd - 0.6) * 0.62);
        const e = P(ec[0], ec[1], fz + 0.6);
        ctx.save();
        ctx.globalAlpha = lvl >= 3 ? 0.7 : 0.55;
        ctx.strokeStyle = lvl >= 3 ? '#bfe9ff' : '#ffd86b'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.ellipse(e[0], e[1], 13, 6.5, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(e[0], e[1] - 5); ctx.lineTo(e[0] + 7, e[1]); ctx.lineTo(e[0], e[1] + 5); ctx.lineTo(e[0] - 7, e[1]); ctx.closePath();
        ctx.fillStyle = lvl >= 3 ? 'rgba(191,233,255,0.6)' : 'rgba(255,216,107,0.5)'; ctx.fill();
        ctx.restore();
      }
      if (lvl >= 2) glow(ctx, lvl >= 3 ? '#bfe3ff' : '#ffd86b', lvl >= 3 ? 14 : 8);
      topQuad(ctx, tableR, fz + 0.3, 0.03, null, lvl >= 3 ? '#eef7ff' : lvl >= 2 ? '#ffd86b' : '#d4af37', 1.4 + (lvl - 1) * 0.9);
      noGlow(ctx);
      if (variant === 'roulette') {
        for (let r = 0; r < 3; r++) for (let c = 0; c < 6; c++) {
          const lu0 = 0.35 + c * 0.24, lv0 = 0.22 + r * 0.24;
          const q = [fp(lu0, lv0), fp(lu0 + 0.22, lv0), fp(lu0 + 0.22, lv0 + 0.22), fp(lu0, lv0 + 0.22)];
          poly(ctx, q, (r + c) % 2 ? 'rgba(179,18,46,0.85)' : 'rgba(20,20,20,0.85)', 'rgba(255,255,255,0.35)', 0.4);
        }
        const z0 = [fp(0.15, 0.22), fp(0.33, 0.22), fp(0.33, 0.92), fp(0.15, 0.92)];
        poly(ctx, z0, 'rgba(10,138,58,0.9)', 'rgba(255,255,255,0.35)', 0.4);
        const wc = fr.pt(W - 0.55, (Dd - 0.6) / 2);
        S.dyn(ctx, (ctx) => wheel(ctx, wc[0], wc[1], fz + 1, 0.34, v.anim.a, v.anim.b, true));
      } else if (variant === 'blackjack') {
        for (let i = 0; i < 5; i++) {
          const lu = 0.42 + i * 0.54;
          const lv = 0.3 + Math.abs(i - 2) * 0.08;
          const t = fr.pt(lu, lv);
          isoEllipse(ctx, t[0], t[1], fz + 0.5, 0.1, null, 'rgba(255,255,255,0.55)', 0.8);
          S.dyn(ctx, (ctx) => {
            if (!(v.active && v.occ[i])) return;
            card(ctx, fr, lu - 0.04, lv + 0.16, fz + 0.8, i % 2 === 0);
            card(ctx, fr, lu + 0.06, lv + 0.18, fz + 1.2, false);
          });
        }
        if (v.active) {
          card(ctx, fr, W / 2 - 0.08, 0.95, fz + 0.8, true);
          card(ctx, fr, W / 2 + 0.08, 0.95, fz + 0.8, false);
        }
        const shoe = fr.rect(W - 0.6, 0.85, W - 0.35, 1.1);
        box(ctx, shoe, fz, 5, '#6b1b1b');
      } else if (variant === 'poker') {
        // 5 skupnih kart na sredini, žetoni pred igralci
        S.dyn(ctx, (ctx) => {
          for (let i = 0; i < 5; i++) {
            const open = v.active && (i < 3 || ((Math.floor(v.t * 0.5) + i) % 3 !== 0));
            if (v.active) card(ctx, fr, W / 2 - 0.62 + i * 0.31, 0.78, fz + 0.8, open);
          }
        });
        for (let i = 0; i < Math.min(W + 1, 5); i++) {
          const lu = 0.4 + i * (W - 0.8) / Math.max(1, Math.min(W + 1, 5) - 1);
          const t = fr.pt(lu, 0.3);
          isoEllipse(ctx, t[0], t[1], fz + 0.5, 0.12, null, 'rgba(255,215,120,0.7)', 0.9);
          S.dyn(ctx, (ctx) => { if (v.active && v.occ[i % v.occ.length]) { card(ctx, fr, lu - 0.05, 0.38, fz + 0.9, false); card(ctx, fr, lu + 0.05, 0.4, fz + 1.2, false); } });
        }
        const pot = fr.pt(W / 2, 0.5);
        chips(ctx, pot[0], pot[1], fz, 6, ['#e74c3c', '#f1c40f', '#2ecc71']);
      } else if (variant === 'wheel') {
        // veliko kolo sreče, ki se vrti, ko je miza aktivna
        const wc = fr.pt(W / 2, (Dd - 0.6) / 2 + 0.05);
        const cols = ['#ffd34d', '#e63946', '#2f8cff', '#06d6a0', '#ff8c1a', '#9b5de5', '#f4f1de', '#ef476f'];
        const spin = v.active ? v.t * 2.4 : 0.4;
        const rT = 0.78;
        S.dyn(ctx, (ctx) => {
        for (let k = 0; k < 24; k++) {
          const a0 = spin + (k / 24) * Math.PI * 2, a1 = spin + ((k + 1) / 24) * Math.PI * 2;
          const q = [P(wc[0], wc[1], fz + 1.4), P(wc[0] + Math.cos(a0) * rT, wc[1] + Math.sin(a0) * rT, fz + 1.4), P(wc[0] + Math.cos((a0 + a1) / 2) * rT, wc[1] + Math.sin((a0 + a1) / 2) * rT, fz + 1.4), P(wc[0] + Math.cos(a1) * rT, wc[1] + Math.sin(a1) * rT, fz + 1.4)];
          poly(ctx, q, cols[k % cols.length], 'rgba(0,0,0,0.25)', 0.4);
        }
        isoEllipse(ctx, wc[0], wc[1], fz + 1.6, rT + 0.04, null, '#ffd34d', 2);
        isoEllipse(ctx, wc[0], wc[1], fz + 1.8, 0.1, '#ffd34d');
        const pt = P(wc[0] + rT, wc[1], fz + 3);
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(pt[0] + 6, pt[1] - 3); ctx.lineTo(pt[0] - 3, pt[1]); ctx.lineTo(pt[0] + 6, pt[1] + 3); ctx.closePath(); ctx.fill();
        });
      } else {
        const zb = [fp(0.4, 0.2), fp(1.4, 0.2), fp(1.4, 0.75), fp(0.4, 0.75)];
        const zp = [fp(1.6, 0.2), fp(2.6, 0.2), fp(2.6, 0.75), fp(1.6, 0.75)];
        poly(ctx, zb, 'rgba(200,40,40,0.55)', '#f5d17a', 0.8);
        poly(ctx, zp, 'rgba(40,90,200,0.55)', '#f5d17a', 0.8);
        const zt = [fp(1.1, 0.85), fp(1.9, 0.85), fp(1.9, 1.05), fp(1.1, 1.05)];
        poly(ctx, zt, 'rgba(20,140,70,0.6)', '#f5d17a', 0.8);
        if (v.active) {
          card(ctx, fr, 0.8, 0.5, fz + 0.8, true);
          card(ctx, fr, 1.0, 0.5, fz + 0.8, false);
          card(ctx, fr, 2.0, 0.5, fz + 0.8, false);
          card(ctx, fr, 2.2, 0.5, fz + 0.8, true);
        }
      }
      // pladenj žetonov pri delivcu
      const tray = fr.pt(W / 2, Dd - 0.78);
      chips(ctx, tray[0] - 0.12, tray[1], fz, 4, ['#e74c3c', '#2ecc71', '#3498db']);
      chips(ctx, tray[0] + 0.12, tray[1], fz, 5, ['#f1c40f', '#111111', '#ecf0f1']);
      for (let i = 0; i < W; i++) {
        S.dyn(ctx, (ctx) => {
          if (!v.occ[i]) return;
          const t = fr.pt(i + 0.5, 0.12);
          chips(ctx, t[0], t[1], fz, 2 + ((it.uid + i) % 4), ['#9b59b6', '#f1c40f', '#e67e22']);
        });
      }
      // lučka nad mizo (stanje delivca je v ključu peke; pri peki gre v zgornjo plast nad karte in kolo)
      const lc = fr.pt(W / 2, (Dd - 0.6) / 2);
      const lp = P(lc[0], lc[1], fz + 1);
      const g = ctx.createRadialGradient(lp[0], lp[1], 2, lp[0], lp[1], 60);
      g.addColorStop(0, v.dealer === 'ok' ? 'rgba(255,230,160,0.22)' : 'rgba(255,80,80,0.12)');
      g.addColorStop(1, 'rgba(255,230,160,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(lp[0], lp[1], 60, 30, 0, 0, Math.PI * 2); ctx.fill();
    }]);
  }
  D.liveRoulette = (ctx, it, def, fr, v, els) => liveTable(ctx, it, def, fr, v, els, 'roulette');
  D.liveBlackjack = (ctx, it, def, fr, v, els) => liveTable(ctx, it, def, fr, v, els, 'blackjack');
  D.liveBaccarat = (ctx, it, def, fr, v, els) => liveTable(ctx, it, def, fr, v, els, 'baccarat');
  D.livePoker = (ctx, it, def, fr, v, els) => liveTable(ctx, it, def, fr, v, els, 'poker');
  D.liveWheel = (ctx, it, def, fr, v, els) => liveTable(ctx, it, def, fr, v, els, 'wheel');

  D.diningTable = (ctx, it, def, fr, v, els) => {
    const r = fr.rect(0.15, 0.18, fr.W - 0.15, fr.D - 0.18);
    els.push([0, () => {
      box(ctx, r, 0, 13, '#5b3b22');
      topQuad(ctx, r, 13.2, -0.04, '#f4efe6', 'rgba(0,0,0,0.15)', 0.6);
      for (let i = 0; i < fr.W; i++) {
        [0.3, fr.D - 0.3].forEach((lv, k) => {
          const t = fr.pt(i + 0.5, lv);
          const seatIdx = k === 0 ? i : fr.W + i;
          isoEllipse(ctx, t[0], t[1], 13.5, 0.11, '#ffffff', 'rgba(0,0,0,0.25)', 0.5);
          S.dyn(ctx, (ctx) => v.occ[seatIdx] && isoEllipse(ctx, t[0], t[1], 14, 0.06, ['#c0392b', '#e67e22', '#27ae60'][(it.uid + i + k) % 3]));
        });
      }
      const c = fr.pt(fr.W / 2, fr.D / 2);
      const p = P(c[0], c[1], 13);
      ctx.fillStyle = '#f5f0e0';
      ctx.fillRect(p[0] - 1, p[1] - 8, 2, 8);
      S.dyn(ctx, (ctx) => {
        const fl = 0.7 + 0.3 * Math.sin(v.t * 9 + it.uid);
        glow(ctx, '#ffb347', 12);
        ctx.fillStyle = 'rgba(255,190,90,' + fl.toFixed(2) + ')';
        ctx.beginPath(); ctx.ellipse(p[0], p[1] - 10, 1.8, 3, 0, 0, Math.PI * 2); ctx.fill();
        noGlow(ctx);
      });
    }]);
  };

  D.bar = (ctx, it, def, fr, v, els) => {
    const shelf = fr.rect(0.08, 0.72, fr.W - 0.08, 0.97);
    const counter = fr.rect(0.04, 0.02, fr.W - 0.04, 0.48);
    const bt = fr.pt(fr.W / 2, 0.6);
    els.push([S.dkr(shelf), () => {
      box(ctx, shelf, 0, 30, '#2a1a10', { mat: 'wood' });
      for (let i = 0; i < 9; i++) {
        const t = fr.pt(0.25 + i * ((fr.W - 0.5) / 8), 0.85);
        const p = P(t[0], t[1], 30);
        ctx.fillStyle = ['#2ecc71', '#e67e22', '#9b59b6', '#f1c40f', '#3498db', '#e74c3c'][i % 6];
        ctx.fillRect(p[0] - 1.5, p[1] - 10, 3, 10);
        ctx.fillRect(p[0] - 0.6, p[1] - 13, 1.2, 3);
      }
    }]);
    els.push([S.dkp(bt[0], bt[1]), () => {
      const p = P(bt[0], bt[1], 0);
      S.person(ctx, p[0], p[1], { style: 'staff', skin: '#c68642', hair: '#111', phase: v.t });
    }]);
    els.push([S.dkr(counter) + 1, () => {
      box(ctx, counter, 0, 22, def.color, { mat: 'wood', top: '#e8e2d6' });
      if (S.rich()) { const cv = vrect(counter); matFace(ctx, (u, v) => Pv(cv.x + u * cv.w, cv.y + cv.h - v * cv.h, 22), 'marble', 0, true); }
      const f = face(counter, fr.dir, 0, 22);
      if (f) {
        glow(ctx, def.accent, 12);
        quadOn(ctx, f, 0.02, 0.72, 0.98, 0.8, def.accent);
        noGlow(ctx);
      }
      for (let i = 0; i < fr.W; i++) {
        S.dyn(ctx, (ctx) => {
          if (!v.occ[i]) return;
          const t = fr.pt(i + 0.5, 0.18);
          const p = P(t[0], t[1], 22);
          ctx.fillStyle = 'rgba(255,255,255,0.75)';
          ctx.beginPath(); ctx.moveTo(p[0] - 3, p[1] - 7); ctx.lineTo(p[0] + 3, p[1] - 7); ctx.lineTo(p[0], p[1] - 3); ctx.fill();
          ctx.fillRect(p[0] - 0.5, p[1] - 3, 1, 3);
        });
      }
    }]);
  };

  D.kitchen = (ctx, it, def, fr, v, els) => {
    const back = fr.rect(0.05, fr.D - 0.6, fr.W - 0.05, fr.D - 0.05);
    const side = fr.rect(0.05, 0.05, 0.55, fr.D - 0.6);
    const cook = fr.pt(1.25, 0.75);
    els.push([S.dkr(back), () => {
      box(ctx, back, 0, 24, '#8e98a3', { top: '#c9d0d6' });
      const s1 = fr.pt(0.6, fr.D - 0.32), s2 = fr.pt(1.4, fr.D - 0.32);
      [s1, s2].forEach((s, i) => {
        isoEllipse(ctx, s[0], s[1], 24.3, 0.16, '#222');
        if (v.ok && v.busy) S.dyn(ctx, (ctx) => {
          const fl = 0.6 + 0.4 * Math.sin(v.t * 17 + i * 2);
          glow(ctx, '#ff8c42', 10);
          isoEllipse(ctx, s[0], s[1], 25, 0.1 * fl + 0.03, 'rgba(255,120,40,0.9)');
          noGlow(ctx);
          for (let k = 0; k < 3; k++) {
            const ph = (v.t * 0.6 + k / 3 + i * 0.17) % 1;
            const p = P(s[0], s[1], 30 + ph * 40);
            ctx.fillStyle = 'rgba(235,240,245,' + (0.35 * (1 - ph)).toFixed(2) + ')';
            ctx.beginPath(); ctx.arc(p[0] + Math.sin(ph * 6 + k) * 4, p[1], 4 + ph * 6, 0, Math.PI * 2); ctx.fill();
          }
        });
      });
    }]);
    els.push([S.dkr(side) + 0.2, () => box(ctx, side, 0, 24, '#8e98a3', { top: '#c9d0d6' })]);
    if (v.ok) {
      els.push([S.dkp(cook[0], cook[1]), () => {
        const p = P(cook[0], cook[1], 0);
        if (v.busy) S.dyn(ctx, (ctx) => S.person(ctx, p[0], p[1], { style: 'cook', skin: '#ffdbac', phase: v.t, walking: true }));
        else S.person(ctx, p[0], p[1], { style: 'cook', skin: '#ffdbac', phase: v.t, walking: false });
      }]);
    }
  };

  D.reception = (ctx, it, def, fr, v, els) => {
    const desk = fr.rect(0.08, 0.05, fr.W - 0.08, 0.5);
    const wall = fr.rect(0.08, 0.86, fr.W - 0.08, 0.98);
    const st = fr.pt(fr.W / 2, 0.68);
    els.push([S.dkr(wall), () => {
      box(ctx, wall, 0, 48, '#3a2a1a');
      const f = face(wall, fr.dir, 0, 48);
      if (f) for (let i = 0; i < 6; i++) quadOn(ctx, f, 0.12 + i * 0.13, 0.55, 0.2 + i * 0.13, 0.7, '#d4af37');
    }]);
    if (v.ok) {
      els.push([S.dkp(st[0], st[1]), () => {
        const p = P(st[0], st[1], 0);
        S.person(ctx, p[0], p[1], { style: 'staff', skin: '#f1c27d', hair: '#6b3e1e', phase: v.t });
      }]);
    }
    els.push([S.dkr(desk) + 1, () => {
      box(ctx, desk, 0, 22, def.color, { top: '#d4af37' });
      const c = fr.pt(fr.W * 0.7, 0.28);
      const p = P(c[0], c[1], 22);
      ctx.fillStyle = '#f5d76e';
      ctx.beginPath(); ctx.arc(p[0], p[1] - 2, 3, Math.PI, 0); ctx.fill();
      const sc = fr.pt(fr.W / 2, 0.5);
      const sp = P(sc[0], sc[1], 70);
      S.billboard(ctx, sp[0], sp[1], 'RECEPCIJA', { size: 9, color: '#f5d17a', bg: 'rgba(20,14,8,0.85)', border: 'rgba(212,175,55,0.6)' });
    }]);
  };

  function roomBase(ctx, it, def, fp, wallColor, trim) {
    box(ctx, { x: fp.x, y: fp.y, w: fp.w, h: 0.08 }, 0, 36, wallColor, { top: trim });
    box(ctx, { x: fp.x, y: fp.y, w: 0.08, h: fp.h }, 0, 36, wallColor, { top: trim });
    topQuad(ctx, inset({ x: fp.x + 0.08, y: fp.y + 0.08, w: fp.w - 0.08, h: fp.h - 0.08 }, 0.04), 0.6, 0, 'rgba(120,90,160,0.25)');
  }

  function drawRoom(ctx, it, def, fr, v, els, suite) {
    const fp = fr.rect(0, 0, fr.W, fr.D);
    els.push([-60, () => roomBase(ctx, it, def, fp, suite ? '#3d2346' : '#2c3557', suite ? '#ffd700' : '#c9a86a')]);
    const bedR = fr.rect(suite ? 1.0 : 0.4, 0.75, fr.W - (suite ? 0.3 : 0.4), fr.D - 0.12);
    els.push([S.dkr(bedR), () => {
      box(ctx, bedR, 0, 9, suite ? '#6a4a1a' : '#5d3f22');
      topQuad(ctx, bedR, 9.2, 0.04, '#f6f4ef');
      const bl = fr.rect(suite ? 1.05 : 0.45, 0.78, fr.W - (suite ? 0.35 : 0.45), fr.D - 0.6);
      topQuad(ctx, bl, 9.6, 0, def.color);
      const pil = fr.rect(suite ? 1.2 : 0.55, fr.D - 0.42, fr.W - (suite ? 0.5 : 0.55), fr.D - 0.2);
      box(ctx, pil, 9, 4, '#ffffff');
      const lc = fr.pt(suite ? 0.75 : 0.22, fr.D - 0.25);
      const lp = P(lc[0], lc[1], 18);
      const lit = !v.sleeping;
      ctx.fillStyle = '#3a2a1a';
      ctx.fillRect(lp[0] - 1, lp[1], 2, 10);
      if (lit) glow(ctx, '#ffd27f', 14);
      ctx.fillStyle = lit ? '#ffe3a3' : '#6b5a3a';
      ctx.beginPath(); ctx.moveTo(lp[0] - 5, lp[1]); ctx.lineTo(lp[0] + 5, lp[1]); ctx.lineTo(lp[0] + 3, lp[1] - 6); ctx.lineTo(lp[0] - 3, lp[1] - 6); ctx.fill();
      noGlow(ctx);
      if (v.sleeping) S.dyn(ctx, (ctx) => {
        const bc = fr.pt(fr.W / 2 + (suite ? 0.35 : 0), fr.D - 0.5);
        const bp = P(bc[0], bc[1], 30 + (v.t * 8) % 14);
        ctx.font = 'bold 11px system-ui, sans-serif';
        ctx.fillStyle = 'rgba(200,220,255,0.9)';
        ctx.textAlign = 'center';
        ctx.fillText('Z z z', bp[0], bp[1]);
      });
    }]);
    if (suite) {
      const jc = fr.pt(0.55, 0.65);
      els.push([S.dkp(jc[0], jc[1]), () => {
        cylinder(ctx, jc[0], jc[1], 0, 8, 0.42, '#d9d2c5', '#efe9dd');
        isoEllipse(ctx, jc[0], jc[1], 8.3, 0.34, '#4fc3f7');
        S.dyn(ctx, (ctx) => {
          for (let k = 0; k < 2; k++) {
            const ph = (v.t * 0.5 + k / 2) % 1;
            isoEllipse(ctx, jc[0], jc[1], 8.5, 0.05 + ph * 0.28, null, 'rgba(255,255,255,' + (0.6 * (1 - ph)).toFixed(2) + ')', 0.8);
          }
        });
      }]);
    }
    const mat = fr.rect(fr.W / 2 - 0.35, 0.02, fr.W / 2 + 0.35, 0.22);
    els.push([-55, () => topQuad(ctx, mat, 0.8, 0, def.accent)]);
  }
  D.room = (ctx, it, def, fr, v, els) => drawRoom(ctx, it, def, fr, v, els, false);
  D.suite = (ctx, it, def, fr, v, els) => drawRoom(ctx, it, def, fr, v, els, true);

  D.plant = (ctx, it, def, fr, v, els) => {
    els.push([0, () => {
      const r = fr.rect(0.3, 0.3, 0.7, 0.7);
      box(ctx, r, 0, 11, '#b5652d');
      const c = fr.pt(0.5, 0.5);
      const base = P(c[0], c[1], 11);
      const topP = P(c[0], c[1], 48);
      S.dyn(ctx, (ctx) => {
      const sway = Math.sin(v.t * 1.3 + it.uid) * 2;
      ctx.strokeStyle = '#7a5230';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(base[0], base[1]); ctx.quadraticCurveTo(base[0] + 3, (base[1] + topP[1]) / 2, topP[0] + sway, topP[1]); ctx.stroke();
      ctx.strokeStyle = def.color;
      ctx.lineWidth = 3.4;
      ctx.lineCap = 'round';
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + sway * 0.05;
        const ex = topP[0] + sway + Math.cos(a) * 17;
        const ey = topP[1] + Math.sin(a) * 7 + 7;
        ctx.beginPath();
        ctx.moveTo(topP[0] + sway, topP[1]);
        ctx.quadraticCurveTo(topP[0] + sway + Math.cos(a) * 9, topP[1] - 6, ex, ey);
        ctx.stroke();
      }
      ctx.lineCap = 'butt';
      });
    }]);
  };

  D.fountain = (ctx, it, def, fr, v, els) => {
    els.push([0, () => {
      const c = fr.pt(fr.W / 2, fr.D / 2);
      cylinder(ctx, c[0], c[1], 0, 11, 0.9, '#bfc6cc', '#e3e7ea');
      isoEllipse(ctx, c[0], c[1], 11.3, 0.78, '#3fa9d6');
      S.dyn(ctx, (ctx) => {
      for (let k = 0; k < 3; k++) {
        const ph = (v.t * 0.4 + k / 3) % 1;
        isoEllipse(ctx, c[0], c[1], 11.5, 0.2 + ph * 0.55, null, 'rgba(255,255,255,' + (0.5 * (1 - ph)).toFixed(2) + ')', 0.8);
      }
      cylinder(ctx, c[0], c[1], 11, 34, 0.12, '#cfd6db', '#e3e7ea');
      cylinder(ctx, c[0], c[1], 32, 36, 0.36, '#cfd6db', '#5bc0eb');
      const top = P(c[0], c[1], 38);
      ctx.fillStyle = 'rgba(200,240,255,0.85)';
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        const ph = (v.t * 0.9 + i * 0.07) % 1;
        const dx = Math.cos(a) * ph * 34;
        const dy = Math.sin(a) * ph * 17 - (Math.sin(ph * Math.PI) * 16 - ph * 20);
        ctx.beginPath(); ctx.arc(top[0] + dx, top[1] + dy, 1.4, 0, Math.PI * 2); ctx.fill();
      }
      });
    }]);
  };

  D.statue = (ctx, it, def, fr, v, els) => {
    els.push([0, () => {
      const r = fr.rect(0.2, 0.2, 0.8, 0.8);
      box(ctx, r, 0, 18, '#d8d2c4', { top: '#efe9dd' });
      const c = fr.pt(0.5, 0.5);
      const p = P(c[0], c[1], 18);
      const g = ctx.createLinearGradient(p[0] - 8, p[1] - 40, p[0] + 8, p[1]);
      const sc = def.statueCols || ['#fff3b0', '#d4af37', '#8a6d1f'];
      g.addColorStop(0, sc[0]);
      g.addColorStop(0.5, sc[1]);
      g.addColorStop(1, sc[2]);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(p[0], p[1] - 14, 6, 14, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(p[0], p[1] - 32, 5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = sc[1];
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(p[0] + 4, p[1] - 22); ctx.lineTo(p[0] + 11, p[1] - 38); ctx.stroke();
      S.dyn(ctx, (ctx) => {
        const sp = 0.5 + 0.5 * Math.sin(v.t * 3 + it.uid);
        ctx.fillStyle = 'rgba(255,255,220,' + sp.toFixed(2) + ')';
        ctx.beginPath(); ctx.arc(p[0] + 12, p[1] - 40, 2.2, 0, Math.PI * 2); ctx.fill();
      });
    }]);
  };

  /* ---------- storitve ---------- */

  D.bistro = (ctx, it, def, fr, v, els) => {
    const counter = fr.rect(0.04, 0.02, fr.W - 0.04, 0.5);
    const back = fr.rect(0.1, 0.72, fr.W - 0.1, 0.97);
    const cook = fr.pt(fr.W / 2, 0.62);
    els.push([S.dkr(back), () => {
      box(ctx, back, 0, 26, '#3a2414', { top: '#c9d0d6' });
      const f = face(back, fr.dir, 0, 26);
      if (f) quadOn(ctx, f, 0.1, 0.55, 0.9, 0.85, '#1b1b1b');
      const m = fr.pt(fr.W * 0.75, 0.85);
      const pm = P(m[0], m[1], 26);
      ctx.fillStyle = '#5a3a1a';
      ctx.fillRect(pm[0] - 6, pm[1] - 10, 12, 10);
      ctx.fillStyle = '#c0392b';
      ctx.fillRect(pm[0] - 4, pm[1] - 8, 3, 3);
      S.dyn(ctx, (ctx) => {
        for (let k = 0; k < 3; k++) {
          const ph = (v.t * 0.5 + k / 3) % 1;
          ctx.fillStyle = 'rgba(240,240,240,' + (0.3 * (1 - ph)).toFixed(2) + ')';
          ctx.beginPath(); ctx.arc(pm[0] + Math.sin(ph * 5) * 3, pm[1] - 14 - ph * 26, 3 + ph * 4, 0, Math.PI * 2); ctx.fill();
        }
      });
    }]);
    els.push([S.dkp(cook[0], cook[1]), () => {
      const p = P(cook[0], cook[1], 0);
      S.person(ctx, p[0], p[1], { style: 'cook', skin: '#f1c27d', phase: v.t });
    }]);
    els.push([S.dkr(counter) + 1, () => {
      box(ctx, counter, 0, 20, def.color, { top: '#efe6d6' });
      const f = face(counter, fr.dir, 0, 20);
      if (f) {
        glow(ctx, def.accent, 10);
        quadOn(ctx, f, 0.02, 0.78, 0.98, 0.86, def.accent);
        noGlow(ctx);
      }
      for (let i = 0; i < fr.W; i++) {
        const t = fr.pt(i + 0.5, 0.2);
        isoEllipse(ctx, t[0], t[1], 20.4, 0.12, '#fff', 'rgba(0,0,0,0.2)', 0.5);
        S.dyn(ctx, (ctx) => v.occ[i] && isoEllipse(ctx, t[0], t[1], 20.8, 0.07, ['#e67e22', '#27ae60', '#c0392b'][(it.uid + i) % 3]));
      }
      const sc = fr.pt(fr.W / 2, 0.5);
      const sp = P(sc[0], sc[1], 58);
      S.billboard(ctx, sp[0], sp[1], 'BISTRO', { size: 9, color: '#ffcf7a', bg: 'rgba(30,18,8,0.88)', border: 'rgba(255,179,71,0.6)' });
    }]);
  };

  D.loungeSofa = (ctx, it, def, fr, v, els) => {
    const rug = fr.rect(0.05, 0.05, fr.W - 0.05, fr.D - 0.05);
    els.push([-60, () => topQuad(ctx, rug, 0.6, 0, 'rgba(195,155,211,0.22)', 'rgba(195,155,211,0.5)', 0.8)]);
    const backSofa = fr.rect(0.1, fr.D - 0.55, fr.W - 0.1, fr.D - 0.1);
    const sideSofa = fr.rect(0.1, 0.25, 0.5, fr.D - 0.55);
    const table = fr.rect(0.85, 0.55, fr.W - 0.4, 1.1);
    els.push([S.dkr(backSofa), () => {
      box(ctx, backSofa, 0, 9, def.color);
      const br = fr.rect(0.1, fr.D - 0.25, fr.W - 0.1, fr.D - 0.1);
      box(ctx, br, 9, 9, shade(def.color, 0.1));
    }]);
    els.push([S.dkr(sideSofa) + 0.1, () => {
      box(ctx, sideSofa, 0, 9, def.color);
      const br = fr.rect(0.1, 0.25, 0.25, fr.D - 0.55);
      box(ctx, br, 9, 9, shade(def.color, 0.1));
    }]);
    els.push([S.dkr(table) + 0.3, () => {
      box(ctx, table, 0, 6, '#2b1d14', { top: '#d4af37' });
      const c = fr.pt(1.15, 0.82);
      const p = P(c[0], c[1], 6);
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.fillRect(p[0] - 1, p[1] - 6, 2, 6);
      const lp = fr.pt(fr.W - 0.25, fr.D - 0.25);
      const l = P(lp[0], lp[1], 0);
      ctx.fillStyle = '#3a2a1a';
      ctx.fillRect(l[0] - 1, l[1] - 34, 2, 34);
      glow(ctx, '#ffd27f', 14);
      ctx.fillStyle = '#ffe3a3';
      ctx.beginPath(); ctx.moveTo(l[0] - 6, l[1] - 32); ctx.lineTo(l[0] + 6, l[1] - 32); ctx.lineTo(l[0] + 4, l[1] - 40); ctx.lineTo(l[0] - 4, l[1] - 40); ctx.fill();
      noGlow(ctx);
    }]);
  };

  D.toilet = (ctx, it, def, fr, v, els) => {
    const all = fr.rect(0, 0, fr.W, fr.D);
    els.push([-60, () => {
      topQuad(ctx, all, 0.5, 0.03, '#cfd8dc', 'rgba(0,0,0,0.15)', 0.6);
      box(ctx, { x: all.x, y: all.y, w: all.w, h: 0.08 }, 0, 40, '#e8eef1', { top: '#90a4ae' });
      box(ctx, { x: all.x, y: all.y, w: 0.08, h: all.h }, 0, 40, '#e8eef1', { top: '#90a4ae' });
    }]);
    for (let i = 0; i < 2; i++) {
      const cab = fr.rect(i * (fr.W / 2) + 0.08, fr.D - 0.9, (i + 1) * (fr.W / 2) - 0.08, fr.D - 0.1);
      els.push([S.dkr(cab), () => {
        box(ctx, cab, 0, 34, '#90a4ae', { top: '#b0bec5' });
        const f = face(cab, fr.dir, 0, 34);
        if (f) S.dyn(ctx, (ctx) => {
          quadOn(ctx, f, 0.25, 0.05, 0.75, 0.85, v.occ[i] ? '#c0392b' : '#78909c');
          quadOn(ctx, f, 0.62, 0.42, 0.68, 0.5, '#eceff1');
        });
      }]);
    }
    els.push([99, () => {
      const c = fr.pt(fr.W / 2, fr.D / 2);
      const p = P(c[0], c[1], 54);
      S.billboard(ctx, p[0], p[1], '🚻 WC', { size: 9, bg: 'rgba(10,30,45,0.9)', color: '#bfe9ff', border: 'rgba(79,195,247,0.6)' });
    }]);
  };

  D.atm = (ctx, it, def, fr, v, els) => {
    els.push([0, () => {
      const r = fr.rect(0.15, 0.25, 0.85, 0.85);
      box(ctx, r, 0, 40, def.color, { top: '#2b4a75' });
      const f = face(r, fr.dir, 0, 40);
      if (f) {
        S.dyn(ctx, (ctx) => {
          glow(ctx, def.accent, 10);
          quadOn(ctx, f, 0.15, 0.55, 0.85, 0.85, v.occ[0] ? '#2ecc71' : '#1e8449');
          noGlow(ctx);
        });
        quadOn(ctx, f, 0.2, 0.3, 0.8, 0.45, '#0b1626');
        quadOn(ctx, f, 0.3, 0.18, 0.7, 0.22, '#111');
      }
      const c = fr.pt(0.5, 0.55);
      const p = P(c[0], c[1], 52);
      S.billboard(ctx, p[0], p[1], 'ATM', { size: 9, bg: '#0b2545', color: '#7dffb0', border: 'rgba(46,204,113,0.7)' });
    }]);
  };

  D.cashier = (ctx, it, def, fr, v, els) => {
    const desk = fr.rect(0.06, 0.05, fr.W - 0.06, 0.55);
    const glass = fr.rect(0.06, 0.5, fr.W - 0.06, 0.56);
    const st = fr.pt(fr.W / 2, 0.78);
    if (v.ok) {
      els.push([S.dkp(st[0], st[1]), () => {
        const p = P(st[0], st[1], 0);
        S.person(ctx, p[0], p[1], { style: 'staff', skin: '#e0ac69', hair: '#2b1d14', phase: v.t });
      }]);
    }
    els.push([S.dkr(desk) + 1, () => {
      box(ctx, desk, 0, 24, def.color, { top: '#d4af37' });
      box(ctx, glass, 24, 28, 'rgba(180,220,255,0.18)', { top: 'rgba(180,220,255,0.25)', left: 'rgba(180,220,255,0.14)', right: 'rgba(180,220,255,0.1)', edge: 'rgba(212,175,55,0.7)' });
      const c = fr.pt(fr.W * 0.3, 0.3);
      chips(ctx, c[0], c[1], 24, 5, ['#f1c40f', '#e74c3c', '#2ecc71']);
      const sc = fr.pt(fr.W / 2, 0.5);
      const sp = P(sc[0], sc[1], 70);
      S.billboard(ctx, sp[0], sp[1], 'BLAGAJNA · CASHIER', { size: 9, color: '#f5d17a', bg: 'rgba(20,14,8,0.9)', border: 'rgba(212,175,55,0.7)' });
    }]);
  };

  /* ---------- wellness ---------- */

  D.pool = (ctx, it, def, fr, v, els) => {
    const all = fr.rect(0, 0, fr.W, fr.D);
    els.push([-60, () => {
      // rob bazena (kamen) in voda, rahlo pod nivojem tal
      topQuad(ctx, all, 0.5, 0, '#e8e2d6', 'rgba(0,0,0,0.2)', 0.8);
      const wtr = inset(all, 0.07);
      const pts = [P(wtr.x, wtr.y, -2), P(wtr.x + wtr.w, wtr.y, -2), P(wtr.x + wtr.w, wtr.y + wtr.h, -2), P(wtr.x, wtr.y + wtr.h, -2)];
      const g = ctx.createLinearGradient(pts[0][0], pts[0][1], pts[2][0], pts[2][1]);
      g.addColorStop(0, '#1b7fbd');
      g.addColorStop(1, '#5fd1f5');
      poly(ctx, pts, g, '#b9e8ff', 1);
      // valovanje
      S.dyn(ctx, (ctx) => {
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 1;
      for (let k = 0; k < 7; k++) {
        const u = ((k / 7 + v.t * 0.05) % 1);
        const a = P(wtr.x + u * wtr.w, wtr.y + 0.1 * wtr.h, -2), b = P(wtr.x + u * wtr.w + 0.3, wtr.y + 0.9 * wtr.h, -2);
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo((a[0] + b[0]) / 2 + Math.sin(v.t + k) * 6, (a[1] + b[1]) / 2, b[0], b[1]); ctx.stroke();
      }
      // podvodne luči
      for (let k = 0; k < 3; k++) {
        const c = fr.pt(0.6 + k * (fr.W - 1.2) / 2, 0.25);
        const p = P(c[0], c[1], -2);
        const gr = ctx.createRadialGradient(p[0], p[1], 0, p[0], p[1], 22);
        gr.addColorStop(0, 'rgba(200,250,255,0.45)');
        gr.addColorStop(1, 'rgba(200,250,255,0)');
        ctx.fillStyle = gr;
        ctx.beginPath(); ctx.ellipse(p[0], p[1], 22, 11, 0, 0, Math.PI * 2); ctx.fill();
      }
      // lestev
      const l = fr.pt(fr.W - 0.35, 0.12);
      const lp = P(l[0], l[1], 0);
      ctx.strokeStyle = '#d9dde2';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(lp[0] - 3, lp[1]); ctx.lineTo(lp[0] - 3, lp[1] - 12); ctx.quadraticCurveTo(lp[0], lp[1] - 16, lp[0] + 3, lp[1] - 12); ctx.lineTo(lp[0] + 3, lp[1]); ctx.stroke();
      });
    }]);
  };

  D.sunbed = (ctx, it, def, fr, v, els) => {
    els.push([0, () => {
      const r = fr.rect(0.2, 0.08, 0.8, fr.D - 0.1);
      box(ctx, r, 0, 6, '#d9d2c5', { top: def.color });
      const head = fr.rect(0.2, fr.D - 0.6, 0.8, fr.D - 0.1);
      box(ctx, head, 6, 6, '#d9d2c5', { top: def.accent });
      const um = fr.pt(0.95, fr.D - 0.2);
      const p = P(um[0], um[1], 0);
      ctx.strokeStyle = '#6b4a2b';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(p[0], p[1] - 44); ctx.stroke();
      ctx.fillStyle = def.accent;
      ctx.beginPath(); ctx.ellipse(p[0], p[1] - 44, 20, 7, 0, Math.PI, 0); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath(); ctx.ellipse(p[0], p[1] - 44, 20, 3, 0, 0, Math.PI); ctx.fill();
    }]);
  };

  D.spa = (ctx, it, def, fr, v, els) => {
    const back = fr.rect(0.05, 0.6, fr.W - 0.05, fr.D - 0.05);
    els.push([S.dkr(back), () => {
      box(ctx, back, 0, 38, '#8b6b4a', { top: '#a68a64' });
      const f = face(back, fr.dir, 0, 38);
      if (f) {
        for (let k = 0; k < 6; k++) quadOn(ctx, f, 0.05 + k * 0.155, 0.08, 0.17 + k * 0.155, 0.92, k % 2 ? '#7a5c3e' : '#94724f');
        glow(ctx, '#ffcf8a', 12);
        quadOn(ctx, f, 0.42, 0.55, 0.58, 0.75, 'rgba(255,210,140,0.9)');
        noGlow(ctx);
      }
      S.dyn(ctx, (ctx) => {
      for (let k = 0; k < 3; k++) {
        const ph = (v.t * 0.35 + k / 3) % 1;
        const c = fr.pt(fr.W * 0.75, 0.8);
        const p = P(c[0], c[1], 40 + ph * 30);
        ctx.fillStyle = 'rgba(255,255,255,' + (0.25 * (1 - ph)).toFixed(2) + ')';
        ctx.beginPath(); ctx.arc(p[0], p[1], 5 + ph * 8, 0, Math.PI * 2); ctx.fill();
      }
      });
    }]);
    for (let i = 0; i < fr.W; i++) {
      const bed = fr.rect(i + 0.15, 0.08, i + 0.85, 0.5);
      els.push([S.dkr(bed) + 0.5, () => {
        box(ctx, bed, 0, 10, '#5d4a37', { top: '#f3efe6' });
        const tw = fr.rect(i + 0.2, 0.36, i + 0.8, 0.48);
        box(ctx, tw, 10, 2, def.accent);
      }]);
    }
    els.push([99, () => {
      const c = fr.pt(fr.W / 2, fr.D / 2);
      const p = P(c[0], c[1], 62);
      S.billboard(ctx, p[0], p[1], 'SPA · WELLNESS', { size: 9, bg: 'rgba(30,40,30,0.9)', color: '#e9d8a6', border: 'rgba(233,216,166,0.6)' });
    }]);
  };

  /**
   * Nariše napravo. v = pogled { t, active, occ[], dealer, ok, busy, last, pool, sleeping, anim }.
   */
  /* ---------- v5.2: način risanja za peko ----------
   * all     = vse (kot prej)
   * static  = samo nepremični deli (ohišja, mize, okrasje) — to se speče v sliko
   * dynamic = samo deli, označeni s S.dyn (zasloni, lučke, utripi, sedeči gostje …)
   * V načinu dynamic slog dobi prazen kontekst (GHOST), zato se nariše le to, kar je v S.dyn. */
  S.drawMode = 'all';
  S._real = null;
  const NOOP = function () {};
  const GRAD = { addColorStop: NOOP };
  const GHOST = {};
  ['beginPath', 'closePath', 'moveTo', 'lineTo', 'arc', 'arcTo', 'ellipse', 'rect', 'roundRect', 'quadraticCurveTo', 'bezierCurveTo',
    'fill', 'stroke', 'clip', 'fillRect', 'strokeRect', 'clearRect', 'fillText', 'strokeText', 'drawImage', 'putImageData',
    'save', 'restore', 'translate', 'scale', 'rotate', 'transform', 'setTransform', 'resetTransform', 'setLineDash'].forEach((k) => { GHOST[k] = NOOP; });
  GHOST.createLinearGradient = GHOST.createRadialGradient = GHOST.createConicGradient = GHOST.createPattern = () => GRAD;
  GHOST.measureText = () => ({ width: 0 });
  GHOST.getLineDash = () => [];
  GHOST.getTransform = () => new DOMMatrix();
  S.GHOST = GHOST;
  /** Dinamičen del naprave: v static se izpusti, v dynamic se nariše na pravi kontekst. */
  S._seg = 0;
  S._dynDepth = 0;
  S.dyn = function (ctx, fn) {
    const m = S.drawMode;
    // meja plasti peke: vsak klic na najvišji ravni začne novo statično plast (S._seg)
    if (m === 'static') { S._seg++; if (S._onSeg) S._onSeg(); return; }
    S._dynDepth++;
    try { fn(ctx === GHOST ? S._real : ctx); } finally { S._dynDepth--; }
    if (m === 'dynamic' && S._dynDepth === 0) { S._seg++; if (S._onSeg) S._onSeg(); }
  };

  /** Nariše napravo; s peko (bake.js) se nepremični del kopira iz pečene slike. */
  S.drawItem = function (ctx, it, v) {
    if (S.bakeDraw && !v.icon && S.drawMode === 'all' && S.bakeDraw(ctx, it, v)) return;
    drawItemRaw(ctx, it, v);
  };
  /** Risanje brez peke (v trenutnem načinu S.drawMode). */
  function drawItemRaw(ctx0, it, v) {
    const dynMode = S.drawMode === 'dynamic';
    if (dynMode) S._real = ctx0;
    const ctx = dynMode ? GHOST : ctx0;
    const def = CFG.ITEMS[it.type];
    const s = Grid.size(def, it.rot);
    const fr = Grid.frame({ x: it.x, y: it.y, w: s[0], h: s[1] }, Grid.dir(it.rot));
    const els = [];
    const fn = D[def.style];
    if (!fn) return;
    S._seg = 0; // v5.2: števec plasti peke (glej S.dyn)
    fn(ctx, it, def, fr, v, els);
    if (!v.icon && def.style !== 'pool' && def.style !== 'loungeSofa' && def.style !== 'toilet' && def.group !== 'hotel') {
      // mehka senca (zamaknjena stran od svetlobe; v5.3: plasti z mehkim robom, smer vezana na zaslon)
      const vr = vrect({ x: it.x, y: it.y, w: s[0], h: s[1] });
      if (S.rich()) {
        for (let k = 0; k < 4; k++) {
          const gr = -0.05 + k * 0.07, o = 0.1 + k * 0.03;
          const x0 = vr.x + o - gr, y0 = vr.y + o - gr, x1 = vr.x + vr.w + o + gr, y1 = vr.y + vr.h + o + gr;
          poly(ctx, [Pv(x0, y0, 0), Pv(x1, y0, 0), Pv(x1, y1, 0), Pv(x0, y1, 0)], 'rgba(0,0,0,' + [0.13, 0.08, 0.05, 0.03][k] + ')', null);
        }
      } else {
        poly(ctx, [Pv(vr.x + 0.12, vr.y + 0.12, 0), Pv(vr.x + vr.w + 0.12, vr.y + 0.12, 0), Pv(vr.x + vr.w + 0.12, vr.y + vr.h + 0.12, 0), Pv(vr.x + 0.12, vr.y + vr.h + 0.12, 0)], 'rgba(0,0,0,0.22)', null);
      }
    }
    const lvl = it.level || 1;
    if (lvl >= 2) { if (S.upUnder) S.upUnder(ctx, it, def, v, lvl); else upgradeAura(ctx, it, def, s, v, lvl); }
    els.sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < els.length; i++) els[i][1]();
    if (lvl >= 2 && !v.icon && S.upOver) S.upOver(ctx, it, def, v, lvl);
    // značke ★★/★★★ in bleski nad napravami odstranjeni (v4.7) — stopnjo pokaže inšpektor
  }
  S.drawItemRaw = drawItemRaw;

  /** Sij na tleh pod nadgrajeno napravo. */
  function upgradeAura(ctx, it, def, sz, v, lvl) {
    const r = { x: it.x - 0.08, y: it.y - 0.08, w: sz[0] + 0.16, h: sz[1] + 0.16 };
    const pulse = 0.5 + 0.5 * Math.sin(v.t * 2.2);
    const col = lvl >= 3 ? 'rgba(160,215,255,' : 'rgba(255,200,80,';
    poly(ctx, [P(r.x, r.y, 0.4), P(r.x + r.w, r.y, 0.4), P(r.x + r.w, r.y + r.h, 0.4), P(r.x, r.y + r.h, 0.4)],
      col + (0.08 + 0.08 * pulse).toFixed(3) + ')', col + (0.45 + 0.35 * pulse).toFixed(2) + ')', lvl >= 3 ? 2 : 1.4);
  }

  const BADGE_Z = { slotSmall: 64, slotTall: 84, slotCurved: 96, slotBank: 112, etgPod: 60, etgDice: 56, etgRoulette: 56, liveRoulette: 62, liveBlackjack: 62, liveBaccarat: 62 };

  /** Zvezdice nad napravo in iskrice pri st. 3. */
  function upgradeBadge(ctx, it, def, sz, v, lvl) {
    const c = [it.x + sz[0] / 2, it.y + sz[1] / 2];
    const z = def.badgeZ || BADGE_Z[def.style] || 60;
    const p = P(c[0], c[1], z);
    S.billboard(ctx, p[0], p[1], lvl >= 3 ? '★★★' : '★★', {
      size: 9, bg: lvl >= 3 ? 'rgba(20,30,50,0.9)' : 'rgba(40,28,6,0.88)', color: lvl >= 3 ? '#cfeaff' : '#ffd86b',
      border: lvl >= 3 ? 'rgba(170,220,255,0.8)' : 'rgba(255,210,100,0.7)', radius: 7, pad: 8,
    });
    if (lvl >= 3) {
      for (let k = 0; k < 4; k++) {
        const ph = (v.t * 0.6 + k / 4) % 1;
        const q = P(c[0] + Math.sin(k * 2.1) * sz[0] * 0.45, c[1] + Math.cos(k * 1.7) * sz[1] * 0.45, 10 + ph * (z - 10));
        ctx.fillStyle = 'rgba(235,248,255,' + (0.9 * (1 - ph)).toFixed(2) + ')';
        const rr = 1.8 * (1 - ph) + 0.6;
        ctx.beginPath();
        ctx.moveTo(q[0], q[1] - rr * 2); ctx.lineTo(q[0] + rr * 0.6, q[1]); ctx.lineTo(q[0], q[1] + rr * 2); ctx.lineTo(q[0] - rr * 0.6, q[1]); ctx.closePath();
        ctx.fill();
      }
    }
  }

  /* izvoz za HD modul (hd.js) */
  S.D = D;
  S.glow = glow;
  S.noGlow = noGlow;
  S.wheel = wheel;
  S.chips = chips;
  S.die = die;
  S.terminal = terminal;
  S.cabinet = cabinet;
  S.SYMBOLS = SYMBOLS;
  S.BADGE_Z = BADGE_Z;
  S.OPP = OPP;

  CT.Sprites = S;
})(window.CT);

