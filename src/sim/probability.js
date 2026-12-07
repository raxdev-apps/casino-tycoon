/* =========================================================================
 * CASINO TYCOON — verjetnostni modeli iger
 * Avtomati: diskretne izplačilne tabele, umerjene na ciljni RTP.
 * Ruleta, Sic Bo: prava simulacija (številka 0–36, tri kocke).
 * Blackjack, baccarat: verjetnostne tabele izidov (realne verjetnosti).
 * Vsaka igra vrne BRUTO vračilo: stava × ret (ret 0 = izguba, 1 = vrnjena stava).
 * ========================================================================= */
(function (CT) {
  'use strict';
  const U = CT.U;
  const CFG = CT.CFG;

  const Prob = {};
  const slotCache = {};

  /** Zgradi izplačilno tabelo avtomata tako, da je pričakovano vračilo točno = rtp. */
  Prob.slotTable = function (paytableKey, rtp) {
    const key = paytableKey + ':' + rtp;
    if (slotCache[key]) return slotCache[key];
    const src = CFG.PAYTABLES[paytableKey];
    let fixed = 0;
    let filler = null;
    const tiers = src.map((t) => Object.assign({}, t));
    tiers.forEach((t) => {
      if (t.filler) filler = t;
      else fixed += t.p * t.m;
    });
    filler.p = Math.max(0, (rtp - fixed) / filler.m);
    let cum = 0;
    // Od največjega dobitka navzdol za hitro vzorčenje
    const sorted = tiers.slice().sort((a, b) => b.m - a.m);
    sorted.forEach((t) => {
      cum += t.p;
      t.cum = cum;
    });
    const table = { tiers: sorted, hit: cum, rtp, maxRet: sorted[0].m };
    slotCache[key] = table;
    return table;
  };

  /** En vrtljaj: vrne postavko (ali null za izgubo). */
  Prob.slotSpin = function (table) {
    const r = U.rng();
    const tiers = table.tiers;
    for (let i = 0; i < tiers.length; i++) if (r < tiers[i].cum) return tiers[i];
    return null;
  };

  /** Statistika poljubne diskretne porazdelitve bruto vračil [{p, ret}] */
  function distStats(rows) {
    let ev = 0;
    let ev2 = 0;
    rows.forEach((r) => {
      ev += r.p * r.ret;
      ev2 += r.p * r.ret * r.ret;
    });
    return { rtp: ev, edge: 1 - ev, sigma: Math.sqrt(Math.max(0, ev2 - ev * ev)) };
  }

  const RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);

  /* ---------------- Definicije iger ---------------- */
  Prob.GAMES = {
    slot: { table: false, name: 'Igralni avtomat' },

    roulette: {
      table: true,
      name: 'Evropska ruleta',
      roll: () => U.randInt(0, 36),
      pickBet(g) {
        const r = g.riskApp;
        const w = [0.08 + 0.45 * r, 0.3, 1.0 - 0.45 * r];
        const k = U.pickWeighted([0, 1, 2], (i) => w[i]);
        if (k === 0) return { kind: 'straight', n: U.randInt(0, 36), label: 'Številka' };
        if (k === 1) return { kind: 'dozen', n: U.randInt(0, 2), label: 'Ducat' };
        return { kind: 'color', red: U.chance(0.5), label: 'Barva' };
      },
      ret(bet, n) {
        if (bet.kind === 'straight') return n === bet.n ? 36 : 0;
        if (n === 0) return 0;
        if (bet.kind === 'dozen') return Math.floor((n - 1) / 12) === bet.n ? 3 : 0;
        return RED.has(n) === bet.red ? 2 : 0;
      },
      maxRet: 36,
      describe(n) {
        return n === 0 ? '0 zelena' : n + (RED.has(n) ? ' rdeča' : ' črna');
      },
      isRed: (n) => RED.has(n),
      bets: [
        { label: 'Rdeča / črna (1:1)', rows: [{ p: 18 / 37, ret: 2 }, { p: 19 / 37, ret: 0 }] },
        { label: 'Ducat (2:1)', rows: [{ p: 12 / 37, ret: 3 }, { p: 25 / 37, ret: 0 }] },
        { label: 'Posamezna številka (35:1)', rows: [{ p: 1 / 37, ret: 36 }, { p: 36 / 37, ret: 0 }] },
      ],
    },

    blackjack: {
      table: true,
      name: 'Blackjack',
      // Izidi za povprečnega igralca (z napakami pri strategiji): prednost hiše ≈ 1,25 %
      outcomes: [
        { label: 'Blackjack (3:2)', p: 0.045, ret: 2.5 },
        { label: 'Zmaga', p: 0.395, ret: 2 },
        { label: 'Neodločeno (push)', p: 0.085, ret: 1 },
        { label: 'Poraz', p: 0.475, ret: 0 },
      ],
      roll: () => null,
      pickBet: () => ({ kind: 'hand', label: 'Roka' }),
      ret() {
        const o = Prob.GAMES.blackjack.outcomes;
        let r = U.rng();
        for (let i = 0; i < o.length; i++) {
          r -= o[i].p;
          if (r < 0) return o[i].ret;
        }
        return 0;
      },
      maxRet: 2.5,
      describe: () => 'Roke delijo',
      bets: null,
    },

    baccarat: {
      table: true,
      name: 'Punto Banco',
      roll() {
        const r = U.rng();
        return r < 0.4586 ? 'B' : r < 0.4586 + 0.4462 ? 'P' : 'T';
      },
      pickBet(g) {
        const r = g.riskApp;
        const k = U.pickWeighted(['B', 'P', 'T'], (x) => (x === 'B' ? 0.55 : x === 'P' ? 0.4 : 0.02 + 0.1 * r));
        return { kind: k, label: k === 'B' ? 'Banker' : k === 'P' ? 'Player' : 'Tie' };
      },
      ret(bet, o) {
        if (bet.kind === 'T') return o === 'T' ? 9 : 0;
        if (o === 'T') return 1; // push
        if (bet.kind === 'B') return o === 'B' ? 1.95 : 0;
        return o === 'P' ? 2 : 0;
      },
      maxRet: 9,
      describe: (o) => (o === 'B' ? 'Zmaga Banker' : o === 'P' ? 'Zmaga Player' : 'Izenačeno (Tie)'),
      bets: [
        { label: 'Banker (0,95:1)', rows: [{ p: 0.4586, ret: 1.95 }, { p: 0.0952, ret: 1 }, { p: 0.4462, ret: 0 }] },
        { label: 'Player (1:1)', rows: [{ p: 0.4462, ret: 2 }, { p: 0.0952, ret: 1 }, { p: 0.4586, ret: 0 }] },
        { label: 'Tie (8:1)', rows: [{ p: 0.0952, ret: 9 }, { p: 0.9048, ret: 0 }] },
      ],
    },

    sicbo: {
      table: true,
      name: 'Sic Bo (3 kocke)',
      roll: () => [U.randInt(1, 6), U.randInt(1, 6), U.randInt(1, 6)],
      pickBet(g) {
        const r = g.riskApp;
        const k = U.pickWeighted(['small', 'big', 'any', 'triple'], (x) =>
          x === 'small' || x === 'big' ? 0.45 - 0.15 * r : x === 'any' ? 0.06 + 0.12 * r : 0.03 + 0.1 * r);
        if (k === 'triple') return { kind: 'triple', n: U.randInt(1, 6), label: 'Točna trojka' };
        return { kind: k, label: k === 'small' ? 'Small' : k === 'big' ? 'Big' : 'Katerakoli trojka' };
      },
      ret(bet, d) {
        const triple = d[0] === d[1] && d[1] === d[2];
        const sum = d[0] + d[1] + d[2];
        if (bet.kind === 'triple') return triple && d[0] === bet.n ? 151 : 0;
        if (bet.kind === 'any') return triple ? 31 : 0;
        if (triple) return 0;
        if (bet.kind === 'small') return sum >= 4 && sum <= 10 ? 2 : 0;
        return sum >= 11 && sum <= 17 ? 2 : 0;
      },
      maxRet: 151,
      describe: (d) => d.join(' · ') + ' = ' + (d[0] + d[1] + d[2]),
      bets: [
        { label: 'Small / Big (1:1)', rows: [{ p: 105 / 216, ret: 2 }, { p: 111 / 216, ret: 0 }] },
        { label: 'Katerakoli trojka (30:1)', rows: [{ p: 6 / 216, ret: 31 }, { p: 210 / 216, ret: 0 }] },
        { label: 'Točna trojka (150:1)', rows: [{ p: 1 / 216, ret: 151 }, { p: 215 / 216, ret: 0 }] },
      ],
    },
  };

  Prob.volLabel = function (sigma) {
    if (sigma < 2) return 'Nizka';
    if (sigma < 6) return 'Srednja';
    if (sigma < 15) return 'Visoka';
    return 'Ekstremna';
  };

  /** Povzetek verjetnosti za inšpektor / panel tveganja. */
  Prob.info = function (def) {
    if (!def.game) return null;
    if (def.game === 'slot') {
      const base = def.jackpot ? def.rtp - def.jackpot.contrib : def.rtp;
      const t = Prob.slotTable(def.paytable, base);
      const rows = t.tiers.map((x) => ({ label: x.label, p: x.p, ret: x.m }));
      rows.push({ label: 'Brez dobitka', p: 1 - t.hit, ret: 0 });
      const st = distStats(rows);
      const bets = [{ label: 'Vrtljaj', rows: rows, stats: st }];
      return {
        rtp: def.rtp,
        edgeMin: 1 - def.rtp,
        edgeMax: 1 - def.rtp,
        sigma: st.sigma,
        vol: Prob.volLabel(st.sigma) + (def.jackpot ? ' + jackpot' : ''),
        hit: t.hit,
        maxRet: t.maxRet,
        rows,
        bets,
        jackpot: def.jackpot || null,
        baseRtp: base,
      };
    }
    const g = Prob.GAMES[def.game];
    if (def.game === 'blackjack') {
      const rows = g.outcomes.map((o) => ({ label: o.label, p: o.p, ret: o.ret }));
      const st = distStats(rows);
      return {
        rtp: st.rtp, edgeMin: st.edge, edgeMax: st.edge, sigma: st.sigma, vol: Prob.volLabel(st.sigma),
        hit: 0.44, maxRet: g.maxRet, rows, bets: [{ label: 'Roka', rows, stats: st }],
      };
    }
    const bets = g.bets.map((b) => ({ label: b.label, rows: b.rows, stats: distStats(b.rows) }));
    const edges = bets.map((b) => b.stats.edge);
    const sig = bets.map((b) => b.stats.sigma);
    return {
      rtp: 1 - Math.min.apply(null, edges),
      edgeMin: Math.min.apply(null, edges),
      edgeMax: Math.max.apply(null, edges),
      sigma: Math.max.apply(null, sig),
      vol: Prob.volLabel(sig[0]) + ' – ' + Prob.volLabel(Math.max.apply(null, sig)).toLowerCase(),
      hit: bets[0].rows[0].p,
      maxRet: g.maxRet,
      rows: bets[0].rows.map((r, i) => ({ label: i === 0 ? 'Dobitek' : 'Izguba', p: r.p, ret: r.ret })),
      bets,
    };
  };

  Prob.maxRet = function (def) {
    if (!def.game) return 0;
    if (def.game === 'slot') return CFG.PAYTABLES[def.paytable].reduce((m, t) => Math.max(m, t.m), 0);
    return Prob.GAMES[def.game].maxRet;
  };

  CT.Prob = Prob;
})(window.CT);

