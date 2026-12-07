/* =========================================================================
 * CASINO TYCOON v4.0 — varnost (incidenti, varnostniki, kamere), oder (koncerti,
 * gala večerje) in nove igre (poker proti hiši, kolo sreče).
 * ========================================================================= */
(function (CT) {
  'use strict';
  const CFG = CT.CFG;
  const U = CT.U;
  const Ev = CT.Events;
  const V = {};
  const Econ = () => CT.Econ;

  /* ------------------------- Nove igre ------------------------- */
  const POKER_ROWS = [
    { p: 0.59, ret: 0, label: 'Hiša zmaga' },
    { p: 0.05, ret: 1, label: 'Izenačeno (push)' },
    { p: 0.31, ret: 2, label: 'Igralec zmaga' },
    { p: 0.04, ret: 4, label: 'Par ali boljše + bonus' },
    { p: 0.0095, ret: 11, label: 'Full house ali boljše' },
    { p: 0.0005, ret: 51, label: 'Royal flush' },
  ];
  CT.Prob.GAMES.poker = {
    table: true,
    name: "Casino Hold'em (poker proti hiši)",
    roll() { return U.pickWeighted(POKER_ROWS, (r) => r.p); },
    pickBet() { return { kind: 'ante', label: 'Ante + raise' }; },
    ret(bet, o) { return (U.pickWeighted(POKER_ROWS, (r) => r.p)).ret; },
    maxRet: 51,
    describe: (o) => (o && o.label) || 'Razdeljeno',
    bets: [{ label: 'Ante + raise', rows: POKER_ROWS.map((r) => ({ p: r.p, ret: r.ret })) }],
  };

  const WHEEL_SEG = [[1, 24], [2, 15], [5, 7], [10, 4], [20, 2], [40, 1]];
  const WHEEL_FLAT = [];
  WHEEL_SEG.forEach((x) => { for (let i = 0; i < x[1]; i++) WHEEL_FLAT.push(x[0]); });
  WHEEL_FLAT.push(0); // joker: izgubijo vsi
  CT.Prob.GAMES.wheel = {
    table: true,
    name: 'Big Wheel (Kolo sreče)',
    roll: () => WHEEL_FLAT[Math.floor(U.rng() * WHEEL_FLAT.length)],
    pickBet(g) {
      const r = g.riskApp;
      const k = U.pickWeighted([1, 2, 5, 10, 20, 40], (x) => (x === 1 ? 3 - 1.5 * r : x === 2 ? 2 : x === 5 ? 1 + r : x === 10 ? 0.5 + r : x === 20 ? 0.25 + 0.5 * r : 0.15 + 0.4 * r));
      return { kind: k, label: 'Polje ×' + k };
    },
    ret: (bet, o) => (o === bet.kind ? bet.kind + 1 : 0),
    maxRet: 41,
    describe: (o) => 'Kolo se ustavi na polju ×' + o,
    bets: WHEEL_SEG.map((x) => ({ label: 'Polje ×' + x[0] + ' (' + x[0] + ':1)', rows: [{ p: x[1] / 54, ret: x[0] + 1 }, { p: 1 - x[1] / 54, ret: 0 }] })),
  };

  /* ------------------------- Varnost ------------------------- */
  V.security = function (s) {
    let power = 0;
    s.staff.forEach((x) => { if (x.role === 'security' && !s.unpaid) power += CFG.STAFF.security.tiers[x.tier].power; });
    const offices = s.items.filter((it) => CFG.ITEMS[it.type].secOffice).length;
    const cams = s.items.filter((it) => CFG.ITEMS[it.type].cctv).length;
    const n = Math.max(1, s.guests.length);
    const raw = (power * 45 * (offices ? 1.25 : 0.8) + Math.min(cams, 12) * 16) / n;
    return { power, guards: s.staff.filter((x) => x.role === 'security').length, offices, cams, coverage: Math.min(1, raw) };
  };

  function incident(s, n) {
    const lvl = CT.State.unlockLevel(s);
    const sc = Math.sqrt(n / 20) * (lvl >= 4 ? 1.5 : 1);
    const hasTables = s.items.some((it) => CFG.ITEMS[it.type].needsDealer);
    const kinds = ['fight', 'theft', 'drunk'];
    if (hasTables) kinds.push('cheat');
    const k = U.pick(kinds);
    let cost, rep, text;
    if (k === 'fight') { cost = U.rand(400, 2200) * sc; rep = 1.6; text = '🥊 Prepir med gosti je poškodoval opremo.'; }
    else if (k === 'theft') { cost = U.rand(500, 3500) * sc; rep = 0.7; text = '🕵️ Žeparija: gostom je izginil denar, hiša je plačala odškodnino.'; }
    else if (k === 'drunk') { cost = U.rand(200, 900) * sc; rep = 0.9; text = '🍺 Vinjen gost je povzročil škodo in vznemiril druge.'; }
    else { cost = U.rand(1500, 9000) * sc; rep = 0.4; text = '🃏 Goljufija pri mizi: prevarant je odnesel žetone.'; }
    cost = Math.round(cost / 10) * 10;
    Econ().book(s, 'incidents', -cost);
    s.reputation = Math.max(0, s.reputation - rep);
    s.stats.incidents = (s.stats.incidents || 0) + 1;
    s.stats.incidentCost = (s.stats.incidentCost || 0) + cost;
    const gs = s.guests.filter((g) => g.state !== 'gone');
    for (let i = 0; i < Math.min(6, gs.length); i++) { const g = U.pick(gs); g.mood = Math.max(0, g.mood - 8); }
    Econ().log(s, text + ' ' + U.money(-cost, { sign: true }) + (s.d.level >= 3 && !V.security(s).guards ? ' Zaposli varnostnike!' : ''), 'loss');
  }

  V.hourlyIncidents = function (s) {
    if (CT.State.unlockLevel(s) < 3) return;
    const n = s.guests.length;
    if (n < 18) return;
    const vip = s.guests.filter((g) => g.type === 'whale' || g.type === 'highroller').length / n;
    const risk = Math.min(0.75, 0.02 + n / 260 + vip * 0.2);
    if (!U.chance(risk)) return;
    const sec = V.security(s);
    if (U.chance(sec.coverage * 0.9)) {
      s.stats.prevented = (s.stats.prevented || 0) + 1;
      s.reputation = Math.min(100, s.reputation + 0.12);
      const g = s.staff.find((x) => x.role === 'security');
      if (g && U.chance(0.4)) Econ().log(s, '🛡️ ' + g.name + ' je pravočasno pomiril incident. Gostje se počutijo varne.', 'win');
      return;
    }
    incident(s, n);
  };

  /* ------------------------- Oder: prireditve (program izbere upravnik) ------------------------- */

  // Katalog nastopov: star 1–5 = slava (gaža, vstopnica, obisk, vpliv na promet in ugled).
  V.ACTS = [
    { id: 'duo', name: 'Akustični duo', emoji: '🎸', kind: 'concert', star: 1, fee: 1800, ticket: 9, aud: 0.8, boost: 1.08, rep: 0.3, hours: 2, desc: 'Intimna glasba ob kozarcu. Poceni in varno.' },
    { id: 'jazz', name: 'Jazz trio', emoji: '🎷', kind: 'concert', star: 1, fee: 2400, ticket: 12, aud: 0.9, boost: 1.1, rep: 0.4, hours: 2.5, desc: 'Mehak večer za odrasle goste in VIP.' },
    { id: 'rock', name: 'Domača rock skupina', emoji: '🤘', kind: 'concert', star: 2, fee: 4200, ticket: 13, aud: 1.0, boost: 1.15, rep: 0.4, hours: 2.5, desc: 'Glasno in domače. Mladi gostje pridejo v trumah.' },
    { id: 'standup', name: 'Stand-up večer', emoji: '🎤', kind: 'concert', star: 2, fee: 3800, ticket: 16, aud: 0.9, boost: 1.12, rep: 0.5, hours: 2, desc: 'Smeh pritegne goste, ki sicer ne igrajo veliko.' },
    { id: 'cover', name: 'Pop cover skupina', emoji: '🎶', kind: 'concert', star: 2, fee: 4800, ticket: 14, aud: 1.1, boost: 1.18, rep: 0.4, hours: 2.5, desc: 'Znane uspešnice, ki jih poje cela dvorana.' },
    { id: 'dj', name: 'DJ večer', emoji: '🎧', kind: 'concert', star: 2, fee: 5200, ticket: 14, aud: 1.15, boost: 1.22, rep: 0.4, hours: 3, desc: 'Plesni ritmi do jutra. Veliko pijače, malo spanja.' },
    { id: 'tribute', name: 'Tribute skupina', emoji: '🕺', kind: 'concert', star: 3, fee: 9500, ticket: 18, aud: 1.25, boost: 1.28, rep: 0.6, hours: 2.5, desc: 'Poklon legendam: zanesljiv magnet za publiko.' },
    { id: 'salsa', name: 'Latino večer', emoji: '💃', kind: 'concert', star: 3, fee: 8000, ticket: 15, aud: 1.2, boost: 1.25, rep: 0.5, hours: 3, desc: 'Plesalci, ritem in vroči kokteli.' },
    { id: 'jazzgala', name: 'Jazz gala večerja', emoji: '🍷', kind: 'gala', star: 2, fee: 6500, ticket: 50, aud: 0.9, boost: 1.1, rep: 0.7, hours: 3, desc: 'Večerja pri svečah z jazzom. Potrebuješ gala mize.' },
    { id: 'opera', name: 'Operna gala večerja', emoji: '🎻', kind: 'gala', star: 3, fee: 11000, ticket: 60, aud: 1.0, boost: 1.15, rep: 0.9, hours: 3, desc: 'Elegantna večerja z operno diva. Visoke vstopnice.' },
    { id: 'regional', name: 'Regionalna zvezda', emoji: '⭐', kind: 'concert', star: 4, fee: 22000, ticket: 24, aud: 1.4, boost: 1.4, rep: 0.8, hours: 2.5, desc: 'Znan obraz z lestvic. Dvorana je polna.' },
    { id: 'edm', name: 'EDM zvezdnik', emoji: '🔊', kind: 'concert', star: 4, fee: 26000, ticket: 22, aud: 1.55, boost: 1.5, rep: 0.7, hours: 3, desc: 'Lasersko šov in tisoč rok v zraku.' },
    { id: 'charity', name: 'Dobrodelna gala', emoji: '🎗️', kind: 'gala', star: 4, fee: 18000, ticket: 85, aud: 1.1, boost: 1.2, rep: 1.4, hours: 3, desc: 'Bogati gostje, velike donacije in ugled hiše.' },
    { id: 'worldstar', name: 'Svetovna pop zvezda', emoji: '🌟', kind: 'concert', star: 5, fee: 60000, ticket: 38, aud: 1.9, boost: 1.7, rep: 1.2, hours: 2.5, desc: 'Ime, ki ga pozna ves svet. Draga, a zgodovinska noč.' },
    { id: 'orchestra', name: 'Simfonični orkester', emoji: '🎼', kind: 'gala', star: 5, fee: 42000, ticket: 110, aud: 1.3, boost: 1.25, rep: 1.8, hours: 3, desc: 'Največja gala večerja v mestu. Frak in kristalni lestenci.' },
    { id: 'legend', name: 'Rock legenda', emoji: '🎸', kind: 'concert', star: 5, fee: 75000, ticket: 45, aud: 2.0, boost: 1.8, rep: 1.5, hours: 2.5, desc: 'Živa legenda na tvojem odru. Stadionska energija.' },
  ];
  V.act = (id) => V.ACTS.find((a) => a.id === id) || null;

  V.stageTier = (s) => s.items.reduce((m, it) => {
    const d = CFG.ITEMS[it.type];
    return d.stage && CT.Grid.floorOpen(s, it.floor || 0) ? Math.max(m, d.stage) : m;
  }, 0);
  V.live = (s) => !!(s.stats.event && s.stats.event.live);
  V.gala = (s) => !!(s.stats.event && s.stats.event.live && s.stats.event.kind === 'gala');
  V.galaSeats = (s) => s.items.filter((it) => CFG.ITEMS[it.type].gala).length;
  V.rigs = (s) => Math.min(5, s.items.filter((it) => CFG.ITEMS[it.type].rig).length);
  V.SLOT_AT = 21 * 60;

  function mulberry(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** Ponudba za dan: 3 nastopi (mali oder) ali 5 (veliki oder). Za isti dan vedno ista. */
  V.offers = function (s, day) {
    const tier = Math.max(1, V.stageTier(s));
    const n = tier >= 2 ? 5 : 3;
    const pool = V.ACTS.filter((a) => (tier >= 2 ? true : a.star <= 3));
    let best = null;
    for (let tr = 0; tr < 30; tr++) {
      const rnd = mulberry(day * 7919 + tier * 31 + tr * 104729);
      const arr = pool.slice();
      for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = arr[i]; arr[i] = arr[j]; arr[j] = t; }
      const pick = arr.slice(0, n);
      const okGala = pick.some((a) => a.kind === 'gala') && pick.some((a) => a.kind === 'concert');
      const spread = Math.max.apply(null, pick.map((a) => a.star)) - Math.min.apply(null, pick.map((a) => a.star)) >= (tier >= 2 ? 2 : 1);
      best = pick;
      if (okGala && spread) break;
    }
    return best.sort((a, b) => a.fee - b.fee);
  };

  /** Ocena donosa (obisk × vstopnina − gaža) za prikaz v meniju. */
  V.estimate = function (s, act) {
    const tier = Math.max(1, V.stageTier(s));
    const stage = s.items.find((it) => CFG.ITEMS[it.type].stage === tier);
    const fl = stage ? stage.floor || 0 : 0;
    const onFloor = s.guests.filter((g) => (g.floor || 0) === fl).length;
    const cap = Math.round((tier >= 2 ? 160 : 60) * (1 + 0.15 * (act.star - 1)));
    const rigMul = 1 + 0.08 * V.rigs(s);
    const aud = Math.min(cap, Math.round((onFloor * 0.5 + 8 + (s.d.prestige || 0) * 0.15) * act.aud));
    const seatMul = act.kind === 'gala' ? 0.5 + Math.min(0.5, V.galaSeats(s) * 0.1) : 1;
    const rev = Math.round(aud * act.ticket * rigMul * seatMul);
    return { aud, rev, net: rev - act.fee, seatMul, cap };
  };

  const WDN = ['ned', 'pon', 'tor', 'sre', 'čet', 'pet', 'sob'];
  V.isSlotDay = (day) => { const wd = U.gameDate(day).getDay(); return wd === 5 || wd === 6; };
  V.program = (s) => s.stats.program || (s.stats.program = {});

  /** Prihajajoči termini (danes in naslednja dva petka/sobote), ki jih še ni zmanjkalo. */
  V.slots = function (s) {
    if (!V.stageTier(s)) return [];
    const d0 = U.dayOf(s.clock);
    const now = s.clock - (d0 - 1) * 1440;
    const out = [];
    for (let k = 0; k < 8 && out.length < 2; k++) {
      const day = d0 + k;
      if (!V.isSlotDay(day)) continue;
      if (k === 0 && now >= V.SLOT_AT) continue;
      out.push({ day, at: V.SLOT_AT, chosen: V.program(s)[day] || null });
    }
    return out;
  };

  V.pick = function (s, day, actId) {
    if (!V.slots(s).some((x) => x.day === day)) return { ok: false, reason: 'Termin ni na voljo' };
    if (actId && !V.offers(s, day).some((a) => a.id === actId)) return { ok: false, reason: 'Nastop ni v ponudbi' };
    const prog = V.program(s);
    if (actId) prog[day] = actId; else delete prog[day];
    return { ok: true };
  };

  V.next = function (s) {
    const sl = V.slots(s)[0];
    if (!sl) return null;
    const a = sl.chosen ? V.act(sl.chosen) : null;
    return { day: sl.day, min: sl.at, kind: a ? a.kind : 'concert', act: a };
  };
  V.wdName = (day) => WDN[U.gameDate(day).getDay()];

  function startEvent(s, act) {
    const tier = V.stageTier(s);
    const stage = s.items.find((it) => CFG.ITEMS[it.type].stage === tier);
    const fl = stage ? stage.floor || 0 : 0;
    if (s.cash < act.fee) {
      Econ().log(s, '🎤 ' + act.name + ' je odpovedal: v blagajni ni ' + U.money(act.fee) + ' za gažo.', 'warn');
      return;
    }
    const est = V.estimate(s, act);
    Econ().book(s, 'artists', -act.fee);
    s.stats.event = { live: true, kind: act.kind, actId: act.id, name: act.name, emoji: act.emoji, t: 0, end: act.hours * 60, aud: est.aud, floor: fl, rigMul: 1 + 0.08 * V.rigs(s), earned: 0, fee: act.fee, ticket: act.ticket, seatMulOn: act.kind === 'gala', boost: act.boost, rep: act.rep, hours: act.hours };
    s.stats.events = (s.stats.events || 0) + 1;
    Econ().log(s, act.emoji + ' Na odru: ' + act.name + ' · gaža ' + U.money(-act.fee, { sign: true }) + ' · pričakovanih ' + est.aud + ' obiskovalcev.', 'info');
    Ev.emit('eventStart', { kind: act.kind });
  }

  V.tick = function (s, gm, prevClock) {
    const ev = s.stats.event;
    if (ev && ev.live) {
      if (!ev.ticket) { ev.live = false; return; }
      ev.t += gm;
      const seatMul = ev.seatMulOn ? 0.5 + Math.min(0.5, V.galaSeats(s) * 0.1) : 1;
      const inc = ev.aud * ev.ticket * ev.rigMul * seatMul * (gm / (ev.hours * 60));
      Econ().book(s, 'events', inc);
      ev.earned += inc;
      if (U.rng() < 0.25 * gm) {
        const g = s.guests.find((x) => (x.floor || 0) === ev.floor && x.state !== 'gone' && U.rng() < 0.2);
        if (g) { g.mood = Math.min(100, g.mood + 3); if (CT.Guests && CT.Guests.bubble && U.rng() < 0.4) CT.Guests.bubble(g, ev.kind === 'gala' ? '🥂' : '🎶', 3); }
      }
      if (ev.t >= ev.end) {
        ev.live = false;
        s.reputation = Math.min(100, s.reputation + (ev.rep || 0.5) * (ev.rigMul || 1));
        Econ().log(s, ev.emoji + ' ' + ev.name + ' je končan: ' + ev.aud + ' obiskovalcev, vstopnice ' + U.money(ev.earned, { sign: true }) + ' (gaža ' + U.money(-ev.fee, { sign: true }) + ').', ev.earned >= ev.fee ? 'win' : 'warn');
      }
      return;
    }
    if (!V.stageTier(s)) return;
    const d = U.dayOf(s.clock);
    const now = s.clock - (d - 1) * 1440;
    const prev = prevClock - (d - 1) * 1440;
    if (!V.isSlotDay(d)) return;
    const prog = V.program(s);
    if (prev < 12 * 60 && now >= 12 * 60 && !prog[d]) {
      Econ().log(s, '🎤 Nocoj je na odru prosto: izberi program (meni Resort → Program prireditev).', 'info');
      Ev.emit('programDue', { day: d });
    }
    if (prev < V.SLOT_AT && now >= V.SLOT_AT) {
      const act = prog[d] ? V.act(prog[d]) : null;
      if (act) startEvent(s, act);
      else Econ().log(s, '🎤 Oder nocoj ostane prazen — program ni bil izbran.', 'warn');
    }
    // počisti stare izbire
    Object.keys(prog).forEach((k) => { if (+k < d - 1) delete prog[k]; });
  };

  CT.Venue = V;
})(window.CT);

