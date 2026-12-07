/* =========================================================================
 * CASINO TYCOON — osebje na terenu: natakarji in hišni serviserji
 *
 * Natakar ima bazo pri baru (Koktajl bar). Iz baze hodi do gostov, ki igrajo
 * na napravah v istem nadstropju, jim postreže pijačo (prihodek, boljše
 * razpoloženje, daljša igra) in se vrne k baru. Brez bara ne dela.
 *
 * Hišni serviser popravi pokvarjeno napravo za ceno delov (bistveno ceneje
 * od zunanjega serviserja). Vsak serviser dela eno popravilo naenkrat;
 * ko je okvar več, čakajo v vrsti — zato se splača zaposliti več serviserjev.
 * ========================================================================= */
(function (CT) {
  'use strict';
  const CFG = CT.CFG;
  const U = CT.U;
  const Grid = CT.Grid;
  const State = CT.State;
  const Econ = CT.Econ;
  const Ev = CT.Events;

  const St = {};
  const NPC_SPEED = 0.45;
  const SERVE_EVERY = 90; // igralnih minut med dvema strežbama istega gosta
  const SKINS = ['#f1c27d', '#e0ac69', '#c68642', '#ffdbac'];

  /* ------------------------- Gibanje NPC ------------------------- */

  function spawnAt(f) {
    const A = Grid.anchor(f);
    return { floor: f, x: A.x + 0.5, y: A.y + 0.5 };
  }

  function route(s, n, floor, tx, ty, ax, ay) {
    n.next = null;
    const sx = Math.floor(n.x), sy = Math.floor(n.y);
    if (floor === n.floor) {
      const p = Grid.findPath(s, floor, sx, sy, tx, ty);
      if (!p) return false;
      if (!p.length) p.push({ x: tx, y: ty });
      if (ax !== undefined) { p[p.length - 1].ax = ax; p[p.length - 1].ay = ay; }
      n.path = p;
      return true;
    }
    if (!Grid.floorOpen(s, floor) || !Grid.floorOpen(s, n.floor)) {
      // brez dvigala se pojavi pri izhodišču ciljnega nadstropja
      Object.assign(n, spawnAt(floor));
      return route(s, n, floor, tx, ty, ax, ay);
    }
    const L = CFG.ELEVATOR;
    const p = Grid.findPath(s, n.floor, sx, sy, L.x, L.y);
    if (!p) return false;
    if (!p.length) p.push({ x: L.x, y: L.y });
    n.path = p;
    n.next = { floor, tx, ty, ax, ay };
    return true;
  }

  /** Premakne NPC; vrne true, ko je na cilju. */
  function step(s, n, gm) {
    if (n.lift > 0) {
      n.lift -= gm;
      if (n.lift > 0) return false;
      n.hidden = false;
      const nx = n.next;
      n.floor = nx.floor;
      n.x = CFG.ELEVATOR.x + 0.5;
      n.y = CFG.ELEVATOR.y + 0.5;
      n.next = null;
      if (!route(s, n, nx.floor, nx.tx, nx.ty, nx.ax, nx.ay)) { n.path = []; return true; }
      return false;
    }
    let dist = NPC_SPEED * gm;
    n.walking = !!(n.path && n.path.length);
    while (dist > 0 && n.path && n.path.length) {
      const p = n.path[0];
      const tx = p.ax !== undefined ? p.ax : p.x + 0.5;
      const ty = p.ay !== undefined ? p.ay : p.y + 0.5;
      const dx = tx - n.x, dy = ty - n.y;
      const L = Math.hypot(dx, dy);
      if (L <= dist) { n.x = tx; n.y = ty; n.path.shift(); dist -= L; }
      else { n.x += (dx / L) * dist; n.y += (dy / L) * dist; dist = 0; }
    }
    if (n.path && n.path.length) return false;
    if (n.next) {
      n.lift = 1;
      n.hidden = true;
      return false;
    }
    n.walking = false;
    return true;
  }

  function ensureNpc(st) {
    if (!st.npc) {
      st.npc = Object.assign(spawnAt(0), { state: 'idle', path: [], skin: U.pick(SKINS), timer: 0 });
    }
    return st.npc;
  }

  /* ------------------------- Natakarji ------------------------- */

  function barSpot(it) {
    // natakar stoji ob baru, na zadnjem sedežu (desni konec)
    const seats = Grid.seats(it);
    const sp = seats[seats.length - 1] || { x: it.x, y: it.y, ax: it.x + 0.5, ay: it.y + 0.5 };
    return { x: sp.x, y: sp.y, ax: sp.x + 0.5, ay: sp.y + 0.5 };
  }

  function pickBar(s, st) {
    const bars = s.items.filter((it) => CFG.ITEMS[it.type].waiterBase && Grid.floorOpen(s, it.floor));
    if (!bars.length) return null;
    const load = {};
    s.staff.forEach((x) => { if (x.role === 'waiter' && x.bar && x !== st) load[x.bar] = (load[x.bar] || 0) + 1; });
    bars.sort((a, b) => (load[a.uid] || 0) - (load[b.uid] || 0));
    return bars[0];
  }

  function waiterTick(s, st, gm, gmap) {
    const n = ensureNpc(st);
    let bar = st.bar ? State.item(s, st.bar) : null;
    if (!bar || !CFG.ITEMS[bar.type].waiterBase) {
      bar = pickBar(s, st);
      st.bar = bar ? bar.uid : null;
      n.state = 'idle';
      n.path = [];
    }
    if (!bar || s.unpaid) {
      n.status = s.unpaid ? 'Stavka (neplačane plače)' : 'Ni bara — kupi Koktajl bar';
      n.hidden = !bar;
      return;
    }
    n.hidden = n.lift > 0;
    if (n.state === 'idle') {
      // poišči gosta, ki igra na napravi v nadstropju bara in še ni bil postrežen
      const cands = s.guests.filter((g) => g.state === 'play' && g.floor === bar.floor && s.clock - g.served > SERVE_EVERY &&
        !s.staff.some((x) => x !== st && x.npc && x.npc.guest === g.id));
      if (cands.length) {
        cands.sort((a, b) => Math.abs(a.x - n.x) + Math.abs(a.y - n.y) - (Math.abs(b.x - n.x) + Math.abs(b.y - n.y)));
        const g = cands[0];
        const tx = Math.floor(g.x), ty = Math.floor(g.y);
        if (route(s, n, g.floor, tx, ty, g.x + 0.32, g.y + 0.18)) {
          n.state = 'toGuest';
          n.guest = g.id;
          n.carry = true;
          n.status = 'Nese pijačo gostu';
          return;
        }
      }
      // brez dela: vrni se k baru
      const spot = barSpot(bar);
      if (n.floor !== bar.floor || Math.abs(n.x - spot.ax) + Math.abs(n.y - spot.ay) > 0.3) {
        if (!n.path || !n.path.length) route(s, n, bar.floor, spot.x, spot.y, spot.ax, spot.ay);
        step(s, n, gm);
      }
      n.status = 'Pri baru';
      return;
    }
    if (n.state === 'toGuest') {
      const g = gmap.get(n.guest);
      if (!g || g.state !== 'play') { n.state = 'idle'; n.guest = null; n.carry = false; n.path = []; return; }
      if (step(s, n, gm)) { n.state = 'serving'; n.timer = 2; }
      return;
    }
    if (n.state === 'serving') {
      n.timer -= gm;
      if (n.timer > 0) return;
      const g = gmap.get(n.guest);
      if (g && g.state === 'play') {
        const prof = CFG.PROFILES[g.type];
        const amount = Math.round(U.rand(6, 16) * prof.spendMul);
        Econ.book(s, 'drinks', amount);
        Econ.book(s, 'foodCost', -amount * 0.25);
        bar.stats.rev += amount * 0.75;
        bar.stats.tRev += amount * 0.75;
        bar.stats.hourNet += amount * 0.75;
        g.served = s.clock;
        g.mood = Math.min(100, g.mood + 6);
        g.hunger = Math.max(0, g.hunger - 10);
        g.bladder += 15;
        g.sessionLeft += 20;
        g.stayLeft += 15;
        CT.Guests.bubble(g, '🍹', 2.5);
        st.served = (st.served || 0) + 1;
        Ev.emit('drink', { guest: g, amount });
      }
      n.state = 'idle';
      n.guest = null;
      n.carry = false;
      const spot = barSpot(bar);
      route(s, n, bar.floor, spot.x, spot.y, spot.ax, spot.ay);
    }
  }

  /* ------------------------- Hišni serviserji ------------------------- */

  function techTick(s, st, gm) {
    const n = ensureNpc(st);
    n.hidden = n.lift > 0;
    if (s.unpaid) { n.status = 'Stavka (neplačane plače)'; return; }
    const job = st.job ? State.item(s, st.job) : null;
    if (st.job && (!job || !job.broken || job.broken.techUid !== st.uid)) {
      st.job = null;
      n.state = 'idle';
      n.working = false;
    }
    if (!st.job) {
      // prevzemi najstarejšo okvaro v vrsti
      const queued = s.items.filter((it) => it.broken && it.broken.inhouse && it.broken.phase === 'queued')
        .sort((a, b) => a.broken.since - b.broken.since)[0];
      if (queued) {
        const b = queued.broken;
        b.phase = 'walking';
        b.techUid = st.uid;
        st.job = queued.uid;
        const seat = Grid.seats(queued)[0] || { x: queued.x, y: queued.y, ax: queued.x + 0.5, ay: queued.y + 0.5 };
        if (!route(s, n, queued.floor, seat.x, seat.y, seat.ax, seat.ay)) Object.assign(n, spawnAt(queued.floor), { path: [] });
        n.state = 'toJob';
        n.status = 'Gre popravit: ' + CFG.ITEMS[queued.type].name;
        Econ.log(s, '🔧 Hišni serviser ' + st.name + ' gre popravit ' + CFG.ITEMS[queued.type].name + ' #' + queued.uid + '.', 'info');
        return;
      }
      n.status = 'Pripravljen v delavnici';
      n.working = false;
      if (n.path && n.path.length) step(s, n, gm);
      return;
    }
    const b = job.broken;
    if (n.state === 'toJob') {
      if (step(s, n, gm)) {
        n.state = 'repairing';
        n.working = true;
        b.phase = 'repairing';
        n.status = 'Popravlja ' + CFG.ITEMS[job.type].name;
      }
      return;
    }
    if (n.state === 'repairing') {
      const seat = Grid.seats(job)[0];
      if (seat) { n.x = seat.ax; n.y = seat.ay; n.floor = job.floor; }
    }
  }

  /** Ko hišni serviser konča: sprosti ga (kliče Maint). */
  St.release = function (s, techUid) {
    const st = State.staff(s, techUid);
    if (!st) return;
    st.job = null;
    st.fixed = (st.fixed || 0) + 1;
    if (st.npc) {
      st.npc.state = 'idle';
      st.npc.working = false;
      const A = Grid.anchor(st.npc.floor);
      route(s, st.npc, st.npc.floor, A.x, A.y - (st.npc.floor ? 1 : 2));
    }
  };

  /* ------------------------- Varnostniki: patrulirajo med gosti ------------------------- */
  function guardTick(s, st, gm) {
    const n = ensureNpc(st);
    if (s.unpaid) { n.status = 'Stavka (neplačane plače)'; return; }
    n.hidden = n.lift > 0;
    if (n.state === 'idle' || (n.state !== 'patrol' && n.state !== 'idle')) {
      n.timer -= gm;
      if (n.timer > 0) { n.status = 'Opazuje goste'; return; }
      const gs = s.guests.filter((g) => g.state !== 'gone' && !g.hidden && Grid.floorOpen(s, g.floor || 0));
      if (gs.length) {
        const g = U.pick(gs);
        if (route(s, n, g.floor || 0, Math.floor(g.x), Math.floor(g.y), g.x + 0.35, g.y + 0.2)) {
          n.state = 'patrol';
          n.status = 'Patrulira';
          return;
        }
      }
      n.timer = 4;
      return;
    }
    if (n.state === 'patrol' && step(s, n, gm)) { n.state = 'idle'; n.timer = 5 + U.rand(0, 8); n.status = 'Opazuje goste'; }
  }

  St.freeTechs = (s) => s.staff.filter((x) => x.role === 'technician' && !x.job).length;

  /* ------------------------- Korak ------------------------- */

  St.tick = function (s, gm) {
    let gmap = null;
    for (const st of s.staff) {
      if (st.role === 'waiter') {
        if (!gmap) { gmap = new Map(); s.guests.forEach((g) => gmap.set(g.id, g)); }
        waiterTick(s, st, gm, gmap);
      } else if (st.role === 'technician') techTick(s, st, gm);
      else if (st.role === 'security') guardTick(s, st, gm);
    }
  };

  /** Ob odpustitvi ali prodaji: počisti povezave. */
  St.onFire = function (s, st) {
    if (st.role === 'technician' && st.job) {
      const it = State.item(s, st.job);
      if (it && it.broken) { it.broken.phase = 'queued'; it.broken.techUid = null; }
    }
  };

  CT.Staff = St;
})(window.CT);

