/* =========================================================================
 * CASINO TYCOON — zvočni sistem z mešalnikom (Web Audio API, brez datotek)
 *
 * Kategorije (vsaka ima svoje stikalo in svoje vodilo):
 *   slots    — avtomati: vrtenje valjev, dobitki, Big Win, jackpot (izbirni paket)
 *   stacker  — vplačila: bralnik bankovcev (stacker) ob vplačilu gosta
 *   chips    — žive mize: žetoni ob vsakem krogu, nakup žetonov, kroglica rulete
 *   finance  — prihodki/odhodki: cha-ching, izplačila visokih dobitkov,
 *              računi serviserjev, plače osebja
 *   music    — lounge glasba v ozadju
 *   ui       — vmesnik in obvestila (kliki, postavitev, raven, okvare)
 *
 * Paketi zvokov avtomatov: Klasični sadni (v1.1), Lounge Zen (sproščujoč),
 * Nagrajevalni (v1.2), Original (v1.0) ali brez zvokov avtomatov.
 * ========================================================================= */
(function (CT) {
  'use strict';

  const MASTER = 0.5;
  const CATS = ['slots', 'stacker', 'chips', 'finance', 'music', 'ui'];
  const WET = { slots: 0.8, stacker: 0.35, chips: 0.6, finance: 0.7, music: 0.9, ui: 0.4, preview: 0.7 };

  const A = {
    ctx: null, master: null, dry: null, wet: null, buses: {}, noiseBuf: null,
    enabled: true, volume: 0.6,
    cfg: { pack: 'fruit', track: 'riviera', slots: true, stacker: true, chips: true, finance: true, music: true, ui: true },
    last: {}, combo: { n: 0, t: 0 }, ambAcc: { slot: 0, ball: 0 }, musicNext: 0, bar: 0,
  };

  /* ------------------------- Tonaliteta ------------------------- */
  const PENT = [0, 2, 4, 7, 9];
  function deg(d) {
    const o = Math.floor(d / 5);
    const i = ((d % 5) + 5) % 5;
    return 523.25 * Math.pow(2, (12 * o + PENT[i]) / 12);
  }

  /* ------------------------- Inicializacija ------------------------- */

  A.init = function () {
    if (A.ctx) {
      if (A.ctx.state === 'suspended') A.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    let c;
    try { c = new AC({ latencyHint: 'playback' }); } catch (e) { c = new AC(); } // večji medpomnilnik: manj hrešča na telefonih
    A.ctx = c;
    const mobile = document.body.classList.contains('m');
    if (CT.Music) CT.Music.lite = mobile;

    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -22;
    comp.knee.value = 24;
    comp.ratio.value = 5;
    comp.attack.value = 0.006;
    comp.release.value = 0.3;
    comp.connect(c.destination);

    // odrežemo globoke tone, ki jih telefon ne zmore (hreščanje), in ostre visoke
    const hpm = c.createBiquadFilter();
    hpm.type = 'highpass';
    hpm.frequency.value = 95;
    hpm.Q.value = 0.6;
    const lpm = c.createBiquadFilter();
    lpm.type = 'lowpass';
    lpm.frequency.value = 9500;
    lpm.Q.value = 0.5;
    hpm.connect(lpm);
    lpm.connect(comp);

    A.master = c.createGain();
    A.master.gain.value = A.volume * MASTER;
    A.master.connect(hpm);

    const len = Math.floor(c.sampleRate * (mobile ? 0.9 : 1.6));
    const ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
    }
    const conv = c.createConvolver();
    conv.buffer = ir;
    const hp = c.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 350;
    A.wet = c.createGain();
    A.wet.gain.value = mobile ? 0.18 : 0.26;
    A.wet.connect(hp);
    hp.connect(conv);
    conv.connect(A.master);
    A.dry = c.createGain();
    A.dry.connect(A.master);

    CATS.concat(['preview']).forEach((cat) => {
      const bus = c.createGain();
      bus.gain.value = cat === 'preview' || A.cfg[cat] ? 1 : 0;
      bus.connect(A.dry);
      const send = c.createGain();
      send.gain.value = WET[cat];
      bus.connect(send);
      send.connect(A.wet);
      A.buses[cat] = bus;
    });

    const nb = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const nd = nb.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    A.noiseBuf = nb;
    A.musicNext = c.currentTime + 0.3;
    // glasba se razporeja z lastno uro, neodvisno od risanja (ob zakasnitvah risanja se glasba ne trga)
    if (!A.musicTimer) A.musicTimer = setInterval(() => { try { musicTick(); } catch (e) { /* prezri */ } }, 100);
  };

  function running() {
    return A.enabled && A.ctx && A.ctx.state === 'running';
  }
  function on(cat) {
    return running() && (cat === 'preview' || A.cfg[cat]);
  }
  function gate(key, gap) {
    const now = performance.now();
    if (A.last[key] && now - A.last[key] < gap) return false;
    A.last[key] = now;
    return true;
  }

  /** Izhod v vodilo kategorije, s stereo položajem. */
  function out(cat, vol, pan) {
    const c = A.ctx;
    const g = c.createGain();
    g.gain.value = vol;
    if (pan && c.createStereoPanner) {
      const p = c.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      g.connect(p);
      p.connect(A.buses[cat]);
    } else g.connect(A.buses[cat]);
    return g;
  }

  /* ------------------------- Osnovni instrumenti ------------------------- */

  function env(g, t, vol, attack, dur) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }

  function tone(dst, t, freq, dur, type, vol, slideTo, attack) {
    const c = A.ctx;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    env(g, t, vol, attack || 0.004, dur);
    o.connect(g);
    g.connect(dst);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  function noise(dst, t, dur, vol, type, freq, q) {
    const c = A.ctx;
    const src = c.createBufferSource();
    src.buffer = A.noiseBuf;
    const f = c.createBiquadFilter();
    f.type = type || 'bandpass';
    f.frequency.value = freq || 3000;
    f.Q.value = q || 1;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(dst);
    src.start(t, Math.random() * 0.5, dur + 0.02);
  }

  /** FM zvonček. */
  function fmBell(dst, t, freq, dur, vol, ratio, index) {
    const c = A.ctx;
    const car = c.createOscillator();
    const mod = c.createOscillator();
    const mg = c.createGain();
    const g = c.createGain();
    car.frequency.value = freq;
    mod.frequency.value = freq * (ratio || 3.5);
    mg.gain.setValueAtTime(freq * (index || 2.2), t);
    mg.gain.exponentialRampToValueAtTime(freq * 0.04, t + dur);
    mod.connect(mg);
    mg.connect(car.frequency);
    env(g, t, vol, 0.002, dur);
    car.connect(g);
    g.connect(dst);
    car.start(t); mod.start(t);
    car.stop(t + dur + 0.05); mod.stop(t + dur + 0.05);
    tone(dst, t, freq * 2, dur * 0.5, 'sine', vol * 0.25);
  }

  function marimba(dst, t, freq, vol) {
    fmBell(dst, t, freq, 0.35, vol, 4, 0.9);
    tone(dst, t, freq / 2, 0.18, 'sine', vol * 0.5);
  }

  function sparkle(dst, t, n, from, vol, step) {
    const s = step || 0.038;
    for (let i = 0; i < n; i++) fmBell(dst, t + i * s, deg(from + i), 0.5, vol * (0.75 + 0.25 * Math.random()), 3.5, 1.6);
    return t + n * s;
  }

  function chord(dst, t, degs, dur, vol, attack) {
    const c = A.ctx;
    degs.forEach((d) => {
      if (!attack) fmBell(dst, t, deg(d), dur, vol * 0.45);
      const o = c.createOscillator();
      const o2 = c.createOscillator();
      const lp = c.createBiquadFilter();
      const g = c.createGain();
      o.type = 'sawtooth'; o2.type = 'sawtooth';
      o.frequency.value = deg(d) / 2;
      o2.frequency.value = (deg(d) / 2) * 1.006;
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(attack ? 1100 : 2600, t);
      lp.frequency.exponentialRampToValueAtTime(600, t + dur);
      env(g, t, vol * 0.12, attack || 0.015, dur);
      o.connect(lp); o2.connect(lp); lp.connect(g); g.connect(dst);
      o.start(t); o2.start(t); o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
    });
  }

  function rollup(dst, t, n, from, vol) {
    let tt = t;
    for (let i = 0; i < n; i++) {
      const gap = 0.075 - (0.045 * i) / Math.max(1, n - 1);
      tone(dst, tt, deg(from + Math.floor(i / 2)), 0.05, 'triangle', vol * 0.22);
      tone(dst, tt, deg(from + Math.floor(i / 2)) * 2, 0.03, 'sine', vol * 0.08);
      tt += gap;
    }
    fmBell(dst, tt, deg(from + Math.floor(n / 2) + 2), 1.2, vol * 0.7);
    return tt;
  }

  function tunedCoin(dst, t, vol, d) {
    fmBell(dst, t, deg(d === undefined ? 10 + Math.floor(Math.random() * 5) : d), 0.25, vol * 0.5, 2.76, 1.2);
    noise(dst, t, 0.015, vol * 0.35, 'highpass', 6000, 0.8);
  }

  function coinShower(dst, t, n, vol) {
    let tt = t;
    for (let i = 0; i < n; i++) {
      tt += 0.03 + Math.random() * 0.05;
      tunedCoin(dst, tt, vol * (0.45 + Math.random() * 0.4));
    }
    return tt;
  }

  function riser(dst, t, dur, vol) {
    const c = A.ctx;
    const src = c.createBufferSource();
    src.buffer = A.noiseBuf;
    src.loop = true;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 2.5;
    f.frequency.setValueAtTime(300, t);
    f.frequency.exponentialRampToValueAtTime(7000, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol * 0.5, t + dur * 0.95);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.05);
    src.connect(f); f.connect(g); g.connect(dst);
    src.start(t); src.stop(t + dur + 0.1);
    tone(dst, t, deg(-5), dur, 'triangle', vol * 0.12, deg(5), dur * 0.8);
  }

  function thump(dst, t, vol) {
    tone(dst, t, 110, 0.35, 'sine', vol, 38);
    noise(dst, t, 0.05, vol * 0.4, 'lowpass', 900, 0.7);
  }

  function comboStep() {
    const now = performance.now();
    A.combo.n = now - A.combo.t < 2800 ? Math.min(A.combo.n + 1, 9) : 0;
    A.combo.t = now;
    return A.combo.n;
  }

  /* ---- mehanski zvoki klasičnega sadnega avtomata (v1.1) ---- */

  function fruitSpin(dst, t, dur, vol) {
    const c = A.ctx;
    const o = c.createOscillator();
    const lp = c.createBiquadFilter();
    const g = c.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(55, t);
    o.frequency.linearRampToValueAtTime(78, t + 0.12);
    lp.type = 'lowpass';
    lp.frequency.value = 380;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol * 0.35, t + 0.06);
    g.gain.setValueAtTime(vol * 0.35, t + dur - 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(lp); lp.connect(g); g.connect(dst);
    o.start(t); o.stop(t + dur + 0.03);
    for (let k = 0; k < dur * 24; k++) noise(dst, t + k / 24 + Math.random() * 0.006, 0.018, vol * 0.22, 'highpass', 2600, 0.7);
  }

  function fruitStop(dst, t, vol, pitch) {
    const p = pitch || 1;
    tone(dst, t, 150 * p, 0.1, 'sine', vol * 0.9, 50 * p);
    noise(dst, t, 0.035, vol * 0.6, 'bandpass', 1900 * p, 1.5);
    tone(dst, t + 0.004, 1450 * p, 0.05, 'triangle', vol * 0.12);
  }

  function metalCoin(dst, t, vol) {
    const base = 2100 + Math.random() * 900;
    [1, 2.76, 5.4, 8.93].forEach((r, i) => tone(dst, t, base * r * 0.5, 0.18 - i * 0.03, 'sine', vol * (0.5 / (i + 1))));
    noise(dst, t, 0.02, vol * 0.5, 'highpass', 5000, 0.8);
  }

  function hopper(dst, t, n, vol) {
    const c = A.ctx;
    const o = c.createOscillator();
    const lp = c.createBiquadFilter();
    const g = c.createGain();
    o.type = 'square';
    o.frequency.value = 48;
    lp.type = 'lowpass';
    lp.frequency.value = 220;
    const dur = n * 0.075 + 0.15;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol * 0.12, t + 0.05);
    g.gain.setValueAtTime(vol * 0.12, t + dur - 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(lp); lp.connect(g); g.connect(dst);
    o.start(t); o.stop(t + dur + 0.03);
    let tt = t;
    for (let i = 0; i < n; i++) {
      tt += 0.055 + Math.random() * 0.04;
      metalCoin(dst, tt, vol * (0.55 + Math.random() * 0.35));
      if (Math.random() < 0.35) metalCoin(dst, tt + 0.02 + Math.random() * 0.03, vol * 0.3);
    }
    return tt;
  }

  function creditCount(dst, t, n, vol) {
    for (let i = 0; i < n; i++) tone(dst, t + i * 0.052, 1180 + (i % 8) * 25, 0.035, 'square', vol * 0.16);
    return t + n * 0.052;
  }

  function winTune(dst, t, level, vol) {
    const N = { C6: 1046.5, E6: 1318.5, G6: 1568, C7: 2093 };
    const seqs = [
      [N.E6, N.G6, N.C7],
      [N.C6, N.E6, N.G6, N.C7, N.G6, N.C7],
      [N.C6, N.E6, N.G6, N.C7, N.E6, N.G6, N.C7, N.E6, N.G6, N.C7, N.G6, N.C7],
    ];
    const seq = seqs[Math.min(level, 2)];
    const step = level === 0 ? 0.065 : 0.075;
    seq.forEach((f, i) => {
      tone(dst, t + i * step, f, step * 1.5, 'square', vol * 0.14);
      tone(dst, t + i * step, f / 2, step * 1.5, 'triangle', vol * 0.1);
    });
    return t + seq.length * step;
  }

  function alarmBell(dst, t, dur, vol) {
    for (let k = 0; k < dur / 0.06; k++) {
      [880, 2112, 3432, 4576].forEach((f, i) => tone(dst, t + k * 0.06, f, 0.22, 'sine', vol * (0.18 / (i + 1))));
    }
  }

  /* ---- sproščujoči instrumenti (Lounge Zen) ---- */

  function kalimba(dst, t, freq, vol, dur) {
    const d = dur || 1.1;
    tone(dst, t, freq, d, 'sine', vol, null, 0.004);
    tone(dst, t, freq * 2.01, d * 0.35, 'sine', vol * 0.22, null, 0.003);
    tone(dst, t, freq * 3.98, d * 0.12, 'sine', vol * 0.08, null, 0.002);
  }

  function chimes(dst, t, n, vol) {
    for (let i = 0; i < n; i++) {
      fmBell(dst, t + i * (0.09 + Math.random() * 0.12), deg(9 + Math.floor(Math.random() * 7)), 2.4, vol * (0.4 + Math.random() * 0.4), 2.4, 0.6);
    }
  }

  function swell(dst, t, degs, dur, vol) {
    const c = A.ctx;
    degs.forEach((d) => {
      [1, 1.004].forEach((det) => {
        const o = c.createOscillator();
        const lp = c.createBiquadFilter();
        const g = c.createGain();
        o.type = 'triangle';
        o.frequency.value = (deg(d) / 2) * det;
        lp.type = 'lowpass';
        lp.frequency.value = 1200;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol * 0.06, t + dur * 0.35);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(lp); lp.connect(g); g.connect(dst);
        o.start(t); o.stop(t + dur + 0.05);
      });
    });
  }

  function softCoins(dst, t, n, vol) {
    let tt = t;
    for (let i = 0; i < n; i++) {
      tt += 0.06 + Math.random() * 0.07;
      kalimba(dst, tt, deg(10 + Math.floor(Math.random() * 5)), vol * (0.12 + Math.random() * 0.1), 0.4);
    }
    return tt;
  }

  /* ------------------------- Paketi zvokov avtomatov ------------------------- */

  const PACKS = {
    fruit: {
      name: 'Klasični sadni avtomat',
      tag: 'v1.1',
      desc: 'Mehanski valji, udarci ob ustavitvi, 8-bitne melodije, štetje kreditov in kovanci iz hopperja.',
      spin(d, t) {
        const spin = 0.4 + Math.random() * 0.35;
        fruitSpin(d, t, spin, 0.7);
        [0, 0.18, 0.36].forEach((x) => fruitStop(d, t + spin + x, 0.55, 0.92 + Math.random() * 0.16));
        return t + spin + 0.5;
      },
      win(d, t, mult, amount) {
        const level = mult >= 15 ? 2 : mult >= 5 ? 1 : 0;
        const e = winTune(d, t, level, 1);
        if (level >= 1) creditCount(d, e, Math.min(24, Math.round(4 + Math.log2(mult) * 3)), 1);
        if (amount >= 50) hopper(d, e + 0.1, Math.min(18, Math.round(3 + Math.log2(amount))), 0.8);
      },
      big(d, t, amount) {
        const e = winTune(d, t, 2, 1.1);
        if (amount >= 1000) alarmBell(d, t, 1.1, 0.8);
        creditCount(d, e, 20, 1);
        hopper(d, t + 0.3, Math.min(40, Math.round(8 + Math.log2(amount) * 2)), 0.9);
      },
      jackpot(d, t) {
        alarmBell(d, t, 2.4, 0.9);
        let e = winTune(d, t + 0.1, 2, 1.2);
        e = winTune(d, e, 2, 1.2);
        creditCount(d, e, 40, 1.1);
        hopper(d, t + 0.4, 70, 1);
      },
    },

    zen: {
      name: 'Lounge Zen',
      tag: 'sproščujoč',
      desc: 'Mehke kalimbe, toplo valovanje in vetrna zvončkovja. Pomirja, a vsak dobitek lepo zazveni.',
      spin(d, t) {
        const r = [0, 1, 3][Math.floor(Math.random() * 3)];
        [0, 0.22, 0.44].forEach((x, i) => kalimba(d, t + x, deg(r + [0, 2, 4][i] - 5), 0.12, 0.9));
        return t + 0.6;
      },
      win(d, t, mult, amount) {
        const c = comboStep();
        const n = mult >= 15 ? 6 : mult >= 5 ? 4 : 3;
        for (let i = 0; i < n; i++) kalimba(d, t + i * 0.11, deg(c + i * 1 + 2), 0.2, 1.4);
        chimes(d, t + n * 0.11, mult >= 5 ? 4 : 2, 0.3);
        if (amount >= 40) softCoins(d, t + 0.2, Math.min(10, Math.round(2 + Math.log2(amount))), 1);
      },
      big(d, t, amount) {
        swell(d, t, [0, 2, 4, 6], 3.2, 1);
        [0, 2, 4, 5, 7, 9].forEach((x, i) => kalimba(d, t + 0.4 + i * 0.16, deg(x + 2), 0.24, 1.8));
        chimes(d, t + 1.2, amount >= 1000 ? 10 : 6, 0.35);
        softCoins(d, t + 0.6, Math.min(22, Math.round(6 + Math.log2(amount) * 1.5)), 1);
      },
      jackpot(d, t) {
        swell(d, t, [0, 2, 4, 6], 4, 1.2);
        swell(d, t + 2.2, [-2, 1, 3, 5], 4, 1.1);
        [0, 2, 4, 5, 7, 9, 10, 12, 14].forEach((x, i) => kalimba(d, t + 0.5 + i * 0.2, deg(x + 2), 0.26, 2));
        chimes(d, t + 1, 18, 0.4);
        softCoins(d, t + 0.8, 40, 1.1);
      },
    },

    reward: {
      name: 'Nagrajevalni',
      tag: 'v1.2',
      desc: 'Uglašeni zvončki, combo stopnjevanje, dvig napetosti, fanfare in dež kovancev.',
      spin(d, t) {
        const spin = 0.35 + Math.random() * 0.3;
        for (let k = 0; k < spin * 18; k++) {
          noise(d, t + k / 18, 0.02, 0.1, 'bandpass', 2400, 2);
          if (k % 2 === 0) tone(d, t + k / 18, deg(5 + (k % 5)), 0.03, 'sine', 0.04);
        }
        const root = [0, 3, 5][Math.floor(Math.random() * 3)];
        [0, 2, 3].forEach((s, i) => marimba(d, t + spin + i * 0.16, deg(root + s), 0.45));
        if (Math.random() < 0.22) sparkle(d, t + spin + 0.5, 4, root + 3, 0.4);
        return t + spin + 0.5;
      },
      win(d, t, mult, amount) {
        const c = comboStep();
        if (mult < 5) {
          sparkle(d, t, 3, c + 2, 0.55);
          tunedCoin(d, t + 0.12, 0.5);
          return;
        }
        thump(d, t, 0.35);
        const e = sparkle(d, t, 5 + Math.min(4, c), c, 0.65, 0.045);
        rollup(d, e, Math.min(22, Math.round(6 + Math.log2(mult) * 2.5)), c + 2, 0.9);
        if (amount >= 40) coinShower(d, e + 0.1, Math.min(16, Math.round(3 + Math.log2(amount))), 0.7);
      },
      big(d, t0, amount) {
        const huge = amount >= 1000;
        const rise = huge ? 0.65 : 0.35;
        riser(d, t0, rise, huge ? 1 : 0.7);
        const t = t0 + rise;
        thump(d, t, 1);
        chord(d, t, [0, 2, 4, 5], huge ? 2.6 : 1.6, huge ? 1 : 0.8);
        let e = sparkle(d, t + 0.05, 8, 3, 0.7, 0.05);
        if (huge) {
          [5, 7, 8, 10].forEach((x, i) => fmBell(d, e + i * 0.14, deg(x), 0.9, 0.75));
          e += 0.6;
          chord(d, e, [3, 5, 7, 10], 2.4, 0.85);
        }
        rollup(d, e, huge ? 30 : 18, 5, 1);
        coinShower(d, t + 0.1, Math.min(48, Math.round(10 + Math.log2(amount) * 2.5)), 0.8);
      },
      jackpot(d, t0) {
        riser(d, t0, 1.0, 1.1);
        let t = t0 + 1.0;
        thump(d, t, 1.2);
        [[0, 2, 4, 5], [-2, 1, 3, 5], [-1, 2, 4, 6], [0, 2, 4, 7]].forEach((ch, i) => chord(d, t + i * 0.55, ch, 1.8, 1));
        const mel = [5, 7, 8, 10, 8, 10, 12, 15];
        mel.forEach((x, i) => fmBell(d, t + i * 0.18, deg(x), 1, 0.85));
        t += mel.length * 0.18;
        sparkle(d, t, 15, 5, 0.7, 0.04);
        rollup(d, t + 0.2, 40, 5, 1.1);
        coinShower(d, t0 + 1.1, 90, 0.85);
      },
    },

    original: {
      name: 'Original',
      tag: 'v1.0',
      desc: 'Prvi preprosti zvoki: čisti trikotni toni, kratek arpeggio, brez zvokov valjev v ozadju.',
      spin: null,
      win(d, t) {
        tone(d, t, 1320, 0.07, 'square', 0.08);
        tone(d, t + 0.05, 1760, 0.16, 'square', 0.07);
      },
      big(d, t) {
        [523, 659, 784, 1047].forEach((f, i) => tone(d, t + i * 0.07, f, 0.18, 'triangle', 0.22));
      },
      jackpot(d, t) {
        [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone(d, t + i * 0.09, f, 0.28, 'triangle', 0.25));
        for (let i = 0; i < 10; i++) tone(d, t + 0.6 + i * 0.06, 1800 + Math.random() * 1400, 0.09, 'sine', 0.08);
      },
    },

    off: { name: 'Brez zvokov avtomatov', tag: 'tiho', desc: 'Avtomati so tihi; ostali zvoki (stackerji, žetoni, prihodki) ostanejo.', spin: null },
  };
  A.PACKS = PACKS;
  A.PACK_ORDER = ['fruit', 'zen', 'reward', 'original', 'off'];

  function pack() {
    return PACKS[A.cfg.pack] || PACKS.fruit;
  }

  /* ------------------------- Vplačila, žetoni, finance ------------------------- */

  /** Bralnik bankovcev (stacker): motor povleče bankovec, klik zaklepa, potrditveni pisk. */
  function stacker(d, t, vol) {
    const c = A.ctx;
    const o = c.createOscillator();
    const bp = c.createBiquadFilter();
    const g = c.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(95, t);
    o.frequency.linearRampToValueAtTime(150, t + 0.3);
    bp.type = 'bandpass';
    bp.frequency.value = 700;
    bp.Q.value = 1.5;
    env(g, t, vol * 0.16, 0.03, 0.42);
    o.connect(bp); bp.connect(g); g.connect(d);
    o.start(t); o.stop(t + 0.45);
    noise(d, t + 0.03, 0.32, vol * 0.16, 'bandpass', 2200, 0.8);
    for (let i = 0; i < 6; i++) noise(d, t + 0.05 + i * 0.05, 0.02, vol * 0.12, 'bandpass', 3200, 4);
    tone(d, t + 0.42, 160, 0.12, 'sine', vol * 0.5, 70);
    noise(d, t + 0.42, 0.04, vol * 0.3, 'lowpass', 900, 0.8);
    tone(d, t + 0.5, deg(5), 0.08, 'sine', vol * 0.14);
    tone(d, t + 0.58, deg(8), 0.12, 'sine', vol * 0.14);
  }

  function chips(d, t, vol, n) {
    const k = n || 3 + Math.floor(Math.random() * 4);
    for (let i = 0; i < k; i++) {
      const tt = t + i * (0.03 + Math.random() * 0.035);
      noise(d, tt, 0.03, vol * 0.45, 'bandpass', 3800 + Math.random() * 1500, 5);
      tone(d, tt, 2600 + Math.random() * 900, 0.04, 'triangle', vol * 0.07);
    }
  }

  function rouletteBall(d, t, vol) {
    const c = A.ctx;
    const src = c.createBufferSource();
    src.buffer = A.noiseBuf;
    src.loop = true;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 6;
    f.frequency.setValueAtTime(2400, t);
    f.frequency.exponentialRampToValueAtTime(900, t + 2.2);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol * 0.35, t + 0.2);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 2.3);
    src.connect(f); f.connect(g); g.connect(d);
    src.start(t); src.stop(t + 2.4);
    for (let i = 0; i < 7; i++) noise(d, t + 2.2 + i * (0.05 + i * 0.03), 0.025, vol * (0.5 - i * 0.05), 'bandpass', 3200, 3);
  }

  /** Prihodek: blagajna + čist "ching" + lesk. */
  function income(d, t, vol, net) {
    noise(d, t, 0.06, vol * 0.4, 'lowpass', 1200, 0.8);
    tone(d, t, 180, 0.08, 'sine', vol * 0.4, 90);
    fmBell(d, t + 0.08, deg(10), 1.1, vol * 0.7, 3.5, 2.4);
    fmBell(d, t + 0.08, deg(12), 1.1, vol * 0.55, 3.5, 2.4);
    fmBell(d, t + 0.16, deg(15), 0.9, vol * 0.35, 3.5, 2);
    const n = Math.min(8, 2 + Math.floor(Math.log10(Math.max(10, net || 100)) * 1.4));
    sparkle(d, t + 0.25, n, 5, vol * 0.5, 0.05);
  }

  /** Odhodek: predal blagajne, šelestenje bankovcev, padajoči toni. */
  function outcome(d, t, vol, amount) {
    noise(d, t, 0.07, vol * 0.35, 'lowpass', 1000, 0.8);
    tone(d, t, 150, 0.09, 'sine', vol * 0.35, 80);
    const flicks = Math.min(10, 3 + Math.floor(Math.log10(Math.max(10, amount || 100)) * 1.5));
    for (let i = 0; i < flicks; i++) noise(d, t + 0.08 + i * 0.045, 0.03, vol * 0.25, 'bandpass', 1500 + Math.random() * 800, 2);
    [7, 5, 2].forEach((x, i) => marimba(d, t + 0.12 + i * 0.13, deg(x - 5), vol * 0.4));
  }

  function payroll(d, t, vol) {
    for (let i = 0; i < 4; i++) noise(d, t + i * 0.05, 0.025, vol * 0.2, 'bandpass', 1800, 2);
    marimba(d, t + 0.22, deg(-3), vol * 0.25);
  }

  /* ------------------------- Vmesnik ------------------------- */

  const UI_SOUNDS = {
    click: (d, t) => { tone(d, t, deg(7), 0.07, 'sine', 0.22, deg(5)); noise(d, t, 0.01, 0.12, 'highpass', 5000); },
    place: (d, t) => { thump(d, t, 0.55); sparkle(d, t + 0.05, 5, 5, 0.45, 0.045); },
    coin: (d, t) => income(d, t, 0.6, 50),
    error: (d, t) => { marimba(d, t, deg(2), 0.4); marimba(d, t + 0.11, deg(0), 0.35); },
    alarm: (d, t) => { for (let i = 0; i < 3; i++) marimba(d, t + i * 0.18, deg(i % 2 ? -1 : 1), 0.45); },
    warn: (d, t) => { marimba(d, t, deg(4), 0.35); marimba(d, t + 0.1, deg(3), 0.3); },
    levelup: (d, t) => {
      riser(d, t, 0.7, 0.9);
      thump(d, t + 0.7, 0.9);
      chord(d, t + 0.7, [0, 2, 4, 5], 2.2, 0.9);
      const e = sparkle(d, t + 0.75, 10, 5, 0.6, 0.06);
      chord(d, e + 0.05, [3, 5, 7, 10], 2.4, 0.8);
    },
    breakdown: (d, t) => {
      tone(d, t, 440, 0.9, 'sawtooth', 0.12, 60, 0.01);
      tone(d, t, deg(2), 0.5, 'square', 0.06, deg(-5));
      for (let i = 0; i < 9; i++) noise(d, t + 0.1 + Math.random() * 0.7, 0.03, 0.3, 'bandpass', 2500 + Math.random() * 2500, 3);
    },
    repaired: (d, t) => {
      tone(d, t, 80, 0.4, 'sawtooth', 0.06, 420, 0.02);
      sparkle(d, t + 0.25, 6, 3, 0.55, 0.05);
      chord(d, t + 0.55, [0, 2, 4], 1.2, 0.55);
    },
    dayWin: (d, t) => {
      chord(d, t, [0, 2, 4, 5], 1.8, 0.7);
      [5, 7, 8, 10].forEach((x, i) => fmBell(d, t + 0.1 + i * 0.12, deg(x), 0.8, 0.6));
    },
    dayLoss: (d, t) => chord(d, t, [-2, 0, 2], 1.6, 0.45),
    ratchet: (d, t) => {
      for (let i = 0; i < 6; i++) noise(d, t + i * 0.045, 0.025, 0.4, 'bandpass', 1800, 6);
      tone(d, t + 0.3, 1500, 0.05, 'triangle', 0.08);
    },
  };

  /** Predvajanje: (kategorija, funkcija, jakost, stereo, minimalni razmik). */
  function fire(cat, key, gap, vol, pan, fn) {
    if (!on(cat) || !gate(key, gap)) return;
    try {
      fn(out(cat, vol, pan), A.ctx.currentTime + 0.02);
    } catch (e) { /* zvok ni ključen za delovanje igre */ }
  }

  A.play = function (name) {
    const f = UI_SOUNDS[name];
    if (f) fire('ui', 'ui:' + name, 80, 1, 0, f);
  };

  A.slotWin = function (mult, amount, pan) {
    const p = pack();
    if (!p.win) return;
    fire('slots', 'slotWin', 420, 0.85, pan, (d, t) => p.win(d, t, mult, amount));
  };

  A.bigWin = function (amount, pan) {
    const p = pack();
    if (p.big) fire('slots', 'bigWin', 1100, 1, pan * 0.6, (d, t) => p.big(d, t, amount));
    if (amount >= 1000) {
      fire('finance', 'payout', 900, 0.8, 0, (d, t) => outcome(d, t + 1.1, 0.8, amount));
    }
  };

  A.jackpot = function (amount) {
    const p = pack();
    if (p.jackpot) fire('slots', 'jackpot', 2500, 1.1, 0, (d, t) => p.jackpot(d, t));
    fire('finance', 'jpPayout', 2500, 0.9, 0, (d, t) => outcome(d, t + 1.6, 1, amount));
  };

  /* ------------------------- Glasba (glej music.js) ------------------------- */

  function musicTick() {
    if (!on('music') || !CT.Music) return;
    CT.Music.tick(A.cfg.track || 'riviera', () => out('music', 1, 0));
  }

  /* ------------------------- Ozadje dvorane ------------------------- */

  function placeOf(it) {
    const R = CT.Render;
    const fp = CT.Grid.fp(it);
    const p = CT.Sprites.P(fp.x + fp.w / 2, fp.y + fp.h / 2, 0);
    const sc = R.worldToScreen(p[0], p[1]);
    const nx = (sc[0] - R.w / 2) / (R.w / 2);
    const ny = (sc[1] - R.h / 2) / (R.h / 2);
    const vis = Math.max(0.12, 1 - Math.max(0, Math.hypot(nx, ny) - 0.6) * 0.8);
    return { pan: Math.max(-0.85, Math.min(0.85, nx * 0.85)), vol: vis * Math.min(1.3, 0.55 + R.cam.zoom * 0.35) };
  }
  function placeSafe(it) {
    try { return placeOf(it); } catch (e) { return { pan: 0, vol: 1 }; }
  }

  A.ambientTick = function (dt, s) {
    if (!running()) return;
    if (s.settings.speed === 0) return;
    const CFG = CT.CFG;
    const slots = [], wheels = [], fixing = [];
    for (const it of s.items) {
      if (it.broken && it.broken.phase === 'repairing') fixing.push(it);
      if (!it.active) continue;
      const def = CFG.ITEMS[it.type];
      if (def.game === 'slot') slots.push(it);
      if (def.game === 'roulette') wheels.push(it);
    }
    const acc = A.ambAcc;
    acc.slot += dt * Math.min(2, 0.4 * Math.pow(slots.length, 0.6));
    acc.ball += dt * Math.min(0.2, 0.06 * wheels.length);
    const p = pack();
    if (acc.slot >= 1) {
      acc.slot = 0;
      if (slots.length && p.spin) {
        const pl = placeSafe(slots[Math.floor(Math.random() * slots.length)]);
        fire('slots', 'ambSpin', 200, 0.32 * pl.vol, pl.pan, (d, t) => p.spin(d, t));
      }
    }
    if (acc.ball >= 1) {
      acc.ball = 0;
      if (wheels.length) {
        const pl = placeSafe(wheels[Math.floor(Math.random() * wheels.length)]);
        fire('chips', 'ball', 1500, 0.4 * pl.vol, pl.pan, (d, t) => rouletteBall(d, t, 0.8));
      }
    }
    if (fixing.length && Math.random() < dt * 0.5) {
      const pl = placeSafe(fixing[Math.floor(Math.random() * fixing.length)]);
      fire('ui', 'ratchet', 600, 0.5 * pl.vol, pl.pan, UI_SOUNDS.ratchet);
    }
  };

  /* ------------------------- Predposlušanje (mešalnik) ------------------------- */

  /** Zaigra demo paketa ali kategorije ne glede na to, ali je kategorija vklopljena. */
  A.preview = function (kind) {
    A.init();
    if (!running()) return false;
    const d = out('preview', 1, 0);
    const t = A.ctx.currentTime + 0.05;
    try {
      if (PACKS[kind]) {
        const p = PACKS[kind];
        if (!p.win) {
          tone(d, t, deg(0), 0.2, 'sine', 0.05);
          return true;
        }
        const e = p.spin ? p.spin(d, t) : t;
        p.win(d, e + 0.15, 8, 60);
        if (p.spin) p.spin(d, e + 1.8);
        p.big(d, e + 3.4, 1500);
      } else if (kind === 'stacker') {
        stacker(d, t, 1);
        stacker(d, t + 0.9, 0.8);
      } else if (kind === 'chips') {
        chips(d, t, 1, 8);
        chips(d, t + 0.6, 0.8);
        rouletteBall(d, t + 1.2, 0.9);
      } else if (kind === 'finance') {
        income(d, t, 0.8, 1500);
        outcome(d, t + 1.8, 0.8, 2500);
        payroll(d, t + 3, 0.8);
      } else if (kind === 'music' || kind.indexOf('music:') === 0) {
        if (CT.Music) CT.Music.preview(kind === 'music' ? A.cfg.track || 'riviera' : kind.slice(6), d, t);
      } else if (kind === 'ui') {
        UI_SOUNDS.click(d, t);
        UI_SOUNDS.place(d, t + 0.4);
        UI_SOUNDS.repaired(d, t + 1.2);
      }
    } catch (e) { /* prezri */ }
    return true;
  };

  /* ------------------------- Nastavitve ------------------------- */

  A.setEnabled = function (v) { A.enabled = v; };
  A.setVolume = function (v) {
    A.volume = Math.max(0, Math.min(1, v));
    if (A.master) A.master.gain.value = A.volume * MASTER;
  };
  A.setConfig = function (cfg) {
    Object.assign(A.cfg, cfg);
    if (!A.ctx) return;
    CATS.forEach((cat) => A.buses[cat].gain.setTargetAtTime(A.cfg[cat] ? 1 : 0, A.ctx.currentTime, 0.12));
  };

  /* ------------------------- Povezava z dogodki igre ------------------------- */

  const panOf = (it) => placeSafe(it).pan;
  const Ev = CT.Events;
  Ev.on('sound', (n) => A.play(n));
  Ev.on('slotwin', (e) => A.slotWin(e.mult, e.amount, panOf(e.item)));
  Ev.on('bigwin', (e) => {
    if (e.amount >= 150) A.bigWin(e.amount, panOf(e.item));
    else A.slotWin(Math.max(5, e.amount / 10), e.amount, panOf(e.item));
  });
  Ev.on('jackpot', (e) => A.jackpot(e.amount));
  /* Arena: navijanje množice ob golu, sodniška piščalka */
  function crowd(d, t, vol, dur) {
    const c = A.ctx;
    [[600, 0.8], [1100, 1.2], [1800, 1.6], [380, 0.6]].forEach(([fq, q]) => {
      const src = c.createBufferSource();
      src.buffer = A.noiseBuf; src.loop = true;
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = fq; f.Q.value = q;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.35);
      g.gain.setValueAtTime(vol, t + dur * 0.45);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(f); f.connect(g); g.connect(d);
      src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.05);
    });
  }
  function whistle(d, t, n) {
    for (let k = 0; k < n; k++) {
      const st = t + k * 0.32;
      tone(d, st, 2850, k === n - 1 ? 0.55 : 0.2, 'sine', 0.12, 2700, 0.01);
      tone(d, st, 2950, k === n - 1 ? 0.55 : 0.2, 'sine', 0.06, 2800, 0.01);
    }
  }
  Ev.on('goal', () => fire('finance', 'goal', 3000, 0.9, 0, (d, t) => {
    crowd(d, t, 0.22, 3.2);
    tone(d, t + 0.15, 233, 0.7, 'sawtooth', 0.05, 233, 0.03);
    tone(d, t + 0.95, 233, 0.9, 'sawtooth', 0.05, 220, 0.03);
  }));
  Ev.on('matchStart', () => fire('ui', 'match', 4000, 0.8, 0, (d, t) => { whistle(d, t, 1); crowd(d, t + 0.2, 0.07, 1.8); }));
  Ev.on('halftime', () => fire('ui', 'match', 4000, 0.8, 0, (d, t) => whistle(d, t, 2)));
  Ev.on('matchEnd', () => fire('ui', 'match', 4000, 0.8, 0, (d, t) => { whistle(d, t, 3); crowd(d, t + 0.9, 0.08, 2.2); }));
  Ev.on('levelup', () => A.play('levelup'));
  Ev.on('cashin', (e) => {
    const pl = placeSafe(e.item);
    fire('stacker', 'stacker', 260, 0.6 * pl.vol, pl.pan, (d, t) => stacker(d, t, 1));
  });
  Ev.on('buyin', (e) => {
    const pl = placeSafe(e.item);
    fire('chips', 'buyin', 300, 0.7 * pl.vol, pl.pan, (d, t) => chips(d, t, 1, 8));
  });
  Ev.on('chips', (e) => {
    const pl = placeSafe(e.item);
    fire('chips', 'chips', 350, 0.5 * pl.vol, pl.pan, (d, t) => chips(d, t, 0.8));
  });
  Ev.on('hourly', (e) => {
    fire('finance', 'hourly', 1200, 0.75, 0, (d, t) => {
      if (e.net > 0) income(d, t, 0.8, e.net);
      else outcome(d, t, 0.6, -e.net);
      if (e.wages > 0) payroll(d, t + 1.0, 0.7);
    });
  });
  Ev.on('expense', (e) => fire('finance', 'expense', 600, 0.75, 0, (d, t) => outcome(d, t, 0.75, e.amount)));
  Ev.on('breakdown', (e) => fire('ui', 'breakdown', 1500, 0.8, panOf(e.item), UI_SOUNDS.breakdown));
  Ev.on('repaired', (e) => {
    fire('ui', 'repaired', 1500, 0.8, panOf(e.item), UI_SOUNDS.repaired);
    fire('finance', 'repairBill', 600, 0.8, 0, (d, t) => outcome(d, t + 0.9, 0.8, e.cost));
  });
  Ev.on('day', (e) => fire('ui', 'day', 2000, 0.8, 0, e.ops >= 0 ? UI_SOUNDS.dayWin : UI_SOUNDS.dayLoss));

  A.CATS = CATS;
  CT.Audio = A;
})(window.CT);

