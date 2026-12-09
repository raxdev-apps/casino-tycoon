/* =========================================================================
 * CASINO TYCOON v5.3 — prikazi na zemljevidu
 * gneča (gostota gostov), zadovoljstvo (razpoloženje gostov), dobiček na
 * napravo (zelena–rdeča) in okvare (vse ostalo zatemnjeno).
 * Mreža vrednosti se izračuna največ 3× na sekundo in nariše v nekaj potezah
 * (polja istega razreda barve so ena pot), zato prikaz ne upočasni igre.
 * ========================================================================= */
(function (CT) {
  'use strict';
  const CFG = CT.CFG;
  const U = CT.U;
  const Grid = CT.Grid;
  const S = CT.Sprites;
  const P = S.P;

  const O = { mode: null, _t: 0, _cache: null };
  O.MODES = ['crowd', 'mood', 'profit', 'broken'];
  O.INFO = {
    crowd: { icon: '👥', name: 'Gneča', lo: 'prazno', hi: 'gneča', grad: ['#2ecc71', '#f1c40f', '#ff4d64'] },
    mood: { icon: '😊', name: 'Zadovoljstvo', lo: 'nezadovoljni', hi: 'zadovoljni', grad: ['#ff4d64', '#f1c40f', '#2ecc71'] },
    profit: { icon: '💰', name: 'Dobiček na napravo', lo: 'izguba', hi: 'dobiček', grad: ['#ff4d64', '#5a5a6a', '#2ecc71'] },
    broken: { icon: '🔧', name: 'Okvare', lo: '', hi: '', grad: null },
  };
  const BUCKETS = 9;

  /** Barva razreda 0..BUCKETS-1 po lestvici treh barv. */
  function bucketColor(grad, k, a) {
    const t = k / (BUCKETS - 1);
    const c0 = t < 0.5 ? grad[0] : grad[1], c1 = t < 0.5 ? grad[1] : grad[2];
    const u = t < 0.5 ? t * 2 : (t - 0.5) * 2;
    const h = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
    const A = h(c0), B = h(c1);
    return 'rgba(' + Math.round(A[0] + (B[0] - A[0]) * u) + ',' + Math.round(A[1] + (B[1] - A[1]) * u) + ',' + Math.round(A[2] + (B[2] - A[2]) * u) + ',' + a + ')';
  }
  O.bucketColor = bucketColor;

  O.set = function (m) {
    O.mode = O.MODES.indexOf(m) >= 0 ? m : null;
    O._cache = null;
    CT.Events.emit('overlay', O.mode);
  };
  O.cycle = function () {
    const i = O.MODES.indexOf(O.mode);
    O.set(i < 0 ? O.MODES[0] : i + 1 < O.MODES.length ? O.MODES[i + 1] : null);
  };

  /** Neto naprave (zadnjih ~24 ur): igre = vložki − izplačila, storitve = prihodek. */
  O.itemNet = function (it) {
    const st = it.stats || {};
    const today = (st.tHandle || 0) - (st.tPaid || 0) + (st.tRev || 0);
    return today + (st.yNet || 0);
  };

  /** Mreža gostote in razpoloženja gostov (zglajena 3 × 3). */
  function guestGrid(s, f) {
    const W = CFG.MAP_W, H = CFG.MAP_H;
    const cnt = new Float32Array(W * H), mood = new Float32Array(W * H);
    for (const g of s.guests) {
      if (g.hidden || (g.floor || 0) !== f) continue;
      const x = Math.floor(g.x), y = Math.floor(g.y);
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      cnt[y * W + x] += 1;
      mood[y * W + x] += g.mood;
    }
    const sc = new Float32Array(W * H), sm = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let c = 0, m = 0, wsum = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
        const w = dx || dy ? (dx && dy ? 0.5 : 0.75) : 1;
        c += cnt[yy * W + xx] * w; m += mood[yy * W + xx] * w; wsum += w;
      }
      sc[y * W + x] = c / wsum * 3.2; // gostov na polje (približno)
      sm[y * W + x] = c > 0 ? m / c : -1;
    }
    return { cnt: sc, mood: sm, W, H };
  }

  function build(s, f) {
    const mode = O.mode;
    const groups = Array.from({ length: BUCKETS }, () => []);
    const out = { mode, f, groups, alpha: [], labels: [] };
    if (mode === 'crowd' || mode === 'mood') {
      const gg = guestGrid(s, f);
      for (let y = 0; y < gg.H; y++) for (let x = 0; x < gg.W; x++) {
        if (!Grid.owned(s, x, y, f)) continue;
        const c = gg.cnt[y * gg.W + x];
        if (mode === 'crowd') {
          if (c < 0.15) continue;
          const k = Math.min(BUCKETS - 1, Math.floor((c / 2.2) * (BUCKETS - 1)));
          groups[k].push([x, y]);
        } else {
          const m = gg.mood[y * gg.W + x];
          if (m < 0 || c < 0.15) continue;
          const k = U.clamp(Math.floor(((m - 20) / 65) * (BUCKETS - 1)), 0, BUCKETS - 1);
          groups[k].push([x, y]);
        }
      }
    } else if (mode === 'profit') {
      const list = s.items.filter((it) => (it.floor || 0) === f && CFG.ITEMS[it.type] && (CFG.ITEMS[it.type].game || CFG.ITEMS[it.type].service || CFG.ITEMS[it.type].group === 'hotel'));
      const nets = list.map(O.itemNet);
      const scale = Math.max(50, ...nets.map((v) => Math.abs(v))) * 0.7;
      list.forEach((it, i) => {
        const v = nets[i];
        const k = U.clamp(Math.round(((v / scale) + 1) / 2 * (BUCKETS - 1)), 0, BUCKETS - 1);
        groups[k].push(it);
        out.labels.push({ it, v, k });
      });
      out.scale = scale;
    }
    return out;
  }

  /** Pod napravami: barvna polja na tleh. */
  O.drawUnder = function (ctx, s, f, dt, vis) {
    if (!O.mode) return;
    O._t -= dt;
    if (!O._cache || O._cache.f !== f || O._cache.mode !== O.mode || O._t <= 0) { O._cache = build(s, f); O._t = 0.35; }
    const c = O._cache, info = O.INFO[O.mode];
    if (O.mode === 'broken') return;
    if (O.mode === 'profit') {
      for (let k = 0; k < BUCKETS; k++) {
        const g = c.groups[k];
        if (!g.length) continue;
        ctx.beginPath();
        for (const it of g) {
          if (vis && !vis(it)) continue;
          const fp = Grid.fp(it);
          const a = P(fp.x - 0.2, fp.y - 0.2), b = P(fp.x + fp.w + 0.2, fp.y - 0.2), cc = P(fp.x + fp.w + 0.2, fp.y + fp.h + 0.2), d = P(fp.x - 0.2, fp.y + fp.h + 0.2);
          ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(cc[0], cc[1]); ctx.lineTo(d[0], d[1]); ctx.closePath();
        }
        ctx.fillStyle = bucketColor(info.grad, k, 0.7);
        ctx.fill();
        ctx.strokeStyle = bucketColor(info.grad, k, 1);
        ctx.lineWidth = 2.4;
        ctx.stroke();
      }
      return;
    }
    for (let k = 0; k < BUCKETS; k++) {
      const g = c.groups[k];
      if (!g.length) continue;
      ctx.beginPath();
      for (const t of g) {
        const a = P(t[0], t[1]), b = P(t[0] + 1, t[1]), cc = P(t[0] + 1, t[1] + 1), d = P(t[0], t[1] + 1);
        ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(cc[0], cc[1]); ctx.lineTo(d[0], d[1]); ctx.closePath();
      }
      ctx.fillStyle = bucketColor(info.grad, k, O.mode === 'crowd' ? 0.18 + 0.32 * (k / (BUCKETS - 1)) : 0.42);
      ctx.fill();
    }
  };

  /** Nad napravami: zatemnitev pri okvarah, zneski pri dobičku. */
  O.drawOver = function (ctx, s, f, vis, R) {
    if (!O.mode) return;
    if (O.mode === 'broken') {
      ctx.save();
      ctx.setTransform(R.dpr, 0, 0, R.dpr, 0, 0);
      ctx.fillStyle = 'rgba(4,5,12,0.62)';
      ctx.fillRect(0, 0, R.w, R.h);
      ctx.restore();
      const pulse = 0.55 + 0.45 * Math.sin(R.time * 5);
      for (const it of s.items) {
        if ((it.floor || 0) !== f || (vis && !vis(it))) continue;
        const def = CFG.ITEMS[it.type];
        const needs = it.broken ? 'broken' : it.status && (def.game || def.staffRole || def.service || def.group === 'hotel') ? 'warn' : null;
        if (!needs) continue;
        const fp = Grid.fp(it);
        const col = needs === 'broken' ? 'rgba(255,70,80,' : 'rgba(255,190,70,';
        S.poly(ctx, [P(fp.x - 0.1, fp.y - 0.1), P(fp.x + fp.w + 0.1, fp.y - 0.1), P(fp.x + fp.w + 0.1, fp.y + fp.h + 0.1), P(fp.x - 0.1, fp.y + fp.h + 0.1)],
          col + (0.22 * pulse).toFixed(3) + ')', col + (0.6 + 0.4 * pulse).toFixed(2) + ')', 2.4);
        const p = P(fp.x + fp.w / 2, fp.y + fp.h / 2, 30);
        S.billboard(ctx, p[0], p[1], (needs === 'broken' ? '🔧 ' : '⚠ ') + CT.I18n.t(def.name), { size: 10, bg: needs === 'broken' ? 'rgba(150,20,30,0.92)' : 'rgba(120,80,10,0.92)', color: '#fff' });
      }
      return;
    }
    if (O.mode === 'profit' && O._cache && O._cache.labels && R.cam.zoom >= 0.8) {
      const info = O.INFO.profit;
      for (const l of O._cache.labels) {
        if (vis && !vis(l.it)) continue;
        const fp = Grid.fp(l.it);
        const p = P(fp.x + fp.w / 2, fp.y + fp.h / 2, 8);
        S.billboard(ctx, p[0], p[1], U.compact(l.v).replace('$', l.v >= 0 ? '+$' : '$'), { size: 9.5, bg: 'rgba(10,12,22,0.86)', color: bucketColor(info.grad, l.k, 1), border: bucketColor(info.grad, l.k, 0.8) });
      }
    }
  };

  /** Povzetek za legendo. */
  O.summary = function (s) {
    if (O.mode === 'broken') {
      const br = s.items.filter((it) => it.broken).length;
      const warn = s.items.filter((it) => !it.broken && it.status).length;
      return br + ' pokvarjenih · ' + warn + ' z opozorilom';
    }
    if (O.mode === 'profit') {
      const list = s.items.filter((it) => CFG.ITEMS[it.type].game || CFG.ITEMS[it.type].service);
      if (!list.length) return '';
      const sorted = list.slice().sort((a, b) => O.itemNet(b) - O.itemNet(a));
      const best = sorted[0], worst = sorted[sorted.length - 1];
      return 'najboljša: ' + CT.I18n.t(CFG.ITEMS[best.type].name) + ' ' + U.compact(O.itemNet(best)) + ' · najslabša: ' + CT.I18n.t(CFG.ITEMS[worst.type].name) + ' ' + U.compact(O.itemNet(worst));
    }
    if (O.mode === 'mood') {
      const g = s.guests.filter((x) => !x.hidden);
      if (!g.length) return '';
      const avg = g.reduce((a, x) => a + x.mood, 0) / g.length;
      return 'povprečje ' + Math.round(avg) + ' % · nezadovoljnih ' + g.filter((x) => x.mood < 35).length;
    }
    if (O.mode === 'crowd') {
      const q = s.guests.filter((x) => x.state === 'seek' || x.state === 'wander' || x.state === 'queue').length;
      return s.guests.length + ' gostov · ' + q + ' išče prosto mesto';
    }
    return '';
  };

  CT.Overlay = O;
})(window.CT);
