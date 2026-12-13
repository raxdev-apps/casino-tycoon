/* =========================================================================
 * CASINO TYCOON — predstran v4.8 ("Črna mat z gravuro")
 * Mat črno ozadje z vgraviranim vzorcem CT in velikim žetonom, zlat logotip,
 * kartica "Nadaljuj" iz prave shranjene igre in slike iz igre.
 * ========================================================================= */
(function (CT) {
  'use strict';
  const U = CT.U;
  const L = { open: false };

  const TIPS = [
    'Namig: brez WC gostje hitro odidejo. Vsaj ena toaleta je obvezna.',
    'Namig: varnostniki in kamere zmanjšajo prepire, žeparije in goljufije.',
    'Namig: vsak petek in soboto ob 21:00 izbereš nastop na odru.',
    'Namig: dražji avtomati se redkeje kvarijo, a stanejo več.',
    'Namig: ko prideš do ravni 5, lahko kupiš resort v Las Vegasu, Macau ali Dubaju.',
    'Namig: ne ostani brez gotovine. Plače in najem se plačujejo vsako uro.',
    'Namig: vsako napravo lahko nadgradiš na 3 stopnje, vsaka je vidno lepša.',
  ];
  const LV_UNL = ['Avtomati in prvi gostje', 'Mize, restavracija in bar', 'Hotel, poker, varnost, oder', 'Arena, video wall, bazen', 'Spa in lokacije po svetu'];
  let tipTimer = 0;

  /** Vgravirano ozadje (SVG): vzorec CT + simboli, velik žeton, zlate obrobe. */
  function bgSvg() {
    return '<svg class="lx-bgsvg" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><defs>' +
      '<pattern id="lxMono" width="180" height="180" patternUnits="userSpaceOnUse"><g font-family="Playfair Display, Georgia, serif" font-weight="700" text-anchor="middle">' +
      '<text x="90" y="82" font-size="52" fill="#fff" letter-spacing="2">CT</text><path d="M90 100 l9 12 -9 12 -9 -12z" fill="#fff"/>' +
      '<text x="0" y="-2" font-size="30" fill="#fff">♠</text><text x="180" y="-2" font-size="30" fill="#fff">♠</text><text x="0" y="178" font-size="30" fill="#fff">♠</text><text x="180" y="178" font-size="30" fill="#fff">♠</text>' +
      '<text x="90" y="178" font-size="24" fill="#fff">♦</text><text x="90" y="-2" font-size="24" fill="#fff">♦</text><text x="0" y="96" font-size="24" fill="#fff">♣</text><text x="180" y="96" font-size="24" fill="#fff">♣</text></g></pattern>' +
      '<filter id="lxEng" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feGaussianBlur in="SourceAlpha" stdDeviation="1.1" result="b"/>' +
      '<feSpecularLighting in="b" surfaceScale="3.2" specularConstant="0.9" specularExponent="22" lighting-color="#ffe2a8" result="sp"><feDistantLight azimuth="235" elevation="38"/></feSpecularLighting>' +
      '<feComposite in="sp" in2="SourceAlpha" operator="in" result="spc"/><feFlood flood-color="#000" flood-opacity=".55"/><feComposite in2="SourceAlpha" operator="in" result="dk"/>' +
      '<feMerge><feMergeNode in="dk"/><feMergeNode in="spc"/></feMerge></filter>' +
      '<radialGradient id="lxSpot" cx=".72" cy=".42" r=".6"><stop offset="0" stop-color="#ffd98f" stop-opacity=".30"/><stop offset=".5" stop-color="#ffb84a" stop-opacity=".07"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>' +
      '<linearGradient id="lxRim" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#c98a2b" stop-opacity="0"/><stop offset=".5" stop-color="#ffe7a8"/><stop offset="1" stop-color="#c98a2b" stop-opacity="0"/></linearGradient></defs>' +
      '<rect width="1440" height="900" fill="#0d0d10"/>' +
      '<rect width="1440" height="900" fill="url(#lxMono)" filter="url(#lxEng)" opacity=".95"/>' +
      '<rect width="1440" height="900" fill="url(#lxSpot)"/>' +
      '<g transform="translate(1000,470) scale(.62)" filter="url(#lxEng)"><circle r="300" fill="none" stroke="#fff" stroke-width="5"/><circle r="270" fill="none" stroke="#fff" stroke-width="2"/>' +
      '<text y="60" font-family="Playfair Display, Georgia, serif" font-weight="700" font-size="230" text-anchor="middle" fill="#fff" letter-spacing="6">CT</text><path d="M-110 100H110" stroke="#fff" stroke-width="3"/>' +
      '<text y="150" font-family="sans-serif" font-weight="600" font-size="26" text-anchor="middle" fill="#fff" letter-spacing="14">CASINO TYCOON</text><text y="-120" font-size="64" text-anchor="middle" fill="#fff">♠</text></g>' +
      '<rect x="36" y="36" width="1368" height="828" rx="26" fill="none" stroke="url(#lxRim)" stroke-width="1.5" opacity=".7"/>' +
      '<rect x="46" y="46" width="1348" height="808" rx="20" fill="none" stroke="#e8b75a" stroke-width=".6" opacity=".35"/></svg>';
  }

  /** Prikaže predstran. onStart(choice) se pokliče ob izbiri ('continue' | 'new'). */
  L.show = function (onStart) {
    let el = document.getElementById('landing');
    if (!el) {
      el = document.createElement('div');
      el.id = 'landing';
      document.getElementById('app').appendChild(el);
    }
    const IM = CT.LandingImgs || {};
    const save = CT.Save.peek();
    const canContinue = save && !save.gameOver;
    const levels = CT.CFG.LEVELS;
    const lvl = canContinue ? Math.max(1, Math.min(levels.length, save.level || 1)) : 1;
    const lvName = levels[lvl - 1].name;
    const prog = levels.map((_, i) => '<i class="' + (i < lvl ? 'on' : '') + '"></i>').join('');
    const itemsN = Object.keys(CT.CFG.ITEMS).length;
    const when = (() => {
      if (!canContinue || !save.savedAt) return '';
      const m = Math.max(0, Math.round((Date.now() - save.savedAt) / 60000));
      const en = CT.LANG === 'en';
      if (m < 2) return en ? 'just now' : 'pravkar';
      if (m < 60) return en ? m + ' min ago' : 'pred ' + m + ' min';
      if (m < 1440) return en ? Math.round(m / 60) + ' h ago' : 'pred ' + Math.round(m / 60) + ' h';
      return en ? Math.round(m / 1440) + ' days ago' : 'pred ' + Math.round(m / 1440) + ' dnevi';
    })();
    const card = canContinue
      ? '<div class="lx-lbl">NADALJUJ</div><h3>' + lvName + '</h3><div class="lx-sub">Dan ' + save.day + (when ? ' · shranjeno ' + when : '') + '</div>' +
        '<div class="lx-thumb" style="background-image:url(' + (IM.vip || '') + ')"><span>' + save.items + ' naprav' + (save.sites > 1 ? ' · ' + save.sites + ' lokacije' : '') + '</span></div>' +
        '<div class="lx-kv"><div><label>Gotovina</label><b>' + U.money(save.cash) + '</b></div><div><label>Raven</label><b class="g">' + lvl + ' / ' + levels.length + '</b></div></div>' +
        '<div class="lx-prog">' + prog + '</div>' +
        '<button class="lx-cont" data-ld="continue">Nadaljuj igro ▸</button>'
      : '<div class="lx-lbl">TVOJA POT</div><h3>' + lvName + '</h3><div class="lx-sub">Začneš z majhno dvorano in $30.000</div>' +
        '<div class="lx-thumb" style="background-image:url(' + (IM.grand || '') + ')"><span>Cilj: ' + levels[levels.length - 1].name + '</span></div>' +
        '<div class="lx-kv"><div><label>Začetni kapital</label><b>$30.000</b></div><div><label>Ravni</label><b class="g">' + levels.length + '</b></div></div>' +
        '<div class="lx-prog" style="margin-bottom:0">' + prog + '</div>';
    const cards = [
      ['grand', 'Mega avtomati', 'Ukrivljeni zasloni, jackpoti'],
      ['vip', 'Live mize', 'Ruleta, poker, blackjack'],
      ['pool', 'Strešni bazen', 'Hotel, spa in wellness'],
      ['arena', 'Športna arena', 'Video wall in stave'],
    ].map((c) => '<div class="lx-card"><div class="im" style="background-image:url(' + (IM[c[0]] || '') + ')"></div><span>' + c[1] + '<small>' + c[2] + '</small></span></div>').join('');
    el.innerHTML =
      bgSvg() + '<div class="lx-shade"></div>' +
      '<main class="lx-main">' +
      '<div class="lx-top"><span style="display:inline-flex;gap:8px;align-items:center;flex-wrap:wrap"><span class="lx-chip"><i class="lx-dot"></i> Casino Tycoon · <b>v5.4.2</b></span><span class="lx-chip lx-beta">BETA</span>' +
      '<span class="lx-lang" data-notr><button data-ld-lang="sl" class="' + (CT.LANG === 'sl' ? 'on' : '') + '">SL</button><button data-ld-lang="en" class="' + (CT.LANG === 'en' ? 'on' : '') + '">EN</button></span><span data-rx-slot></span></span>' +
      (canContinue ? '<span class="lx-chip">🏆 Najvišja raven: <b>' + lvName + '</b></span>' : '<span class="lx-chip">🎰 <b>' + itemsN + '+</b> naprav in miz</span>') + '</div>' +
      '<section class="lx-left">' +
      '<div class="lx-kicker">Zgradi · Upravljaj · Osvoji svet</div>' +
      '<h1 class="lx-logo"><span class="l1">CASINO</span><span class="l2">TYCOON</span></h1>' +
      '<p class="lx-tag">Od treh avtomatov v najeti dvorani do <b>resorta s hotelom, strešnim bazenom in areno</b>. Vsaka odločitev je tvoja — vsak dolar tudi.</p>' +
      '<div class="lx-ctas"><button class="lx-play" data-ld="new"><i class="tri"></i><span>NOVA IGRA<small>Začetni kapital $30.000</small></span></button>' +
      '<button class="lx-ghost" data-ld="load">Naloži iz kode</button></div>' +
      '<p class="lx-tip" id="ldTip"></p></section>' +
      '<aside class="lx-cont-card">' + card + '</aside>' +
      '<section class="lx-strip">' + cards +
      '<div class="lx-stats"><div><b>' + itemsN + '+</b><span>naprav in miz</span></div><div><b>5</b><span>ravni do legende</span></div><div><b>3</b><span>stopnje nadgradenj</span></div><div><b>4</b><span>lokacije po svetu</span></div></div></section>' +
      '</main>';
    el.classList.remove('hidden', 'leaving');
    document.body.classList.add('landing-open');
    L.open = true;
    el.onclick = (e) => {
      const lb = e.target.closest('[data-ld-lang]');
      if (lb) { if (lb.dataset.ldLang !== CT.LANG) CT.I18n.setLang(lb.dataset.ldLang, canContinue); return; }
      const b = e.target.closest('[data-ld]');
      if (!b) return;
      CT.Audio.init();
      CT.Audio.play('click');
      const choice = b.dataset.ld;
      if (choice === 'load') { CT.UI.saveDialog(); return; }
      if (choice === 'new' && canContinue && !b.classList.contains('confirm')) {
        b.classList.add('confirm');
        const t = b.querySelector('span') || b;
        t.innerHTML = 'POTRDI NOVO IGRO<small>prepiše shranjeno igro</small>';
        return;
      }
      L.hide();
      onStart(choice);
    };
    const tip = document.getElementById('ldTip');
    let ti = Math.floor(Math.random() * TIPS.length);
    const showTip = () => { if (!tip) return; tip.classList.remove('in'); setTimeout(() => { tip.textContent = TIPS[ti++ % TIPS.length]; tip.classList.add('in'); }, 250); };
    showTip();
    clearInterval(tipTimer);
    tipTimer = setInterval(showTip, 7000);
  };

  L.hide = function () {
    const el = document.getElementById('landing');
    L.open = false;
    clearInterval(tipTimer);
    document.body.classList.remove('landing-open');
    if (el) {
      el.classList.add('leaving');
      setTimeout(() => el.classList.add('hidden'), 600);
    }
  };

  L.isOpen = () => L.open;
  CT.Landing = L;
})(window.CT);

