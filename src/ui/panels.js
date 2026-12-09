/* =========================================================================
 * CASINO TYCOON — vsebina menijev (naprave, prostor, osebje, resort),
 * inšpektor izbrane naprave in povezava gumbov z akcijami igre.
 * ========================================================================= */
(function (CT) {
  'use strict';
  const CFG = CT.CFG;
  const U = CT.U;
  const UI = CT.UI;
  const State = CT.State;
  const Econ = CT.Econ;
  const Grid = CT.Grid;
  const Prob = CT.Prob;

  const esc = U.esc;

  /* ------------------------- Kartice naprav ------------------------- */

  /** Zanesljivost kot 1–5 zvezdic (manj okvar = več zvezdic). */
  UI.reliability = function (def) {
    const m = def.breakMul || 1;
    const n = m <= 0.45 ? 5 : m <= 0.8 ? 4 : m <= 1.05 ? 3 : m <= 1.5 ? 2 : 1;
    return '<span style="color:#ffd86b">' + '★'.repeat(n) + '</span><span style="opacity:.35">' + '★'.repeat(5 - n) + '</span>';
  };

  /** Ali ima igralec zakupljeno cono, kamor sme postaviti to napravo? */
  UI.zoneFor = function (s, type) {
    const def = CFG.ITEMS[type];
    const kinds = def.zones;
    const ok = s.zones.some((id) => { const z = CT.Grid.zoneById(id); return !kinds || kinds.indexOf(z.kind) >= 0; });
    if (ok) return { ok: true };
    const lvl = State.unlockLevel(s);
    const cand = CFG.ZONES.filter((z) => (!kinds || kinds.indexOf(z.kind) >= 0) && s.zones.indexOf(z.id) < 0)
      .sort((a, b) => a.level - b.level || a.cost - b.cost);
    const first = cand.find((z) => z.level <= lvl) || cand[0];
    return { ok: false, zone: first, names: cand.slice(0, 2).map((z) => z.name) };
  };

  function itemCard(s, type, activeType) {
    const def = CFG.ITEMS[type];
    const lvl = State.unlockLevel(s);
    const locked = def.level > lvl;
    const poor = s.cash < def.cost;
    const info = Prob.info(def);
    let meta1 = '';
    if (info) {
      const edge = info.edgeMin === info.edgeMax ? U.pct(info.edgeMin, 2) : U.pct(info.edgeMin, 1) + '–' + U.pct(info.edgeMax, 1);
      meta1 = 'Prednost ' + edge + ' · ' + info.vol.split(' ')[0] + ' vol. · ' + U.money(def.minBet) + '–' + U.money(def.maxBet);
    } else if (def.service) {
      const SV = { meal: 'Obrok', drink: 'Pijača', swim: 'Kopanje', sun: 'Ležalnik', spa: 'Spa tretma', rest: 'Počitek', wc: 'Sanitarije', cash: 'Gotovina' };
      const price = def.spend ? ' ' + U.money(def.spend[0]) + '–' + U.money(def.spend[1]) : def.fee ? ' · provizija ' + U.money(def.fee[0]) + ' + ' + U.pct(def.fee[1], 0) : ' · brezplačno za goste';
      meta1 = (SV[def.service] || 'Storitev') + price + (def.dur ? ' · ' + def.dur + ' min' : '');
    } else if (def.nightly) {
      meta1 = 'Nočitev ' + U.money(def.nightly) + ' · privabi ' + (type === 'suite' ? 'VIP kite' : 'High Rollerje');
    } else if (def.staffRole) {
      meta1 = 'Potrebuje: ' + CFG.STAFF[def.staffRole].name.toLowerCase();
    } else if (def.mood) {
      meta1 = 'Prestiž +' + def.prestige + ' · razpoloženje v coni';
    }
    let extra = def.needsDealer ? ' · <b style="color:var(--pink)">potrebuje delivca</b>' : '';
    if (def.brand) extra += '<br>' + esc(def.brand) + ' · zanesljivost ' + UI.reliability(def);
    const meta2 = def.size[0] + '×' + def.size[1] + ' polj' + (def.seats ? ' · ' + def.seats + ' mest' : '') + ' · ' + U.money(def.upkeep) + '/uro' + extra;
    const tagCls = def.group === 'live' ? 'tag live' : def.cat === 'ultra' || def.cat === 'slot3' || def.tier >= 4 ? 'tag gold' : 'tag';
    const zf = locked ? { ok: true } : UI.zoneFor(s, type);
    const need = !zf.ok ? '<div class="card-need">🗺️ Najprej zakupi prostor: <b>' + esc(zf.names.join(' ali ')) + '</b></div>' : '';
    const act = ' data-action="build" data-type="' + type + '"';
    const cta = locked ? '<span class="cta lockd">🔒 Raven ' + def.level + '</span>'
      : !zf.ok ? '<button class="cta zone"' + act + '>Zakupi prostor</button>'
      : poor ? '<button class="cta poor"' + act + '>Premalo denarja</button>'
      : '<button class="cta"' + act + '>' + (activeType === type ? 'Postavljaš …' : 'Kupi') + '</button>';
    // izbira samo z gumbom na desni: dotik kartice (drsenje po seznamu) ničesar ne izbere
    const st = UI.starsOf ? UI.starsOf(def) : 0;
    const stars = st ? '<span class="stars s' + st + '" title="' + st + '★">' + '★'.repeat(st) + '</span>' : '';
    const q = (def.name + ' ' + (def.brand || '') + ' ' + (def.tierName || '')).toLowerCase();
    return '<div class="card' + (locked ? ' locked' : '') + (poor && !locked ? ' poor' : '') + (!zf.ok ? ' needzone' : '') + (activeType === type ? ' active' : '') + (st ? ' st' + st : '') + '" data-q="' + esc(q) + '" data-card="' + type + '" title="' + esc(def.desc) + '">' +
      '<img alt="" src="' + CT.Render.icon(type) + '">' +
      '<div><div class="card-title">' + esc(def.name) + ' <span class="' + tagCls + '">' + esc(def.tierName) + '</span>' + stars + '</div>' +
      '<div class="card-meta">' + meta1 + '</div><div class="card-meta">' + meta2 + '</div>' + need + '</div>' +
      '<div class="card-price"><b>' + U.money(def.cost) + '</b>' + cta + '</div></div>';
  }

  UI.cardsFor = (s, g, a) => cardsFor(s, g, a);
  UI.itemCard = (s, t, a) => itemCard(s, t, a);
  function cardsFor(s, group, activeType) {
    return Object.keys(CFG.ITEMS).filter((k) => CFG.ITEMS[k].group === group).map((k) => itemCard(s, k, activeType)).join('');
  }

  UI.panels.build = {
    title: 'Nakup naprav',
    html(s, ui) {
      const active = ui.game.ghost && !ui.game.moving ? ui.game.ghost.type : null;
      const cnt = (g) => (g === 'tiles' ? 0 : Object.keys(CFG.ITEMS).filter((k) => CFG.ITEMS[k].group === g).length);
      const tabs = CFG.GROUPS.map((g) => '<button data-action="tab" data-tab="' + g.id + '" class="' + (ui.buildTab === g.id ? 'on' : '') + '">' + g.name + (cnt(g.id) ? ' <i class="tab-n">' + cnt(g.id) + '</i>' : '') + '</button>').join('');
      const notes = {
        slots: 'Avtomati so hitri in preprosti. Višji razred = višje stave in volatilnost: večji promet, a tudi boleči Big Win izplačili.',
        roulette: 'Avtomatske rulete od osnovne GoldSpin do lesene Royal Oak. Dražji razred = več terminalov, višji limiti, privlačnejša podoba in bistveno manj okvar.',
        etg: 'Elektronske igre (ETG) ne potrebujejo delivca: več mest na enoti, nizki stroški dela, višja začetna investicija.',
        live: 'Live mize prinašajo prestiž in bogatejše goste, a delujejo le z dodeljenim delivcem (meni Osebje).',
        decor: 'Dekor dviguje prestiž in razpoloženje gostov v isti coni.',
        service: 'Storitve zadržijo goste dlje: bar (baza za natakarje), bistro za lačne, lounge za utrujene, WC je nujen, bankomat in blagajna vrneta goste z novim denarjem k igram. Okrogel bar sprejme 12 gostov, kadilnica pa zadrži kadilce (~28 % gostov), ki bi sicer prej odšli.',
        arena: 'Športna arena v 3. nadstropju (raven 4): veliko LED platno za prenose tekem, športni terminali in VIP fotelji. Postaviš lahko tudi vse avtomate in rulete — premakni stare iz pritličja (Premakni → zamenjaj nadstropje). Tekme: med tednom 18:30 in 20:45, ob vikendih tudi 15:00.',
        show: 'Oder: vsak petek in soboto ob 21:00 ti upravnik izbere nastop (3 ponudbe z malim odrom, 5 z velikim). Gaža se plača ob začetku, vstopnice se zaračunavajo med prireditvijo. Razsvetljava (do 5 kosov) poveča prihodek, gala mize podvojijo promet obrokov med gala večerjo.',
        tiles: 'Tla: izberi vzorec in klikni ali povleci po zakupljenih poljih. Lepša tla dvignejo razpoloženje in prestiž.',
      };
      const floorNote = '<p class="note">Postavljaš v: <b>' + esc(CFG.FLOORS[ui.game.viewFloor].name) + '</b> (nadstropje zamenjaš ' + (UI.mobile ? 'z gumbi nadstropij ob desnem robu' : 'levo spodaj') + ').</p>';
      const body = ui.buildTab === 'tiles' && UI.tilesHtml ? UI.tilesHtml(s, ui) : UI.buildBody ? UI.buildBody(s, ui, active) : cardsFor(s, ui.buildTab, active);
      const tools = ui.buildTab !== 'tiles' && UI.buildTools ? UI.buildTools(s, ui) : '';
      return '<div class="build-head"><div class="tabs">' + tabs + '</div>' + tools + '</div><p class="note build-note">' + notes[ui.buildTab] + '</p>' + floorNote + body;
    },
  };

  /* ------------------------- Tla ------------------------- */

  UI.tilesHtml = function (s, ui) {
    const sel = ui.game.paint;
    const count = s.tiles ? Object.keys(s.tiles).length : 0;
    return '<p class="note">Položenih polj: ' + count + ' · prestiž od tal +' + (s.d.tilePrestige || 0).toFixed(1).replace('.', ',') + '</p>' +
      CFG.TILES.map((t) => '<div class="card' + (sel === t.id ? ' active' : '') + (s.cash < t.cost ? ' poor' : '') + '">' +
        '<img alt="" src="' + CT.Tiles.swatch(t.id) + '"><div><div class="card-title">' + esc(t.name) + '</div>' +
        '<div class="card-meta">' + (t.id === 'erase' ? 'Vrne privzeta tla cone (brez vračila denarja)' : 'Prestiž +' + t.prestige.toFixed(2).replace('.', ',') + ' na polje · boljše razpoloženje v coni') + '</div>' +
        '<div class="card-meta">Po izbiri klikni ali povleci po tleh</div></div>' +
        '<div class="card-price">' + (t.cost ? '<b>' + U.money(t.cost) + '/polje</b>' : '') + '<button class="cta" data-action="tile" data-id="' + t.id + '">' + (sel === t.id ? 'Izbrano ✓' : 'Izberi') + '</button></div></div>').join('');
  };

  /* ------------------------- Prostor ------------------------- */

  /* Kartice prostorov: sličica cone (naprave, ki sodijo vanjo), podatki in jasni gumbi */
  const ZKIND = {
    gaming: { g: ['#5b2342', '#2b1030'], ic: ['crown', 'golden', 'neon'], tip: 'Avtomati, ruleti in ETG — hrbtenica prometa.' },
    vip: { g: ['#6a4a1e', '#2d1b0b'], ic: ['titan', 'liveBaccarat', 'rlRoyal'], tip: 'Igralne naprave tu dajo ×1,5 prestiža in privabijo High Rollerje.' },
    dining: { g: ['#7a3a22', '#32170f'], ic: ['kitchen', 'diningTable', 'bistro'], tip: 'Restavracija in bistro zadržita goste dlje.' },
    hotel: { g: ['#2c4c78', '#14213a'], ic: ['suite', 'room', 'reception'], tip: 'Sobe prinesejo nočitve in privabijo bogate goste.' },
    lounge: { g: ['#4a2b6a', '#1f1230'], ic: ['lounge', 'bar', 'fountain'], tip: 'Počitek, pijača in razpoloženje.' },
    wellness: { g: ['#1f6a6a', '#0f2e32'], ic: ['spa', 'pool', 'sunbed'], tip: 'Spa in bazen: prestiž in sproščeni gostje.' },
    arena: { g: ['#235c3a', '#10281a'], ic: ['bigScreen', 'betRecliner', 'betTerminal'], tip: 'Športne stave na velikem platnu.' },
  };

  function zoneCard(s, z) {
    const st = Econ.zoneStatus(s, z.id);
    const owned = st.owned;
    const k = ZKIND[z.kind] || ZKIND.gaming;
    const used = owned ? s.items.filter((it) => {
      const fp = CT.Grid.fp(it);
      return (it.floor || 0) === (z.floor || 0) && fp.x >= z.x && fp.x < z.x + z.w && fp.y >= z.y && fp.y < z.y + z.h;
    }).length : 0;
    const imgs = k.ic.map((id, i) => '<img alt="" class="zi' + i + '" src="' + CT.Render.icon(id) + '">').join('');
    const badge = owned ? '<span class="zbadge own">✓ V lasti</span>' : st.ok ? '<span class="zbadge ok">Na voljo</span>' : '<span class="zbadge lock">🔒 Zaklenjeno</span>';
    const poor = !owned && st.ok && s.cash < z.cost;
    const main = owned
      ? '<span class="zdone">Zakupljeno' + (used ? ' · ' + used + ' naprav' : '') + '</span>'
      : st.ok
        ? '<button class="btn primary zbuy' + (poor ? ' poor' : '') + '" data-action="buyZone" data-id="' + z.id + '">' + (poor ? 'Manjka ' + U.compact(z.cost - s.cash) : 'Zakupi · ' + U.money(z.cost)) + '</button>'
        : '<span class="zprice">' + U.money(z.cost) + '</span>';
    return '<div class="zcard' + (owned ? ' owned' : '') + (!owned && !st.ok ? ' locked' : '') + '">' +
      '<div class="zimg" style="--g1:' + k.g[0] + ';--g2:' + k.g[1] + '"><div class="zfloor"></div>' + imgs + badge + '</div>' +
      '<div class="zbody"><div class="zname">' + esc(z.name) + '</div>' +
      '<div class="zkind">' + CFG.ZONE_KIND_NAMES[z.kind] + '</div>' +
      '<div class="zchips"><span>📐 ' + z.w + '×' + z.h + ' = ' + z.w * z.h + ' polj</span><span>🏷️ najem ' + U.money(z.rent) + '/h</span></div>' +
      '<div class="ztip">' + esc(k.tip) + '</div>' +
      (!owned && st.reason ? '<div class="zwarn">' + esc(st.reason) + '</div>' : '') +
      '<div class="zbtns"><button class="btn ghost" data-action="showZone" data-id="' + z.id + '">👁 Poglej</button>' + main + '</div></div></div>';
  }

  UI.panels.space = {
    title: 'Zakup prostora',
    html(s) {
      const d = s.d;
      let h = '<div class="zsum"><div><b>' + d.tilesUsed + ' / ' + d.tilesOwned + '</b><small>polj zasedenih</small></div>' +
        '<div><b>' + U.money(d.rent) + '</b><small>najem na uro</small></div>' +
        '<div><b>' + s.zones.length + ' / ' + CFG.ZONES.length + '</b><small>con zakupljenih</small></div></div>' +
        '<p class="note">Vsako krilo mora mejiti na tvoj tloris; najem se plačuje vsako uro.</p>';
      let lastFloor = -1;
      CFG.ZONES.forEach((z) => {
        const zf = z.floor || 0;
        if (zf !== lastFloor) {
          lastFloor = zf;
          h += '<div class="section-title">' + esc(CFG.FLOORS[zf].name) + '</div>';
        }
        h += zoneCard(s, z);
      });
      return h;
    },
  };

  /* ------------------------- Osebje ------------------------- */

  UI.staffStatus = (s, st) => staffStatus(s, st);
  function staffStatus(s, st) {
    if (st.breakLeft > 0) return 'Na odmoru še ' + Math.ceil(st.breakLeft) + ' min';
    if (st.role === 'waiter' || st.role === 'technician') {
      const base = st.npc && st.npc.status ? st.npc.status : 'Pripravlja se';
      return base + (st.role === 'waiter' && st.served ? ' · postregel ' + st.served + '×' : '') + (st.role === 'technician' && st.fixed ? ' · popravil ' + st.fixed + '×' : '');
    }
    if (st.role === 'security') return st.npc && st.npc.status ? st.npc.status : 'Pripravlja se';
    if (st.role === 'cashier') return 'Blagajna';
    if (st.role !== 'dealer') return st.role === 'cook' ? 'Kuhinja' : 'Recepcija';
    const it = State.item(s, st.assigned);
    return it ? 'Deli: ' + CFG.ITEMS[it.type].name : 'Rezerva (prevzame izčrpane)';
  }

  UI.panels.staff = {
    title: 'Osebje',
    html(s, ui) {
      const tables = s.items.filter((it) => CFG.ITEMS[it.type].needsDealer);
      const withoutDealer = tables.filter((t) => !t.dealer).length;
      let h = '<p class="note">Live mize brez delivca ne delujejo. Delivci se utrujajo — rezervni delivec samodejno prevzame mizo, ko gre kolega na odmor.</p>';
      if (tables.length) {
        h += '<div class="row"><div><div class="name">Live mize: ' + tables.length + '</div><div class="sub">' +
          (withoutDealer ? '<span class="neg">' + withoutDealer + ' brez delivca</span>' : '<span class="pos">vse pokrite</span>') +
          ' · plače skupaj ' + U.money(s.d.wages) + '/uro</div></div><button class="btn" data-action="autoAssign">Razporedi</button></div>';
      }
      h += '<div class="section-title">Zaposli</div>';
      CFG.STAFF.dealer.tiers.forEach((t, i) => {
        h += '<div class="row staffrow"><div><div class="name">🤵 ' + t.name + ' delivec</div><div class="sub">Plača ' + U.money(t.wage) + '/uro · hitrost ' +
          Math.round(t.speed * 100) + ' % · utrujanje ' + Math.round(t.fatigue * 100) + ' %</div></div>' +
          '<button class="btn primary" data-action="hire" data-role="dealer" data-tier="' + i + '"' + (s.cash < t.hire ? ' disabled' : '') + '>Zaposli · ' + U.money(t.hire) + '</button></div>';
      });
      const ROLES = {
        waiter: ['🍹 ', 'streže goste pri avtomatih (potrebuje Koktajl bar)', 1],
        technician: ['🔧 ', 'popravlja okvare za ceno delov; več serviserjev = krajša vrsta', 1],
        cashier: ['💰 ', 'potreben za blagajno (cashier)', 2],
        security: ['🛡️ ', 'patruljira, zmanjšuje incidente (prepiri, žeparije, goljufije); en varnostnik pokriva ~45 gostov', 3],
        cook: ['👨‍🍳 ', 'potreben za kuhinjo', 2],
        receptionist: ['🛎️ ', 'potreben za hotel', 3],
      };
      const d = s.d;
      h += '<div class="row"><div><div class="name">Pregled</div><div class="sub">Natakarji: ' + d.waiters + ' · bari: ' + d.bars +
        (d.waiters && !d.bars ? ' <span class="neg">(kupi Koktajl bar!)</span>' : '') + ' · hišni serviserji: ' + d.techs +
        ' · okvare v vrsti: ' + s.items.filter((it) => it.broken && it.broken.phase === 'queued').length + '</div></div></div>';
      if (State.unlockLevel(s) >= 3) {
        const sec = CT.Venue.security(s);
        const ev = CT.Venue.next(s);
        h += '<div class="row staffrow"><div><div class="name">🛡️ Varnost</div><div class="sub">Varnostniki: ' + sec.guards + ' · pisarna: ' + sec.offices + ' · kamere: ' + sec.cams +
          ' · pokritost <b class="' + (sec.coverage >= 0.7 ? 'pos' : 'neg') + '">' + Math.round(sec.coverage * 100) + ' %</b> · preprečeno ' + (s.stats.prevented || 0) + ' · incidentov ' + (s.stats.incidents || 0) + ' (' + U.money(-(s.stats.incidentCost || 0)) + ')</div></div></div>';
        if (ev) h += '<div class="row staffrow"><div><div class="name">🎤 Naslednja prireditev</div><div class="sub">' + (ev.act ? esc(ev.act.name) : '<span class="neg">program ni izbran</span>') + ' · ' + CT.Venue.wdName(ev.day) + ' ' + U.dateShort(ev.day) + ' ob ' + Math.floor(ev.min / 60) + ':00</div></div><button class="btn primary" data-action="program">Program</button></div>';
      }
      Object.keys(ROLES).forEach((role) => {
        if (role === 'security') {
          CFG.STAFF.security.tiers.forEach((t, i) => {
            const lock = State.unlockLevel(s) < 3;
            h += '<div class="row staffrow"><div><div class="name">🛡️ ' + t.name + '</div><div class="sub">Plača ' + U.money(t.wage) + '/uro · ' + (i ? 'pokrije ~70 gostov, hitrejši' : 'pokrije ~45 gostov') + ' · patruljira in preprečuje incidente</div></div>' +
              '<button class="btn primary" data-action="hire" data-role="security" data-tier="' + i + '"' + (s.cash < t.hire || lock ? ' disabled' : '') + '>' + (lock ? '🔒 Raven 3' : 'Zaposli · ' + U.money(t.hire)) + '</button></div>';
          });
          return;
        }
        const t = CFG.STAFF[role].tiers[0];
        const meta = ROLES[role];
        const lock = State.unlockLevel(s) < meta[2];
        h += '<div class="row staffrow"><div><div class="name">' + meta[0] + t.name + '</div><div class="sub">Plača ' + U.money(t.wage) + '/uro · ' +
          meta[1] + '</div></div>' +
          '<button class="btn primary" data-action="hire" data-role="' + role + '" data-tier="0"' + (s.cash < t.hire || lock ? ' disabled' : '') + '>' + (lock ? '🔒 Raven ' + meta[2] : 'Zaposli · ' + U.money(t.hire)) + '</button></div>';
      });
      h += '<div class="section-title">Zaposleni (' + s.staff.length + ')</div>';
      if (!s.staff.length) h += '<p class="note">Še nimaš zaposlenih.</p>';
      s.staff.forEach((st) => {
        const t = CFG.STAFF[st.role].tiers[st.tier];
        let assign = '';
        if (st.role === 'dealer') {
          assign = '<select data-change="assignStaff" data-staff="' + st.uid + '"><option value="">— rezerva —</option>' +
            tables.map((it) => '<option value="' + it.uid + '"' + (st.assigned === it.uid ? ' selected' : '') + '>' + esc(CFG.ITEMS[it.type].name) + ' #' + it.uid + '</option>').join('') + '</select>';
        }
        const confirm = ui.confirmFire === st.uid;
        h += '<div class="row" style="flex-wrap:wrap"><div style="flex:1;min-width:150px"><div class="name">' + esc(st.name) + ' <span class="tag">' +
          (st.role === 'dealer' ? t.name : t.name) + '</span></div><div class="sub">' + esc(staffStatus(s, st)) + ' · ' + U.money(t.wage) + '/uro</div>' +
          (st.role === 'dealer' ? '<div class="bar' + (st.energy < 30 ? ' low' : '') + '"><i style="width:' + Math.round(st.energy) + '%"></i></div>' : '') + '</div>' +
          '<div class="btns">' + assign + '<button class="btn ' + (confirm ? 'danger' : 'ghost') + '" data-action="fire" data-uid="' + st.uid + '">' +
          (confirm ? 'Potrdi' : 'Odpusti') + '</button></div></div>';
      });
      return h;
    },
  };

  /* ------------------------- Restavracija in hotel ------------------------- */

  function check(ok, text) {
    return '<div class="check"><b class="' + (ok ? 'pos' : 'neg') + '">' + (ok ? '✓' : '✗') + '</b>' + text + '</div>';
  }

  UI.panels.facilities = {
    title: 'Resort: restavracija, hotel, wellness',
    html(s, ui) {
      const d = s.d;
      const active = ui.game.ghost && !ui.game.moving ? ui.game.ghost.type : null;
      const t = s.finance.today;
      const zoneRow = (id) => {
        const z = Grid.zoneById(id);
        const st = Econ.zoneStatus(s, id);
        if (st.owned) return '';
        return '<div class="row"><div><div class="name">Zakupi: ' + z.name + '</div><div class="sub">' + z.w * z.h + ' polj · najem ' + U.money(z.rent) + '/uro' +
          (st.reason ? ' · <span class="warnc">' + esc(st.reason) + '</span>' : '') + '</div></div>' +
          (st.ok ? '<button class="btn primary" data-action="buyZone" data-id="' + id + '">Zakupi · ' + U.money(z.cost) + '</button>' : '<button class="btn" disabled>🔒 ' + U.money(z.cost) + '</button>') + '</div>';
      };
      let h = '';
      if (CT.Venue.stageTier(s)) {
        const nx = CT.Venue.next(s);
        h += '<div class="row staffrow"><div><div class="name">🎤 Program prireditev</div><div class="sub">' + (nx ? CT.Venue.wdName(nx.day) + ' 21:00: ' + (nx.act ? esc(nx.act.name) : '<span class="neg">izberi nastop</span>') : 'ni terminov') + '</div></div><button class="btn primary" data-action="program">Odpri</button></div>';
      }
      h += '<p class="note">Restavracija zmanjšuje lakoto in podaljša obisk. Hotel privabi bogatejše goste, ki prespijo in igrajo več ciklov.</p>';
      h += '<div class="section-title">🍽️ Restavracija · danes ' + U.money((t.food || 0) + (t.foodCost || 0), { sign: true }) + '</div>';
      h += zoneRow('dining');
      h += check(d.kitchens > 0, 'Kuhinja (' + d.kitchens + ')') + check(d.cooks > 0, 'Kuhar (' + d.cooks + ')') + check(d.diningSeats > 0, 'Sedeži za goste (' + d.diningSeats + ')');
      h += cardsFor(s, 'dining', active);
      h += '<div class="section-title">🏨 Hotel · danes ' + U.money(t.hotel || 0, { sign: true }) + '</div>';
      h += zoneRow('hotel');
      const booked = s.items.filter((it) => (it.type === 'room' || it.type === 'suite') && it.booked).length;
      h += check(d.receptions > 0, 'Recepcija (' + d.receptions + ')') + check(d.receptionists > 0, 'Receptor (' + d.receptionists + ')') +
        check(d.rooms + d.suites > 0, 'Sobe: ' + d.rooms + ' · VIP suite: ' + d.suites + ' · zasedene ' + booked);
      h += cardsFor(s, 'hotel', active);
      h += '<div class="section-title">🏊 Wellness na strešni terasi · danes ' + U.money(t.wellness || 0, { sign: true }) + '</div>';
      h += zoneRow('f1lobby') + zoneRow('f2lobby') + zoneRow('f2pool');
      h += check(CT.Grid.floorOpen(s, 2), 'Dvigalo do strešne terase') + check(d.wellness > 0, 'Wellness mesta (' + d.wellness + ')');
      h += cardsFor(s, 'wellness', active);
      return h;
    },
  };

  /* ------------------------- Inšpektor ------------------------- */

  function metric(label, value, cls, wide) {
    return '<div class="metric' + (wide ? ' wide' : '') + '"><label>' + label + '</label><span class="' + (cls || '') + '">' + value + '</span></div>';
  }

  UI.inspectorHtml = function (s, it, ui) {
    const def = CFG.ITEMS[it.type];
    const zone = Grid.zoneAt(it.x, it.y, it.floor);
    const st = it.stats;
    const seated = it.seats.filter((x) => x != null).length;
    const gmap = new Map(s.guests.map((g) => [g.id, g]));
    const playing = it.seats.filter((x) => x != null && gmap.get(x) && gmap.get(x).state === 'play').length;
    const walking = seated - playing;

    let h = '<div class="insp-head"><img alt="" src="' + CT.Render.icon(it.type) + '"><div><h3>' + esc(def.name) + '</h3>' +
      '<div class="sub">' + esc(def.tierName) + ' · ' + esc(zone ? zone.name : '') + ' · stopnja ' + it.level + '/' + CFG.MAX_UPGRADE + '</div></div>' +
      '<button class="icon-btn" data-action="closeInspector">✕</button></div>';

    const statusOk = !it.status;
    let pillText = statusOk ? (it.active ? '● V igri' : def.game ? '○ Čaka goste' : '● Deluje') : '⚠ ' + it.status;
    if (def.mood && !def.game) pillText = '● Dekor';
    h += '<span class="pill ' + (statusOk ? (it.active || !def.game ? 'ok' : 'idle') : 'bad') + '">' + esc(pillText) + '</span>';
    if (it.broken) {
      const b = it.broken;
      const who = b.inhouse ? 'Hišni serviser' : 'Serviser ' + b.tech.name;
      const phase = b.phase === 'queued' ? 'Čaka v vrsti — vsi hišni serviserji so zasedeni'
        : b.phase === 'waiting' ? who + ' je na poti — prispe čez ~' + Math.max(1, Math.ceil(b.wait)) + ' min'
          : b.phase === 'walking' ? who + ' hodi do naprave'
            : who + ' popravlja — še ~' + Math.max(1, Math.ceil(b.repair)) + ' min';
      const prog = b.phase === 'repairing' ? 1 - b.repair / Math.max(1, b.repairTotal) : 0;
      h += '<div class="insp-sec"><div class="row" style="flex-direction:column;align-items:stretch;border-color:rgba(255,140,26,0.45)">' +
        '<div class="name">🔧 Okvara</div><div class="sub">' + esc(phase) + '</div>' +
        '<div class="bar"><i style="width:' + Math.round(prog * 100) + '%;background:linear-gradient(90deg,#ff8c1a,#ffd36b)"></i></div>' +
        '<div class="sub">' + (b.inhouse ? 'Cena delov' : 'Račun serviserja') + ' ob koncu: <b class="neg">' + U.money(b.cost) + '</b>' + (b.express ? ' (ekspres)' : '') + '</div>' +
        (b.express || (b.inhouse && b.phase === 'repairing') ? '' : b.inhouse
          ? '<button class="btn" style="margin-top:6px" data-action="express" data-uid="' + it.uid + '">⚡ Pokliči zunanjega (ekspres) → ' + U.money(Math.round((b.extCost || b.cost * 3) * 1.6 / 10) * 10) + '</button>'
          : '<button class="btn" style="margin-top:6px" data-action="express" data-uid="' + it.uid + '">⚡ Ekspres (pol časa) → ' + U.money(Math.round(b.cost * 1.6 / 10) * 10) + '</button>') +
        '</div></div>';
    }

    const confirm = ui.confirmSell === it.uid;
    const upCost = Econ.upgradeCost(it);
    const canUp = it.level < CFG.MAX_UPGRADE;
    h += '<div class="insp-actions">' +
      (canUp ? '<button class="btn" data-action="upgrade" data-uid="' + it.uid + '"' + (s.cash < upCost ? ' disabled' : '') + ' title="+35 % privlačnosti, +25 % prestiža, daljša igra, vrsta čakajočih gostov, vidno nadgrajen videz">⬆ Nadgradi na ★' + (it.level + 1) + ' · ' + U.money(upCost) + '</button>'
        : '<button class="btn" disabled>⬆ Najvišja stopnja</button>') +
      '<button class="btn ghost" data-action="moveItem" data-uid="' + it.uid + '">✥ Premakni</button>' +
      (CT.Maint.canBreak(def) && !it.broken ? '<button class="btn ghost" data-action="service" data-uid="' + it.uid + '" title="Ponastavi obrabo in zmanjša tveganje okvare"' + ((it.wearH || 0) < 1 || s.cash < CT.Maint.serviceCost(it) ? ' disabled' : '') + '>🛠 Servis ' + U.money(CT.Maint.serviceCost(it)) + '</button>' : '') +
      '<button class="btn ghost" data-action="rotateItem" data-uid="' + it.uid + '">⟳ Obrni</button>' +
      '<button class="btn ' + (confirm ? 'danger' : 'ghost') + '" data-action="sell" data-uid="' + it.uid + '">' +
      (confirm ? 'Potrdi ' + U.money(State.sellValue(s, it), { sign: true }) : '$ Prodaj (' + U.money(State.sellValue(s, it)) + ')') + '</button></div>';
    const UPN = { 2: ['★★ Zlato', 'zlat podstavek, rdeča preproga z zlato obrobo, medeninaste svetilke in viseča luč'], 3: ['★★★ Diamant', 'temna steklena ploščad s srebrnim robom, kromiran podstavek, kristalna stebra in kristalni lestenec'] };
    if (canUp) h += '<div class="up-preview lv' + (it.level + 1) + '"><b>' + UPN[it.level + 1][0] + '</b><span>' + UPN[it.level + 1][1] + '</span></div>';
    h += '<div class="metrics">';
    if (def.game) {
      const info = Prob.info(def);
      const edge = info.edgeMin === info.edgeMax ? U.pct(info.edgeMin, 2) : U.pct(info.edgeMin, 2) + ' – ' + U.pct(info.edgeMax, 1);
      const realHold = st.handle > 0 ? (st.handle - st.paid) / st.handle : null;
      if (def.brand) h += metric('Proizvajalec', esc(def.brand) + ' · razred ' + def.tier + '/5', '', true);
      if (def.breakMul) h += metric('Zanesljivost', UI.reliability(def));
      if (def.love) h += metric('Igralci', 'jo obožujejo (+ razpoloženje)', 'pos');
      h += metric('House edge', edge);
      h += metric('RTP', def.game === 'slot' ? U.pct(def.rtp, 1) : 'do ' + U.pct(info.rtp, 2));
      h += metric('Volatilnost', info.vol + ' (σ ' + info.sigma.toFixed(1).replace('.', ',') + ')', '', true);
      h += metric('Stave', U.money(def.minBet) + ' – ' + U.money(def.maxBet));
      h += metric('Največji dobitek', U.money(Math.min(def.maxBet * info.maxRet, def.maxWin || Infinity)) + (def.jackpot ? ' + jackpot' : ''));
      h += metric(def.needsDealer ? 'Vzdrž. + plača' : 'Vzdrževanje', U.money(State.upkeepOf(it)) + '/h' + (def.needsDealer && it.dealer && State.staff(s, it.dealer) ? ' + ' + U.money(CFG.STAFF.dealer.tiers[State.staff(s, it.dealer).tier].wage) : ''));
      h += metric('Danes promet', U.money(st.tHandle));
      h += metric('Danes neto', U.money(st.tHandle - st.tPaid, { sign: true }), st.tHandle - st.tPaid >= 0 ? 'pos' : 'neg');
      h += metric('Skupaj neto', U.money(st.handle - st.paid, { sign: true }), st.handle - st.paid >= 0 ? 'pos' : 'neg');
      h += metric('Dejanski hold', realHold === null ? '—' : U.pct(realHold, 2), realHold !== null && realHold < 0 ? 'neg' : '');
      h += metric('Igrajo / prihajajo', playing + ' / ' + walking + ' (od ' + def.seats + ')');
      h += metric('Odigranih iger', U.num(st.rounds));
      h += metric('Stopnja', '★'.repeat(it.level) + '☆'.repeat(CFG.MAX_UPGRADE - it.level) + (CT.Queue.capacity(it) ? ' · vrsta ' + it.queue.length + '/' + CT.Queue.capacity(it) : ''), it.level >= 3 ? 'pos' : '');
      if (CT.Maint.canBreak(def)) {
        const risk = CT.Maint.hourlyRisk(it);
        h += metric('Obraba', Math.round(it.wearH || 0) + ' h od servisa', (it.wearH || 0) > 60 ? 'warnc' : '');
        h += metric('Tveganje okvare', U.pct(risk, 2) + ' / uro', risk > 0.005 ? 'warnc' : '');
      }
      if (def.jackpot && def.jackpot.network) h += metric('Mrežni jackpot (izplača mreža)', U.money(Math.floor(CT.Sim.wapPool(s))), 'warnc', true);
      else if (def.jackpot) h += metric('Jackpot sklad', U.money(Math.floor(it.pool)), 'warnc', true);
      if (it.last != null && def.game !== 'slot' && def.game !== 'blackjack') h += metric('Zadnji rezultat', esc(Prob.GAMES[def.game].describe(it.last)), '', true);
    } else if (def.service) {
      h += metric('Prihodek danes', U.money(st.tRev, { sign: true }), 'pos');
      h += metric('Prihodek skupaj', U.money(st.rev, { sign: true }), 'pos');
      h += metric('Zasedenost', seated + ' / ' + def.seats);
      h += metric('Vzdrževanje', U.money(State.upkeepOf(it)) + '/h');
    } else if (def.nightly) {
      const guest = it.booked != null ? gmap.get(it.booked) : null;
      h += metric('Nočitev', U.money(def.nightly));
      h += metric('Prihodek skupaj', U.money(st.rev, { sign: true }), 'pos');
      h += metric('Gost', guest ? esc(CFG.PROFILES[guest.type].name) + (guest.state === 'sleep' ? ' (spi)' : '') : 'prosto', '', true);
      h += metric('Vzdrževanje', U.money(State.upkeepOf(it)) + '/h');
    } else {
      h += metric('Prestiž', '+' + (def.prestige * (1 + 0.25 * (it.level - 1))).toFixed(1).replace('.', ','));
      h += metric('Vzdrževanje', U.money(State.upkeepOf(it)) + '/h');
    }
    h += '</div>';

    if (def.needsDealer) {
      const dealers = s.staff.filter((x) => x.role === 'dealer');
      const cur = it.dealer ? State.staff(s, it.dealer) : null;
      h += '<div class="insp-sec"><div class="section-title" style="margin-top:4px">Delivec</div>';
      if (dealers.length) {
        h += '<select data-change="assignItem" data-item="' + it.uid + '" style="width:100%"><option value="">— brez delivca —</option>' +
          dealers.map((x) => '<option value="' + x.uid + '"' + (it.dealer === x.uid ? ' selected' : '') + '>' + esc(x.name) + ' · ' +
            CFG.STAFF.dealer.tiers[x.tier].name + ' · ' + Math.round(x.energy) + ' % energije' +
            (x.assigned && x.assigned !== it.uid ? ' (drugje)' : '') + '</option>').join('') + '</select>';
        if (cur) h += '<div class="bar' + (cur.energy < 30 ? ' low' : '') + '"><i style="width:' + Math.round(cur.energy) + '%"></i></div>';
      } else {
        h += '<p class="note">Ni zaposlenih delivcev. <button class="btn" data-action="drawer" data-panel="staff">Zaposli</button></p>';
      }
      h += '</div>';
    }

    h += '<p class="note" style="padding:6px 12px 0">' + esc(def.desc) + '</p>';
    return h;
  };

  /* ------------------------- Akcije ------------------------- */
  const A = UI.actions;
  const G = () => CT.Game;
  const res = (r) => {
    if (r && r.ok === false) UI.toast(r.reason, 'error');
    UI.refreshDrawer(true);
    UI.refreshInspector(true);
    return r;
  };

  /* Ob vsakem nakupu z umestitvijo se meni zapre, da je vidna mapa resorta; ob koncu se vrne. */
  UI.hideForPlace = function () {
    if (UI.drawer) { UI.placeReturn = UI.drawer; UI.closeDrawer(); }
    if (UI.mobile) UI.setSheetMin(true);
  };
  UI.restoreAfterPlace = function () {
    const name = UI.placeReturn;
    UI.placeReturn = null;
    if (name && !UI.drawer && !UI.game.ghost && !UI.game.paint) UI.openDrawer(name);
  };

  A.drawer = (d) => UI.openDrawer(d.panel);
  A.closeDrawer = () => UI.closeDrawer();
  A.tab = (d) => { UI.buildTab = d.tab; UI.refreshDrawer(true); };
  A.build = (d) => {
    const s = G().state;
    const zf = UI.zoneFor(s, d.type);
    if (!zf.ok) {
      // brez primernega prostora ni kam postaviti: pokaži, katero cono je treba zakupiti
      const st = zf.zone ? Econ.zoneStatus(s, zf.zone.id) : null;
      UI.toast('Za ' + CFG.ITEMS[d.type].name + ' najprej zakupi prostor: ' + zf.names.join(' ali ') +
        (st && !st.ok && st.reason ? ' (' + st.reason.toLowerCase() + (/meji/.test(st.reason) ? ' — najprej zakupi sosednje krilo' : '') + ')' : '') + '.', 'warn');
      UI.openDrawer('space');
      if (zf.zone) {
        if ((zf.zone.floor || 0) !== G().viewFloor) G().setFloor(zf.zone.floor || 0);
        G().flashZone(zf.zone.id);
      }
      return;
    }
    if (!UI.drawer && !UI.placeReturn) UI.placeReturn = 'build';
    G().startPlace(d.type);
  };
  A.speed = (d) => G().setSpeed(+d.v);
  A.speedMenu = (d) => { G().setSpeed(+d.v); UI.menu(); };
  A.sound = () => G().toggleSound();
  A.soundLevel = (d) => G().setSoundLevel(+d.v);
  A.menu = () => UI.menu();
  A.wallet = () => UI.openWallet();
  A.logFull = () => UI.openLogFull();
  A.logFilter = (d) => { UI.logFilter = d.v || 'all'; UI.openLogFull(); };
  A.lang = (d) => CT.I18n.setLang(d.v, true);
  A.soundAllOn = () => {
    G().setAudio({ slots: true, stacker: true, chips: true, finance: true, music: true, ui: true });
    if (!G().state.settings.soundLevel) G().setSoundLevel(2);
    UI.toast('🔊 Vsi zvoki so vključeni.', 'info'); UI.menu();
  };
  A.soundAllOff = () => { G().setSoundLevel(0); UI.toast('🔇 Vsi zvoki so izključeni.', 'info'); UI.menu(); };
  A.soundMusicOnly = () => {
    G().setAudio({ slots: false, stacker: false, chips: false, finance: false, music: true, ui: false });
    if (!G().state.settings.soundLevel) G().setSoundLevel(2);
    UI.toast('🎷 Samo glasba v ozadju.', 'info'); UI.menu();
  };
  A.help = () => UI.intro();
  A.closeModal = () => UI.closeModal();
  A.introStart = () => { G().state.settings.intro = false; UI.closeModal(); G().setSpeed(1); };
  A.saveNow = () => { if (CT.Save.save(G().state)) UI.toast('Igra shranjena.', 'win'); else UI.toast('Shranjevanje ni na voljo v tem brskalniku.', 'error'); };
  A.newGameAsk = () => UI.modal('<h2>Nova igra?</h2><p class="note">Trenutni napredek bo izbrisan.</p><div class="btns" style="justify-content:flex-end"><button class="btn ghost" data-action="closeModal">Prekliči</button><button class="btn danger" data-action="newGame">Začni znova</button></div>', 'small');
  A.newGame = () => { UI.closeModal(); G().newGame(); };
  A.toggleLog = () => { UI.logCollapsed = !UI.logCollapsed; UI.renderLog(); };
  A.logHide = () => { G().state.settings.logHidden = true; UI.renderLog(); if (document.querySelector('.modal')) UI.menu(); };
  A.logShow = () => { G().state.settings.logHidden = false; UI.logCollapsed = false; UI.renderLog(); if (document.querySelector('.modal')) UI.menu(); };
  A.closeInspector = () => G().select(null);
  A.stats = () => UI.openStats();

  A.upgrade = (d) => {
    const it = State.item(G().state, +d.uid);
    const r = Econ.upgradeItem(G().state, +d.uid);
    res(r);
    if (r && r.ok !== false && it) {
      UI.banner(it.level >= 3 ? '★★★ DIAMANT' : '★★ ZLATO', CFG.ITEMS[it.type].name + ' je nadgrajen — poglej ga na mapi!');
      if (CT.Audio && CT.Audio.play) CT.Audio.play('levelup');
      // pokaži nadgrajeno napravo na mapi
      const fp = Grid.fp(it);
      if (CT.Render.centerOn) CT.Render.centerOn(fp.x + fp.w / 2, fp.y + fp.h / 2);
      if (UI.mobile && UI.setSheetMin) UI.setSheetMin(true);
    }
  };
  A.moveItem = (d) => G().startMove(+d.uid);
  A.rotateItem = (d) => {
    const s = G().state;
    const it = State.item(s, +d.uid);
    if (!it) return;
    res(Econ.moveItem(s, it.uid, it.x, it.y, (it.rot + 1) % 4));
  };
  A.sell = (d) => {
    const uid = +d.uid;
    if (UI.confirmSell !== uid) {
      UI.confirmSell = uid;
      UI.refreshInspector(true);
      setTimeout(() => { if (UI.confirmSell === uid) { UI.confirmSell = null; UI.refreshInspector(true); } }, 3000);
      return;
    }
    UI.confirmSell = null;
    const r = res(Econ.sellItem(G().state, uid));
    if (r.ok) G().select(null);
  };
  A.buyZone = (d) => {
    const r = res(Econ.buyZone(G().state, d.id));
    if (r.ok) {
      const z = Grid.zoneById(d.id);
      UI.closeDrawer();
      if ((z.floor || 0) !== G().viewFloor) G().setFloor(z.floor || 0);
      CT.Render.centerOn(z.x + z.w / 2, z.y + z.h / 2);
      G().flashZone(d.id);
    }
  };
  A.showZone = (d) => {
    UI.closeDrawer();
    const z = Grid.zoneById(d.id);
    CT.Render.centerOn(z.x + z.w / 2, z.y + z.h / 2);
    G().flashZone(d.id);
  };
  A.hire = (d) => res(Econ.hire(G().state, d.role, +d.tier));
  A.fire = (d) => {
    const uid = +d.uid;
    if (UI.confirmFire !== uid) {
      UI.confirmFire = uid;
      UI.refreshDrawer(true);
      setTimeout(() => { if (UI.confirmFire === uid) { UI.confirmFire = null; UI.refreshDrawer(true); } }, 3000);
      return;
    }
    UI.confirmFire = null;
    res(Econ.fire(G().state, uid));
  };
  A.autoAssign = () => res(Econ.autoAssignAll(G().state));
  A.tile = (d) => G().startPaint(d.id);
  A.express = (d) => res(CT.Maint.express(G().state, +d.uid));
  A.service = (d) => res(CT.Maint.service(G().state, +d.uid));
  A.loan = (d) => res(Econ.takeLoan(G().state, +d.v, false));
  A.repay = (d) => res(Econ.repay(G().state, d.v === 'all' ? Infinity : +d.v));

  A.mixer = () => UI.mixer();
  A.floatMode = (d) => {
    G().state.settings.floatMode = d.v;
    if (d.v === 'big') CT.Render.floats.length = 0;
    if (d.v === 'big' && CT.State.unlockLevel(G().state) < 2) { UI.toast('Izklop napisov se odklene na ravni 2.', 'warn'); return; }
    UI.toast(d.v === 'big' ? 'Prikazani bodo le dobitki in jackpoti od ' + U.money(CT.Render.bigThreshold(G().state)) + ' naprej.' : 'Prikazani so vsi zneski nad napravami.', 'info');
    UI.menu();
  };
  A.bubbleMode = (d) => {
    G().state.settings.bubbleMode = d.v;
    UI.toast(d.v === 'off' ? 'Oblački nad gosti so izklopljeni.' : d.v === 'problems' ? 'Prikazane bodo le težave gostov.' : 'Prikazani so vsi oblački gostov.', 'info');
    UI.menu();
  };
  A.quality = (d) => {
    CT.Render.quality = d.v;
    try { localStorage.setItem('ct_quality', d.v); } catch (e) { /* zasebni način */ }
    CT.Render.floorCache = null;
    CT.Render.resize();
    UI.menu();
  };
  A.saveDialog = () => UI.saveDialog();
  A.landing = () => { CT.Save.save(G().state); G().showLanding(false); };
  A.copyCode = () => UI.copyText(UI._saveCode || '');
  A.downloadCode = async () => {
    const day = Math.floor(G().state.clock / 1440) + 1;
    const filename = 'casino-tycoon-dan-' + day + '.txt';
    const data = UI._saveCode || '';
    // v pregledovalniku Claude: varno shranjevanje prek platforme
    if (window.claude && typeof window.claude.use === 'function') {
      try {
        const downloads = await window.claude.use('downloads');
        if (downloads) {
          await downloads.save({ filename, data });
          UI.toast('Datoteka shranjena.', 'win');
          return;
        }
      } catch (e) {
        if (e && e.code === 'declined') return;
        UI.toast('Shranjevanje datoteke ni uspelo — uporabi Kopiraj kodo.', 'warn');
        return;
      }
    }
    // samostojna različica (lokalno): običajen prenos
    try {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([data], { type: 'text/plain' }));
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    } catch (e) {
      UI.toast('Prenos tu ni dovoljen — uporabi Kopiraj kodo.', 'warn');
    }
  };
  A.importCode = async () => {
    const ta = document.getElementById('loadCode');
    try {
      const st = await CT.Save.importCode(ta ? ta.value : '');
      G().loadState(st);
      UI.toast('Igra naložena iz kode.', 'win');
    } catch (e) {
      UI.toast(e.message, 'error');
    }
  };
  A.musicTrack = (d) => { G().setAudio({ track: d.k, music: true }); UI.mixer(); };
  A.navHome = () => G().navHome();
  A.floor = (d) => G().setFloor(+d.f);
  A.rotView = (d) => G().rotateView(+d.v);
  A.navFit = () => G().navFit();
  A.soundPack = (d) => { G().setAudio({ pack: d.k, slots: d.k === 'off' ? G().state.settings.audio.slots : true }); CT.Audio.preview(d.k); UI.mixer(); };
  A.soundCat = (d) => { const au = G().state.settings.audio; G().setAudio({ [d.k]: !au[d.k] }); UI.mixer(); };
  A.soundPreview = (d) => {
    if (G().state.settings.soundLevel === 0) return UI.toast('Zvok je izklopljen — izberi glasnost.', 'warn');
    CT.Audio.preview(d.k);
  };
  A.soundPreset = (d) => {
    const presets = {
      all: { slots: true, stacker: true, chips: true, finance: true, music: true, ui: true },
      money: { slots: false, stacker: true, chips: true, finance: true, music: false, ui: true },
      calm: { slots: false, stacker: false, chips: false, finance: true, music: true, ui: true },
    };
    G().setAudio(presets[d.k]);
    UI.toast('Zvočna nastavitev uporabljena.', 'win');
    UI.mixer();
  };

  const C = UI.changes;
  C.saveEmail = (v) => {
    G().state.settings.email = String(v || '').trim();
    UI.saveDialog();
  };
  C.importFile = (v, d, el) => {
    const f = el.files && el.files[0];
    if (!f) return;
    const rd = new FileReader();
    rd.onload = async () => {
      try {
        const st = await CT.Save.importCode(String(rd.result));
        G().loadState(st);
        UI.toast('Igra naložena iz datoteke.', 'win');
      } catch (e) {
        UI.toast(e.message, 'error');
      }
    };
    rd.readAsText(f);
  };
  C.assignStaff = (value, d) => {
    const s = G().state;
    const st = State.staff(s, +d.staff);
    if (!st) return;
    if (!value) {
      if (st.assigned) {
        const it = State.item(s, st.assigned);
        if (it) it.dealer = null;
        st.assigned = null;
      }
      res({ ok: true });
    } else res(Econ.assign(s, st.uid, +value));
  };
  C.assignItem = (value, d) => res(Econ.assign(G().state, value ? +value : null, +d.item));
})(window.CT);

