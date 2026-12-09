/* =========================================================================
 * CASINO TYCOON v4.6 — grafične nadgradnje za VSE postavljene produkte.
 * Mirna različica: nič ne utripa, nič se ne premika (v4.3 je bilo preveč luči).
 *  Stopnja 2 »Zlato«: zlat podstavek, rdeča preproga z zlato obrobo in vzorcem,
 *    dve medeninasti svetilki, viseča medeninasta luč.
 *  Stopnja 3 »Diamant«: temna steklena ploščad s srebrnim robom, kromiran
 *    podstavek, dva kristalna stebra in kristalni lestenec.
 * Tla se rišejo v posebnem prehodu pred vsemi entitetami (ne prekrijejo gostov).
 * ========================================================================= */
(function (CT) {
  'use strict';
  const CFG = CT.CFG;
  const S = CT.Sprites;
  const Grid = CT.Grid;
  const P = S.P, poly = S.poly, box = S.box;
  const TAU = Math.PI * 2;

  /** Pravokotnik naprave + sedežev (preproga sega pod stole). */
  function area(it, def) {
    const fp = Grid.fp(it);
    let x0 = fp.x, y0 = fp.y, x1 = fp.x + fp.w, y1 = fp.y + fp.h;
    const seats = def.seats ? Grid.seats(it) : [];
    for (const st of seats) {
      x0 = Math.min(x0, st.x); y0 = Math.min(y0, st.y);
      x1 = Math.max(x1, st.x + 1); y1 = Math.max(y1, st.y + 1);
    }
    return { fp, x0, y0, x1, y1 };
  }
  const heightOf = (def) => def.badgeZ || S.BADGE_Z[def.style] || 60;
  const quad = (x0, y0, x1, y1, z) => [P(x0, y0, z), P(x1, y0, z), P(x1, y1, z), P(x0, y1, z)];
  function sideCorners(x0, y0, x1, y1) {
    const cs = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map((c) => ({ c, p: P(c[0], c[1], 0) }));
    cs.sort((a, b) => a.p[0] - b.p[0]);
    return [cs[0].c, cs[3].c];
  }
  const inset = (c, x0, y0, x1, y1, d) => [c[0] + (c[0] <= x0 ? d : -d), c[1] + (c[1] <= y0 ? d : -d)];
  const lowDetail = () => S.upBusy || (CT.Render && CT.Render.cam && CT.Render.cam.zoom < 0.62);
  S.lowDetail = lowDetail;

  /* ------------------------- 1) tla ------------------------- */

  function plinth(ctx, fp, z0, lvl) {
    const e = 0.06;
    const r = { x: fp.x - e, y: fp.y - e, w: fp.w + 2 * e, h: fp.h + 2 * e };
    if (lvl === 2) {
      box(ctx, r, z0, 5, '#a8781f', { top: '#e9c766', mat: 'gold' });
      poly(ctx, quad(r.x, r.y, r.x + r.w, r.y + r.h, z0 + 5), null, '#fff0b8', 1);
      return;
    }
    // v5.3.1: kromiran podstavek (prej skoraj bel vrh, ki je v polnem Vegasu deloval ploskovito)
    box(ctx, r, z0, 6, '#6f7f96', { top: '#a9b8cc', mat: 'chrome' });
    poly(ctx, quad(r.x, r.y, r.x + r.w, r.y + r.h, z0 + 6), null, 'rgba(235,245,255,0.9)', 1);
  }
  function poolRim(ctx, it, lvl) {
    const fp = Grid.fp(it);
    const q = quad(fp.x + 0.05, fp.y + 0.05, fp.x + fp.w - 0.05, fp.y + fp.h - 0.05, 1.5);
    poly(ctx, q, null, lvl >= 3 ? '#cfe3f5' : '#e2b24a', 3);
    poly(ctx, q, null, '#ffffff', 1);
  }

  function upFloorRaw(ctx, it) {
    const lvl = it.level || 1;
    if (lvl < 2) return;
    const def = CFG.ITEMS[it.type];
    if (def.style === 'pool') return;
    const a = area(it, def);
    const m = 0.12;
    const x0 = a.x0 - m, y0 = a.y0 - m, x1 = a.x1 + m, y1 = a.y1 + m;
    if (lvl === 2) {
      poly(ctx, quad(x0, y0, x1, y1, 0.5), '#5a0f1f', null);
      poly(ctx, quad(x0 + 0.08, y0 + 0.08, x1 - 0.08, y1 - 0.08, 0.6), '#7a1428', '#e2b24a', 1.6);
      poly(ctx, quad(x0 + 0.17, y0 + 0.17, x1 - 0.17, y1 - 0.17, 0.6), null, 'rgba(255,214,120,0.55)', 1);
      if (!lowDetail()) {
        ctx.fillStyle = 'rgba(255,214,120,0.28)';
        for (let yy = Math.ceil(y0 + 0.3); yy < y1 - 0.2; yy++) {
          for (let xx = Math.ceil(x0 + 0.3); xx < x1 - 0.2; xx++) {
            const c = P(xx, yy, 0.7);
            ctx.beginPath(); ctx.moveTo(c[0], c[1] - 4); ctx.lineTo(c[0] + 8, c[1]); ctx.lineTo(c[0], c[1] + 4); ctx.lineTo(c[0] - 8, c[1]); ctx.closePath(); ctx.fill();
          }
        }
      }
      plinth(ctx, a.fp, 0.6, lvl);
      return;
    }
    // stopnja 3: temna steklena ploščad s srebrnim robom (mirno, brez LED)
    box(ctx, { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, 0, 3, '#0d1220', { top: '#141c30' });
    poly(ctx, quad(x0, y0, x1, y1, 3), 'rgba(150,190,230,0.08)', '#c9d8ea', 1.4);
    if (S.rich()) {
      // v5.3.1: steklo — globinski gradient, odsev neba in diagonalni bleski
      const g0 = P(x0, y0, 3), g1 = P(x1, y1, 3);
      const g = ctx.createLinearGradient(g0[0], g0[1], g1[0], g1[1]);
      g.addColorStop(0, 'rgba(120,160,220,0.22)'); g.addColorStop(0.5, 'rgba(40,60,110,0.05)'); g.addColorStop(1, 'rgba(160,200,255,0.16)');
      poly(ctx, quad(x0, y0, x1, y1, 3.05), g, null);
      S.matFace(ctx, (u, v) => P(x0 + u * (x1 - x0), y1 - v * (y1 - y0), 3.1), 'glass', 0, true);
    }
    poly(ctx, quad(x0 + 0.14, y0 + 0.14, x1 - 0.14, y1 - 0.14, 3.1), null, 'rgba(201,216,234,0.35)', 1);
    plinth(ctx, a.fp, 3, lvl);
  }

  /** v5.3.1: ploščad se speče enkrat na videz (vrsta × stopnja × smer × obrat) in se le kopira. */
  S.upFloor = function (ctx, it) {
    const lvl = it.level || 1;
    if (lvl < 2) return;
    const B = S.Bake;
    if (B && B.ext) {
      const def = CFG.ITEMS[it.type];
      if (def.style === 'pool') return;
      const fake = { uid: 0, type: it.type, x: 0, y: 0, rot: it.rot, level: lvl, floor: 0 };
      const a = area(fake, def);
      const pts = [P(a.x0 - 0.3, a.y0 - 0.3, 0), P(a.x1 + 0.3, a.y0 - 0.3, 0), P(a.x1 + 0.3, a.y1 + 0.3, 0), P(a.x0 - 0.3, a.y1 + 0.3, 0)];
      const bb = [Math.min(...pts.map((p) => p[0])) - 4, Math.min(...pts.map((p) => p[1])) - 16, Math.max(...pts.map((p) => p[0])) + 4, Math.max(...pts.map((p) => p[1])) + 4];
      const A0 = P(it.x, it.y, 0), O = P(0, 0, 0);
      const key = 'u|' + it.type + '|' + lvl + '|' + S.rot + '|' + it.rot + '|' + (lowDetail() ? 1 : 0) + '|' + ((CT.Render && CT.Render.quality) || '');
      if (B.ext(ctx, key, bb, A0[0] - O[0], A0[1] - O[1], (c) => upFloorRaw(c, fake))) return;
    }
    upFloorRaw(ctx, it);
  };

  /* ------------------------- 2) za napravo: svetilke / stebri ------------------------- */

  function lamp(ctx, c) {
    const a = P(c[0], c[1], 0), b = P(c[0], c[1], 36);
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(a[0], a[1], 5, 2.5, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#b8892c'; ctx.beginPath(); ctx.ellipse(a[0], a[1] - 1, 4, 2, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#e2b24a'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(a[0], a[1] - 1); ctx.lineTo(b[0], b[1]); ctx.stroke();
    ctx.fillStyle = '#f6e3b0'; ctx.beginPath(); ctx.arc(b[0], b[1] - 4, 4, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#c99a3a'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(b[0], b[1] - 4, 4.6, 0, TAU); ctx.stroke();
  }
  // eslint-disable-next-line no-unused-vars
  function crystal(ctx, c, H) {
    const w = 0.1;
    const fx = [[c[0] - w, c[1] - w], [c[0] + w, c[1] - w], [c[0] + w, c[1] + w], [c[0] - w, c[1] + w]];
    for (let i = 1; i < 3; i++) {
      const p0 = fx[i], p1 = fx[(i + 1) % 4];
      poly(ctx, [P(p0[0], p0[1], 0), P(p1[0], p1[1], 0), P(p1[0], p1[1], H), P(p0[0], p0[1], H)],
        i === 1 ? 'rgba(200,225,250,0.32)' : 'rgba(170,200,235,0.26)', 'rgba(235,245,255,0.7)', 0.8);
    }
    const top = P(c[0], c[1], H);
    ctx.fillStyle = '#eef6ff';
    ctx.beginPath(); ctx.moveTo(top[0], top[1] - 9); ctx.lineTo(top[0] + 4, top[1] - 3); ctx.lineTo(top[0], top[1] + 1); ctx.lineTo(top[0] - 4, top[1] - 3); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#a9c4e0'; ctx.lineWidth = 0.8; ctx.stroke();
  }

  S.upUnder = function (ctx, it, def, v, lvl) {
    if (v.icon) return;
    const a = area(it, def);
    const m = 0.12;
    const x0 = a.x0 - m, y0 = a.y0 - m, x1 = a.x1 + m, y1 = a.y1 + m;
    const sc = sideCorners(x0, y0, x1, y1);
    // stopnja 3 namenoma brez luči in stebrov (želja: nič v zraku nad napravami)
    if (lvl === 2) sc.forEach((c) => lamp(ctx, inset(c, x0, y0, x1, y1, 0.14)));
  };

  /* ------------------------- 3) nad napravo: viseča luč / lestenec ------------------------- */

  function hanging(ctx, cx, cy, z, lvl) {
    const top = P(cx, cy, z + 70), c = P(cx, cy, z + 30);
    ctx.strokeStyle = lvl >= 3 ? 'rgba(220,235,255,0.7)' : 'rgba(226,178,74,0.85)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(top[0], top[1]); ctx.lineTo(c[0], c[1] - (lvl >= 3 ? 10 : 6)); ctx.stroke();
    if (lvl === 2) {
      ctx.fillStyle = '#c99a3a';
      ctx.beginPath(); ctx.moveTo(c[0] - 3, c[1] - 6); ctx.lineTo(c[0] + 3, c[1] - 6); ctx.lineTo(c[0] + 10, c[1] + 3); ctx.lineTo(c[0] - 10, c[1] + 3); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#f3d27a'; ctx.fillRect(c[0] - 10, c[1] + 2, 20, 1.6);
      ctx.fillStyle = '#fbeccb'; ctx.beginPath(); ctx.ellipse(c[0], c[1] + 4, 6, 2, 0, 0, TAU); ctx.fill();
      return;
    }
    ctx.strokeStyle = '#e8f2ff'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.ellipse(c[0], c[1] - 4, 14, 5, 0, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(c[0], c[1] - 10, 8, 3, 0, 0, TAU); ctx.stroke();
    ctx.fillStyle = 'rgba(225,238,255,0.85)';
    ctx.beginPath();
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * TAU;
      const x = c[0] + Math.cos(a) * 14, y = c[1] - 4 + Math.sin(a) * 5;
      const len = 5 + (k % 3) * 2;
      ctx.moveTo(x, y); ctx.lineTo(x + 1.3, y + len * 0.5); ctx.lineTo(x, y + len); ctx.lineTo(x - 1.3, y + len * 0.5); ctx.closePath();
    }
    ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(c[0], c[1] - 2, 2.6, 0, TAU); ctx.fill();
  }

  S.upOver = function (ctx, it, def, v, lvl) {
    if (v.icon) return;
    if (def.style === 'pool') poolRim(ctx, it, lvl);
    if (lowDetail() || lvl >= 3) return;
    const a = area(it, def);
    const z = heightOf(def);
    const cx = (a.fp.x * 2 + a.fp.w) / 2, cy = (a.fp.y * 2 + a.fp.h) / 2;
    if (a.fp.w * a.fp.h >= 4) {
      const ax = a.fp.w >= a.fp.h;
      hanging(ctx, cx - (ax ? a.fp.w * 0.25 : 0), cy - (ax ? 0 : a.fp.h * 0.25), z, lvl);
      hanging(ctx, cx + (ax ? a.fp.w * 0.25 : 0), cy + (ax ? 0 : a.fp.h * 0.25), z, lvl);
    } else hanging(ctx, cx, cy, z, lvl);
  };
})(window.CT);

