/* =========================================================================
 * CASINO TYCOON — tla: kazino tepihi, marmor, parket, terasa, mozaik
 * Polaganje po poljih zakupljenega prostora. Lepša tla dvignejo prestiž
 * in razpoloženje gostov v coni. Podatki in risanje vzorcev.
 * ========================================================================= */
(function (CT) {
  'use strict';
  const CFG = CT.CFG;
  const Grid = CT.Grid;

  CFG.TILES = [
    { id: 'carpetRed', name: 'Rdeč kazino tepih', cost: 60, prestige: 0.06, mood: 0.5, base: ['#6e0f22', '#7d1428'], motif: '#e0b44c' },
    { id: 'carpetRoyal', name: 'Kraljevi modri tepih', cost: 70, prestige: 0.07, mood: 0.5, base: ['#13235a', '#18296a'], motif: '#d9b45a' },
    { id: 'carpetVegas', name: 'Vegas vzorec', cost: 90, prestige: 0.08, mood: 0.7, base: ['#2b0f3a', '#32123f'], motif: 'vegas' },
    { id: 'carpetEmerald', name: 'Smaragdni tepih', cost: 80, prestige: 0.07, mood: 0.6, base: ['#0c3b2e', '#0f4535'], motif: '#e6c66a' },
    { id: 'marbleWhite', name: 'Beli marmor', cost: 120, prestige: 0.11, mood: 0.6, base: ['#e9e6df', '#dcd8cf'], motif: 'vein' },
    { id: 'marbleBlack', name: 'Črni marmor z zlatom', cost: 150, prestige: 0.13, mood: 0.7, base: ['#17171b', '#1f1f25'], motif: 'goldvein' },
    { id: 'parquet', name: 'Hrastov parket', cost: 80, prestige: 0.07, mood: 0.5, base: ['#8a5a32', '#7c5029'], motif: 'planks' },
    { id: 'deck', name: 'Lesena terasa', cost: 60, prestige: 0.05, mood: 0.4, base: ['#a3713f', '#966636'], motif: 'deck' },
    { id: 'mosaic', name: 'Mozaik ploščice', cost: 70, prestige: 0.06, mood: 0.5, base: ['#2f8fb8', '#3aa0c9'], motif: 'mosaic' },
    { id: 'erase', name: 'Odstrani (privzeta tla)', cost: 0, prestige: 0, mood: 0, base: ['#333', '#444'], motif: 'erase' },
  ];
  const BY_ID = {};
  CFG.TILES.forEach((t) => (BY_ID[t.id] = t));

  const T = {};
  const key = (f, x, y) => f + ':' + x + ':' + y;

  T.def = (id) => BY_ID[id] || null;
  T.at = (s, f, x, y) => (s.tiles ? s.tiles[key(f, x, y)] || null : null);

  /** Položi tla na polje. Vrne { ok, cost } ali { ok:false, reason }. */
  T.paint = function (s, f, x, y, id) {
    const d = BY_ID[id];
    if (!d || !Grid.owned(s, x, y, f)) return { ok: false, reason: 'Izven zakupljenega prostora' };
    s.tiles = s.tiles || {};
    const k = key(f, x, y);
    if (id === 'erase') {
      if (!s.tiles[k]) return { ok: false, reason: '' };
      delete s.tiles[k];
    } else {
      if (s.tiles[k] === id) return { ok: false, reason: '' };
      if (s.cash < d.cost) return { ok: false, reason: 'Premalo gotovine' };
      s.tiles[k] = id;
      CT.Econ.book(s, 'capex', -d.cost);
    }
    s._tileVer = (s._tileVer || 0) + 1;
    return { ok: true, cost: d.cost };
  };

  /** Prestiž in razpoloženje po conah (kliče State.derive). */
  T.derive = function (s, d) {
    d.floorByZone = {};
    d.tilePrestige = 0;
    if (!s.tiles) return;
    const count = {};
    Object.keys(s.tiles).forEach((k) => {
      const p = k.split(':').map(Number);
      const td = BY_ID[s.tiles[k]];
      const z = Grid.zoneAt(p[1], p[2], p[0]);
      if (!td || !z) return;
      d.tilePrestige += td.prestige;
      d.floorByZone[z.id] = (d.floorByZone[z.id] || 0) + td.mood;
      count[z.id] = (count[z.id] || 0) + 1;
    });
    Object.keys(d.floorByZone).forEach((zid) => {
      const z = Grid.zoneById(zid);
      // povprečje × pokritost cone → do ~+4 razpoloženja/uro
      d.floorByZone[zid] = (d.floorByZone[zid] / count[zid]) * 6 * (count[zid] / (z.w * z.h));
    });
  };

  /* ------------------------- Risanje ------------------------- */

  function line(ctx, a, b) {
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
  }

  T.draw = function (ctx, id, x, y, pts) {
    const S = CT.Sprites;
    const P = S.P;
    const d = BY_ID[id];
    if (!d) return;
    S.poly(ctx, pts, (x + y) % 2 ? d.base[0] : d.base[1], 'rgba(0,0,0,0.12)', 0.5);
    const m = d.motif;
    const c = P(x + 0.5, y + 0.5);
    ctx.save();
    if (m === 'vegas') {
      const cols = ['#ff4fa3', '#ffd34d', '#3ef0d0', '#8a5cff'];
      for (let i = 0; i < 5; i++) {
        const u = ((x * 7 + y * 13 + i * 5) % 10) / 10, v = ((x * 3 + y * 11 + i * 7) % 10) / 10;
        const p = P(x + 0.1 + u * 0.8, y + 0.1 + v * 0.8);
        ctx.fillStyle = cols[(x + y + i) % 4];
        ctx.globalAlpha = 0.6;
        ctx.beginPath(); ctx.ellipse(p[0], p[1], 3, 1.6, 0, 0, Math.PI * 2); ctx.fill();
      }
    } else if (m === 'vein' || m === 'goldvein') {
      ctx.strokeStyle = m === 'vein' ? 'rgba(120,115,110,0.35)' : 'rgba(212,175,55,0.7)';
      ctx.lineWidth = m === 'vein' ? 0.7 : 0.9;
      const a = P(x + ((x * 3) % 5) / 5, y), b = P(x + 1, y + ((y * 7) % 5) / 5 + 0.1);
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo(c[0] + 6, c[1] - 3, b[0], b[1]); ctx.stroke();
      S.poly(ctx, pts, null, m === 'vein' ? 'rgba(255,255,255,0.5)' : 'rgba(212,175,55,0.35)', 0.5);
    } else if (m === 'planks' || m === 'deck') {
      ctx.strokeStyle = m === 'deck' ? 'rgba(60,35,15,0.45)' : 'rgba(50,28,12,0.4)';
      ctx.lineWidth = 0.6;
      for (let k = 1; k < 4; k++) line(ctx, P(x + k / 4, y), P(x + k / 4, y + 1));
      if (m === 'planks') line(ctx, P(x, y + ((x % 2) ? 0.5 : 0.3)), P(x + 0.25, y + ((x % 2) ? 0.5 : 0.3)));
    } else if (m === 'mosaic') {
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 0.5;
      for (let k = 1; k < 3; k++) {
        line(ctx, P(x + k / 3, y), P(x + k / 3, y + 1));
        line(ctx, P(x, y + k / 3), P(x + 1, y + k / 3));
      }
    } else if (m && m[0] === '#') {
      ctx.globalAlpha = 0.55;
      S.poly(ctx, [[c[0], c[1] - 6], [c[0] + 12, c[1]], [c[0], c[1] + 6], [c[0] - 12, c[1]]], null, m, 1);
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = m;
      ctx.beginPath(); ctx.ellipse(c[0], c[1], 2, 1, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  };

  /** Majhen vzorec za meni (dataURL). */
  const swatchCache = {};
  T.swatch = function (id) {
    if (swatchCache[id]) return swatchCache[id];
    const cv = document.createElement('canvas');
    cv.width = 168;
    cv.height = 132;
    const ctx = cv.getContext('2d');
    const P = CT.Sprites.P;
    ctx.setTransform(1.5, 0, 0, 1.5, 84, 18);
    for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) {
      const pts = [P(x, y), P(x + 1, y), P(x + 1, y + 1), P(x, y + 1)];
      if (id === 'erase') CT.Sprites.poly(ctx, pts, (x + y) % 2 ? '#2a0f2e' : '#311236', 'rgba(255,255,255,0.1)', 0.6);
      else T.draw(ctx, id, x, y, pts);
    }
    if (id === 'erase') {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.strokeStyle = '#ff6b7a';
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(60, 40); ctx.lineTo(108, 92); ctx.moveTo(108, 40); ctx.lineTo(60, 92); ctx.stroke();
    }
    swatchCache[id] = cv.toDataURL();
    return swatchCache[id];
  };

  CT.Tiles = T;
})(window.CT);

