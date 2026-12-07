/* =========================================================================
 * CASINO TYCOON — vrste čakajočih pred priljubljenimi (nadgrajenimi) napravami
 *
 * Nadgrajena naprava je bolj privlačna: ko so vsi sedeži zasedeni, se gostje
 * postavijo v vrsto pred njo. Stopnja 2 → do 2 čakajoča, stopnja 3 → do 4
 * (pri napravah z več sedeži za polovico več). Prvi v vrsti prevzame prvi
 * prosti sedež; drugi gostje ga ne morejo prehiteti.
 * ========================================================================= */
(function (CT) {
  'use strict';
  const CFG = CT.CFG;
  const Grid = CT.Grid;
  const State = CT.State;

  const Q = {};

  Q.capacity = function (it) {
    if (it.level < 2) return 0;
    const def = CFG.ITEMS[it.type];
    return Math.round((it.level - 1) * 2 * (def.seats > 1 ? 1.5 : 1));
  };

  Q.canJoin = (it) => (it.queue ? it.queue.length : 0) < Q.capacity(it);

  function spotFor(s, it, idx) {
    const tiles = Grid.queueTiles(it, Q.capacity(it));
    const t = tiles[Math.min(idx, tiles.length - 1)];
    if (t && Grid.isWalkable(s, t.x, t.y, it.floor)) return t;
    const seat = Grid.seats(it)[0];
    const n = Grid.nearestWalkable(s, it.floor, seat ? seat.x : it.x, seat ? seat.y + 1 : it.y + 1);
    return n ? { x: n.x, y: n.y, ax: n.x + 0.3 + (idx % 3) * 0.2, ay: n.y + 0.5 } : null;
  }

  Q.join = function (s, g, it) {
    const idx = it.queue.length;
    const spot = spotFor(s, it, idx);
    if (!spot) return false;
    if (!CT.Guests.routeTo(s, g, it.floor, spot, spot.ax, spot.ay)) return false;
    it.queue.push(g.id);
    g.target = it.uid;
    g.seatIdx = -1;
    g.queued = true;
    g.qIdx = idx;
    g.qwait = 0;
    g.state = 'queue';
    g.status = 'V vrsti za ' + CFG.ITEMS[it.type].name;
    CT.Guests.bubble(g, '⏳', 2.5);
    return true;
  };

  Q.update = function (s, g, gm, moveAlong) {
    const it = State.item(s, g.target);
    const prof = CFG.PROFILES[g.type];
    if (!it || !it.queue || it.queue.indexOf(g.id) < 0 || CT.Sim.reason(s, it)) {
      CT.Guests.releaseSeat(s, g);
      g.state = 'seek';
      return;
    }
    if (g.path.length || g.lift > 0) moveAlong(s, g, gm);
    g.qwait += gm;
    const idx = it.queue.indexOf(g.id);
    if (idx !== g.qIdx && !g.path.length && g.lift <= 0) {
      // vrsta se je premaknila naprej
      g.qIdx = idx;
      const spot = spotFor(s, it, idx);
      if (spot) CT.Guests.routeTo(s, g, it.floor, spot, spot.ax, spot.ay);
    }
    if (idx === 0) {
      const free = it.seats.indexOf(null);
      if (free >= 0) {
        it.queue.shift();
        g.queued = false;
        const seat = Grid.seats(it)[free];
        it.seats[free] = g.id;
        g.seatIdx = free;
        if (CT.Guests.routeTo(s, g, it.floor, seat, seat.ax, seat.ay)) {
          g.intent = 'play';
          g.state = 'walk';
          g.status = 'Na vrsti: ' + CFG.ITEMS[it.type].name;
          CT.Guests.bubble(g, '😃', 2);
        } else {
          it.seats[free] = null;
          g.target = null;
          g.state = 'seek';
        }
        return;
      }
    }
    if (g.qwait > prof.patience * 2.5) {
      g.mood = Math.max(0, g.mood - 5);
      CT.Guests.releaseSeat(s, g);
      g.state = 'seek';
      CT.Guests.bubble(g, '😒', 2);
    }
  };

  CT.Queue = Q;
})(window.CT);

