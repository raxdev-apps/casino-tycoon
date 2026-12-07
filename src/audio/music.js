/* =========================================================================
 * CASINO TYCOON — generativna glasba v ozadju (Web Audio, brez datotek)
 *
 * Skladbe se sproti sestavljajo iz akordnih progresij, basa, mehkih bobnov
 * in melodije. Melodija je zgrajena iz kratkega motiva, ki se ponavlja in
 * rahlo spreminja — zato je prepoznavna, prijetna in nikoli povsem enaka.
 * Vse je v C-duru, uglašeno z zvoki avtomatov.
 *
 *   riviera  — Chill Riviera: topel lo-fi groove, Rhodes, mehka flavta
 *   jazz     — Lounge Jazz: Rhodes, sprehajajoči bas, metlice, saksofon
 *   spa      — Spa Ambient: ploskve, kapljice vode, zvončki (brez bobnov)
 *   classic  — Klasični lounge (v1.2)
 * ========================================================================= */
(function (CT) {
  'use strict';

  const M = { next: 0, beat: 0, phrase: null, phraseB: null, section: -1, trackId: null };
  const PENT = [0, 2, 4, 7, 9];
  const semi = (s) => 261.63 * Math.pow(2, s / 12); // 0 = C4
  const pdeg = (d) => { const o = Math.floor(d / 5); const i = ((d % 5) + 5) % 5; return 12 * o + PENT[i]; }; // pentatonična stopnja → poltoni od C4
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (a) => a[Math.floor(Math.random() * a.length)];

  /* ------------------------- Instrumenti ------------------------- */

  function ctx() { return CT.Audio.ctx; }

  function envGain(t, vol, attack, dur, release) {
    const g = ctx().createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + attack);
    if (release) {
      g.gain.setValueAtTime(Math.max(0.0002, vol), t + Math.max(attack, dur - release));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    } else g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    return g;
  }

  function osc(type, f, t, dur) {
    const o = ctx().createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    o.start(t);
    o.stop(t + dur + 0.05);
    return o;
  }

  function noise(dst, t, dur, vol, type, freq, q) {
    const c = ctx();
    const src = c.createBufferSource();
    src.buffer = CT.Audio.noiseBuf;
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q || 0.8;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(dst);
    src.start(t, Math.random() * 0.5, dur + 0.02);
  }

  /** Električni klavir (Rhodes): mehak FM zven z "zvončkom" na začetku. */
  function rhodes(dst, t, f, dur, vol) {
    const c = ctx();
    const car = osc('sine', f, t, dur);
    const mod = osc('sine', f, t, dur);
    const mg = c.createGain();
    mg.gain.setValueAtTime(f * 1.3, t);
    mg.gain.exponentialRampToValueAtTime(f * 0.08, t + 0.9);
    mod.connect(mg); mg.connect(car.frequency);
    const g = envGain(t, vol, 0.006, dur);
    car.connect(g); g.connect(dst);
    if (M.lite) return;
    const tine = osc('sine', f * 4, t, 0.25);
    const tg = envGain(t, vol * 0.12, 0.002, 0.25);
    tine.connect(tg); tg.connect(dst);
  }

  function rhodesChord(dst, t, notes, dur, vol) {
    notes.forEach((n, i) => rhodes(dst, t + i * 0.014, semi(n), dur, vol));
  }

  function pad(dst, t, notes, dur, vol, bright) {
    const c = ctx();
    notes.forEach((n) => {
      [1, 1.005].forEach((det) => {
        const o = osc('triangle', semi(n) * det, t, dur);
        const lp = c.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = bright || 1100;
        const g = envGain(t, vol, Math.min(1.2, dur * 0.3), dur, dur * 0.4);
        o.connect(lp); lp.connect(g); g.connect(dst);
      });
    });
  }

  function bass(dst, t, n, dur, vol) {
    const c = ctx();
    let f = semi(n);
    while (f < 100) f *= 2; // telefonski zvočniki pod ~100 Hz hreščijo
    const o = osc('sine', f, t, dur);
    const o2 = osc('triangle', f * 2, t, dur);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 420;
    const g = envGain(t, vol, 0.012, dur, dur * 0.3);
    const g2 = envGain(t, vol * 0.18, 0.012, dur * 0.6);
    o.connect(g); o2.connect(g2); g2.connect(lp); g.connect(lp); lp.connect(dst);
  }

  function kick(dst, t, vol) {
    const o = osc('sine', 150, t, 0.3);
    o.frequency.exponentialRampToValueAtTime(70, t + 0.2);
    const g = envGain(t, vol, 0.003, 0.3);
    o.connect(g); g.connect(dst);
  }

  function rim(dst, t, vol) {
    noise(dst, t, 0.09, vol, 'bandpass', 1900, 1.2);
    const o = osc('triangle', 330, t, 0.05);
    const g = envGain(t, vol * 0.4, 0.002, 0.05);
    o.connect(g); g.connect(dst);
  }

  function hat(dst, t, vol) {
    if (M.lite) return;
    noise(dst, t, 0.04, vol * 0.7, 'bandpass', 6500, 0.8);
  }

  function brush(dst, t, vol) {
    const c = ctx();
    const src = c.createBufferSource();
    src.buffer = CT.Audio.noiseBuf;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 4500;
    f.Q.value = 0.6;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.12);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    src.connect(f); f.connect(g); g.connect(dst);
    src.start(t, Math.random() * 0.5, 0.35);
  }

  function ride(dst, t, vol) {
    if (M.lite) return;
    // mehek šum namesto ostrih kvadratnih nihal (na telefonskem zvočniku je dajalo »pokvarjen« zven)
    noise(dst, t, 0.22, vol * 0.7, 'bandpass', 5200, 0.9);
  }

  function vibrato(o, t, depth, rate) {
    const lfo = osc('sine', rate || 5, t + 0.12, 5);
    const lg = ctx().createGain();
    lg.gain.value = depth;
    lfo.connect(lg);
    lg.connect(o.frequency);
  }

  /** Mehka flavta. */
  function flute(dst, t, f, dur, vol) {
    const o = osc('sine', f, t, dur);
    const o2 = osc('sine', f * 2, t, dur);
    vibrato(o, t, f * 0.006, 5);
    const g = envGain(t, vol, 0.07, dur, Math.min(0.25, dur * 0.4));
    const g2 = envGain(t, vol * 0.12, 0.07, dur, Math.min(0.25, dur * 0.4));
    o.connect(g); o2.connect(g2); g.connect(dst); g2.connect(dst);
    noise(dst, t, Math.min(0.2, dur), vol * 0.08, 'bandpass', f * 2, 2);
  }

  /** Mehak saksofon (filtrirana žaga z vibratom in "zajemom" tona). */
  function sax(dst, t, f, dur, vol) {
    const c = ctx();
    const o = c.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(f * 0.97, t);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.07);
    o.start(t); o.stop(t + dur + 0.05);
    vibrato(o, t, f * 0.008, 5.2);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(900, t);
    lp.frequency.linearRampToValueAtTime(1700, t + 0.1);
    lp.Q.value = 1.5;
    const g = envGain(t, vol, 0.05, dur, Math.min(0.2, dur * 0.35));
    o.connect(lp); lp.connect(g); g.connect(dst);
    noise(dst, t, Math.min(0.15, dur), vol * 0.06, 'bandpass', 2500, 1.5);
  }

  /** Zvonček z dolgim izzvenevanjem. */
  function chime(dst, t, f, vol) {
    const c = ctx();
    const car = osc('sine', f, t, 3.2);
    const mod = osc('sine', f * 2.4, t, 3.2);
    const mg = c.createGain();
    mg.gain.setValueAtTime(f * 0.7, t);
    mg.gain.exponentialRampToValueAtTime(f * 0.02, t + 2.5);
    mod.connect(mg); mg.connect(car.frequency);
    const g = envGain(t, vol, 0.004, 3.2);
    car.connect(g); g.connect(dst);
  }

  function waterDrop(dst, t, vol) {
    const f = rnd(1100, 2300);
    const o = osc('sine', f, t, 0.12);
    o.frequency.exponentialRampToValueAtTime(f * 0.55, t + 0.1);
    const g = envGain(t, vol, 0.003, 0.12);
    o.connect(g); g.connect(dst);
  }

  function crackle(dst, t, spb) {
    for (let i = 0; i < 3; i++) if (Math.random() < 0.5) noise(dst, t + Math.random() * spb, 0.008, 0.02, 'highpass', 3000, 0.7);
  }

  /* ------------------------- Melodija ------------------------- */

  const RHYTHMS = [
    [[0, 1], [1, 0.5], [1.5, 0.5], [2, 2]],
    [[0, 0.5], [0.5, 0.5], [1, 1], [2.5, 1.5]],
    [[0.5, 0.5], [1, 0.5], [1.5, 1], [3, 1]],
    [[0, 1.5], [1.5, 0.5], [2, 1], [3, 1]],
    [[0, 0.5], [0.5, 1], [2, 0.5], [2.5, 0.5], [3, 1]],
  ];

  function makePhrase(center) {
    const r = pick(RHYTHMS);
    let d = center + Math.floor(rnd(-1, 2));
    return r.map((x) => {
      d += pick([-2, -1, -1, 0, 1, 1, 2]);
      d = Math.max(center - 3, Math.min(center + 4, d));
      return { off: x[0], dur: x[1], d };
    });
  }

  /** Motiv sekcije (4 takti): A, A, A' (variacija), B (razrešitev). */
  function phraseFor(tr, bar) {
    const sec = Math.floor(bar / 4);
    if (sec !== M.section) {
      M.section = sec;
      if (!M.phrase || Math.random() < 0.4) M.phrase = makePhrase(tr.center);
      M.phraseB = makePhrase(tr.center);
      M.phraseB[M.phraseB.length - 1].d = tr.center - (tr.center % 5); // konec na toniki
    }
    const k = bar % 4;
    if (Math.random() > tr.density) return [];
    if (k === 3) return M.phraseB;
    if (k === 2) return M.phrase.map((n, i) => (i === M.phrase.length - 1 ? Object.assign({}, n, { d: n.d + 1 }) : n));
    return M.phrase;
  }

  /* ------------------------- Skladbe ------------------------- */

  const TRACKS = {
    riviera: {
      name: 'Chill Riviera', desc: 'Topel lo-fi groove z Rhodes klavirjem in mehko flavto. Sproščeno in vabljivo.',
      bpm: 76, swing: 0.1, density: 0.75, center: 7,
      prog: [[5, 9, 12, 16], [4, 7, 11, 14], [2, 5, 9, 12], [0, 4, 7, 11]],
      beat(dst, t, b, bar, ch, spb) {
        const root = ch[0] - 24;
        if (b === 0) { rhodesChord(dst, t, ch, spb * 3.8, 0.05); pad(dst, t, ch.map((n) => n - 12), spb * 4, 0.012); }
        if (b === 0) bass(dst, t, root, spb * 1.6, 0.16);
        if (b === 2) bass(dst, t, root + (Math.random() < 0.5 ? 7 : 0), spb * 1.2, 0.13);
        if (b === 3 && Math.random() < 0.5) bass(dst, t + spb * 0.5, root + 12, spb * 0.4, 0.08);
        if (b === 0 || (b === 2 && Math.random() < 0.7)) kick(dst, t, 0.22);
        if (b === 2 && Math.random() < 0.35) kick(dst, t + spb * 0.75, 0.12);
        if (b === 1 || b === 3) rim(dst, t, 0.06);
        hat(dst, t, 0.025);
        hat(dst, t + spb * (0.5 + this.swing), 0.018);
        crackle(dst, t, spb);
      },
      lead: (dst, t, n, dur) => flute(dst, t, semi(n + 12), dur, 0.05),
    },
    jazz: {
      name: 'Lounge Jazz', desc: 'Mehki večerni jazz: Rhodes, sprehajajoči bas, metlice in saksofon.',
      bpm: 92, swing: 0.17, density: 0.7, center: 5,
      prog: [[2, 5, 9, 12, 16], [-5, -1, 2, 5, 9], [0, 4, 7, 11, 14], [-3, 1, 4, 7, 10]],
      beat(dst, t, b, bar, ch, spb) {
        const root = ch[0] - (ch[0] > 0 ? 24 : 12);
        const walk = [root, root + 4, root + 7, root + (Math.random() < 0.5 ? 9 : 6)];
        bass(dst, t, walk[b], spb * 0.9, 0.15);
        if (b === 0) rhodesChord(dst, t, ch.slice(1), spb * 1.4, 0.04);
        if (b === 1) rhodesChord(dst, t + spb * (0.5 + this.swing), ch.slice(1), spb * 0.9, 0.035);
        if (b === 3 && Math.random() < 0.4) rhodesChord(dst, t + spb * (0.5 + this.swing), ch.slice(1), spb * 0.6, 0.03);
        brush(dst, t, 0.02);
        ride(dst, t, 0.02);
        if (b === 1 || b === 3) { ride(dst, t + spb * (0.5 + this.swing), 0.012); hat(dst, t, 0.02); }
      },
      lead: (dst, t, n, dur) => sax(dst, t, semi(n), dur, 0.045),
    },
    spa: {
      name: 'Spa Ambient', desc: 'Brezčasne ploskve, kapljice vode in zvončki. Popolna sprostitev, brez bobnov.',
      bpm: 54, swing: 0, density: 0.4, center: 9, barsPerChord: 2,
      prog: [[0, 7, 11, 14, 16], [-3, 4, 7, 11, 14], [-7, 0, 4, 9, 11], [-5, 2, 7, 9, 14]],
      beat(dst, t, b, bar, ch, spb) {
        if (b === 0 && bar % 2 === 0) {
          pad(dst, t, ch, spb * 8.5, 0.02, 1400);
          bass(dst, t, ch[0] - 12, spb * 7, 0.06);
        }
        if (Math.random() < 0.3) waterDrop(dst, t + Math.random() * spb, 0.03);
        if (b === 2 && Math.random() < 0.3) chime(dst, t, semi(pdeg(10 + Math.floor(rnd(0, 6)))), 0.025);
      },
      lead: (dst, t, n, dur) => chime(dst, t, semi(n + 12), 0.035),
    },
    classic: {
      name: 'Klasični lounge', desc: 'Prvotna nežna lounge glasba (v1.2): akordi, bas, ščetke in zvončki.',
      bpm: 57, swing: 0, density: 0, center: 7,
      prog: [[0, 4, 7, 11, 14], [-3, 0, 4, 7, 11], [-7, -3, 0, 4, 7], [-5, -1, 2, 4, 9]],
      beat(dst, t, b, bar, ch, spb) {
        if (b === 0) pad(dst, t, ch, spb * 4.6, 0.022, 1400);
        if (b === 0) bass(dst, t, ch[0] - 12, 1.6, 0.09);
        if (b === 2) bass(dst, t, ch[0] - 5, 1.2, 0.05);
        hat(dst, t, 0.014);
        hat(dst, t + spb / 2, 0.008);
        if (b === 1 && Math.random() < 0.6) chime(dst, t + Math.random() * spb, semi(pdeg(8 + Math.floor(rnd(0, 7)))), 0.04);
      },
      lead: null,
    },
  };

  M.TRACKS = TRACKS;
  M.ORDER = ['riviera', 'jazz', 'spa', 'classic'];

  function scheduleBeat(tr, dst, t, beat) {
    const spb = 60 / tr.bpm;
    const bar = Math.floor(beat / 4);
    const b = beat % 4;
    const ch = tr.prog[Math.floor(bar / (tr.barsPerChord || 1)) % tr.prog.length];
    tr.beat(dst, t, b, bar, ch, spb);
    if (b === 0 && tr.lead && tr.density > 0) {
      phraseFor(tr, bar).forEach((n) => {
        const sw = n.off % 1 === 0.5 ? tr.swing * spb : 0;
        tr.lead(dst, t + n.off * spb + sw, pdeg(n.d), n.dur * spb * 0.95);
      });
    }
  }

  /** Kliče se pogosto; vnaprej razporedi naslednje dobe. */
  M.tick = function (trackId, outFn) {
    const c = ctx();
    const tr = TRACKS[trackId] || TRACKS.riviera;
    if (M.trackId !== trackId) {
      M.trackId = trackId;
      M.beat = 0;
      M.section = -1;
      M.phrase = null;
      M.next = c.currentTime + 0.2;
    }
    if (M.next < c.currentTime - 0.3) M.next = c.currentTime + 0.1; // ob večji zakasnitvi ponovno poravnaj
    let guard = 0;
    while (M.next < c.currentTime + 1.6 && guard++ < 12) {
      scheduleBeat(tr, outFn(), M.next, M.beat++);
      M.next += 60 / tr.bpm;
    }
  };

  /** Predposlušanje: dva takta skladbe. */
  M.preview = function (trackId, dst, t) {
    const tr = TRACKS[trackId] || TRACKS.riviera;
    const spb = 60 / tr.bpm;
    const saved = [M.section, M.phrase, M.phraseB];
    M.section = -1;
    for (let k = 0; k < 8; k++) scheduleBeat(tr, dst, t + k * spb, k);
    [M.section, M.phrase, M.phraseB] = saved;
  };

  CT.Music = M;
})(window.CT);

