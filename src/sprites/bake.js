/* =========================================================================
 * CASINO TYCOON v5.2 — peka naprav in oseb
 * Vsak videz naprave (vrsta × stopnja × smer kamere × obrat × stanje × stopnja
 * povečave) se ob prvi uporabi nariše enkrat v sliko; med igro se le kopira na
 * zaslon, premični deli (zasloni, lučke, sedeči gostje …) pa se narišejo čez
 * (S.drawMode = 'dynamic'). Ker je projekcija linearna, ena slika velja za vse
 * naprave iste vrste ne glede na položaj.
 * ========================================================================= */
(function (CT) {
  'use strict';
  const CFG = CT.CFG;
  const S = CT.Sprites;
  const Grid = CT.Grid;
  const P = S.P;

  const B = {
    on: true,
    cache: new Map(), // ključ → { cv, ox, oy, ww, wh, bytes }
    bytes: 0,
    bad: new Set(), // ključi, pri katerih peka ni uspela → riše se po starem
    left: Infinity, // peke naprav na tej sličici (renderer nastavi 4)
    // msLeft: čas za peko na tej sličici (B.startEntities)
    pLeft: Infinity, // peke oseb na tej sličici
    made: 0,
  };
  S.Bake = B;

  const TOUCH = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  /** Skupna meja za pečene slike in predpomnilnik zaslonov (hd.js). */
  S.memLimit = function () {
    const q = CT.Render && CT.Render.quality;
    return q === 'std' ? 40e6 : TOUCH ? 48e6 : 128e6;
  };
  S.bakeBytes = () => B.bytes;

  /* Stopnje povečave: 0,5 / 1 / 2 × osnova, pomnoženo z ločljivostjo, največ 2,5 ×; izbere se najbližja višja. */
  const TIERS = [0.5, 1, 2];
  const dprOf = () => (CT.Render && CT.Render.dpr) || 1;
  const tierScale = (i) => Math.min(2.5, TIERS[i] * dprOf());
  function tierFor(sc) {
    for (let i = 0; i < 2; i++) if (tierScale(i) >= sc * 0.98) return i;
    return 2;
  }
  const FROZEN_T = 0.8; // čas, pri katerem se speče zamrznjen videz (majhna povečava, pokvarjene)
  const BROKEN_FILTER = 'grayscale(0.75) brightness(0.62)';

  function store(key, e) {
    B.cache.set(key, e);
    B.bytes += e.bytes;
    const lim = S.memLimit();
    for (const [k, old] of B.cache) {
      const face = S.faceBytes ? S.faceBytes() : 0;
      if (B.bytes + face <= lim || B.bytes <= lim * 0.25) break;
      if (old === e) break;
      B.cache.delete(k);
      free(old);
    }
  }
  function free(e) {
    B.bytes -= e.bytes;
    [e].concat(e.parts || []).forEach((q) => {
      if (!q || !q.cv) return;
      if (q.cv.close) q.cv.close(); else { q.cv.width = 0; q.cv.height = 0; }
    });
  }
  B.clear = function () {
    for (const e of B.cache.values()) free(e);
    B.cache.clear();
    B.bytes = 0;
  };
  B.stats = () => ({ images: B.cache.size, MB: +(B.bytes / 1e6).toFixed(1), faceMB: +((S.faceBytes ? S.faceBytes() : 0) / 1e6).toFixed(1), made: B.made, bad: B.bad.size, surface: B.surface });

  /** Pogled za nepremični del: vse premično v izhodiščnem stanju (static ga tako ali tako izpusti).
   *  Delivec (ok/odmor/brez), zasedena kuhinja in spanje v sobi se spreminjajo redko in so del ključa,
   *  ker se ti deli rišejo za napravo ali vanjo (premični sloj bi jih narisal čez). */
  function staticView(v, def) {
    const n = (def.seats || 0) || (v.occ ? v.occ.length : 0);
    return {
      t: 0, active: v.active, occ: new Array(n).fill(false), dealer: v.dealer, ok: v.ok, busy: v.busy, sleeping: v.sleeping,
      level: v.level, last: null, pool: 0, anim: { a: 0, b: 0 }, flash: 0,
    };
  }

  /* Plasti: vsak klic S.dyn je meja. Statična vsebina med dvema premičnima elementoma je svoja plast
   * (S._seg), v premičnem sloju pa se plasti izmenjujejo s premičnimi deli v enakem vrstnem redu kot
   * v izvirniku — tako statično, kar se riše čez zaslon ali kolo (žetoni, krožniki, delivec), ostane zgoraj.
   *
   * Peka je v dveh prehodih: (1) poizvedba brez risanja izmeri okvir vsake plasti (sledi transformacijam,
   * potem, besedilu in slikam — brez branja pikslov), (2) en sam izris na platna vseh plasti hkrati:
   * stanje in poti gredo na vsa platna, risalni ukazi samo na platno trenutne plasti. */
  const scratch = document.createElement('canvas').getContext('2d');
  /* Pečena slika je nespremenljiva: OffscreenCanvas → ImageBitmap (na grafični del se naloži enkrat;
   * kopiranje iz navadnega platna brskalnik ob vsaki uporabi znova pripravi). Brez podpore: navadno platno. */
  const OFF = typeof OffscreenCanvas === 'function' && typeof OffscreenCanvas.prototype.transferToImageBitmap === 'function';
  function newSurface(W, H) {
    if (OFF) return new OffscreenCanvas(W, H);
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    return cv;
  }
  function freeze2(cv) {
    if (OFF && cv.transferToImageBitmap) { try { return cv.transferToImageBitmap(); } catch (e) { /* ostane platno */ } }
    return cv;
  }
  B.surface = OFF ? 'ImageBitmap' : 'canvas';

  /** Poizvedba: prazen kontekst, ki za vsako plast zbira okvir (v enotah sveta). */
  function makeProbe(padPx) {
    const P0 = { segs: [] };
    let m = [1, 0, 0, 1, 0, 0];
    const stack = [];
    let pb = null; // okvir trenutne poti
    const add = (x, y) => {
      const X = m[0] * x + m[2] * y + m[4], Y = m[1] * x + m[3] * y + m[5];
      if (!pb) pb = [X, Y, X, Y];
      else { if (X < pb[0]) pb[0] = X; if (Y < pb[1]) pb[1] = Y; if (X > pb[2]) pb[2] = X; if (Y > pb[3]) pb[3] = Y; }
    };
    const box = (x, y, w, h) => { add(x, y); add(x + w, y); add(x + w, y + h); add(x, y + h); };
    const scl = () => Math.max(Math.hypot(m[0], m[1]), Math.hypot(m[2], m[3]));
    const commit = (b, extra) => {
      if (!b) return;
      const sh = P0.shadowBlur > 0 && P0.shadowColor && P0.shadowColor !== 'transparent' ? P0.shadowBlur * 1.7 + Math.max(Math.abs(P0.shadowOffsetX || 0), Math.abs(P0.shadowOffsetY || 0)) : 0;
      const pad = extra + (sh + padPx) / P0._sc;
      const k = S._seg;
      const r = P0.segs[k];
      const q = [b[0] - pad, b[1] - pad, b[2] + pad, b[3] + pad];
      if (!r) P0.segs[k] = q;
      else { r[0] = Math.min(r[0], q[0]); r[1] = Math.min(r[1], q[1]); r[2] = Math.max(r[2], q[2]); r[3] = Math.max(r[3], q[3]); }
    };
    Object.assign(P0, {
      lineWidth: 1, shadowBlur: 0, shadowOffsetX: 0, shadowOffsetY: 0, shadowColor: 'rgba(0,0,0,0)', font: '10px sans-serif', textAlign: 'start', textBaseline: 'alphabetic',
      save() { stack.push([m.slice(), P0.lineWidth, P0.shadowBlur, P0.shadowOffsetX, P0.shadowOffsetY, P0.shadowColor, P0.font, P0.textAlign, P0.textBaseline]); },
      restore() { const st = stack.pop(); if (st) [m, P0.lineWidth, P0.shadowBlur, P0.shadowOffsetX, P0.shadowOffsetY, P0.shadowColor, P0.font, P0.textAlign, P0.textBaseline] = st; },
      setTransform(a, b, c, d, e, f) { if (typeof a === 'object' && a) m = [a.a, a.b, a.c, a.d, a.e, a.f]; else m = [a, b, c, d, e, f]; },
      resetTransform() { m = [1, 0, 0, 1, 0, 0]; },
      transform(a, b, c, d, e, f) { m = [m[0] * a + m[2] * b, m[1] * a + m[3] * b, m[0] * c + m[2] * d, m[1] * c + m[3] * d, m[0] * e + m[2] * f + m[4], m[1] * e + m[3] * f + m[5]]; },
      translate(x, y) { P0.transform(1, 0, 0, 1, x, y); },
      scale(x, y) { P0.transform(x, 0, 0, y, 0, 0); },
      rotate(a) { const c = Math.cos(a), s2 = Math.sin(a); P0.transform(c, s2, -s2, c, 0, 0); },
      getTransform() { return new DOMMatrix(m); },
      beginPath() { pb = null; },
      closePath() {},
      moveTo(x, y) { add(x, y); },
      lineTo(x, y) { add(x, y); },
      quadraticCurveTo(a, b, x, y) { add(a, b); add(x, y); },
      bezierCurveTo(a, b, c, d, x, y) { add(a, b); add(c, d); add(x, y); },
      arcTo(x1, y1, x2, y2, r) { box(x1 - r, y1 - r, 2 * r, 2 * r); box(x2 - r, y2 - r, 2 * r, 2 * r); },
      arc(x, y, r) { box(x - r, y - r, 2 * r, 2 * r); },
      ellipse(x, y, rx, ry) { const r = Math.max(Math.abs(rx), Math.abs(ry)); box(x - r, y - r, 2 * r, 2 * r); },
      rect(x, y, w, h) { box(x, y, w, h); },
      roundRect(x, y, w, h) { box(x, y, w, h); },
      clip() {},
      fill() { commit(pb, 0); },
      stroke() { commit(pb, (P0.lineWidth || 1) * scl() * 1.5); },
      fillRect(x, y, w, h) { const o = pb; pb = null; box(x, y, w, h); commit(pb, 0); pb = o; },
      strokeRect(x, y, w, h) { const o = pb; pb = null; box(x, y, w, h); commit(pb, (P0.lineWidth || 1) * scl() * 1.5); pb = o; },
      clearRect() {},
      fillText(t, x, y, maxW) {
        scratch.font = P0.font;
        let w = scratch.measureText(String(t)).width;
        if (maxW != null && w > maxW) w = maxW;
        const fs = parseFloat((/(\d+(?:\.\d+)?)px/.exec(P0.font) || [0, 10])[1]);
        const al = P0.textAlign, bl = P0.textBaseline;
        const x0 = al === 'center' ? x - w / 2 : al === 'right' || al === 'end' ? x - w : x;
        const y0 = bl === 'top' || bl === 'hanging' ? y : bl === 'middle' ? y - fs * 0.7 : y - fs * 1.1;
        const o = pb; pb = null; box(x0 - 2, y0 - 2, w + 4, fs * 1.5 + 4); commit(pb, 0); pb = o;
      },
      drawImage(img, a, b, c, d, e, f, g, h) {
        let x, y, w, hh;
        if (e !== undefined) { x = e; y = f; w = g; hh = h; } else if (c !== undefined) { x = a; y = b; w = c; hh = d; } else { x = a; y = b; w = img.width; hh = img.height; }
        const o = pb; pb = null; box(x, y, w, hh); commit(pb, 0); pb = o;
      },
      putImageData() {},
      setLineDash() {}, getLineDash() { return []; },
      createLinearGradient() { return scratch.createLinearGradient(0, 0, 1, 1); },
      createRadialGradient() { return scratch.createRadialGradient(0, 0, 0, 0, 0, 1); },
      createConicGradient() { return scratch.createConicGradient ? scratch.createConicGradient(0, 0, 0) : scratch.createLinearGradient(0, 0, 1, 1); },
      createPattern() { return null; },
      measureText(t) { scratch.font = P0.font; return scratch.measureText(String(t)); },
      isPointInPath() { return false; },
    });
    P0.strokeText = P0.fillText;
    return P0;
  }

  /* Izris na več platen hkrati: stanje in poti na vsa, risanje samo na platno trenutne plasti (S._seg). */
  const DRAW_OPS = new Set(['fill', 'stroke', 'fillRect', 'strokeRect', 'clearRect', 'fillText', 'strokeText', 'drawImage', 'putImageData']);
  const ONE_OPS = new Set(['createLinearGradient', 'createRadialGradient', 'createConicGradient', 'createPattern', 'measureText', 'getLineDash', 'isPointInPath', 'isPointInStroke', 'getImageData', 'createImageData', 'getContextAttributes']);
  function makeFan(ctxs, bySeg, bases) {
    const list = ctxs.filter(Boolean);
    const PROTO = Object.getPrototypeOf(list[0]);
    const g = {};
    for (const k of Object.getOwnPropertyNames(PROTO)) {
      if (k === 'constructor') continue;
      const d = Object.getOwnPropertyDescriptor(PROTO, k);
      if (typeof d.value === 'function') {
        const f = d.value;
        if (DRAW_OPS.has(k)) g[k] = function () { const c = bySeg[S._seg]; if (c) f.apply(c, arguments); };
        else if (ONE_OPS.has(k)) g[k] = function () { return f.apply(list[0], arguments); };
        else g[k] = function () { for (let i = 0; i < list.length; i++) f.apply(list[i], arguments); };
      } else if (d.get) {
        Object.defineProperty(g, k, { get: () => list[0][k], set: (val) => { for (let i = 0; i < list.length; i++) list[i][k] = val; } });
      }
    }
    // absolutne transformacije relativno na izhodišče vsake plasti
    g.setTransform = function (a, b, c, d, e, f) {
      const M = typeof a === 'object' && a ? DOMMatrix.fromMatrix(a) : new DOMMatrix([a, b, c, d, e, f]);
      for (let i = 0; i < list.length; i++) list[i].setTransform(bases[i].multiply(M));
    };
    g.resetTransform = function () { for (let i = 0; i < list.length; i++) list[i].setTransform(bases[i]); };
    g.getTransform = function () { return bases[0].inverse().multiply(list[0].getTransform()); };
    return g;
  }

  /** Speče videz: zamrznjen (ena plast, vse) ali nepremični del v plasteh med premičnimi elementi. */
  function make(it, v, ti, freeze, broken, exact) {
    const sc0 = exact || tierScale(ti);
    const vv = freeze ? Object.assign({}, v, { t: FROZEN_T, anim: { a: 1.2, b: 0 }, flash: 0 }) : staticView(v, CFG.ITEMS[it.type]);
    const mode = freeze ? 'all' : 'static';
    const prev = S.drawMode;
    S.drawMode = mode;
    S._baking = true;
    try {
      // 1) poizvedba: okvirji plasti
      const probe = makeProbe(2);
      probe._sc = sc0;
      S.drawItemRaw(probe, it, vv);
      const D = freeze ? 0 : S._seg;
      const segs = probe.segs;
      // 2) platna plasti (poravnana na mrežo pikslov: pri enakem merilu kopija pade točno na piksle)
      const A = P(it.x, it.y, 0);
      const parts = new Array(D + 1).fill(null), ctxs = [], bases = [], bySeg = [];
      let bytes = 0;
      for (let k = 0; k <= D; k++) {
        const r = segs[k];
        if (!r) continue;
        let sc = Math.min(sc0, 2048 / Math.max(1, r[2] - r[0]), 2048 / Math.max(1, r[3] - r[1]));
        const x0 = Math.floor(r[0] * sc) / sc, y0 = Math.floor(r[1] * sc) / sc;
        const W = Math.max(1, Math.ceil((r[2] - x0) * sc)), H = Math.max(1, Math.ceil((r[3] - y0) * sc));
        const cv = newSurface(W, H);
        const c = cv.getContext('2d');
        const base = new DOMMatrix([sc, 0, 0, sc, -x0 * sc, -y0 * sc]);
        c.setTransform(base);
        if (broken) c.filter = BROKEN_FILTER;
        ctxs.push(c); bases.push(base); bySeg[k] = c;
        parts[k] = { cv, sc, ox: x0 - A[0], oy: y0 - A[1], ww: W / sc, wh: H / sc, bytes: W * H * 4 };
        bytes += W * H * 4;
      }
      if (ctxs.length) S.drawItemRaw(ctxs.length === 1 && D === 0 ? ctxs[0] : makeFan(ctxs, bySeg, bases), it, vv);
      parts.forEach((q) => { if (q) q.cv = freeze2(q.cv); });
      B.made++;
      return { parts, D, sc: sc0, bytes };
    } catch (err) {
      try { console.error('bake', it.type, err); } catch (e2) { /* */ }
      return null;
    } finally {
      S.drawMode = prev;
      S._baking = false;
    }
  }

  function occMask(v) {
    let s = '';
    if (v.occ) for (let i = 0; i < v.occ.length; i++) s += v.occ[i] ? '1' : '0';
    return s;
  }

  /** Nariše pečeno sliko na položaj (poravnano na piksle zaslona, kadar se merilo ujema). */
  function blit(ctx, e, X, Y) {
    const vm = ctx === S.viewCtx ? S.viewMat : null;
    if (vm && Math.abs(vm.a - e.sc) < e.sc * 0.005) {
      // merilo se ujema: piksel na piksel, brez glajenja (ostro in najceneje)
      X = (Math.round(vm.a * X + vm.e) - vm.e) / vm.a;
      Y = (Math.round(vm.a * Y + vm.f) - vm.f) / vm.a;
      const sm = ctx.imageSmoothingEnabled;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(e.cv, X, Y, e.ww, e.wh);
      ctx.imageSmoothingEnabled = sm;
      return;
    }
    ctx.drawImage(e.cv, X, Y, e.ww, e.wh);
  }

  /* Sprotno izboljševanje: ko povečava 0,4 s miruje, se vidne naprave postopoma prepečejo točno na merilo
   * zaslona (piksel na piksel); med spreminjanjem povečave se uporabljajo stopnje 0,5 / 1 / 2 ×. */
  B.exact = null;
  B._sc = 0;
  B._t = 0;
  B._prev = 0;
  B.slow = false;
  /** Na začetku sličice (renderer): ustalitev merila in proračun peke. Največ 4 nove slike in ~6 ms;
   *  ko je sličica zaradi nepečenih naprav že dolga (> 50 ms), do 12 slik in ~30 ms, da se slika hitreje ustali. */
  B.frame = function (sc, now) {
    B.slow = B._prev > 0 && now - B._prev > 50;
    B._prev = now;
    B.left = B.slow ? 12 : 4;
    B.pLeft = 8;
    if (Math.abs(sc - B._sc) > 1e-4) { B._sc = sc; B._t = now; B.exact = null; }
    else if (!B.exact && now - B._t > 400) B.exact = Math.min(2.5, sc);
  };
  // čas se šteje samo za peko (ne za risanje naprav pred njo), sicer naprave na koncu vrstnega reda stradajo
  // v5.3: pri počasnih sličicah največ ~20 ms peke (prej 30), da obrat kamere ne ustvari dolgih sličic
  B.startEntities = function () { B.msLeft = B.slow ? (TOUCH ? 12 : 20) : (TOUCH ? 5 : 6); };
  B.msLeft = Infinity;
  function get(key) {
    const e = B.cache.get(key);
    if (e) { B.cache.delete(key); B.cache.set(key, e); }
    return e;
  }

  /** Vrne true, če je naprava narisana (pečeno ali, pri pokvarjeni, po starem s sivino). */
  S.bakeDraw = function (ctx, it, v) {
    const broken = !!it.broken;
    const main = ctx === S.viewCtx;
    if (!B.on) {
      if (!broken) return false;
      ctx.save(); ctx.filter = BROKEN_FILTER; S.drawItemRaw(ctx, it, v); ctx.restore();
      return true;
    }
    let sc;
    if (main && S.viewScale) sc = S.viewScale;
    else { const mt = ctx.getTransform(); sc = Math.hypot(mt.a, mt.b); }
    const ti = tierFor(sc);
    const exact = main ? B.exact : Math.min(2.5, sc); // drugi konteksti (ikone, galerija): točno merilo takoj
    const lvl = it.level || 1;
    const state = broken ? 'b' : v.active ? 'a' : 'o';
    const freeze = broken || ti === 0; // majhna povečava: drobne animacije se ustavijo
    let base = it.type + '|' + lvl + '|' + S.rot + '|' + it.rot + '|' + state + '|' +
      (lvl >= 2 && S.lowDetail && S.lowDetail() ? 1 : 0) + '|' + ((CT.Render && CT.Render.quality) || '') +
      '|' + v.dealer + (v.busy ? 'B' : '') + (v.sleeping ? 'Z' : '') + '|' + (freeze ? 'F' : 'S');
    if (freeze && !broken) base += occMask(v);
    const keyX = exact ? base + '|x' + exact.toFixed(4) : null;
    const keyT = base + '|t' + ti;
    const canBake = (k) => !B.bad.has(k) && (!main || (B.left > 0 && B.msLeft > 0));
    const bake = (k, ex) => {
      const t0 = performance.now();
      const r = make(it, v, ti, freeze, broken, ex);
      if (main) { B.left--; B.msLeft -= performance.now() - t0; }
      if (r) store(k, r); else B.bad.add(k);
      return r;
    };
    let e = keyX ? get(keyX) : null;
    if (!e && keyX && canBake(keyX)) e = bake(keyX, exact);
    if (!e) e = get(keyT);
    if (!e && canBake(keyT)) e = bake(keyT, 0);
    if (!e) {
      if (!broken) return false;
      ctx.save(); ctx.filter = BROKEN_FILTER; S.drawItemRaw(ctx, it, v); ctx.restore();
      return true;
    }
    const A = P(it.x, it.y, 0);
    const parts = e.parts;
    const put = (k) => { const q = parts[k]; if (q) blit(ctx, q, A[0] + q.ox, A[1] + q.oy); };
    put(0);
    if (!freeze) {
      let k = 0;
      S._onSeg = () => { if (S._seg <= e.D) { k = S._seg; put(k); } };
      S.drawMode = 'dynamic';
      try { S.drawItemRaw(ctx, it, v); } finally { S.drawMode = 'all'; S._real = null; S._onSeg = null; }
      for (let j = k + 1; j <= e.D; j++) put(j); // varovalka: manj klicev kot ob peki
    }
    return true;
  };

  /* v5.3.1: splošna peka poljubne risbe (npr. ploščadi nadgradenj pod napravami).
   * bbox = [x0, y0, x1, y1] v enotah sveta relativno na (X, Y). Vrne false, če ni pečeno (riši po starem). */
  B.pickScale = function (sc) { return B.exact || tierScale(tierFor(sc)); };
  B.ext = function (ctx, key, bbox, X, Y, draw) {
    if (!B.on || ctx !== S.viewCtx || !S.viewScale || S._baking) return false;
    const sc = B.pickScale(S.viewScale);
    const k = key + '|' + sc.toFixed(4);
    let e = get(k);
    if (!e) {
      if (B.bad.has(k) || B.left <= 0 || B.msLeft <= 0) return false;
      const t0 = performance.now();
      const x0 = Math.floor(bbox[0] * sc) / sc, y0 = Math.floor(bbox[1] * sc) / sc;
      const W = Math.max(1, Math.ceil((bbox[2] - x0) * sc)), H = Math.max(1, Math.ceil((bbox[3] - y0) * sc));
      if (W > 2048 || H > 2048) { B.bad.add(k); return false; }
      const cv = newSurface(W, H);
      const c = cv.getContext('2d');
      c.setTransform(sc, 0, 0, sc, -x0 * sc, -y0 * sc);
      S._baking = true;
      try { draw(c); } catch (err) { B.bad.add(k); return false; } finally { S._baking = false; }
      e = { cv: freeze2(cv), sc, ox: x0, oy: y0, ww: W / sc, wh: H / sc, bytes: W * H * 4 };
      store(k, e);
      B.left--; B.msLeft -= performance.now() - t0; B.made++;
    }
    blit(ctx, e, X + e.ox, Y + e.oy);
    return true;
  };

  /* ------------------------- osebe ------------------------- */
  // Figura nima smeri pogleda (je simetrična), zato se peče po obleki, koži, laseh (videz iz hd.js), drži in 4 fazah hoje.
  const personVector = S.person;
  S.personVector = personVector;
  const PX0 = -10, PY0 = -44, PW = 20, PH = 50; // okvir figure v enotah sveta (pred o.scale)
  S.person = function (ctx, x, y, o) {
    if (!B.on || S._baking || ctx !== S.viewCtx || !S.viewScale) return personVector(ctx, x, y, o);
    const ti = tierFor(S.viewScale);
    const exact = B.exact;
    const k = o.scale || 1;
    const ph = o.walking ? (((Math.round((o.phase || 0) * 2 / (Math.PI / 2)) % 4) + 4) % 4) : -1;
    // videz (lasje, hlače, obleka, očala …) izbere hd.js iz seed ali položaja → del ključa
    const lk = S.lookFor ? S.lookFor(o.seed || (x * 7 + y * 13) | 0, o.type) : null;
    const look = lk ? (lk.female ? 'f' : 'm') + lk.hair + lk.style + lk.pants + lk.shoes + (lk.dress ? 'd' : '') + (lk.glasses ? 'g' : '') + (lk.bag ? 'b' : '') : '';
    const key = 'p|' + (o.style || '') + '|' + (o.type || '') + '|' + (o.color || '') + '|' + (o.skin || '') + '|' + (o.hair || '') + '|' + (o.legs || '') +
      '|' + (o.vip || '') + '|' + (o.seated ? 1 : 0) + '|' + ph + '|' + k + '|' + look;
    const keyX = exact ? key + '|x' + exact.toFixed(4) : null, keyT = key + '|t' + ti;
    let e = keyX ? get(keyX) : null;
    const can = B.pLeft > 0 && B.msLeft > 0;
    if (!e && !(keyX && can)) e = get(keyT);
    if (!e) {
      if (!can) return personVector(ctx, x, y, o);
      B.pLeft--;
      const t0 = performance.now();
      const sc = keyX ? exact : tierScale(ti);
      const keyNew = keyX || keyT;
      const W = Math.ceil(PW * k * sc), H = Math.ceil(PH * k * sc);
      const cv = newSurface(W, H);
      const c = cv.getContext('2d');
      c.setTransform(sc, 0, 0, sc, -PX0 * k * sc, -PY0 * k * sc);
      S._baking = true;
      try { personVector(c, 0, 0, Object.assign({}, o, { phase: ph < 0 ? 0 : ph * Math.PI / 4, seed: o.seed || (x * 7 + y * 13) | 0 })); } finally { S._baking = false; }
      e = { cv: freeze2(cv), sc, ox: PX0 * k, oy: PY0 * k, ww: W / sc, wh: H / sc, bytes: W * H * 4 };
      store(keyNew, e);
      B.msLeft -= performance.now() - t0;
    }
    blit(ctx, e, x + e.ox, y + e.oy);
  };
})(window.CT);
