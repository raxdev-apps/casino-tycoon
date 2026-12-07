/* =========================================================================
 * CASINO TYCOON — pomočnik (v3.8)
 * Igralec izbere svetovalca, ki mu glede na stanje igre pove, kaj naj naredi
 * naprej. Največ 3 namigi na uro (realni čas); preostali čas pomočnik ponovi
 * že dane nasvete.
 * ========================================================================= */
(function (CT) {
  'use strict';
  const CFG = CT.CFG;
  const U = CT.U;
  const UI = CT.UI;
  const A = UI.actions;
  const esc = U.esc;
  const LIMIT = 3;
  const WINDOW = 60 * 60 * 1000;

  const PERSONAS = {
    lara: {
      name: 'Lara', role: 'Gostiteljica in svetovalka', emoji: '👩‍💼', c1: '#ff8fc0', c2: '#a8286a',
      blurb: 'Prijazna in potrpežljiva. Pove, kaj gostje potrebujejo, in te lepo vodi korak za korakom.',
      open: ['Imam idejo! ', 'Pozorno sem opazovala goste. ', 'Direktor, poslušaj: ', 'Mislim, da je zdaj pravi čas. '],
    },
    maks: {
      name: 'Maks', role: 'Finančni direktor', emoji: '🧑‍💼', c1: '#6db8ff', c2: '#1d4f9a',
      blurb: 'Hladen analitik. Gleda številke, stroške in donosnost, da ne zapraviš denarja po nepotrebnem.',
      open: ['Po številkah: ', 'Moj izračun pravi: ', 'Kratko in jedrnato: ', 'Priporočam: '],
    },
    viktor: {
      name: 'Viktor', role: 'Veteran iz Monte Carla', emoji: '🎩', c1: '#ffd27a', c2: '#8a5a12',
      blurb: 'Štirideset let za ruleto. Nasveti z izkušnjami, malo humorja in veliko občutka za goste.',
      open: ['Verjemi staremu lisjaku: ', 'V Monte Carlu bi rekli: ', 'Sinko, ', 'Eh, to sem že videl. '],
    },
  };
  UI.PERSONAS = PERSONAS;

  function st(s) {
    const h = s.settings.helper = s.settings.helper || { persona: null, stamps: [], hist: [], shown: {} };
    if (!h.stamps) h.stamps = [];
    if (!h.hist) h.hist = [];
    if (!h.shown) h.shown = {};
    return h;
  }

  /** Časi namigov v zadnji uri. */
  function recent(h) {
    const now = Date.now();
    h.stamps = h.stamps.filter((t) => now - t < WINDOW);
    return h.stamps;
  }
  UI.helperLeft = function (s) { return LIMIT - recent(st(s)).length; };

  /* ------------------------- Pravila (po prednosti) ------------------------- */

  const money = (v) => U.money(v);

  function rules(s) {
    const d = s.d;
    const out = [];
    const items = s.items;
    const count = (type) => items.filter((i) => i.type === type).length;
    const games = items.filter((i) => CFG.ITEMS[i.type].game);
    const broken = items.filter((i) => i.broken);
    const needDealers = items.filter((i) => CFG.ITEMS[i.type].needsDealer).length;
    const lvl = d.level;
    const add = (id, prio, text, action) => out.push({ id, prio, text, action });

    if (s.cash < 3000 && s.debt < d.creditLimit - 10000) {
      add('cash', 0, 'Gotovine zmanjkuje. Vzemi manjše posojilo v Statistiki in ga vrni, ko se denar vrne — račune moraš plačevati sproti.', { label: 'Odpri statistiko', run: () => A.stats && A.stats() });
    }
    if (broken.length && d.techs === 0) {
      add('tech', 1, 'Imaš pokvarjene naprave, hišnega serviserja pa ne. Zunanji serviser je drag in počasen; zaposli serviserja — hitro se povrne.', { label: 'Odpri osebje', run: () => UI.openDrawer('staff') });
    }
    if (CT.Venue && CT.Venue.stageTier(s) && CT.Venue.slots(s).some((x) => !x.chosen)) {
      add('program', 1, 'Oder čaka na program! Vsak petek in soboto izbereš nastop; brez izbire ostane oder prazen.', { label: 'Izberi program', run: () => UI.openProgram() });
    }
    if (needDealers > d.dealers) {
      add('dealer', 1, 'Nekaj miz čaka na delivca (' + needDealers + ' miz, ' + d.dealers + ' delivcev). Brez delivca miza ne zasluži nič. Zaposli delivca in ga dodeli mizi.', { label: 'Odpri osebje', run: () => UI.openDrawer('staff') });
    }
    if (!items.some((i) => CFG.ITEMS[i.type].service === 'smoke') && s.guests.filter((g) => g.smoker && g.urge > 85).length >= 3) {
      add('smoke', 2, 'Kadilci so nejevoljni — nimajo kje kaditi in zato prej odidejo. Postavi kadilnico (steklena kabina je poceni).', { label: 'Kupi kadilnico', run: () => { UI.buildTab = 'service'; UI.openDrawer('build'); } });
    }
    if (d.toilets === 0 && s.guests.length >= 6) {
      add('wc', 2, 'Gostje nimajo sanitarij! To hitro pokvari razpoloženje in ugled. Postavi WC v katerokoli cono.', { label: 'Kupi WC', run: () => { UI.buildTab = 'service'; UI.openDrawer('build'); } });
    }
    if (count('bar') === 0 && lvl >= 1 && games.length >= 4) {
      add('bar', 3, 'Bar je baza za natakarje in zadrži goste pri igrah. S štirimi igrami si že dovolj velik, da se splača.', { label: 'Odpri storitve', run: () => { UI.buildTab = 'service'; UI.openDrawer('build'); } });
    }
    if (count('atm') === 0 && games.length >= 5) {
      add('atm', 3, 'Gostom zmanjka denarja sredi igre. Bankomat jih vrne k avtomatom z novimi žepi (ti pa dobiš provizijo).', { label: 'Odpri storitve', run: () => { UI.buildTab = 'service'; UI.openDrawer('build'); } });
    }
    if (s.reputation < 45 && s.guests.length > 4) {
      add('rep', 2, 'Ugled je nizek (' + Math.round(s.reputation) + ' %). Preveri sanitarije, bar, natakarje in hitra popravila. Zadovoljni gostje se vračajo.', { label: 'Pokaži storitve', run: () => { UI.buildTab = 'service'; UI.openDrawer('build'); } });
    }
    if (s.d.seats > 0 && s.guests.length > d.seats * 1.1 && s.cash > 5000) {
      add('seats', 3, 'Gostje čakajo na prosta mesta. Dodaj nove naprave ali nadgradi obstoječe — to je najhitrejša pot do več denarja.', { label: 'Odpri naprave', run: () => { UI.buildTab = 'slots'; UI.openDrawer('build'); } });
    }
    // najboljši naslednji korak
    let steps = UI.bestSteps ? UI.bestSteps(s) : [];
    // dekor šele, če ni nič pametnejšega: najprej naprave, ki služijo
    const core = steps.filter((x) => !(x.type && CFG.ITEMS[x.type].group === 'decor'));
    if (core.length) steps = core;
    const best = steps.find((x) => x.afford);
    if (best) {
      add('step:' + best.kind + (best.type || best.uid || best.id), 4, 'Najboljši naslednji korak: <b>' + esc(best.label) + '</b> za ' + money(best.cost) + '. Za ta denar prinese največ prestiža in prometa.', {
        label: best.kind === 'zone' ? 'Odpri prostor' : best.kind === 'buy' ? 'Pokaži napravo' : 'Pot do vrha',
        run: () => {
          if (best.kind === 'zone') UI.openDrawer('space');
          else if (best.kind === 'buy') { UI.buildTab = CFG.ITEMS[best.type].group; UI.openDrawer('build'); }
          else UI.openLevels();
        },
      });
    } else if (steps.length) {
      const nx = steps[0];
      add('save', 4, 'Naslednji dober korak je <b>' + esc(nx.label) + '</b>, a stane ' + money(nx.cost) + '. Še malo zbiraj — igraj hitreje (2×, 3×) in počakaj.', { label: 'Pot do vrha', run: () => UI.openLevels() });
    }
    if (d.nextLevel && d.levelProgress > 0.8) {
      add('lvl', 4, 'Raven ' + (lvl + 1) + ' je tik pred vrati (' + Math.round(d.levelProgress * 100) + ' %). Odpre nove naprave in prostore.', { label: 'Pot do vrha', run: () => UI.openLevels() });
    }
    if (lvl >= CFG.SITE_MIN_LEVEL && CT.Sites && CT.Sites.count(s) < 2 && s.cash >= CFG.SITE_DEFS.vegas.price) {
      add('site', 2, 'Imaš dovolj denarja za novo lokacijo! Las Vegas, Macau ali Dubaj — 10× več prostora. Matični resort ti medtem služi pasivno.', { label: 'Lokacije', run: () => A.sites() });
    }
    // splošni nasveti (kadar ni nič nujnega)
    add('tip1', 8, 'Nadgradnja naprave (zvezdice ★) dvigne privlačnost za 35 % — pogosto ceneje od nakupa nove naprave.', { label: 'Pot do vrha', run: () => UI.openLevels() });
    add('tip2', 8, 'Lepša tla dvignejo razpoloženje in prestiž. V Napravah odpri zavihek »Tla« in jih položi pred popularne igre.', { label: 'Odpri tla', run: () => { UI.buildTab = 'tiles'; UI.openDrawer('build'); } });
    add('tip3', 9, 'Kadar zadeneš velik jackpot, se ne ustraši — mrežni jackpot Titan Millions je skupen in dolgoročno uravnotežen. Pomembno je, da imaš gotovinsko rezervo.', null);
    add('tip4', 9, 'Prostor lahko pogledaš tudi iz drugega kota: zavrti pogled s tipkama Q/E ali z gumbi levo spodaj.', null);
    out.sort((a, b) => a.prio - b.prio);
    return out;
  }

  /** Izbere nasvet; ne ponavlja nasvetov iz zadnjih 15 minut, dokler so druge možnosti. */
  function pickHint(s, h) {
    const now = Date.now();
    const list = rules(s);
    const fresh = list.filter((r) => !h.shown[r.id] || now - h.shown[r.id] > 15 * 60 * 1000);
    return (fresh[0] || list.sort((a, b) => (h.shown[a.id] || 0) - (h.shown[b.id] || 0))[0]);
  }

  /* ------------------------- Okno ------------------------- */

  function avatar(p, size) {
    return '<span class="hp-av" style="--c1:' + p.c1 + ';--c2:' + p.c2 + ';' + (size ? 'width:' + size + 'px;height:' + size + 'px;font-size:' + Math.round(size * 0.55) + 'px' : '') + '">' + p.emoji + '</span>';
  }

  function minutesLeft(h) {
    const r = recent(h);
    if (r.length < LIMIT) return 0;
    return Math.max(1, Math.ceil((Math.min.apply(null, r) + WINDOW - Date.now()) / 60000));
  }

  function pips(left) {
    let h = '';
    for (let i = 0; i < LIMIT; i++) h += '<i class="' + (i < left ? 'on' : '') + '"></i>';
    return '<span class="hp-pips" title="Preostali namigi v tej uri">' + h + '</span>';
  }

  function chooseHtml() {
    return '<div class="modal-head"><h2>💡 Izberi pomočnika</h2><button class="icon-btn" data-action="closeModal" aria-label="Zapri">✕</button></div>' +
      '<p class="note">Pomočnik ti svetuje, kaj naj narediš naprej, kadar ne veš, kako naprej. Dobiš lahko <b>3 namige na uro</b>. Pomočnika lahko kadarkoli zamenjaš.</p>' +
      '<div class="hp-list">' + Object.keys(PERSONAS).map((k) => {
        const p = PERSONAS[k];
        return '<div class="hp-card">' + avatar(p, 64) + '<div class="hp-info"><b>' + p.name + '</b><small>' + p.role + '</small><p>' + p.blurb + '</p></div>' +
          '<button class="btn primary" data-action="helperPick" data-id="' + k + '">Izberi</button></div>';
      }).join('') + '</div>';
  }

  function chatHtml(s, h, msg) {
    const p = PERSONAS[h.persona];
    const left = LIMIT - recent(h).length;
    let body = '';
    if (msg) {
      body = '<div class="hp-bubble">' + msg.text + '</div>' +
        '<div class="hp-actions">' + (msg.action ? '<button class="btn primary" data-action="helperDo">' + esc(msg.action.label) + ' ▸</button>' : '') +
        (left > 0 ? '<button class="btn" data-action="helperAsk">Še en namig</button>' : '') + '</div>';
    }
    const hist = h.hist.slice(-3).reverse();
    return '<div class="modal-head"><h2>💡 Pomočnik</h2><button class="icon-btn" data-action="closeModal" aria-label="Zapri">✕</button></div>' +
      '<div class="hp-head">' + avatar(p, 58) + '<div><b>' + p.name + '</b><small>' + p.role + '</small></div><div class="hp-left">' + pips(left) + '<small>' + left + '/' + LIMIT + ' namigov</small></div></div>' +
      (body || '<div class="hp-bubble">Pozdravljen, direktor! Kliči me, kadar ne veš, kako naprej.</div><div class="hp-actions"><button class="btn primary" data-action="helperAsk">💡 Kaj naj naredim?</button></div>') +
      (left === 0 && !msg ? '' : '') +
      (hist.length ? '<div class="section-title">Zadnji nasveti</div><div class="hp-hist">' + hist.map((x) => '<div>' + x.text + '</div>').join('') + '</div>' : '') +
      '<div class="hp-foot"><button class="btn ghost" data-action="helperChange">Zamenjaj pomočnika</button></div>';
  }

  let current = null;

  UI.openHelper = function (msg) {
    const s = UI.game.state;
    const h = st(s);
    if (!h.persona || !PERSONAS[h.persona]) { UI.modal(chooseHtml(), 'levels helper'); return; }
    UI.modal(chatHtml(s, h, msg === undefined ? current : msg), 'levels helper');
    UI.renderHelperFab();
  };

  A.helper = () => { current = null; UI.openHelper(null); };
  A.helperPick = (d) => {
    const h = st(UI.game.state);
    h.persona = d.id;
    current = null;
    UI.openHelper(null);
  };
  A.helperChange = () => { UI.modal(chooseHtml(), 'levels helper'); };
  A.helperAsk = () => {
    const s = UI.game.state;
    const h = st(s);
    const p = PERSONAS[h.persona];
    const left = LIMIT - recent(h).length;
    if (left <= 0) {
      const m = minutesLeft(h);
      current = { text: '<b>Za zdaj sem ti dal že vse tri namige.</b> Naslednji bo na voljo čez <b>' + m + ' min</b>. Medtem poglej zadnje nasvete spodaj ali igraj hitreje.', action: null };
      UI.openHelper(current);
      return;
    }
    const r = pickHint(s, h);
    const open = p.open[Math.floor(Math.random() * p.open.length)];
    h.stamps.push(Date.now());
    h.shown[r.id] = Date.now();
    h.hist.push({ t: Date.now(), text: r.text });
    if (h.hist.length > 12) h.hist.shift();
    current = { text: open + r.text, action: r.action };
    UI.openHelper(current);
  };
  A.helperDo = () => {
    const m = current;
    UI.closeModal();
    if (m && m.action && m.action.run) m.action.run();
  };

  /* ------------------------- Plavajoči gumb ------------------------- */

  UI.renderHelperFab = function () {
    const s = UI.game && UI.game.state;
    if (!s) return;
    let el = document.getElementById('helperFab');
    if (!el) {
      el = document.createElement('button');
      el.id = 'helperFab';
      el.setAttribute('data-action', 'helper');
      el.setAttribute('aria-label', 'Pomočnik');
      document.body.appendChild(el);
    }
    const h = st(s);
    const p = h.persona ? PERSONAS[h.persona] : null;
    const left = UI.helperLeft(s);
    const html = (p ? avatar(p, 34) : '<span class="hp-av" style="--c1:#ffd27a;--c2:#8a5a12">💡</span>') + '<span class="hp-fab-t">' + (p ? esc(p.name) : 'Pomočnik') + '</span><span class="hp-badge' + (left === 0 ? ' zero' : '') + '">' + left + '</span>';
    if (el.dataset.h !== html) { el.innerHTML = html; el.dataset.h = html; }
    // namizni meni: značka na gumbu »Pomočnik« v levem meniju
    const db = document.querySelector('#dockHelper .dock-badge');
    if (db) { db.textContent = left > 0 ? String(left) : ''; db.classList.toggle('on', left > 0); }
  };
})(window.CT);

