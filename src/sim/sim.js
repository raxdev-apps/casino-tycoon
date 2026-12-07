/* =========================================================================
 * CASINO TYCOON — simulacija: čas, igre (verjetnost), delivci, urni obračun
 * Logika ne pozna DOM-a; vizualne in zvočne odzive sporoča prek CT.Events.
 * ========================================================================= */
(function (CT) {
  'use strict';
  const CFG = CT.CFG;
  const U = CT.U;
  const State = CT.State;
  const Prob = CT.Prob;
  const Econ = CT.Econ;
  const G = CT.Guests;
  const Ev = CT.Events;

  const Sim = {};
  const profName = (g) => CFG.PROFILES[g.type].name;

  /** Razlog, zakaj naprava ne deluje ('' = deluje). */
  Sim.reason = function (s, it) {
    const def = CFG.ITEMS[it.type];
    if (!CT.Grid.floorOpen(s, it.floor || 0)) return 'Nadstropje ni dosegljivo (dvigalo)';
    if (it.broken) {
      const b = it.broken;
      if (b.phase === 'repairing') return 'Popravilo v teku (še ' + Math.max(1, Math.ceil(b.repair)) + ' min)';
      if (b.phase === 'queued') return 'Pokvarjeno — čaka prostega hišnega serviserja';
      if (b.inhouse) return 'Pokvarjeno — hišni serviser prihaja';
      return 'Pokvarjeno — serviser ' + (b.phase === 'walking' ? 'prihaja' : 'na poti (~' + Math.max(1, Math.ceil(b.wait)) + ' min)');
    }
    if (def.needsDealer) {
      if (s.unpaid) return 'Neplačane plače — delivci stavkajo';
      const st = it.dealer ? State.staff(s, it.dealer) : null;
      if (!st) return 'Ni delivca';
      if (st.breakLeft > 0) return 'Delivec na odmoru';
    }
    if (def.needsKitchen && !s.d.kitchenOk) return s.unpaid ? 'Kuharji stavkajo' : 'Kuhinja ne deluje (kuhinja + kuhar)';
    if (def.group === 'hotel' && def.seats && !s.d.hotelOk) return s.unpaid ? 'Receptorji stavkajo' : 'Hotel ne deluje (recepcija + receptor)';
    if (def.staffRole) {
      if (s.unpaid) return 'Osebje stavka';
      if (!s.staff.some((x) => x.role === def.staffRole)) return 'Manjka osebje: ' + CFG.STAFF[def.staffRole].name.toLowerCase();
    }
    return '';
  };

  /* ------------------------- Obračun stave ------------------------- */

  function wager(s, it, def, g, amount, payout, label) {
    g.bankroll += payout - amount;
    Econ.book(s, 'bets', amount);
    if (payout > 0) Econ.book(s, 'payouts', -payout);
    const st = it.stats;
    st.rounds++;
    st.handle += amount;
    st.paid += payout;
    st.tHandle += amount;
    st.tPaid += payout;
    st.hourNet += amount - payout;

    if (payout > amount) {
      g.streak = g.streak > 0 ? g.streak + 1 : 1;
      g.wonTotal += payout - amount;
    } else if (payout < amount) {
      g.streak = g.streak < 0 ? g.streak - 1 : -1;
    }
    const mult = payout / amount;
    if (mult >= 15 && payout >= 40) bigWin(s, it, def, g, payout, label);
    else if (mult >= 5) {
      if (!g.bubble) G.bubble(g, '🙂', 1.5);
      if (def.game === 'slot') Ev.emit('slotwin', { item: it, mult, amount: payout });
    }
    if (payout > amount && payout > (s.finance.dayMaxWin || 0)) s.finance.dayMaxWin = payout;
    if (g.streak <= -8 && !g.bubble) G.bubble(g, '😩', 2);

    if (def.needsDealer && g.streak === 5 && amount >= 1000) {
      Econ.log(s, '🔥 ' + profName(g) + ' je na vroči seriji pri mizi ' + def.name + ' (5 zmag zapored).', 'warn');
      G.bubble(g, '🔥', 3);
    }
  }

  function bigWin(s, it, def, g, payout, label) {
    g.mood = Math.min(100, g.mood + 15);
    G.bubble(g, '🎉', 3);
    Ev.emit('bigwin', { item: it, amount: payout, label });
    if (payout > s.stats.biggestWin) {
      s.stats.biggestWin = payout;
      s.stats.biggestWinWhere = def.name;
    }
    if (payout >= CFG.BIGWIN_LOG_MIN) {
      Econ.log(s, U.money(-payout, { sign: true }) + ' ' + (label || 'Big Win') + ' izplačilo na ' + def.name + ' (' + profName(g) + ')', 'loss');
    }
  }

  function jackpot(s, it, def, g, amount) {
    const pool = Math.round(it.pool);
    g.bankroll += pool - amount;
    Econ.book(s, 'bets', amount);
    Econ.book(s, 'jackpot', -pool);
    const st = it.stats;
    st.rounds++;
    st.handle += amount;
    st.paid += pool;
    st.tHandle += amount;
    st.tPaid += pool;
    st.hourNet += amount - pool;
    it.pool = def.jackpot.seed;
    if (pool > (s.finance.dayMaxWin || 0)) s.finance.dayMaxWin = pool;
    g.mood = 100;
    g.wonTotal += pool;
    G.bubble(g, '🤑', 5);
    s.stats.jackpots++;
    if (pool > s.stats.biggestWin) {
      s.stats.biggestWin = pool;
      s.stats.biggestWinWhere = def.name + ' (jackpot)';
    }
    Econ.log(s, '💥 JACKPOT! ' + U.money(-pool, { sign: true }) + ' na ' + def.name + ' (' + profName(g) + ') — sklad ponovno nastavljen na ' + U.money(def.jackpot.seed), 'loss');
    Ev.emit('jackpot', { item: it, amount: pool });
  }

  /* ------------------------- Mrežni jackpot (Titan Millions) ------------------------- */
  const WAP_CITIES = ['Monte Carlu', 'Las Vegasu', 'Macau', 'Limassolu', 'Baden-Badnu', 'Londonu', 'Amsterdamu', 'Atlantic Cityju', 'Novi Gorici', 'Portorožu', 'Dunaju', 'Sanremu'];

  /** Sklad mreže (deljen med vsemi Titan avtomati; hrani se v s.stats). */
  Sim.wapPool = function (s) {
    if (!(s.stats.wapPool > 0)) s.stats.wapPool = CFG.ITEMS.titan.jackpot.seed;
    return s.stats.wapPool;
  };

  /** Zadetek mrežnega jackpota v naši hiši: izplača mreža, hiša dobi slavo. */
  function wapHit(s, it, def, g, amount) {
    const pool = Math.round(Sim.wapPool(s));
    Econ.book(s, 'bets', amount);
    g.bankroll += pool;
    g.mood = 100;
    g.wonTotal += pool;
    G.bubble(g, '🤑', 8);
    it.stats.rounds++;
    it.stats.handle += amount;
    it.stats.tHandle += amount;
    it.stats.hourNet += amount;
    s.stats.jackpots++;
    s.stats.wapHits = (s.stats.wapHits || 0) + 1;
    s.stats.hype = Math.max(s.stats.hype || 0, 72 * 60);
    s.reputation = Math.min(100, s.reputation + 12);
    if (pool > s.stats.biggestWin) { s.stats.biggestWin = pool; s.stats.biggestWinWhere = def.name + ' (mrežni jackpot)'; }
    s.stats.wapPool = def.jackpot.seed;
    Econ.log(s, '🏆 TITAN MILLIONS! Gost (' + profName(g) + ') je zadel ' + U.money(pool) + ' — izplača mreža. Tvoj kazino je na naslovnicah: 3 dni več obiska.', 'win');
    Ev.emit('jackpot', { item: it, amount: pool, network: true });
  }

  /** Vsako uro sklad zraste z vložki drugih kazinojev; občasno ga zadene kdo drug. */
  Sim.wapHourly = function (s) {
    if (!s.items.some((it) => CFG.ITEMS[it.type].jackpot && CFG.ITEMS[it.type].jackpot.network)) return;
    Sim.wapPool(s);
    s.stats.wapPool += U.rand(2500, 9000);
    if (U.rng() < 1 / (24 * 40)) {
      const won = Math.round(s.stats.wapPool);
      s.stats.wapPool = CFG.ITEMS.titan.jackpot.seed;
      Econ.log(s, '📰 Titan Millions je bil zadet v ' + U.pick(WAP_CITIES) + ': ' + U.money(won) + '. Mrežni sklad se začne znova pri ' + U.money(s.stats.wapPool) + '.', 'info');
      Ev.emit('wapReset', { amount: won });
    }
  };

  /* ------------------------- Igralne naprave ------------------------- */

  function processItems(s, gm, gmap) {
    for (const it of s.items) {
      const def = CFG.ITEMS[it.type];
      if (!def.game && !def.service && !def.staffRole && !(def.group === 'hotel' && def.seats)) continue;
      it.status = Sim.reason(s, it);
      if (!def.game) continue;
      it.active = false;
      if (it.status) continue;

      let speed = 1 + 0.05 * (it.level - 1);
      if (def.needsDealer) {
        const st = State.staff(s, it.dealer);
        const tier = CFG.STAFF.dealer.tiers[st.tier];
        speed *= tier.speed * (0.7 + (0.3 * st.energy) / 100);
      }
      const perMin = (60 / def.roundSec) * speed;
      const game = Prob.GAMES[def.game];

      if (def.game === 'slot') {
        const base = def.jackpot ? def.rtp - def.jackpot.contrib : def.rtp;
        const table = Prob.slotTable(def.paytable, base);
        for (let i = 0; i < it.seats.length; i++) {
          const g = it.seats[i] != null ? gmap.get(it.seats[i]) : null;
          if (!g || g.state !== 'play') { it.seatAcc[i] = 0; continue; }
          if (!it.active) it.activeMin = (it.activeMin || 0) + gm;
          it.active = true;
          it.seatAcc[i] += perMin * gm;
          while (it.seatAcc[i] >= 1) {
            it.seatAcc[i] -= 1;
            const amount = G.betFor(g, def);
            if (g.bankroll < amount) { g.broke = true; it.seatAcc[i] = 0; break; }
            if (def.jackpot && def.jackpot.network) {
              const fee = amount * def.jackpot.contrib;
              Econ.book(s, 'network', -fee);
              Sim.wapPool(s);
              s.stats.wapPool += fee * 0.6;
              if (U.rng() < def.jackpot.odds) { wapHit(s, it, def, g, amount); continue; }
            } else if (def.jackpot) {
              it.pool += amount * def.jackpot.contrib;
              if (U.rng() < def.jackpot.odds) { jackpot(s, it, def, g, amount); continue; }
            }
            const tier = Prob.slotSpin(table);
            const pay = tier ? Math.min(amount * tier.m, def.maxWin || Infinity) : 0;
            wager(s, it, def, g, amount, pay, tier ? tier.label : '');
          }
        }
      } else {
        const players = [];
        it.seats.forEach((id) => {
          const g = id != null ? gmap.get(id) : null;
          if (g && g.state === 'play') players.push(g);
        });
        if (!players.length) { it.roundAcc = Math.min(it.roundAcc, 0.5); continue; }
        it.active = true;
        it.roundAcc += perMin * gm;
        it.activeMin = (it.activeMin || 0) + gm;
        while (it.roundAcc >= 1) {
          it.roundAcc -= 1;
          const outcome = game.roll();
          if (outcome !== null) {
            it.last = outcome;
            it.lastClock = s.clock;
          }
          for (const g of players) {
            const amount = G.betFor(g, def);
            if (g.bankroll < amount) { g.broke = true; continue; }
            const bet = game.pickBet(g);
            const ret = game.ret(bet, outcome);
            wager(s, it, def, g, amount, amount * ret, bet.label + (ret > 2 ? ' zadetek' : ''));
          }
          if (def.needsDealer) Ev.emit('chips', { item: it });
        }
      }
    }
  }

  /* ------------------------- Delivci: utrujenost in odmori ------------------------- */

  function processStaff(s, gm) {
    for (const st of s.staff) {
      if (st.role !== 'dealer') continue;
      const tier = CFG.STAFF.dealer.tiers[st.tier];
      if (st.breakLeft > 0) {
        st.breakLeft -= gm;
        st.energy = Math.min(100, st.energy + (gm * 130) / 60);
        if (st.breakLeft <= 0) {
          st.breakLeft = 0;
          const it = State.item(s, st.assigned);
          if (it) Econ.log(s, st.name + ' se je vrnil(a) z odmora — ' + CFG.ITEMS[it.type].name + ' spet deluje.', 'info');
        }
        continue;
      }
      const it = st.assigned ? State.item(s, st.assigned) : null;
      if (it && it.active) st.energy -= (9 * tier.fatigue * gm) / 60;
      else st.energy = Math.min(100, st.energy + ((it ? 6 : 12) * gm) / 60);

      if (it && st.energy < 15) {
        const relief = s.staff.find((x) => x.role === 'dealer' && !x.assigned && x.breakLeft <= 0 && x.energy > 55);
        const name = CFG.ITEMS[it.type].name;
        if (relief) {
          Econ.assign(s, relief.uid, it.uid, true);
          st.breakLeft = 45;
          Econ.log(s, st.name + ' gre na odmor, ' + relief.name + ' prevzame mizo ' + name + '.', 'info');
        } else {
          st.breakLeft = 45;
          Econ.log(s, 'Delivec ' + st.name + ' (' + name + ') je izčrpan in gre na 45-min odmor — miza stoji. Rezervni delivec bi pomagal.', 'warn');
        }
      }
    }
  }

  /* ------------------------- Glavni korak ------------------------- */

  /** Napreduje simulacijo za gm igralnih minut. */
  Sim.step = function (s, gm) {
    if (s.gameOver) return;
    const prevHour = Math.floor(s.clock / 60);
    const prevClock = s.clock;
    s.clock += gm;

    G.spawnTick(s, gm);
    const gmap = new Map();
    for (const g of s.guests) gmap.set(g.id, g);
    for (let i = 0; i < s.guests.length; i++) G.update(s, s.guests[i], gm);
    s.guests = s.guests.filter((g) => g.state !== 'gone');

    processItems(s, gm, gmap);
    processStaff(s, gm);
    CT.Maint.tick(s, gm);
    CT.Staff.tick(s, gm);
    if (CT.Arena) CT.Arena.tick(s, gm, prevClock);
    if (CT.Venue) CT.Venue.tick(s, gm, prevClock);
    Econ.ensureLiquidity(s);

    const hour = Math.floor(s.clock / 60);
    if (hour !== prevHour) {
      CT.Maint.hourly(s);
      Sim.wapHourly(s);
      if (CT.Sites) CT.Sites.hourly(s);
      if (CT.Venue) CT.Venue.hourlyIncidents(s);
      if (s.stats.hype > 0) s.stats.hype = Math.max(0, s.stats.hype - 60);
      Econ.hourly(s, hour % 24);
    }
  };

  CT.Sim = Sim;
})(window.CT);

