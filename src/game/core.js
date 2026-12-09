
(function (CT) {
  'use strict';

  // Hiter generator psevdonaključnih števil (mulberry32), enakomerno na [0, 1)
  let seed = (Date.now() ^ 0x9e3779b9) >>> 0;
  function rng() {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  const nfInt = new Intl.NumberFormat(CT.I18n.locale, { maximumFractionDigits: 0, useGrouping: 'always' });
  const nf2 = new Intl.NumberFormat(CT.I18n.locale, { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always' });

  const dShort = new Intl.DateTimeFormat(CT.I18n.locale, { weekday: 'short', day: 'numeric', month: 'short' });
  const dLong = new Intl.DateTimeFormat(CT.I18n.locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  CT.U = {
    rng,
    rand: (a, b) => a + (b - a) * rng(),
    randRange: (r) => r[0] + (r[1] - r[0]) * rng(),
    randInt: (a, b) => a + Math.floor(rng() * (b - a + 1)),
    chance: (p) => rng() < p,
    clamp: (v, a, b) => (v < a ? a : v > b ? b : v),
    lerp: (a, b, t) => a + (b - a) * t,
    pick: (arr) => arr[Math.floor(rng() * arr.length)],

    /** Uteženo naključno izbiranje; vrne null, če so vse uteži 0. */
    pickWeighted(items, weightFn) {
      let total = 0;
      const w = items.map((it) => {
        const v = Math.max(0, weightFn(it) || 0);
        total += v;
        return v;
      });
      if (total <= 0) return null;
      let r = rng() * total;
      for (let i = 0; i < items.length; i++) {
        r -= w[i];
        if (r <= 0) return items[i];
      }
      return items[items.length - 1];
    },

    /** Denarni zapis v slovenskem formatu, npr. $12.345 ali +$420 */
    money(v, opts) {
      const o = opts || {};
      const abs = Math.abs(v);
      const body = abs < 10 && Math.abs(Math.round(abs) - abs) > 0.001 ? nf2.format(abs) : nfInt.format(Math.round(abs));
      const sign = o.sign ? (v >= 0 ? '+' : '−') : v < 0 ? '−' : '';
      return sign + '$' + body;
    },

    /** Kratek zapis za velike zneske: $1,2 M */
    compact(v) {
      const a = Math.abs(v);
      const s = v < 0 ? '−' : '';
      if (a >= 1e9) return s + '$' + (a / 1e9).toFixed(2).replace('.', CT.LANG === 'en' ? '.' : ',') + (CT.LANG === 'en' ? ' B' : ' mrd.');
      if (a >= 1e6) return s + '$' + (a / 1e6).toFixed(2).replace('.', CT.LANG === 'en' ? '.' : ',') + ' M';
      if (a >= 1e5) return s + '$' + Math.round(a / 1e3) + ' k';
      return CT.U.money(v);
    },

    num: (v) => nfInt.format(Math.round(v)),
    pct: (v, d) => (v * 100).toFixed(d === undefined ? 1 : d).replace('.', CT.LANG === 'en' ? '.' : ',') + ' %',

    clock(min) {
      const m = ((Math.floor(min) % 1440) + 1440) % 1440;
      return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
    },

    /** Koledarski datum igralnega dne (dan 1 = CFG.START_DATE). */
    gameDate(day) {
      const sd = CT.CFG.START_DATE;
      return new Date(sd[0], sd[1], sd[2] + day - 1, 12);
    },
    dayOf(clock) {
      return Math.floor(clock / 1440) + 1;
    },
    dateShort(day) {
      return dShort.format(CT.U.gameDate(day)).replace(/\.$/, '');
    },
    dateLong(day) {
      return dLong.format(CT.U.gameDate(day));
    },

    esc(s) {
      return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    },
  };

  // Preprosto vodilo dogodkov: logika igre oddaja, UI/renderer/zvok poslušajo
  const handlers = {};
  CT.Events = {
    on(name, fn) {
      (handlers[name] || (handlers[name] = [])).push(fn);
    },
    emit(name, data) {
      const list = handlers[name];
      if (list) for (let i = 0; i < list.length; i++) list[i](data);
    },
  };
})(window.CT);

