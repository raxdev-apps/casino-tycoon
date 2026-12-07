/* =========================================================================
 * CASINO TYCOON — Športna arena (3. nadstropje)
 * Prenosi tekem na velikem LED platnu: urnik tekem, rezultat v živo, goli.
 * Med prenosom so športni terminali in naprave v areni veliko bolj obiskani.
 * ========================================================================= */
(function (CT) {
  'use strict';
  const CFG = CT.CFG;
  const U = CT.U;
  const Ev = CT.Events;

  const A = {};

  // Izmišljene ekipe evropske lige: [ime, kratica, dres, številke]
  A.TEAMS = [
    ['Ljubljana Lions', 'LJU', '#2f8cff', '#ffffff'],
    ['Monaco Royals', 'MON', '#e53935', '#ffffff'],
    ['Limassol Sharks', 'LIM', '#00bcd4', '#0b2d6b'],
    ['Amsterdam Tulips', 'AMS', '#ff8f00', '#ffffff'],
    ['Maribor Violets', 'MAR', '#7b1fa2', '#ffffff'],
    ['Vienna Eagles', 'VIE', '#1b1b1f', '#ffd54f'],
    ['Milano Stars', 'MIL', '#0d47a1', '#ffffff'],
    ['Riviera United', 'RIV', '#ffffff', '#c62828'],
    ['Alpine Bears', 'ALP', '#2e7d32', '#ffffff'],
    ['Paris Lights', 'PAR', '#283593', '#ffeb3b'],
    ['Lisbon Sailors', 'LIS', '#c62828', '#2e7d32'],
    ['Adriatic Waves', 'ADR', '#00897b', '#ffffff'],
  ];
  A.DURATION = 105; // 45 + 15 odmor + 45 minut
  A.GOALS_PER_90 = 2.8;

  /** Začetki tekem (minuta dneva): med tednom 18:30 in 20:45, ob vikendih tudi 15:00. */
  A.schedule = function (dayIdx) {
    const wd = U.gameDate(dayIdx).getDay();
    return wd === 0 || wd === 6 ? [15 * 60, 18 * 60, 20 * 60 + 45] : [18 * 60 + 30, 20 * 60 + 45];
  };

  A.screens = (s) => s.items.filter((it) => CFG.ITEMS[it.type].screen && CT.Grid.floorOpen(s, it.floor || 0)).length;
  A.live = (s) => !!(s.stats.match && s.stats.match.live && A.screens(s));

  /** Igralna minuta tekme (null = polčas). */
  A.minute = function (m) {
    if (!m) return 0;
    if (m.t < 45) return Math.floor(m.t) + 1;
    if (m.t < 60) return null;
    return Math.min(90, Math.floor(m.t - 15) + 1);
  };

  /** Naslednja tekma: { day, min } */
  A.next = function (s) {
    const d0 = U.dayOf(s.clock);
    const now = s.clock - (d0 - 1) * 1440;
    for (let k = 0; k < 3; k++) {
      const st = A.schedule(d0 + k).find((x) => k > 0 || x > now);
      if (st !== undefined) return { day: d0 + k, min: st };
    }
    return null;
  };

  function pickTeams() {
    const a = Math.floor(U.rng() * A.TEAMS.length);
    let b = Math.floor(U.rng() * (A.TEAMS.length - 1));
    if (b >= a) b++;
    return [a, b];
  }

  function start(s) {
    const [h, a] = pickTeams();
    s.stats.match = { live: true, t: 0, h, a, hs: 0, as: 0, goals: [], str: 0.42 + U.rng() * 0.16 };
    s.stats.matches = (s.stats.matches || 0) + 1;
    Econ().log(s, '📺 V areni se začenja prenos: ' + A.TEAMS[h][0] + ' – ' + A.TEAMS[a][0] + '. Športni terminali so polni.', 'info');
    Ev.emit('matchStart', { match: s.stats.match });
  }

  function finish(s) {
    const m = s.stats.match;
    m.live = false;
    m.ended = s.clock;
    Econ().log(s, '🏁 Konec tekme: ' + A.TEAMS[m.h][0] + ' ' + m.hs + ':' + m.as + ' ' + A.TEAMS[m.a][0] + '.', 'info');
    Ev.emit('matchEnd', { match: m });
  }

  function goal(s) {
    const m = s.stats.match;
    const home = U.rng() < m.str + 0.06;
    if (home) m.hs++; else m.as++;
    const min = A.minute(m) || 45;
    m.goals.push({ min, home });
    m.lastGoal = s.clock;
    const team = A.TEAMS[home ? m.h : m.a];
    Econ().log(s, '⚽ GOOOL! ' + team[0] + ' (' + min + '\'). ' + A.TEAMS[m.h][1] + ' ' + m.hs + ':' + m.as + ' ' + A.TEAMS[m.a][1], 'win');
    // navdušenje v areni: vsi v areni dobijo boljše razpoloženje
    for (const g of s.guests) {
      const z = CT.Grid.zoneAt(Math.floor(g.x), Math.floor(g.y), g.floor || 0);
      if (!z || z.kind !== 'arena') continue;
      g.mood = Math.min(100, g.mood + 6 + U.rng() * 6);
      if (U.rng() < 0.5 && CT.Guests && CT.Guests.bubble) CT.Guests.bubble(g, U.rng() < 0.7 ? '⚽' : '🎉', 3);
    }
    Ev.emit('goal', { home, team, match: m });
  }

  const Econ = () => CT.Econ;

  A.tick = function (s, gm, prevClock) {
    const m = s.stats.match;
    if (m && m.live) {
      const ht0 = m.t >= 45 && m.t < 60;
      m.t += gm;
      if (!ht0 && !(m.t >= 45 && m.t < 60) && U.rng() < (A.GOALS_PER_90 / 90) * gm) goal(s);
      if (!ht0 && m.t >= 45 && m.t < 60) Ev.emit('halftime', { match: m });
      if (m.t >= A.DURATION) finish(s);
      return;
    }
    if (!A.screens(s)) return;
    const d = U.dayOf(s.clock);
    const now = s.clock - (d - 1) * 1440;
    const prev = prevClock - (d - 1) * 1440;
    for (const st of A.schedule(d)) {
      if (prev < st && now >= st) { start(s); break; }
    }
  };

  CT.Arena = A;
})(window.CT);

