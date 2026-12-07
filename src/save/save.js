/* =========================================================================
 * CASINO TYCOON — shranjevanje
 *  • samodejno v localStorage tega brskalnika,
 *  • izvoz/uvoz s kodo (stisnjeno besedilo), ki jo lahko kopiraš, pošlješ
 *    po e-pošti ali shraniš v datoteko in kasneje nadaljuješ kjerkoli.
 * Gostje so prehodni in se ne shranjujejo; ob nalaganju pridejo novi.
 * ========================================================================= */
(function (CT) {
  'use strict';
  const CFG = CT.CFG;
  const State = CT.State;

  const Save = {};

  function storage() {
    try {
      const k = '__ct_test';
      window.localStorage.setItem(k, '1');
      window.localStorage.removeItem(k);
      return window.localStorage;
    } catch (e) {
      return null;
    }
  }

  function serItems(items) {
    return items.map((it) => ({
      uid: it.uid, type: it.type, x: it.x, y: it.y, rot: it.rot, floor: it.floor || 0, level: it.level, spent: it.spent,
      builtClock: it.builtClock, pool: it.pool, dealer: it.dealer, stats: it.stats, last: it.last, lastClock: it.lastClock,
      wearH: it.wearH || 0, activeMin: it.activeMin || 0, broken: it.broken || null,
    }));
  }
  function serStaff(staff) {
    return staff.map((st) => ({
      uid: st.uid, role: st.role, tier: st.tier, name: st.name, energy: st.energy, assigned: st.assigned, breakLeft: st.breakLeft,
      served: st.served || 0, fixed: st.fixed || 0,
    }));
  }
  function deItems(arr) {
    return (arr || []).filter((it) => CFG.ITEMS[it.type]).map((it) => {
      const o = Object.assign({}, it);
      State.hydrate(o);
      if (o.broken && o.broken.inhouse && o.broken.phase !== 'queued') { o.broken.phase = 'queued'; o.broken.techUid = null; }
      return o;
    });
  }

  /** Stanje → navaden objekt za JSON. Aktivna lokacija je v osnovnih poljih, ostale v »sites«. */
  Save.serialize = function (s) {
    const sites = {};
    if (s.sites) {
      if (CT.Sites) CT.Sites.snapshotActive(s);
      Object.keys(s.sites).forEach((id) => {
        const r = s.sites[id];
        const o = {};
        ['id', 'since', 'visit', 'ema', 'prestige', 'assets', 'zoneVal', 'fixed', 'manager', 'earned', 'warned'].forEach((k) => { o[k] = r[k]; });
        if (id !== s.loc && r.slice) {
          o.slice = { zones: r.slice.zones, tiles: r.slice.tiles || {}, items: serItems(r.slice.items), staff: serStaff(r.slice.staff) };
        }
        sites[id] = o;
      });
    }
    return {
      version: s.version,
      cash: s.cash, debt: s.debt, clock: s.clock, zones: s.zones,
      reputation: s.reputation, maxLevel: s.maxLevel, nextUid: s.nextUid, nextGid: s.nextGid,
      insolventHours: s.insolventHours, unpaid: s.unpaid, gameOver: s.gameOver,
      tiles: s.tiles || {}, finance: s.finance, stats: s.stats, log: s.log.slice(-150), settings: s.settings, warnAt: s.warnAt,
      loc: s.loc || 'base', siteEma: s.siteEma || 0, sites,
      items: serItems(s.items),
      staff: serStaff(s.staff),
      savedAt: Date.now(),
    };
  };

  /** Objekt → novo stanje igre (ali null, če podatki niso veljavni). */
  Save.fromData = function (data) {
    if (!data || data.version !== 1 || !Array.isArray(data.items)) return null;
    const s = State.create();
    Object.assign(s, {
      cash: data.cash, debt: data.debt, clock: data.clock, zones: data.zones,
      reputation: data.reputation, maxLevel: data.maxLevel, nextUid: data.nextUid, nextGid: data.nextGid || 1,
      insolventHours: data.insolventHours || 0, unpaid: !!data.unpaid, gameOver: !!data.gameOver,
      finance: data.finance, stats: Object.assign(s.stats, data.stats), log: data.log || [],
      settings: Object.assign(s.settings, data.settings), warnAt: data.warnAt || {},
    });
    s.items = deItems(data.items);
    s.staff = (data.staff || []).filter((st) => CFG.STAFF[st.role]);
    s.tiles = data.tiles || {};
    s.guests = [];
    // lokacije (v3.7): starejša shranjena igra ima samo matični resort
    const loc = data.loc && data.sites && data.sites[data.loc] ? data.loc : 'base';
    if (data.sites && data.sites[loc]) {
      s.sites = {};
      Object.keys(data.sites).forEach((id) => {
        const r = Object.assign({ id }, data.sites[id]);
        if (r.slice) {
          r.slice = { zones: r.slice.zones || [], tiles: r.slice.tiles || {}, items: deItems(r.slice.items), staff: (r.slice.staff || []).filter((st) => CFG.STAFF[st.role]), spawnAcc: 0 };
        } else r.slice = null;
        if (id === loc) r.slice = null;
        s.sites[id] = r;
      });
      s.loc = loc;
      s.siteEma = data.siteEma || 0;
    }
    if (CT.Sites) CT.Sites.applyConfig(s.loc || 'base');
    s._gridVer++;
    State.derive(s);
    return s;
  };

  const BAK = () => CFG.SAVE_KEY + '_bak';
  /** v5.0: pred vsakim zapisom se prejšnja shranjena igra prestavi v rezervo, da prekinjen zapis ne izbriše napredka. */
  Save.save = function (s) {
    const ls = storage();
    if (!ls) return false;
    let json;
    try { json = JSON.stringify(Save.serialize(s)); } catch (e) { return false; }
    try {
      const prev = ls.getItem(CFG.SAVE_KEY);
      if (prev && prev.length > 50 && prev !== json) ls.setItem(BAK(), prev);
    } catch (e) { try { ls.removeItem(BAK()); } catch (e2) { /* */ } }
    try {
      ls.setItem(CFG.SAVE_KEY, json);
      return true;
    } catch (e) {
      try { ls.removeItem(BAK()); ls.setItem(CFG.SAVE_KEY, json); return true; } catch (e2) { return false; }
    }
  };

  function loadKey(ls, key) {
    try { return Save.fromData(JSON.parse(ls.getItem(key) || 'null')); } catch (e) { return null; }
  }
  Save.load = function () {
    const ls = storage();
    if (!ls) return null;
    const main = loadKey(ls, CFG.SAVE_KEY);
    if (main) return main;
    const bak = loadKey(ls, BAK());
    if (bak) { try { console.warn('CASINO TYCOON: glavna shranjena igra je poškodovana, naložena je rezerva.'); } catch (e) { /* */ } }
    return bak;
  };

  /** Kratek povzetek shranjene igre (za predstran). */
  Save.peek = function () {
    const ls = storage();
    if (!ls) return null;
    try {
      let d = null;
      try { d = JSON.parse(ls.getItem(CFG.SAVE_KEY) || 'null'); } catch (e) { d = null; }
      if (!d || d.version !== 1 || !Array.isArray(d.items)) d = JSON.parse(ls.getItem(BAK()) || 'null');
      if (!d || d.version !== 1 || !Array.isArray(d.items)) return null;
      return { day: Math.floor(d.clock / 1440) + 1, cash: d.cash, items: d.items.length, savedAt: d.savedAt, gameOver: d.gameOver, level: d.maxLevel || 1, loc: d.loc || 'base', sites: d.sites ? Object.keys(d.sites).length : 0 };
    } catch (e) {
      return null;
    }
  };

  Save.clear = function () {
    const ls = storage();
    if (!ls) return;
    // nova igra: trenutna shranjena igra ostane v rezervi, dokler je ne prepiše nova
    try { const prev = ls.getItem(CFG.SAVE_KEY); if (prev) ls.setItem(BAK(), prev); } catch (e) { /* */ }
    ls.removeItem(CFG.SAVE_KEY);
  };

  /* ------------------------- Koda za izvoz/uvoz ------------------------- */

  function toB64(bytes) {
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  }
  function fromB64(str) {
    const bin = atob(str);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  async function pipe(bytes, stream) {
    const res = new Response(new Blob([bytes]).stream().pipeThrough(stream));
    return new Uint8Array(await res.arrayBuffer());
  }

  /** Ustvari kodo shranjene igre: "CT1." + gzip + base64 (ali "CT0." brez stiskanja). */
  Save.exportCode = async function (s) {
    const json = JSON.stringify(Save.serialize(s));
    const bytes = new TextEncoder().encode(json);
    if (typeof CompressionStream !== 'undefined') {
      try {
        return 'CT1.' + toB64(await pipe(bytes, new CompressionStream('gzip')));
      } catch (e) { /* nadaljuj brez stiskanja */ }
    }
    return 'CT0.' + toB64(bytes);
  };

  /** Prebere kodo in vrne novo stanje ali vrže napako s slovenskim opisom. */
  Save.importCode = async function (code) {
    const c = String(code || '').replace(/\s+/g, '');
    const m = c.match(/CT([01])\.([A-Za-z0-9+/=]+)/);
    if (!m) throw new Error('To ni veljavna koda shranjene igre (začeti se mora s »CT1.« ali »CT0.«).');
    let bytes;
    try {
      bytes = fromB64(m[2]);
    } catch (e) {
      throw new Error('Koda je poškodovana ali nepopolna.');
    }
    if (m[1] === '1') {
      if (typeof DecompressionStream === 'undefined') throw new Error('Ta brskalnik ne zna razširiti stisnjene kode.');
      try {
        bytes = await pipe(bytes, new DecompressionStream('gzip'));
      } catch (e) {
        throw new Error('Koda je poškodovana ali nepopolna.');
      }
    }
    let data;
    try {
      data = JSON.parse(new TextDecoder().decode(bytes));
    } catch (e) {
      throw new Error('Koda je poškodovana ali nepopolna.');
    }
    const s = Save.fromData(data);
    if (!s) throw new Error('Koda ne vsebuje veljavne igre.');
    return s;
  };

  CT.Save = Save;
})(window.CT);

