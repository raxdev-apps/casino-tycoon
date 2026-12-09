/* =========================================================================
 * CASINO TYCOON v5.3 — vmesnik: prikazi na zemljevidu (gumb in legenda),
 * imena con na tleh (nastavitev), fotografija ob velikem jackpotu in album
 * dosežkov, oznake dni v koledarju (jackpot, nastop).
 * ========================================================================= */
(function (CT) {
  'use strict';
  const CFG = CT.CFG;
  const U = CT.U;
  const UI = CT.UI;
  const Ev = CT.Events;
  const O = CT.Overlay;
  const A = UI.actions;
  const G = () => CT.Game;

  /* ------------------------- prikazi na zemljevidu ------------------------- */

  function legendEl() {
    let el = document.getElementById('ovlLegend');
    if (!el) {
      el = document.createElement('div');
      el.id = 'ovlLegend';
      el.className = 'hidden';
      document.getElementById('app').appendChild(el);
    }
    return el;
  }
  function renderLegend() {
    const el = legendEl();
    const btn = document.getElementById('navOvl');
    const m = O.mode;
    document.body.classList.toggle('ovl-on', !!m);
    if (btn) { btn.textContent = m ? O.INFO[m].icon : '👁'; btn.classList.toggle('on', !!m); }
    if (!m) { el.className = 'hidden'; return; }
    const info = O.INFO[m];
    const grad = info.grad ? '<div class="ovl-scale"><span>' + info.lo + '</span><i style="background:linear-gradient(90deg,' + info.grad.join(',') + ')"></i><span>' + info.hi + '</span></div>' : '<div class="ovl-scale"><span class="ovl-key r">■ pokvarjena</span><span class="ovl-key a">■ opozorilo</span></div>';
    el.className = '';
    el.innerHTML = '<div class="ovl-modes">' + O.MODES.map((k) => '<button data-action="ovlSet" data-v="' + k + '" class="' + (k === m ? 'on' : '') + '" title="' + O.INFO[k].name + '">' + O.INFO[k].icon + '<small>' + O.INFO[k].name + '</small></button>').join('') +
      '<button data-action="ovlSet" data-v="" class="x" title="Izklopi prikaz (O)">✕</button></div>' + grad +
      '<div class="ovl-sum" id="ovlSum">' + U.esc(O.summary(G().state)) + '</div>';
  }
  Ev.on('overlay', renderLegend);
  A.ovlCycle = () => O.cycle();
  A.ovlSet = (d) => O.set(d.v || null);
  let sumAcc = 0;
  const baseTick = UI.tick;
  UI.tick = function (dt) {
    baseTick.call(UI, dt);
    sumAcc += dt;
    if (O.mode && sumAcc > 1) {
      sumAcc = 0;
      const el = document.getElementById('ovlSum');
      if (el) el.textContent = O.summary(G().state);
    }
  };
  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT')) return;
    if (e.key === 'o' || e.key === 'O') O.cycle();
  });

  /* ------------------------- imena con na tleh ------------------------- */

  const baseFloat = UI.floatSettingHtml;
  UI.floatSettingHtml = function () {
    const on = UI.game.state.settings.zoneLabels !== false;
    return baseFloat.call(UI) +
      '<div class="section-title">Cone</div><div class="row" style="flex-wrap:wrap"><div><div class="name">Imena con na tleh</div>' +
      '<div class="sub">Ime vsake zakupljene cone je vtkano v tla ob njenem robu (npr. Glavna dvorana, VIP salon).</div></div>' +
      '<div class="seg"><button data-action="zoneLabels" data-v="1" class="' + (on ? 'on' : '') + '">Prikaži</button><button data-action="zoneLabels" data-v="0" class="' + (on ? '' : 'on') + '">Skrij</button></div></div>';
  };
  A.zoneLabels = (d) => { G().state.settings.zoneLabels = d.v === '1'; UI.menu(); };

  /* ------------------------- koledar: jackpoti in nastopi dneva ------------------------- */

  Ev.on('jackpot', () => { const s = G().state; s.finance.dayJp = (s.finance.dayJp || 0) + 1; });
  Ev.on('eventStart', () => { const s = G().state; const e = s.stats.event; if (e && e.emoji) s.finance.dayEv = e.emoji; });

  /* ------------------------- fotografija ob velikem jackpotu ------------------------- */

  const Photo = { MIN: 10000000, thumbs: new Map() };
  CT.Photo = Photo;
  const album = (s) => s.stats.album || (s.stats.album = []);

  function guestOf(s, it) {
    for (const id of it.seats || []) {
      if (id == null) continue;
      const g = s.guests.find((x) => x.id === id);
      if (g) return g;
    }
    return null;
  }

  /** Zapis v albumu: samo podatki, slika se nariše iz njih (shranjena igra ostane majhna). */
  Photo.record = function (s, it, amount, network) {
    const g = guestOf(s, it);
    const prof = g ? CFG.PROFILES[g.type] : null;
    const e = {
      id: (s.stats.photoSeq = (s.stats.photoSeq || 0) + 1), day: U.dayOf(s.clock), clock: Math.round(s.clock), amount: Math.round(amount),
      type: it.type, level: it.level || 1, loc: s.loc || 'base', net: !!network,
      gType: g ? g.type : 'whale', gSkin: g ? g.skin : '#e0ac69', gSeed: g ? g.id : 7, gColor: prof ? prof.color : '#d4af37',
    };
    const a = album(s);
    a.push(e);
    if (a.length > 24) a.shift();
    return e;
  };

  function locName(id) { return CT.Sites ? CT.Sites.name(id) : id; }

  /** Nariše fotografijo (W × H) iz zapisa. */
  Photo.render = function (e, W, H, ss) {
    const SS = ss || 1;
    const S = CT.Sprites, P = S.P;
    const def = CFG.ITEMS[e.type] || CFG.ITEMS.titan;
    const cv = document.createElement('canvas');
    cv.width = Math.round(W * SS); cv.height = Math.round(H * SS);
    const c = cv.getContext('2d');
    c.scale(SS, SS);
    const rot0 = S.rot, rich0 = S._rich, bake0 = S._baking, mode0 = S.drawMode;
    S.rot = 0; S._rich = true; S._baking = true; S.drawMode = 'all';
    try {
      // ozadje: topla dvorana s svetlobnimi pikami
      const bg = c.createRadialGradient(W * 0.5, H * 0.35, 10, W * 0.5, H * 0.45, W * 0.75);
      bg.addColorStop(0, '#4a2346'); bg.addColorStop(0.55, '#1d0f24'); bg.addColorStop(1, '#07050c');
      c.fillStyle = bg; c.fillRect(0, 0, W, H);
      const blob = CT.Render.blob;
      ['#ff4fa3', '#f5c56b', '#3ef0d0', '#8a5cff', '#f5c56b', '#ff4fa3'].forEach((col, i) => {
        c.globalAlpha = 0.18;
        const r = W * (0.08 + (i % 3) * 0.03);
        c.drawImage(blob(col), (i * 0.19 + 0.04) * W - r, H * (0.12 + (i % 2) * 0.12) - r, r * 2, r * 2);
      });
      c.globalAlpha = 1;
      // tla in naprava v izometriji (naprava levo, gost s čekom desno spredaj)
      const sz = CT.Grid.size(def, 0);
      const zc = ((S.BADGE_Z && S.BADGE_Z[def.style]) || def.badgeZ || 70);
      const bw = (sz[0] + sz[1]) * 32, bh = zc + (sz[0] + sz[1]) * 16;
      const k = Math.min(W * 0.5 / bw, H * 0.6 / bh);
      const cx = sz[0] / 2, cy = sz[1] / 2;
      const ctr = P(cx, cy, zc * 0.42);
      const ox = W * 0.4 - ctr[0] * k, oy = H * 0.44 - ctr[1] * k;
      c.save();
      c.setTransform(k * SS, 0, 0, k * SS, ox * SS, oy * SS);
      if (CT.Tex) {
        const m = CT.Tex.tileMatrix();
        c.save();
        c.transform(m[0], m[1], m[2], m[3], m[4], m[5]);
        c.beginPath(); c.ellipse(cx, cy + 0.6, 4.2, 4.2, 0, 0, Math.PI * 2);
        c.fillStyle = CT.Tex.pattern(c, 'k:gaming') || '#2b1030';
        c.fill();
        const fg = c.createRadialGradient(cx, cy + 0.6, 0.5, cx, cy + 0.6, 4.2);
        fg.addColorStop(0, 'rgba(10,5,14,0)'); fg.addColorStop(0.7, 'rgba(10,5,14,0.45)'); fg.addColorStop(1, 'rgba(10,5,14,1)');
        c.fillStyle = fg; c.fill();
        c.restore();
      }
      // reflektor na napravo
      const sp = P(cx, cy + 0.5, 0);
      const sg = c.createRadialGradient(sp[0], sp[1], 4, sp[0], sp[1], 120);
      sg.addColorStop(0, 'rgba(255,230,170,0.42)'); sg.addColorStop(1, 'rgba(255,230,170,0)');
      c.fillStyle = sg; c.beginPath(); c.ellipse(sp[0], sp[1], 120, 60, 0, 0, Math.PI * 2); c.fill();
      const it = { uid: e.id + 1, type: e.type, x: 0, y: 0, rot: 0, level: e.level, seats: [], pool: e.amount, stats: {} };
      const n = def.seats || 0;
      S.drawItemRaw(c, it, {
        t: 1.25, active: true, occ: new Array(n).fill(false), dealer: 'ok', ok: true, busy: false, sleeping: false, level: e.level,
        last: [6, 6, 6], pool: e.amount, anim: { a: 1.2, b: 2.2 }, flash: 3,
      });
      c.restore();
      // gost (v zaslonskih koordinatah fotografije)
      const gs = H * 0.5 / 46;
      const gx = W * 0.7, gy = H * 0.9;
      const sh = c.createRadialGradient(gx, gy, 0, gx, gy, 22 * gs);
      sh.addColorStop(0, 'rgba(255,230,170,0.35)'); sh.addColorStop(1, 'rgba(255,230,170,0)');
      c.fillStyle = sh; c.beginPath(); c.ellipse(gx, gy, 22 * gs, 9 * gs, 0, 0, Math.PI * 2); c.fill();
      S.personVector(c, gx, gy, { color: e.gColor, skin: e.gSkin, seed: e.gSeed, type: e.gType, vip: e.gType === 'whale' ? 'whale' : e.gType === 'highroller' ? 'highroller' : null, scale: gs });
      // velik ček pred trupom
      const cw = Math.min(W * 0.46, 440), ch = cw * 0.4;
      const x0 = Math.min(W - cw - 14, gx - cw / 2), y0 = gy - 26 * gs;
      c.save();
      c.shadowColor = 'rgba(0,0,0,0.55)'; c.shadowBlur = 18; c.shadowOffsetY = 6;
      c.fillStyle = '#fbf6e6'; S.roundRect(c, x0, y0, cw, ch, 8); c.fill();
      c.restore();
      c.strokeStyle = '#1f6b46'; c.lineWidth = 4; S.roundRect(c, x0 + 5, y0 + 5, cw - 10, ch - 10, 6); c.stroke();
      c.fillStyle = 'rgba(31,107,70,0.25)';
      c.fillRect(x0 + 14, y0 + ch * 0.74, cw - 28, 1.2);
      c.fillStyle = '#1f6b46';
      c.textBaseline = 'top'; c.textAlign = 'left';
      c.font = '800 ' + Math.round(ch * 0.12) + 'px Georgia, serif';
      c.fillText(String(CT.I18n.t(def.name)).toUpperCase(), x0 + 16, y0 + 13);
      c.textAlign = 'right';
      c.font = '600 ' + Math.round(ch * 0.09) + 'px system-ui, sans-serif';
      c.fillText(U.dateShort(e.day), x0 + cw - 16, y0 + 15);
      c.textAlign = 'left';
      c.fillStyle = '#5b5444';
      c.font = '600 ' + Math.round(ch * 0.085) + 'px system-ui, sans-serif';
      c.fillText(CT.I18n.t('IZPLAČAJTE · SREČNEMU GOSTU'), x0 + 16, y0 + ch * 0.31);
      c.fillStyle = '#0d3b26';
      c.font = '900 ' + Math.round(ch * 0.28) + 'px Georgia, serif';
      c.textAlign = 'center';
      c.fillText(U.money(e.amount), x0 + cw / 2, y0 + ch * 0.43);
      c.fillStyle = '#7a6a45';
      c.font = 'italic 600 ' + Math.round(ch * 0.085) + 'px Georgia, serif';
      c.textAlign = 'right';
      c.fillText(CT.I18n.t(e.net ? 'mreža Titan Network' : 'hišni progresivni jackpot'), x0 + cw - 16, y0 + ch * 0.79);
      // roke ob robu čeka
      c.fillStyle = e.gSkin;
      [[x0 + 6, y0 + ch * 0.55], [x0 + cw - 6, y0 + ch * 0.55]].forEach((p) => { c.beginPath(); c.arc(p[0], p[1], 2.2 * gs, 0, Math.PI * 2); c.fill(); });
      // bliskavice
      [[0.1, 0.18], [0.88, 0.14], [0.94, 0.55], [0.05, 0.62]].forEach((p, i) => {
        const x = p[0] * W, y = p[1] * H, r = W * (0.09 - i * 0.012);
        const fg = c.createRadialGradient(x, y, 0, x, y, r);
        fg.addColorStop(0, 'rgba(255,255,255,0.95)'); fg.addColorStop(0.25, 'rgba(255,255,240,0.45)'); fg.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = fg; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
        c.strokeStyle = 'rgba(255,255,255,0.7)'; c.lineWidth = 1.5;
        c.beginPath(); c.moveTo(x - r * 0.7, y); c.lineTo(x + r * 0.7, y); c.moveTo(x, y - r * 0.7); c.lineTo(x, y + r * 0.7); c.stroke();
      });
      // konfeti (določen iz id, zato je slika vedno enaka)
      let sd = e.id * 9301 + 49297;
      const rnd = () => ((sd = (sd * 9301 + 49297) % 233280) / 233280);
      const cols = ['#ffd34d', '#ff4fa3', '#3ef0d0', '#8a5cff', '#ffffff', '#5dff9e'];
      for (let i = 0; i < 120; i++) {
        c.save();
        c.translate(rnd() * W, rnd() * H * 0.85);
        c.rotate(rnd() * Math.PI);
        c.fillStyle = cols[i % cols.length];
        c.globalAlpha = 0.85;
        c.fillRect(-3, -1.5, 6 + rnd() * 4, 3);
        c.restore();
      }
      c.globalAlpha = 1;
      // okvir in napis
      c.fillStyle = 'rgba(8,6,12,0.82)';
      c.fillRect(0, H - 44, W, 44);
      c.fillStyle = '#ffd98a';
      c.font = '800 ' + Math.round(Math.min(20, W / 32)) + 'px Georgia, serif';
      c.textAlign = 'left'; c.textBaseline = 'middle';
      c.fillText('💥 JACKPOT · ' + U.money(e.amount), 18, H - 22);
      c.textAlign = 'right';
      c.fillStyle = 'rgba(255,240,215,0.8)';
      c.font = '600 ' + Math.round(Math.min(13, W / 48)) + 'px system-ui, sans-serif';
      c.fillText(CT.I18n.t(locName(e.loc)) + ' · ' + U.dateLong(e.day) + ' · ' + U.clock(e.clock), W - 18, H - 22);
      const fr = c.createLinearGradient(0, 0, W, H);
      fr.addColorStop(0, '#fff0c2'); fr.addColorStop(0.5, '#c8962e'); fr.addColorStop(1, '#ffe39a');
      c.strokeStyle = fr; c.lineWidth = 8; c.strokeRect(4, 4, W - 8, H - 8);
      c.strokeStyle = 'rgba(0,0,0,0.45)'; c.lineWidth = 1; c.strokeRect(9, 9, W - 18, H - 18);
    } catch (err) {
      try { console.error('photo', err); } catch (e2) { /* */ }
    } finally {
      S.rot = rot0; S._rich = rich0; S._baking = bake0; S.drawMode = mode0;
    }
    return cv;
  };

  function thumb(e) {
    let u = Photo.thumbs.get(e.id);
    if (!u) { u = Photo.render(e, 360, 240).toDataURL('image/jpeg', 0.85); Photo.thumbs.set(e.id, u); }
    return u;
  }

  Photo.open = function (id) {
    const s = G().state;
    const e = album(s).find((x) => x.id === +id) || album(s)[album(s).length - 1];
    if (!e) return;
    const W = Math.min(960, Math.max(320, window.innerWidth - (UI.mobile ? 24 : 120)));
    const H = Math.round(W * 0.62);
    UI.modal('<div class="modal-head"><h2>📸 Fotografija ob jackpotu</h2><button class="icon-btn" data-action="closeModal">✕</button></div>' +
      '<div class="photo-wrap" id="photoWrap"></div>' +
      '<p class="note">' + U.esc(CT.I18n.t(CFG.ITEMS[e.type] ? CFG.ITEMS[e.type].name : '')) + ' · ' + U.esc(U.dateLong(e.day)) + ' · ' + U.money(e.amount) + '</p>' +
      '<div class="btns"><button class="btn primary" data-action="photoSave" data-id="' + e.id + '">💾 Shrani sliko</button><button class="btn" data-action="album">🏆 Album dosežkov</button></div>', 'photo');
    const cv = Photo.render(e, W, H, Math.min(2, window.devicePixelRatio || 1));
    cv.className = 'photo-cv';
    cv.style.width = W + 'px';
    const wrap = document.getElementById('photoWrap');
    if (wrap) wrap.appendChild(cv);
  };

  Photo.album = function () {
    const s = G().state;
    const a = album(s).slice().reverse();
    const items = a.length
      ? '<div class="album">' + a.map((e) => '<button class="album-it" data-action="photoOpen" data-id="' + e.id + '"><img alt="" src="' + thumb(e) + '"><b>' + U.money(e.amount) + '</b><small>' + U.esc(U.dateShort(e.day)) + ' · ' + U.esc(CT.I18n.t(locName(e.loc))) + '</small></button>').join('') + '</div>'
      : '<div class="box"><p class="note">Album je še prazen. Ko gost na progresivnem avtomatu zadene ' + U.money(Photo.MIN) + ' ali več (npr. Titan Millions), se dogodek fotografira in shrani sem.</p></div>';
    UI.modal('<div class="modal-head"><h2>🏆 Album dosežkov</h2><button class="icon-btn" data-action="closeModal">✕</button></div>' +
      '<p class="note">Fotografije največjih jackpotov v tvojih kazinojih. Klikni sliko za ogled in shranjevanje.</p>' + items, 'album-modal');
  };

  Photo.save = function (id) {
    const s = G().state;
    const e = album(s).find((x) => x.id === +id);
    if (!e) return;
    const cv = Photo.render(e, 1600, 1000);
    const name = 'casino-tycoon-jackpot-dan-' + e.day + '.png';
    try {
      cv.toBlob((b) => {
        if (!b) return;
        const a = document.createElement('a');
        a.href = URL.createObjectURL(b);
        a.download = name;
        document.body.appendChild(a);
        a.click();
        setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
        UI.toast('Slika shranjena: ' + name, 'info');
      }, 'image/png');
    } catch (err) { UI.toast('Slike ni bilo mogoče shraniti.', 'warn'); }
  };

  A.photoOpen = (d) => Photo.open(d.id);
  A.photoSave = (d) => Photo.save(d.id);
  A.album = () => Photo.album();

  // velik jackpot: kamera se približa avtomatu, nato se odpre fotografija
  Ev.on('jackpot', (ev) => {
    if (!(ev.amount >= Photo.MIN)) return;
    const s = G().state;
    const e = Photo.record(s, ev.item, ev.amount, ev.network);
    const R = CT.Render, it = ev.item;
    try {
      if ((it.floor || 0) !== (G().viewFloor || 0) && G().setFloor) G().setFloor(it.floor || 0);
      const fp = CT.Grid.fp(it);
      const p = CT.Sprites.P(fp.x + fp.w / 2, fp.y + fp.h / 2, 40);
      const z = 2.0;
      R.flyTo(R.w / 2 - p[0] * z, R.h / 2 - p[1] * z, z);
    } catch (err) { /* kamera ni nujna */ }
    UI.toast('📸 ' + U.money(e.amount) + ' JACKPOT — fotografija je shranjena v album dosežkov.', 'win');
    setTimeout(() => {
      if (UI.modalOpen && UI.modalOpen !== 'photo') return;
      if (CT.Landing && CT.Landing.isOpen && CT.Landing.isOpen()) return;
      Photo.open(e.id);
    }, 1700);
  });

  /** Za preizkus: fotografija za prvi Titan (ali katerikoli avtomat) v igri. */
  Photo.test = function (amount) {
    const s = G().state;
    const it = s.items.find((x) => x.type === 'titan') || s.items.find((x) => CFG.ITEMS[x.type].game === 'slot') || s.items[0];
    if (!it) return null;
    Ev.emit('jackpot', { item: it, amount: amount || 12345678, network: it.type === 'titan' });
    return true;
  };

  // gumb za album v nastavitvah in statistiki
  const baseMenu = UI.menu;
  UI.menu = function () {
    baseMenu.call(UI);
    const card = document.getElementById('modalCard');
    const row = card && card.querySelector('.btns[style*="margin-top:8px"]');
    if (row && !row.querySelector('[data-action="album"]')) row.insertAdjacentHTML('beforeend', '<button class="btn ghost" data-action="album">🏆 Album dosežkov</button>');
  };
})(window.CT);
