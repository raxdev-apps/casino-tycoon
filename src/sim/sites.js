/* =========================================================================
 * CASINO TYCOON — lokacije (v3.7)
 * Ko dosežeš raven 5, lahko kupiš novo lokacijo (Las Vegas, Macau, Dubaj):
 * eno veliko nadstropje, 10× več prostora. Aktivna lokacija živi v s.zones /
 * s.items / s.staff (kot doslej); vse ostale so shranjene v s.sites[id].slice
 * in prinašajo pasivni dohodek, dokler jih redno ne obiščeš ali vzdržuješ.
 * Gotovina, dolg, ugled, ura in mrežni jackpot so skupni vsem lokacijam.
 * ========================================================================= */
(function (CT) {
  'use strict';
  const CFG = CT.CFG;
  const U = CT.U;
  const Grid = CT.Grid;
  const State = CT.State;
  const Ev = CT.Events;

  const Sites = {};

  /** Definicija lokacije (matični resort ali velika lokacija). */
  Sites.def = (id) => (id === 'base' ? CFG.SITE_BASE : CFG.SITE_DEFS[id]);
  Sites.name = (id) => (Sites.def(id) ? Sites.def(id).name : id);

  /** Vpiše tloris, cone, nadstropja in vhod lokacije v globalno konfiguracijo (render in mreža se osvežita). */
  Sites.applyConfig = function (id) {
    const def = Sites.def(id);
    CFG.MAP_W = def.map.w;
    CFG.MAP_H = def.map.h;
    CFG.ENTRANCE = def.entrance;
    CFG.ELEVATOR = def.elevator;
    CFG.FLOORS.splice(0, CFG.FLOORS.length, ...def.floors);
    CFG.ZONES.splice(0, CFG.ZONES.length, ...def.zones);
    Grid.rebuild();
    if (CT.Sprites && CT.Sprites.setMap) CT.Sprites.setMap();
    if (CT.Render && CT.Render.setMap) CT.Render.setMap();
  };

  /** Nastavi lokacije v stanju (novo stanje: samo matični resort). */
  Sites.init = function (s) {
    s.loc = 'base';
    s.sites = { base: { id: 'base', since: 0, visit: 0, ema: 0, prestige: 0, assets: 0, zoneVal: 0, fixed: 0, manager: false, slice: null } };
    s.siteEma = 0;
  };

  Sites.has = (s, id) => !!(s.sites && s.sites[id]);
  Sites.count = (s) => (s.sites ? Object.keys(s.sites).length : 1);
  Sites.unlocked = (s) => State.unlockLevel(s) >= CFG.SITE_MIN_LEVEL;

  /** Cena zakupljenih con aktivne lokacije (osnova za prodajno vrednost). */
  function zoneValue(s) {
    let v = 0;
    s.zones.forEach((id) => { const z = Grid.zoneById(id); if (z) v += z.cost; });
    return v;
  }

  /** Posodobi zapis aktivne lokacije z živimi podatki. */
  Sites.snapshotActive = function (s) {
    const rec = s.sites[s.loc];
    const d = s.d;
    rec.ema = s.siteEma || 0;
    rec.prestige = Math.max(0, d.prestige - (d.pSites || 0));
    rec.assets = d.assets - (d.otherAssets || 0);
    rec.zoneVal = zoneValue(s);
    rec.fixed = d.rent + d.upkeep + d.wages + (rec.manager ? CFG.SITE_MANAGER_WAGE : 0);
    return rec;
  };

  /** Seštevek prestiža in vrednosti opreme neaktivnih lokacij (kliče State.derive). */
  Sites.others = function (s) {
    const o = { prestige: 0, assets: 0 };
    if (!s.sites) return o;
    Object.keys(s.sites).forEach((id) => {
      if (id === s.loc) return;
      o.prestige += s.sites[id].prestige || 0;
      o.assets += s.sites[id].assets || 0;
    });
    return o;
  };

  /** Dni od zadnjega obiska (aktivna lokacija = 0). */
  Sites.neglectDays = (s, rec) => (rec.id === s.loc ? 0 : Math.max(0, (s.clock - rec.visit) / 1440));

  /** Učinkovitost neaktivne lokacije: brez upravnika pada hitro, z njim počasi in ne pod 80 %. */
  Sites.efficiency = function (s, rec) {
    const days = Sites.neglectDays(s, rec);
    return rec.manager ? Math.max(0.8, 1 - 0.012 * days) : Math.max(0.4, 1 - 0.035 * days);
  };

  /** Predviden dobiček na uro za neaktivno lokacijo (po stroških). */
  Sites.passiveRate = function (s, rec) {
    const ema = Math.max(0, rec.ema || 0);
    // vodenje na daljavo prinese ~60 % tistega, kar lokacija zasluži pod tvojim nadzorom
    return ema * CFG.SITE_PASSIVE * Sites.efficiency(s, rec) - (rec.manager ? CFG.SITE_MANAGER_WAGE : 0);
  };

  /** Prodajna vrednost: oprema + del zemljišča + del cene lokacije + 5 dni dobička. */
  Sites.saleValue = function (s, id) {
    const rec = id === s.loc ? Sites.snapshotActive(s) : s.sites[id];
    const def = Sites.def(id);
    const goodwill = Math.max(0, rec.ema || 0) * 24 * 5;
    const base = def.price ? def.price * 0.5 : 0;
    return Math.round((rec.assets + rec.zoneVal * 0.6 + goodwill + base) / 1000) * 1000;
  };

  /** Urni donos neaktivnih lokacij (kliče Sim.step ob zamenjavi ure, pred Econ.hourly). */
  Sites.hourly = function (s) {
    s._passH = 0;
    if (!s.sites) return;
    Object.keys(s.sites).forEach((id) => {
      if (id === s.loc) return;
      const rec = s.sites[id];
      const net = Sites.passiveRate(s, rec);
      CT.Econ.book(s, 'passive', net);
      s._passH += net;
      rec.earned = (rec.earned || 0) + net;
      // opozorilo, ko se lokacija ponuja zanemarjena
      const days = Sites.neglectDays(s, rec);
      if (!rec.manager && days >= 6 && !(rec.warned >= 6) ) {
        rec.warned = 6;
        CT.Econ.log(s, '⚠️ ' + Sites.name(id) + ': opremi in gostom manjka pozornosti (' + Math.floor(days) + ' dni brez obiska) — donos pada. Obišči jo ali pošlji vzdrževalno ekipo.', 'warn');
      }
    });
  };

  /** Pošlje vzdrževalno ekipo na neaktivno lokacijo: dan obratovalnih stroškov, obisk se šteje kot opravljen. */
  Sites.crewCost = (rec) => Math.max(25000, Math.round((rec.fixed || 0) * 24));
  Sites.sendCrew = function (s, id) {
    const rec = s.sites[id];
    if (!rec || id === s.loc) return { ok: false, reason: 'Lokacijo lahko vzdržuješ le na daljavo.' };
    const cost = Sites.crewCost(rec);
    if (s.cash < cost) return { ok: false, reason: 'Premalo gotovine (' + U.money(cost) + ')' };
    CT.Econ.book(s, 'repairs', -cost);
    rec.visit = s.clock;
    rec.warned = 0;
    CT.Econ.log(s, '🛠️ Vzdrževalna ekipa je obnovila ' + Sites.name(id) + ' (' + U.money(-cost, { sign: true }) + '). Donos je spet 100 %.', 'buy');
    Ev.emit('sound', 'levelup');
    return { ok: true };
  };

  /** Najame ali odpusti upravnika lokacije (stalen strošek, a donos ostane nad 80 %). */
  Sites.toggleManager = function (s, id) {
    const rec = s.sites[id];
    if (!rec) return { ok: false, reason: 'Ni te lokacije' };
    rec.manager = !rec.manager;
    if (rec.manager && id !== s.loc) rec.visit = s.clock;
    CT.Econ.log(s, rec.manager
      ? '🤵 Za ' + Sites.name(id) + ' je najet upravnik (' + U.money(CFG.SITE_MANAGER_WAGE) + '/uro). Donos ostane nad 80 %.'
      : '🤵 Upravnik lokacije ' + Sites.name(id) + ' je odpuščen.', 'info');
    State.derive(s);
    return { ok: true };
  };

  /* ------------------------- preklop ------------------------- */

  function parkActive(s) {
    const rec = Sites.snapshotActive(s);
    rec.slice = { zones: s.zones, items: s.items, staff: s.staff, tiles: s.tiles || {}, spawnAcc: s.spawnAcc };
    rec.visit = s.clock;
    // dinamika, vezana na goste, se ne prenaša
    s.items.forEach((it) => {
      State.hydrate(it);
      // prekinjena popravila hišnih serviserjev se vrnejo v vrsto (kot pri nalaganju)
      if (it.broken && it.broken.inhouse && it.broken.phase !== 'queued') { it.broken.phase = 'queued'; it.broken.techUid = null; }
    });
    s.staff.forEach((st) => { st.npc = null; st.job = null; });
    s.guests = [];
  }

  /** Potuj na drugo lokacijo (takojšen preklop). */
  Sites.switchTo = function (s, id) {
    if (!s.sites[id] || id === s.loc) return { ok: false, reason: '' };
    parkActive(s);
    const rec = s.sites[id];
    const sl = rec.slice || { zones: [], items: [], staff: [], tiles: {}, spawnAcc: 0 };
    s.zones = sl.zones;
    s.items = sl.items;
    s.staff = sl.staff;
    s.tiles = sl.tiles;
    s.spawnAcc = sl.spawnAcc || 0;
    rec.slice = null;
    rec.visit = s.clock;
    rec.warned = 0;
    s.loc = id;
    s.siteEma = rec.ema || 0;
    s.guests = [];
    s._itemMap = null;
    Sites.applyConfig(id);
    s._gridVer++;
    s._tileVer = (s._tileVer || 0) + 1;
    s._walk = null;
    s.items.forEach((it) => State.hydrate(it));
    State.derive(s);
    Ev.emit('siteSwitch', { id });
    return { ok: true };
  };

  /* ------------------------- nakup in prodaja ------------------------- */

  /** Prazna lokacija z glavno dvorano. */
  function emptySlice(id) {
    const def = Sites.def(id);
    const first = def.zones.find((z) => z.cost === 0);
    return { zones: [first.id], items: [], staff: [], tiles: {}, spawnAcc: 0 };
  }

  /** Brezplačen začetni paket: vrste sadnih avtomatov in rastlin, da dvorana ne zija prazna. */
  function placeStarter(s) {
    const placed = [];
    const tryPlace = (type, x, y, rot) => {
      const chk = Grid.canPlace(s, type, x, y, rot, null, 0);
      if (!chk.ok) return false;
      const it = State.newItem(s, type, x, y, rot, 0);
      it.spent = 0;
      s.items.push(it);
      s._gridVer++;
      placed.push(it);
      return true;
    };
    // dve vrsti avtomatov, obrnjenih proti jugu, z razmikom za prehod
    [38, 42].forEach((y) => { for (let x = 19; x <= 35; x += 2) if (x !== 27 || y !== 38) tryPlace('retro', x, y, 0); });
    [[17, 37], [38, 37], [17, 45], [38, 45]].forEach((p) => tryPlace('plant', p[0], p[1], 0));
    State.derive(s);
    return placed.length;
  }

  Sites.canBuy = function (s, id) {
    const def = CFG.SITE_DEFS[id];
    if (!def) return { ok: false, reason: 'Neznana lokacija' };
    if (Sites.has(s, id)) return { ok: false, reason: 'Že v lasti' };
    if (!Sites.unlocked(s)) return { ok: false, reason: 'Zahteva raven ' + CFG.SITE_MIN_LEVEL };
    // v5.4: lokacija se odpre šele z zadostnim ugledom (prestiž vseh lokacij skupaj), ne samo z denarjem
    if (def.minPrestige && (s.d.prestige || 0) < def.minPrestige) return { ok: false, reason: 'Zahteva ugled ' + U.num(def.minPrestige) + ' (zdaj ' + U.num(s.d.prestige || 0) + ')' };
    if (s.cash < def.price) return { ok: false, reason: 'Premalo gotovine (' + U.money(def.price) + ')' };
    return { ok: true, reason: '' };
  };

  /** Kupi lokacijo in odpotuj tja. Začetni paket je brezplačen. */
  Sites.buy = function (s, id) {
    const c = Sites.canBuy(s, id);
    if (!c.ok) return c;
    const def = CFG.SITE_DEFS[id];
    CT.Econ.book(s, 'capex', -def.price);
    s.sites[id] = { id, since: s.clock, visit: s.clock, ema: 0, prestige: 0, assets: 0, zoneVal: 0, fixed: 0, manager: false, slice: emptySlice(id) };
    Sites.switchTo(s, id);
    const n = placeStarter(s);
    CT.Econ.log(s, '🌍 Kupljena nova lokacija: ' + def.name + ' za ' + U.money(-def.price, { sign: true }) + '. Dobrodošel, direktor! Začetni paket: ' + n + ' sadnih avtomatov in rastlin.', 'win');
    Ev.emit('sound', 'levelup');
    Ev.emit('siteBought', { id });
    return { ok: true };
  };

  /** Prodaj lokacijo. Zadnje lokacije ni mogoče prodati. */
  Sites.sell = function (s, id) {
    if (!s.sites[id]) return { ok: false, reason: 'Ni te lokacije' };
    if (Sites.count(s) < 2) return { ok: false, reason: 'Zadnje lokacije ne moreš prodati.' };
    const value = Sites.saleValue(s, id);
    const name = Sites.name(id);
    if (id === s.loc) {
      const other = Object.keys(s.sites).find((k) => k !== id);
      Sites.switchTo(s, other);
    }
    delete s.sites[id];
    CT.Econ.book(s, 'sales', value);
    State.derive(s);
    CT.Econ.log(s, '🏷️ Prodana lokacija ' + name + ' za ' + U.money(value, { sign: true }) + '.', 'sell');
    Ev.emit('sound', 'coin');
    Ev.emit('siteSold', { id });
    return { ok: true, value };
  };

  /** Prilagoditve prihoda gostov na aktivni lokaciji (bogatejši trgi). */
  Sites.mods = function (s) {
    const def = Sites.def(s.loc) || {};
    return { traffic: def.traffic || 1, vip: def.vip || 1, whale: def.whale || 1, bank: def.bank || 1 };
  };

  CT.Sites = Sites;
})(window.CT);

