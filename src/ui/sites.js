/* =========================================================================
 * CASINO TYCOON — okno »Lokacije« (v3.7)
 * Moje lokacije (preklop, pasivni dohodek, ekipa, upravnik, prodaja) in
 * nakup novih velikih lokacij po svetu, ko dosežeš raven 5.
 * ========================================================================= */
(function (CT) {
  'use strict';
  const CFG = CT.CFG;
  const U = CT.U;
  const UI = CT.UI;
  const A = UI.actions;
  const esc = U.esc;
  const Sites = CT.Sites;

  const money = (v) => U.money(v);
  const rate = (v) => U.money(v, { sign: true }) + '/h';

  function bar(p, cls) {
    return '<div class="lv-bar ' + (cls || '') + '"><i style="width:' + Math.round(U.clamp(p, 0, 1) * 100) + '%"></i></div>';
  }

  function ago(days) {
    const n = Math.floor(days);
    return n < 1 ? 'danes' : 'pred ' + n + (n === 1 ? ' dnevom' : n === 2 ? ' dnevoma' : ' dnevi');
  }

  function chips(def) {
    const c = [];
    const x = (v) => '×' + String(v).replace('.', ',');
    c.push('<span class="st-chip">👥 obisk ' + x(def.traffic) + '</span>');
    c.push('<span class="st-chip">💎 High Rollerji ' + x(def.vip) + '</span>');
    c.push('<span class="st-chip">🐋 kiti ' + x(def.whale) + '</span>');
    c.push('<span class="st-chip">💰 žepi gostov ' + x(def.bank) + '</span>');
    return c.join('');
  }

  function ownedCard(s, rec) {
    const def = Sites.def(rec.id);
    const here = rec.id === s.loc;
    const live = here ? Sites.snapshotActive(s) : rec;
    const eff = here ? 1 : Sites.efficiency(s, rec);
    const days = Sites.neglectDays(s, rec);
    const pr = here ? (s.siteEma || 0) : Sites.passiveRate(s, rec);
    const sale = Sites.saleValue(s, rec.id);
    const lastSite = Sites.count(s) < 2;
    const confirming = UI.confirmSite === rec.id;
    let h = '<div class="st-card' + (here ? ' here' : '') + '">' +
      '<div class="st-top"><span class="st-ic">' + def.icon + '</span><div class="st-name"><b>' + esc(def.name) + '</b>' +
      '<small>' + (here ? '📍 Tu si zdaj · aktivno vodenje' : '✈️ Vodeno na daljavo · zadnji obisk ' + ago(days)) + '</small></div>' +
      '<div class="st-rate ' + (pr >= 0 ? 'pos' : 'neg') + '"><small>' + (here ? 'povprečno / uro' : 'pasivno / uro') + '</small><b>' + rate(pr) + '</b></div></div>';
    if (!here) {
      h += '<div class="st-eff"><span>Stanje in donos ' + Math.round(eff * 100) + ' %</span>' + bar(eff, eff < 0.6 ? 'warn' : '') + '</div>';
    }
    h += '<div class="st-meta"><span>Oprema <b>' + U.compact(live.assets) + '</b></span><span>Prestiž <b>' + Math.round(live.prestige) + '</b></span><span>Stalni stroški <b>' + U.compact(live.fixed) + '/h</b></span></div>';
    h += '<div class="st-btns">';
    if (!here) {
      h += '<button class="btn primary" data-action="siteGo" data-id="' + rec.id + '">✈️ Odpotuj tja</button>';
      h += '<button class="btn" data-action="siteCrew" data-id="' + rec.id + '" title="Dan obratovalnih stroškov; donos se vrne na 100 %">🛠️ Ekipa ' + U.compact(Sites.crewCost(rec)) + '</button>';
    }
    h += '<button class="btn' + (rec.manager ? ' on' : '') + '" data-action="siteManager" data-id="' + rec.id + '" title="Upravnik stane ' + money(CFG.SITE_MANAGER_WAGE) + '/uro; donos ostane nad 80 %">🤵 Upravnik: ' + (rec.manager ? 'DA' : 'NE') + '</button>';
    if (!lastSite) {
      h += confirming
        ? '<button class="btn danger" data-action="siteSell" data-id="' + rec.id + '">Potrdi prodajo ' + U.compact(sale) + '</button>'
        : '<button class="btn ghost" data-action="siteSell" data-id="' + rec.id + '">🏷️ Prodaj ' + U.compact(sale) + '</button>';
    }
    h += '</div></div>';
    return h;
  }

  function shopCard(s, def) {
    const st = Sites.canBuy(s, def.id);
    const poor = !Sites.unlocked(s) ? 'Zaklenjeno do ravni ' + CFG.SITE_MIN_LEVEL : def.minPrestige && (s.d.prestige || 0) < def.minPrestige ? 'Ugled ' + U.num(s.d.prestige || 0) + ' / ' + U.num(def.minPrestige) : s.cash < def.price ? 'Manjka ' + U.compact(def.price - s.cash) : '';
    return '<div class="st-card shop' + (st.ok ? '' : ' poor') + '">' +
      '<div class="st-top"><span class="st-ic">' + def.icon + '</span><div class="st-name"><b>' + esc(def.name) + '</b><small>' + esc(def.blurb) + '</small></div>' +
      '<div class="st-price"><small>Cena</small><b>' + U.compact(def.price) + '</b></div></div>' +
      '<div class="st-chips">' + chips(def) + '<span class="st-chip">📐 ' + U.num(def.map.w * def.map.h) + ' polj</span>' + (def.minPrestige ? '<span class="st-chip">⭐ ugled ' + U.num(def.minPrestige) + '</span>' : '') + '</div>' +
      '<div class="st-btns"><button class="btn ' + (st.ok ? 'primary' : 'ghost') + '" data-action="siteBuy" data-id="' + def.id + '"' + (st.ok ? '' : ' aria-disabled="true"') + '>' +
      (st.ok ? '🌍 Kupi in odpotuj' : '🔒 ' + esc(poor)) + '</button></div></div>';
  }

  UI.openSites = function (keepScroll) {
    const s = UI.game.state;
    const ids = Object.keys(s.sites);
    const unlocked = Sites.unlocked(s);
    let passive = 0;
    ids.forEach((id) => { if (id !== s.loc) passive += Sites.passiveRate(s, s.sites[id]); });

    let h = '<div class="lv-head"><div class="lv-badge"><small>LOKACIJ</small><b>' + ids.length + '</b></div>' +
      '<div class="lv-info"><h2>🌍 Moje lokacije</h2>' +
      '<p>' + (unlocked
        ? 'Lahko vodiš več kazinojev hkrati: aktivno tistega, v katerem si, ostali prinašajo pasivni dohodek. Gotovina, ugled in dolg so skupni.'
        : 'Ko dosežeš <b>raven ' + CFG.SITE_MIN_LEVEL + '</b> (Legenda Monte Carla), se odpre svet: Las Vegas, Macau in Dubaj — vsak z eno veliko etažo, 10× več prostora.') + '</p>' +
      (ids.length > 1 ? '<div class="lv-sub"><span>Pasivno skupaj <b>' + rate(passive) + '</b></span><span>Gotovina <b>' + money(s.cash) + '</b></span></div>' : '') +
      '</div></div>';

    h += '<div class="section-title">Moje lokacije</div><div class="st-list">' + ids.map((id) => ownedCard(s, s.sites[id])).join('') + '</div>';

    h += '<div class="section-title">Nove lokacije</div>';
    if (!unlocked) {
      const need = CFG.LEVELS.find((l) => l.lvl === CFG.SITE_MIN_LEVEL);
      h += '<div class="st-lock"><span>🔒</span><div><b>Odpre se na ravni ' + CFG.SITE_MIN_LEVEL + ' · ' + esc(need.name) + '</b>' +
        '<small>Potrebuješ ' + need.prestige + ' prestiža (zdaj ' + Math.floor(s.d.prestige) + '). Ogledaš si lahko, kaj te čaka:</small>' + bar(Math.min(1, s.d.prestige / need.prestige)) + '</div></div>';
    }
    h += '<div class="st-list">' + Object.keys(CFG.SITE_DEFS).filter((id) => !Sites.has(s, id)).map((id) => shopCard(s, CFG.SITE_DEFS[id])).join('') + '</div>';
    if (Object.keys(CFG.SITE_DEFS).every((id) => Sites.has(s, id))) h += '<p class="note">Imaš vse lokacije na svetu. Impresivno, direktor! 🏆</p>';

    h += '<div class="section-title">Kako deluje</div><ul class="st-notes">' +
      '<li>Nova lokacija je <b>ena velika etaža</b> (56 × 48 polj, 10× več kot eno nadstropje resorta). Začneš z glavno dvorano in prvimi avtomati zastonj, ostale cone zakupiš postopoma.</li>' +
      '<li>Odklenjeno ostane vse: vse naprave, ruleti, Titan Millions, arena. Mrežni jackpot Titan je <b>skupen</b> vsem lokacijam.</li>' +
      '<li>Lokacija, ki je ne vodiš, prinaša <b>' + Math.round(CFG.SITE_PASSIVE * 100) + ' %</b> svojega običajnega dobička, nato donos počasi pada (do 40 %), če je dolgo ne obiščeš.</li>' +
      '<li><b>Vzdrževalna ekipa</b> na daljavo vrne donos na 100 %. <b>Upravnik</b> (' + money(CFG.SITE_MANAGER_WAGE) + '/uro) ga drži nad 80 %.</li>' +
      '<li>Matični resort lahko obdržiš, nadgrajuješ občasno ali ga <b>prodaš</b> (oprema + del zemljišča + dobiček).</li></ul>';

    const card = document.getElementById('modalCard');
    const top = keepScroll && card ? card.scrollTop : 0;
    UI.modal('<div class="modal-head"><h2>🌍 Lokacije</h2><button class="icon-btn" data-action="closeModal" aria-label="Zapri">✕</button></div>' + h, 'levels sites');
    if (keepScroll && card) card.scrollTop = top;
  };

  A.sites = () => { UI.confirmSite = null; UI.openSites(); };

  A.siteGo = (d) => {
    const s = UI.game.state;
    UI.closeModal();
    CT.Sites.switchTo(s, d.id);
    CT.Audio.play('levelup');
  };
  A.siteCrew = (d) => {
    const r = CT.Sites.sendCrew(UI.game.state, d.id);
    if (!r.ok) UI.toast(r.reason, 'warn');
    UI.openSites(true);
  };
  A.siteManager = (d) => {
    CT.Sites.toggleManager(UI.game.state, d.id);
    UI.openSites(true);
  };
  A.siteSell = (d) => {
    const s = UI.game.state;
    if (UI.confirmSite !== d.id) {
      UI.confirmSite = d.id;
      UI.openSites(true);
      setTimeout(() => { if (UI.confirmSite === d.id) { UI.confirmSite = null; if (UI.modalOpen && String(UI.modalOpen).indexOf('sites') >= 0) UI.openSites(true); } }, 4000);
      return;
    }
    UI.confirmSite = null;
    const r = CT.Sites.sell(s, d.id);
    if (!r.ok) UI.toast(r.reason, 'warn');
    UI.openSites(true);
  };
  A.siteBuy = (d) => {
    const s = UI.game.state;
    const r = CT.Sites.buy(s, d.id);
    if (!r.ok) { UI.toast(r.reason, 'warn'); CT.Events.emit('sound', 'error'); return; }
    UI.closeModal();
  };

  /** Kratek opis aktivne lokacije za zgornjo vrstico. */
  UI.siteChip = function (s) {
    const def = Sites.def(s.loc);
    let passive = 0;
    Object.keys(s.sites).forEach((id) => { if (id !== s.loc) passive += Sites.passiveRate(s, s.sites[id]); });
    return { icon: def.icon, name: def.name, short: def.short, multi: Sites.count(s) > 1, passive };
  };

  /* ------------------------- preklop lokacije: pogled, meniji, shranjevanje ------------------------- */
  CT.Events.on('siteSwitch', () => {
    const g = CT.Game;
    if (!g || !g.state) return;
    const R = CT.Render;
    if (g.cancel) g.cancel();
    g.viewFloor = 0;
    g.hoverZone = null;
    g.select(null);
    if (R) { R.floats.length = 0; R.particles.length = 0; R.smoke.length = 0; if (R.anim) R.anim.clear(); }
    UI.lastHtml = {};
    UI.closeDrawer();
    UI.renderFloors();
    UI.renderHud(true);
    if (UI.renderMbar) UI.renderMbar();
    g.navHome();
    const def = Sites.def(g.state.loc);
    UI.toast(def.icon + ' ' + def.name + ' — dobrodošel!', 'win');
    CT.Save.save(g.state);
  });
  CT.Events.on('siteBought', (e) => UI.banner('NOVA LOKACIJA', Sites.name(e.id)));
  CT.Events.on('siteSold', () => { if (CT.Game && CT.Game.state) CT.Save.save(CT.Game.state); });
})(window.CT);

