/* =========================================================================
 * CASINO TYCOON v5.4 — finance: mesečni seštevki po skupinah
 * Ob koncu vsakega igralnega dne se dan razdeli po skupinah (avtomati, ETG,
 * live casino, ultra, gostinstvo, hotel, suite, wellness in šport, prireditve)
 * in vrstah stroškov ter prišteje k mesecu (po resortih). Shranjujejo se samo
 * seštevki: zadnjih 24 mesecev podrobno, starejši združeni po letih.
 * Ob obratu meseca odda dogodek 'monthEnd' (poročilo direktorju).
 * ========================================================================= */
(function (CT) {
  'use strict';
  const CFG = CT.CFG;
  const U = CT.U;
  const Ev = CT.Events;

  const F = {};

  F.GROUPS = [
    { id: 'slots', name: 'Avtomati', color: '#f5c56b' },
    { id: 'ultra', name: 'Ultra', color: '#ff7a59' },
    { id: 'etg', name: 'ETG', color: '#5ad1ff' },
    { id: 'live', name: 'Live casino', color: '#2ecc71' },
    { id: 'food', name: 'Gostinstvo', color: '#c084fc' },
    { id: 'hotel', name: 'Hotel', color: '#60a5fa' },
    { id: 'suites', name: 'Suite', color: '#a5b4fc' },
    { id: 'wellness', name: 'Wellness in šport', color: '#34d399' },
    { id: 'events', name: 'Prireditve', color: '#f472b6' },
    { id: 'passive', name: 'Druge lokacije', color: '#94a3b8' },
    { id: 'other', name: 'Ostalo', color: '#64748b' },
  ];
  F.GROUP = {};
  F.GROUPS.forEach((g) => { F.GROUP[g.id] = g; });
  // stroški (ledger kategorije); jackpoti so ločena vrstica
  F.COSTS = ['jackpot', 'network', 'wages', 'hire', 'upkeep', 'repairs', 'rent', 'interest', 'incidents', 'artists'];
  F.COST_NAMES = { jackpot: 'Jackpoti', network: 'Jackpot mreža', wages: 'Plače', hire: 'Zaposlovanje', upkeep: 'Vzdrževanje', repairs: 'Popravila', rent: 'Najem', interest: 'Obresti', incidents: 'Incidenti in škoda', artists: 'Gaže izvajalcev' };

  /** Skupina naprave. */
  F.groupOf = function (def) {
    if (!def) return 'other';
    if (def.cat === 'ultra') return 'ultra';
    if (def.group === 'slots') return 'slots';
    if (def.group === 'etg' || def.group === 'roulette') return 'etg';
    if (def.group === 'live') return 'live';
    if (def.cat === 'suite') return 'suites';
    if (def.group === 'hotel') return 'hotel';
    if (def.group === 'wellness' || def.group === 'arena') return 'wellness';
    if (def.cat === 'dining' || def.cat === 'lounge' || def.service === 'smoke' || def.service === 'drink' || def.service === 'meal' || def.service === 'rest') return 'food';
    return 'other';
  };

  F.monthKey = function (day) {
    const d = U.gameDate(day);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  };
  F.monthName = function (key) {
    const [y, m] = key.split('-').map(Number);
    const dt = new Date(y, m - 1, 15);
    const n = dt.toLocaleDateString(CT.LANG === 'en' ? 'en-GB' : 'sl-SI', { month: 'long', year: 'numeric' });
    return n.charAt(0).toUpperCase() + n.slice(1);
  };
  F.monthShort = function (key) {
    const [y, m] = key.split('-').map(Number);
    return new Date(y, m - 1, 15).toLocaleDateString(CT.LANG === 'en' ? 'en-GB' : 'sl-SI', { month: 'short' }).replace('.', '');
  };

  function store(s) {
    const f = s.finance;
    if (!f.months) f.months = {};
    if (!f.years) f.years = {};
    return f;
  }

  /** Razdelitev enega dne (zaključenega ali tekočega) po skupinah in stroških. */
  F.splitDay = function (s, ledger) {
    const r = {}, c = {};
    let ops = 0;
    Object.keys(ledger).forEach((k) => { if (CFG.CAPEX_CATS.indexOf(k) < 0) ops += ledger[k] || 0; });
    const items = {};
    s.items.forEach((it) => {
      const def = CFG.ITEMS[it.type];
      const st = it.stats || {};
      const net = (st.tHandle || 0) - (st.tPaid || 0) + (st.tRev || 0);
      if (!net) return;
      const g = F.groupOf(def);
      r[g] = (r[g] || 0) + net;
      if (def.game || def.service || def.group === 'hotel') items[it.uid] = [it.type, Math.round(net)];
    });
    // jackpoti so že v izplačilih naprav: vrnemo jih skupini in jih pokažemo kot ločen strošek
    const jp = ledger.jackpot || 0;
    if (jp) r.slots = (r.slots || 0) - jp;
    r.events = (r.events || 0) + (ledger.events || 0);
    r.passive = (r.passive || 0) + (ledger.passive || 0);
    F.COSTS.forEach((k) => { if (ledger[k]) c[k] = ledger[k]; });
    let sumR = 0, sumC = 0;
    Object.keys(r).forEach((k) => (sumR += r[k]));
    Object.keys(c).forEach((k) => (sumC += c[k]));
    // uskladitev: kar ostane (bankomat, natakarji, surovine …), gre v »Ostalo«, da se dobiček ujema z blagajno
    const other = ops - sumR - sumC;
    if (Math.abs(other) >= 1) r.other = (r.other || 0) + other;
    return { r, c, ops, items };
  };

  function addTo(rec, part) {
    Object.keys(part.r).forEach((k) => { rec.r[k] = Math.round((rec.r[k] || 0) + part.r[k]); });
    Object.keys(part.c).forEach((k) => { rec.c[k] = Math.round((rec.c[k] || 0) + part.c[k]); });
    rec.ops = Math.round((rec.ops || 0) + part.ops);
    rec.d = (rec.d || 0) + 1;
    Object.keys(part.items).forEach((uid) => {
      const v = part.items[uid];
      const e = rec.it[uid];
      if (e) e[1] += v[1]; else rec.it[uid] = [v[0], v[1]];
    });
  }

  /** Zaključi dan (klic pred ponastavitvijo dnevnih števcev naprav). */
  F.closeDay = function (s, day) {
    const f = store(s);
    const key = F.monthKey(day);
    const m = f.months[key] || (f.months[key] = { L: {} });
    const loc = s.loc || 'base';
    const rec = m.L[loc] || (m.L[loc] = { r: {}, c: {}, ops: 0, d: 0, it: {} });
    addTo(rec, F.splitDay(s, s.finance.today));
    if (F.monthKey(day + 1) !== key) {
      F.trimMonth(m);
      F.compact(s);
      Ev.emit('monthEnd', { key, day });
    }
  };

  /** Ob koncu meseca ostane le 8 najboljših in 8 najslabših naprav na resort. */
  F.trimMonth = function (m) {
    Object.values(m.L).forEach((rec) => {
      const arr = Object.entries(rec.it).sort((a, b) => b[1][1] - a[1][1]);
      if (arr.length <= 16) return;
      const keep = arr.slice(0, 8).concat(arr.slice(-8));
      rec.it = {};
      keep.forEach(([k, v]) => { rec.it[k] = v; });
    });
  };

  /** Starejši od 24 mesecev se združijo po letih (samo prihodek, stroški, dobiček). */
  F.compact = function (s) {
    const f = store(s);
    const keys = Object.keys(f.months).sort();
    while (keys.length > 24) {
      const k = keys.shift();
      const t = F.total(s, k, 'all');
      const y = k.slice(0, 4);
      const e = f.years[y] || (f.years[y] = { rev: 0, cost: 0, ops: 0 });
      e.rev += Math.round(t.rev); e.cost += Math.round(t.cost); e.ops += Math.round(t.ops);
      delete f.months[k];
    }
  };

  /** Seznam mesecev (najstarejši najprej), vključno s tekočim. */
  F.keys = function (s) {
    const f = store(s);
    const cur = F.monthKey(U.dayOf(s.clock));
    const ks = Object.keys(f.months);
    if (ks.indexOf(cur) < 0) ks.push(cur);
    return ks.sort();
  };

  /** Seštevki meseca za resort (ali 'all'); tekoči mesec vključi današnji dan v teku. */
  F.total = function (s, key, loc) {
    const f = store(s);
    const m = f.months[key];
    const out = { r: {}, c: {}, ops: 0, d: 0, it: [], rev: 0, cost: 0, live: false };
    const add = (rec, lc) => {
      Object.keys(rec.r).forEach((k) => (out.r[k] = (out.r[k] || 0) + rec.r[k]));
      Object.keys(rec.c).forEach((k) => (out.c[k] = (out.c[k] || 0) + rec.c[k]));
      out.ops += rec.ops || 0;
      out.d = Math.max(out.d, rec.d || 0);
      Object.keys(rec.it || {}).forEach((uid) => out.it.push({ loc: lc, uid: +uid, type: rec.it[uid][0], net: rec.it[uid][1] }));
    };
    if (m) Object.keys(m.L).forEach((lc) => { if (loc === 'all' || lc === loc) add(m.L[lc], lc); });
    if (key === F.monthKey(U.dayOf(s.clock)) && (loc === 'all' || loc === (s.loc || 'base'))) {
      const part = F.splitDay(s, s.finance.today);
      const rec = { r: part.r, c: part.c, ops: part.ops, d: (out.d || 0) + 1, it: {} };
      add(rec, s.loc || 'base');
      // današnji neto naprav prištejemo k mesečnim
      Object.keys(part.items).forEach((uid) => {
        const e = out.it.find((x) => x.uid === +uid && x.loc === (s.loc || 'base'));
        if (e) e.net += part.items[uid][1];
        else out.it.push({ loc: s.loc || 'base', uid: +uid, type: part.items[uid][0], net: part.items[uid][1] });
      });
      out.live = true;
    }
    Object.keys(out.c).forEach((k) => (out.cost += out.c[k]));
    out.rev = out.ops - out.cost;
    return out;
  };

  /** Resorti, ki se pojavijo v mesečnih zapisih. */
  F.locs = function (s) {
    const f = store(s);
    const set = new Set([s.loc || 'base']);
    Object.values(f.months).forEach((m) => Object.keys(m.L).forEach((l) => set.add(l)));
    return [...set];
  };

  // zaključevanje dni: pred ponastavitvijo števcev naprav
  const baseRoll = CT.Econ.dayRollover;
  CT.Econ.dayRollover = function (s) {
    try { F.closeDay(s, Math.floor((s.clock - 1) / 1440) + 1); } catch (e) { try { console.error('finance', e); } catch (e2) { /* */ } }
    return baseRoll.call(CT.Econ, s);
  };

  CT.Finance = F;
})(window.CT);
