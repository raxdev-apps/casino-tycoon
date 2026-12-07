/* =========================================================================
 * CASINO TYCOON — mreža resorta: nadstropja, cone, odtisi naprav, sedeži,
 * postavitev, poti in dvigalo.
 * Smeri (rot): 0 = S (+y), 1 = E (+x), 2 = N (−y), 3 = W (−x) — sprednja stran.
 * Vsako nadstropje ima mrežo MAP_W × MAP_H. Pritličje ima vhod, višja
 * nadstropja so povezana z dvigalom (isto polje na vseh nadstropjih).
 * ========================================================================= */
(function (CT) {
  'use strict';
  const CFG = CT.CFG;
  let W = CFG.MAP_W;
  let H = CFG.MAP_H;
  let NF = CFG.FLOORS.length;
  const DIRS = ['S', 'E', 'N', 'W'];

  const Grid = {};

  let zoneLookup = [];
  /** (Ponovno) zgradi iskalno tabelo con za aktivno lokacijo (CFG.ZONES / FLOORS / MAP_*). */
  Grid.rebuild = function () {
    W = CFG.MAP_W;
    H = CFG.MAP_H;
    NF = CFG.FLOORS.length;
    zoneLookup = new Array(NF * W * H).fill(null);
    CFG.ZONES.forEach((z) => {
      const f = z.floor || 0;
      for (let y = z.y; y < z.y + z.h; y++) for (let x = z.x; x < z.x + z.w; x++) zoneLookup[f * W * H + y * W + x] = z;
    });
    Grid.W = W;
    Grid.H = H;
  };
  Grid.rebuild();

  Grid.inBounds = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
  Grid.zoneAt = (x, y, f) => (Grid.inBounds(x, y) ? zoneLookup[(f || 0) * W * H + y * W + x] : null);
  Grid.zoneById = (id) => CFG.ZONES.find((z) => z.id === id);
  Grid.dir = (rot) => DIRS[((rot % 4) + 4) % 4];
  Grid.size = (def, rot) => (rot % 2 === 0 ? [def.size[0], def.size[1]] : [def.size[1], def.size[0]]);

  Grid.owned = function (state, x, y, f) {
    const z = Grid.zoneAt(x, y, f);
    return !!z && state.zones.indexOf(z.id) >= 0;
  };

  /** Izhodiščno polje nadstropja: vhod v pritličju, dvigalo drugje. */
  Grid.anchor = (f) => ((f || 0) === 0 ? CFG.ENTRANCE : CFG.ELEVATOR);

  Grid.isElevator = (x, y) => x === CFG.ELEVATOR.x && y === CFG.ELEVATOR.y;

  /** Je dvigalo v tem nadstropju uporabno (njegova cona zakupljena)? */
  Grid.liftOn = (state, f) => Grid.owned(state, CFG.ELEVATOR.x, CFG.ELEVATOR.y, f);

  /** Je nadstropje dosegljivo za goste? */
  Grid.floorOpen = (state, f) => (f || 0) === 0 || (Grid.liftOn(state, f) && Grid.liftOn(state, 0));

  Grid.fp = function (item) {
    const def = CFG.ITEMS[item.type];
    const s = Grid.size(def, item.rot);
    return { x: item.x, y: item.y, w: s[0], h: s[1] };
  };

  /** Lokalni okvir naprave glede na sprednjo stran (lu vzdolž roba, lv v globino). */
  Grid.frame = function (fp, dir) {
    const x = fp.x, y = fp.y, w = fp.w, h = fp.h;
    let pt, Wd, Dd;
    if (dir === 'S') { Wd = w; Dd = h; pt = (lu, lv) => [x + lu, y + h - lv]; }
    else if (dir === 'N') { Wd = w; Dd = h; pt = (lu, lv) => [x + w - lu, y + lv]; }
    else if (dir === 'E') { Wd = h; Dd = w; pt = (lu, lv) => [x + w - lv, y + h - lu]; }
    else { Wd = h; Dd = w; pt = (lu, lv) => [x + lv, y + lu]; }
    return {
      W: Wd, D: Dd, dir, pt,
      rect(lu0, lv0, lu1, lv1) {
        const a = pt(lu0, lv0), b = pt(lu1, lv1);
        return { x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), w: Math.abs(a[0] - b[0]), h: Math.abs(a[1] - b[1]) };
      },
    };
  };

  Grid.seatsFor = function (type, x, y, rot) {
    const def = CFG.ITEMS[type];
    if (!def.seats) return [];
    const s = Grid.size(def, rot);
    const f = Grid.frame({ x, y, w: s[0], h: s[1] }, Grid.dir(rot));
    const out = [];
    const add = (lu, lv, alu, alv) => {
      const p = f.pt(lu, lv);
      const a = f.pt(alu, alv);
      out.push({ x: Math.floor(p[0]), y: Math.floor(p[1]), ax: a[0], ay: a[1] });
    };
    for (let i = 0; i < f.W; i++) add(i + 0.5, -0.5, i + 0.5, -0.28);
    if (def.layout === 'frontBack') for (let i = 0; i < f.W; i++) add(i + 0.5, f.D + 0.5, i + 0.5, f.D + 0.28);
    if (def.layout === 'frontSides') {
      add(-0.5, 0.5, -0.28, 0.5);
      add(f.W + 0.5, 0.5, f.W + 0.28, 0.5);
    }
    if (def.layout === 'ring') {
      // okrogel pult: sedeži na vseh štirih straneh, obrnjeni proti sredini
      out.length = 0;
      const cx = f.W / 2, cy = f.D / 2, R = def.ringR || 1.62;
      const ring = (lu, lv) => {
        const dx = lu - cx, dy = lv - cy, L = Math.hypot(dx, dy) || 1;
        const p = f.pt(lu, lv), a = f.pt(cx + (dx / L) * R, cy + (dy / L) * R);
        out.push({ x: Math.floor(p[0]), y: Math.floor(p[1]), ax: a[0], ay: a[1] });
      };
      for (let i = 0; i < f.W; i++) ring(i + 0.5, -0.5);
      for (let j = 0; j < f.D; j++) ring(f.W + 0.5, j + 0.5);
      for (let i = f.W - 1; i >= 0; i--) ring(i + 0.5, f.D + 0.5);
      for (let j = f.D - 1; j >= 0; j--) ring(-0.5, j + 0.5);
      return out.slice(0, def.seats);
    }
    if (def.layout === 'inside') {
      // sedeži znotraj odtisa (bazen, lounge): gostje so "v" napravi
      const n = def.seats;
      out.length = 0;
      for (let i = 0; i < n; i++) {
        const lu = ((i % f.W) + 0.5);
        const lv = Math.floor(i / f.W) % f.D + 0.5;
        const p = f.pt(lu, -0.5);
        const a = f.pt(lu, lv);
        out.push({ x: Math.floor(p[0]), y: Math.floor(p[1]), ax: a[0], ay: a[1], inside: true });
      }
      return out;
    }
    return out.slice(0, def.seats);
  };

  Grid.seats = (item) => Grid.seatsFor(item.type, item.x, item.y, item.rot);

  /** Mesta za vrsto čakajočih pred napravo (od sprednjih sedežev navzven). */
  Grid.queueTiles = function (item, n) {
    const def = CFG.ITEMS[item.type];
    const s = Grid.size(def, item.rot);
    const f = Grid.frame({ x: item.x, y: item.y, w: s[0], h: s[1] }, Grid.dir(item.rot));
    const out = [];
    for (let k = 0; out.length < n && k < 4; k++) {
      for (let i = 0; i < f.W && out.length < n; i++) {
        const p = f.pt(i + 0.5, -1.5 - k);
        out.push({ x: Math.floor(p[0]), y: Math.floor(p[1]), ax: p[0], ay: p[1] });
      }
    }
    return out;
  };

  Grid.occupancy = function (state, f, ignoreUid) {
    const block = new Uint8Array(W * H);
    const seat = new Uint8Array(W * H);
    state.items.forEach((it) => {
      if (it.uid === ignoreUid || (it.floor || 0) !== f) return;
      const fp = Grid.fp(it);
      for (let yy = fp.y; yy < fp.y + fp.h; yy++) for (let xx = fp.x; xx < fp.x + fp.w; xx++) {
        if (Grid.inBounds(xx, yy)) block[yy * W + xx] = 1;
      }
      Grid.seats(it).forEach((s) => {
        if (Grid.inBounds(s.x, s.y)) seat[s.y * W + s.x] = 1;
      });
    });
    return { block, seat };
  };

  /** Mreža prehodnosti nadstropja (predpomnjena po verziji mreže). */
  Grid.walk = function (state, f) {
    f = f || 0;
    if (!state._walk || state._walkVer !== state._gridVer) {
      state._walk = [];
      state._walkVer = state._gridVer;
    }
    if (state._walk[f]) return state._walk[f];
    const occ = Grid.occupancy(state, f, null);
    const walk = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x;
      walk[i] = Grid.owned(state, x, y, f) && !occ.block[i] ? 1 : 0;
    }
    state._walk[f] = walk;
    return walk;
  };

  Grid.isWalkable = function (state, x, y, f) {
    if (!Grid.inBounds(x, y)) return false;
    return Grid.walk(state, f)[y * W + x] === 1;
  };

  function bfs(walk, sx, sy) {
    const dist = new Int16Array(W * H).fill(-1);
    const prev = new Int16Array(W * H).fill(-1);
    const q = new Int16Array(W * H);
    let qh = 0, qt = 0;
    if (!Grid.inBounds(sx, sy)) return { dist, prev };
    const s = sy * W + sx;
    dist[s] = 0;
    q[qt++] = s;
    while (qh < qt) {
      const c = q[qh++];
      const cx = c % W, cy = (c / W) | 0;
      const nb = [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]];
      for (let k = 0; k < 4; k++) {
        const nx = nb[k][0], ny = nb[k][1];
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const n = ny * W + nx;
        if (dist[n] >= 0 || !walk[n]) continue;
        dist[n] = dist[c] + 1;
        prev[n] = c;
        q[qt++] = n;
      }
    }
    return { dist, prev };
  }

  /** Najkrajša pot v nadstropju f. Vrne polja brez začetnega ali null. */
  Grid.findPath = function (state, f, sx, sy, tx, ty) {
    if (!Grid.inBounds(tx, ty)) return null;
    if (sx === tx && sy === ty) return [];
    const walk = Grid.walk(state, f);
    const sxx = Math.max(0, Math.min(W - 1, sx));
    const syy = Math.max(0, Math.min(H - 1, sy));
    const r = bfs(walk, sxx, syy);
    const t = ty * W + tx;
    if (r.dist[t] < 0) return null;
    const path = [];
    let c = t;
    const s = syy * W + sxx;
    while (c !== s && c >= 0) {
      path.push({ x: c % W, y: (c / W) | 0 });
      c = r.prev[c];
    }
    path.reverse();
    return path;
  };

  Grid.nearestWalkable = function (state, f, x, y) {
    const walk = Grid.walk(state, f);
    let best = null, bd = 1e9;
    for (let yy = 0; yy < H; yy++) for (let xx = 0; xx < W; xx++) {
      if (!walk[yy * W + xx]) continue;
      const d = Math.abs(xx - x) + Math.abs(yy - y);
      if (d < bd) { bd = d; best = { x: xx, y: yy }; }
    }
    return best;
  };

  function reserved(f, x, y) {
    const E = CFG.ENTRANCE;
    if (f === 0 && x === E.x && y === E.y) return 'Vhod mora ostati prost';
    if (Grid.isElevator(x, y)) return 'Dvigalo mora ostati prosto';
    return '';
  }

  /** Ali je mogoče postaviti napravo v nadstropje f? Vrne { ok, reason, seats }. */
  Grid.canPlace = function (state, type, x, y, rot, ignoreUid, f) {
    f = f || 0;
    const def = CFG.ITEMS[type];
    const s = Grid.size(def, rot);
    const w = s[0], h = s[1];
    const occ = Grid.occupancy(state, f, ignoreUid);
    const own = new Uint8Array(W * H);

    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) {
      if (!Grid.inBounds(xx, yy) || !Grid.owned(state, xx, yy, f)) return { ok: false, reason: 'Izven zakupljenega prostora' };
      const z = Grid.zoneAt(xx, yy, f);
      if (def.zones && def.zones.indexOf(z.kind) < 0) {
        return { ok: false, reason: 'Ni dovoljeno v coni: ' + CFG.ZONE_KIND_NAMES[z.kind] };
      }
      const i = yy * W + xx;
      if (occ.block[i]) return { ok: false, reason: 'Prostor je zaseden' };
      if (occ.seat[i]) return { ok: false, reason: 'Blokiral bi dostop do sedežev druge naprave' };
      const r = reserved(f, xx, yy);
      if (r) return { ok: false, reason: r };
      own[i] = 1;
    }

    const seats = Grid.seatsFor(type, x, y, rot);
    for (const st of seats) {
      if (!Grid.inBounds(st.x, st.y) || !Grid.owned(state, st.x, st.y, f)) return { ok: false, reason: 'Dostop mora biti v zakupljenem prostoru', seats };
      const i = st.y * W + st.x;
      if (occ.block[i] || own[i]) return { ok: false, reason: 'Dostop je blokiran', seats };
      if (reserved(f, st.x, st.y)) return { ok: false, reason: 'Dostop ne sme biti na vhodu ali dvigalu', seats };
    }

    // Povezljivost: od vhoda/dvigala morajo biti dosegljivi vsi sedeži nadstropja in dvigalo
    const walk = new Uint8Array(W * H);
    for (let yy = 0; yy < H; yy++) for (let xx = 0; xx < W; xx++) {
      const i = yy * W + xx;
      walk[i] = Grid.owned(state, xx, yy, f) && !occ.block[i] && !own[i] ? 1 : 0;
    }
    const A = Grid.anchor(f);
    const r = bfs(walk, A.x, A.y);
    const check = seats.slice();
    state.items.forEach((it) => {
      if (it.uid !== ignoreUid && (it.floor || 0) === f) Grid.seats(it).forEach((st) => check.push(st));
    });
    if (f === 0 && Grid.liftOn(state, 0)) check.push(CFG.ELEVATOR);
    for (const st of check) {
      if (!Grid.inBounds(st.x, st.y) || r.dist[st.y * W + st.x] < 0) {
        return { ok: false, reason: 'Postavitev bi zaprla prehod', seats };
      }
    }
    return { ok: true, reason: '', seats };
  };

  /** Ali cona meji na zakupljeno cono istega nadstropja ali stoji nad zahtevano cono? */
  Grid.zoneAdjacent = function (state, zone) {
    if (zone.requires) return state.zones.indexOf(zone.requires) >= 0;
    const zf = zone.floor || 0;
    return state.zones.some((id) => {
      const o = Grid.zoneById(id);
      if ((o.floor || 0) !== zf) return false;
      const touchX = o.x + o.w === zone.x || zone.x + zone.w === o.x;
      const overlapY = o.y < zone.y + zone.h && zone.y < o.y + o.h;
      const touchY = o.y + o.h === zone.y || zone.y + zone.h === o.y;
      const overlapX = o.x < zone.x + zone.w && zone.x < o.x + o.w;
      return (touchX && overlapY) || (touchY && overlapX);
    });
  };

  CT.Grid = Grid;
})(window.CT);

