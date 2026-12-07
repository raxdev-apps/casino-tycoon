/* =========================================================================
 * CASINO TYCOON — »Pot do vrha« (v3.4)
 * Klik na raven v zgornji vrstici: kje si, od kod pride prestiž, najhitrejši
 * naslednji koraki in kaj odklene vsaka naslednja raven.
 * ========================================================================= */
(function (CT) {
  'use strict';
  const CFG = CT.CFG;
  const U = CT.U;
  const UI = CT.UI;
  const A = UI.actions;
  const esc = U.esc;

  const GROUP_NAMES = {
    slots: '🎰 Avtomati', roulette: '🎡 Avtomatske rulete', etg: '🖥️ ETG', live: '🃏 Live mize', service: '🍸 Storitve',
    dining: '🍽️ Restavracija', hotel: '🏨 Hotel', wellness: '🌴 Wellness', decor: '🌿 Dekor', arena: '⚽ Arena',
  };
  const LVL_TXT = {
    1: 'Majhna igralnica s sadnimi avtomati. Zgradi zvesto stalno publiko in prve prihodke.',
    2: 'Mestni kazino: večja dvorana, restavracija, elektronske igre in prve žive mize z delivci.',
    3: 'Regionalni resort: VIP salon za High Rollerje, hotel v 1. nadstropju in vrhunski avtomati.',
    4: 'Las Vegas razred: mrežni jackpot Titan Millions, strešna terasa z bazenom in športna arena.',
    5: 'Legenda Monte Carla: Skybox lože, wellness in spa, lesena ruleta Royal Oak — vse odklenjeno. Odpre se svet: nova 10× večja lokacija (Las Vegas, Macau, Dubaj).',
  };

  function bar(p, cls) {
    return '<div class="lv-bar ' + (cls || '') + '"><i style="width:' + Math.round(U.clamp(p, 0, 1) * 100) + '%"></i></div>';
  }

  /** Najboljši naslednji koraki za prestiž glede na ceno. */
  function bestSteps(s) {
    const d = s.d;
    const lvl = CT.State.unlockLevel(s);
    const out = [];
    // nove naprave (odklenjene, s prostorom)
    Object.keys(CFG.ITEMS).forEach((k) => {
      const def = CFG.ITEMS[k];
      if (def.level > lvl || !def.prestige || def.group === 'tiles') return;
      const zf = UI.zoneFor(s, k);
      if (!zf.ok) return;
      out.push({ kind: 'buy', type: k, cost: def.cost, gain: def.prestige, label: 'Kupi ' + def.name, sub: GROUP_NAMES[def.group] || '' });
    });
    // nadgradnje obstoječih naprav
    s.items.forEach((it) => {
      const def = CFG.ITEMS[it.type];
      if (it.level >= 3 || !def.prestige) return;
      const cost = CT.Econ.upgradeCost(it);
      out.push({ kind: 'up', uid: it.uid, cost, gain: def.prestige * 0.25 * (def.game && isVip(it) ? 1.5 : 1), label: 'Nadgradi ' + def.name + ' na ★' + (it.level + 1), sub: '+35 % privlačnosti' });
    });
    // novi prostor
    CFG.ZONES.forEach((z) => {
      if (s.zones.indexOf(z.id) >= 0 || z.level > lvl) return;
      const st = CT.Econ.zoneStatus(s, z.id);
      if (!st.ok) return;
      out.push({ kind: 'zone', id: z.id, cost: z.cost, gain: 4, label: 'Zakupi ' + z.name, sub: z.w * z.h + ' polj · več prostora za naprave' });
    });
    out.forEach((o) => { o.eff = o.gain / Math.max(1, o.cost / 1000); o.afford = o.cost <= s.cash; });
    // najprej dostopni, nato po učinkovitosti
    out.sort((a, b) => (b.afford - a.afford) || b.eff - a.eff);
    // en predlog na vrsto naprave
    const seen = new Set();
    return out.filter((o) => { const k = o.kind + (o.type || o.uid || o.id); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 6);
  }
  UI.bestSteps = bestSteps;
  function isVip(it) {
    const z = CT.Grid.zoneAt(it.x, it.y, it.floor);
    return z && z.kind === 'vip';
  }

  UI.openLevels = function () {
    const s = UI.game.state;
    const d = s.d;
    const L = CFG.LEVELS.find((l) => l.lvl === d.level);
    const next = d.nextLevel;
    const need = next ? Math.max(0, next.prestige - d.prestige) : 0;

    let h = '<div class="lv-head">' +
      '<div class="lv-badge"><small>RAVEN</small><b>' + d.level + '</b></div>' +
      '<div class="lv-info"><h2>' + esc(L.name) + '</h2><p>' + esc(LVL_TXT[d.level] || '') + '</p>' +
      (next
        ? bar(d.levelProgress) + '<div class="lv-sub"><span>Prestiž <b>' + Math.floor(d.prestige) + '</b> / ' + next.prestige + '</span><span>Še <b>' + Math.ceil(need) + '</b> do ravni ' + next.lvl + ' · ' + esc(next.name) + '</span></div>'
        : bar(1, 'max') + '<div class="lv-sub"><span>Prestiž <b>' + Math.floor(d.prestige) + '</b></span><span>Najvišja raven dosežena — vse je odklenjeno 🏆</span></div>') +
      '</div></div>';

    // od kod pride prestiž
    const parts = [
      ['🎰', 'Naprave in nadgradnje', d.pDev || 0, 'Dražje naprave imajo več prestiža, vsaka stopnja nadgradnje +25 %, igre v VIP salonu ×1,5.'],
      ['🗺️', 'Zakupljen prostor', d.pZones || 0, 'Vsaka zakupljena cona +4 in več prostora za nove naprave.'],
      ['✨', 'Tla in tepihi', d.pTiles || 0, 'Lepša tla (marmor, Vegas tepih …) dodajo prestiž na vsako polje.'],
      ['😊', 'Ugled gostov', d.pRep || 0, 'Zadovoljni gostje: ugled nad 50 % prinaša prestiž. Pomagajo WC, bar, natakarji in hitra popravila.'],
    ];
    if (d.pSites > 0) parts.push(['🌍', 'Druge lokacije', d.pSites, 'Prestiž vseh tvojih lokacij se šteje skupaj.']);
    const tot = Math.max(1, d.prestige);
    h += '<div class="section-title">Od kod pride prestiž</div><div class="lv-parts">' + parts.map((p) =>
      '<div class="lv-part"><span class="ic">' + p[0] + '</span><div><b>' + p[1] + '</b><small>' + p[3] + '</small>' + bar(p[2] / tot, 'thin') + '</div><em>' + Math.round(p[2]) + '</em></div>').join('') + '</div>';

    // najhitrejša pot
    const steps = bestSteps(s);
    if (next && steps.length) {
      h += '<div class="section-title">Najhitrejša pot naprej</div><div class="lv-steps">' + steps.map((o) => {
        const act = o.kind === 'buy' ? 'data-action="lvBuy" data-type="' + o.type + '"'
          : o.kind === 'up' ? 'data-action="lvUp" data-uid="' + o.uid + '"'
          : 'data-action="lvZone" data-id="' + o.id + '"';
        const lbl = o.kind === 'buy' ? 'Kupi' : o.kind === 'up' ? 'Nadgradi' : 'Zakupi';
        return '<div class="lv-step' + (o.afford ? '' : ' poor') + '"><div class="lvs-txt"><b>' + esc(o.label) + '</b><small>' + esc(o.sub) + '</small></div>' +
          '<span class="gain">+' + (Math.round(o.gain * 10) / 10).toString().replace('.', ',') + ' ⭐</span>' +
          '<button class="cta lvs-btn' + (o.afford ? '' : ' poor') + '" ' + act + '>' + lbl + ' · ' + U.money(o.cost) + '</button></div>';
      }).join('') + '</div>';
    }

    // časovnica ravni
    h += '<div class="section-title">Vse ravni in kaj odklenejo</div><div class="lv-road">';
    const cur = Math.max(d.level, s.maxLevel || 1);
    CFG.LEVELS.forEach((l) => {
      const state = l.lvl < cur ? 'done' : l.lvl === cur ? 'now' : 'lock';
      const items = Object.keys(CFG.ITEMS).filter((k) => CFG.ITEMS[k].level === l.lvl && CFG.ITEMS[k].group !== 'tiles');
      const byGroup = {};
      items.forEach((k) => { const g = CFG.ITEMS[k].group; (byGroup[g] = byGroup[g] || []).push(CFG.ITEMS[k].name); });
      const zones = CFG.ZONES.filter((z) => z.level === l.lvl);
      const floors = CFG.FLOORS.filter((f) => f.id > 0 && zones.some((z) => (z.floor || 0) === f.id));
      h += '<div class="lv-step-road ' + state + '">' +
        '<div class="dot">' + (state === 'done' ? '✓' : state === 'now' ? '★' : '🔒') + '</div>' +
        '<div class="body"><div class="t"><b>Raven ' + l.lvl + ' · ' + esc(l.name) + '</b><span>' + (l.prestige ? l.prestige + ' prestiža' : 'začetek') + '</span></div>' +
        '<p>' + esc(LVL_TXT[l.lvl] || '') + '</p>' +
        (floors.length ? '<div class="un"><i>🛗 Novo nadstropje</i> ' + floors.map((f) => esc(f.name)).join(', ') + '</div>' : '') +
        (zones.length ? '<div class="un"><i>🗺️ Prostor</i> ' + zones.map((z) => esc(z.name) + ' (' + U.compact(z.cost) + ')').join(' · ') + '</div>' : '') +
        Object.keys(byGroup).map((g) => '<div class="un"><i>' + (GROUP_NAMES[g] || g) + '</i> ' + byGroup[g].map(esc).join(' · ') + '</div>').join('') +
        '</div></div>';
    });
    h += '</div><p class="note">Raven se izračuna sproti iz prestiža. Ko jo enkrat dosežeš, ostane odklenjena, tudi če prestiž pozneje pade.</p>';

    UI.modal('<div class="modal-head"><h2>⭐ Pot do vrha</h2><button class="icon-btn" data-action="closeModal" aria-label="Zapri">✕</button></div>' + h, 'levels');
  };

  A.levels = () => UI.openLevels();
  A.lvBuy = (d) => { UI.closeModal(); UI.placeReturn = null; A.build(d); };
  A.lvUp = (d) => { UI.closeModal(); UI.game.select(+d.uid); };
  A.lvZone = (d) => { UI.closeModal(); A.buyZone(d); };
})(window.CT);

