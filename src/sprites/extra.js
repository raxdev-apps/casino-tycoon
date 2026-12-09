/* =========================================================================
 * CASINO TYCOON v4.0 — grafika novih naprav: mehanski avtomati na ročko, kolo sreče,
 * video wall (kocka, stolp, plesišče), oder, varnostna pisarna, kamera in dekor.
 * ========================================================================= */
(function (CT) {
  'use strict';
  const CFG = CT.CFG;
  const S = CT.Sprites;
  const D = S.D;
  const P = S.P, box = S.box, poly = S.poly, shade = S.shade;
  const TAU = Math.PI * 2;
  const gs = () => (CT.Game && CT.Game.state) || null;
  const vis = (fr) => S.visDir(fr.dir);

  function lbox(ctx, fr, u0, v0, u1, v1, z0, h, color, opt) { box(ctx, fr.rect(u0, v0, u1, v1), z0, h, color, opt); }
  function lface(fr, u0, u1, v0, v1, z0, z1) {
    return (u, v) => { const p = fr.pt(u0 + (u1 - u0) * u, v0 + (v1 - v0) * v); return P(p[0], p[1], z0 + (z1 - z0) * v); };
  }
  function lflat(fr, u0, u1, v0, v1, z) {
    return (u, v) => { const p = fr.pt(u0 + (u1 - u0) * u, v0 + (v1 - v0) * v); return P(p[0], p[1], z); };
  }
  const quad = (ctx, f, u0, v0, u1, v1, fill, stroke, lw) => poly(ctx, [f(u0, v0), f(u1, v0), f(u1, v1), f(u0, v1)], fill, stroke, lw);

  /** Animirana barvna mreža na ploskvi f (cols×rows). */
  function neonGrid(ctx0, f, cols, rows, t, hue0, seed) {
    S.dyn(ctx0, (ctx) => {
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const w = Math.sin(t * 2.2 + c * 0.7 + r * 0.9 + seed) * 0.5 + 0.5;
        const h = (hue0 + w * 90 + c * 6) % 360;
        quad(ctx, f, c / cols, r / rows, (c + 1) / cols - 0.01, (r + 1) / rows - 0.01, 'hsla(' + h.toFixed(0) + ',90%,' + (38 + w * 24).toFixed(0) + '%,0.95)');
      }
    }
    });
  }

  /* ------------------------- mehanski avtomat na ročko + kolo na vrhu ------------------------- */

  D.cabLever = (ctx, it, def, fr, v, els) => {
    D.cabStar(ctx, it, def, fr, v, els);
    for (let i = 0; i < fr.W; i++) {
      const r = fr.rect(i + 0.05, 0.08, i + 0.95, 0.9);
      const swing = v.occ && v.occ[i] && (v.active) ? Math.max(0, Math.sin(v.t * 3 + i)) : 0;
      els.push([S.dkr(r) + 0.2, () => S.dyn(ctx, (ctx) => {
        const base = fr.pt(i + 0.97, 0.5);
        const a = P(base[0], base[1], 34);
        const b = P(base[0], base[1] + 0.0, 34 + 22 * (1 - swing * 1.4));
        const o = P(base[0] + 0.12 * swing, base[1], 34 + 22 * (1 - swing * 1.4));
        ctx.strokeStyle = '#c9ced6'; ctx.lineWidth = 3; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(o[0], o[1]); ctx.stroke();
        ctx.fillStyle = '#d32f2f';
        ctx.beginPath(); ctx.arc(o[0], o[1], 4.2, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.beginPath(); ctx.arc(o[0] - 1.2, o[1] - 1.4, 1.4, 0, TAU); ctx.fill();
        ctx.lineCap = 'butt';
      })]);
    }
  };

  D.cabWheel = (ctx, it, def, fr, v, els) => {
    D.cabSilverBank(ctx, it, def, fr, v, els);
    els.push([120, () => S.dyn(ctx, (ctx) => {
      const c = fr.pt(fr.W / 2, 0.5);
      const p = P(c[0], c[1], 150);
      const R = 27;
      const spin = v.flash ? v.t * 6 : v.t * 0.5;
      ctx.strokeStyle = '#b9c2cc'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(p[0], p[1] + R); ctx.lineTo(p[0], p[1] + R + 16); ctx.stroke();
      ctx.fillStyle = '#10142a'; ctx.beginPath(); ctx.arc(p[0], p[1], R + 4, 0, TAU); ctx.fill();
      const cols = ['#ffd34d', '#e63946', '#2f8cff', '#06d6a0', '#ff8c1a', '#9b5de5', '#f4f1de', '#ef476f'];
      for (let k = 0; k < 16; k++) {
        ctx.fillStyle = cols[k % cols.length];
        ctx.beginPath(); ctx.moveTo(p[0], p[1]);
        ctx.arc(p[0], p[1], R, spin + (k / 16) * TAU, spin + ((k + 1) / 16) * TAU); ctx.closePath(); ctx.fill();
      }
      ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.arc(p[0], p[1], R + 3, 0, TAU); ctx.stroke();
      ctx.fillStyle = '#ffd34d'; ctx.beginPath(); ctx.arc(p[0], p[1], 5, 0, TAU); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(p[0] - 4, p[1] - R - 8); ctx.lineTo(p[0] + 4, p[1] - R - 8); ctx.lineTo(p[0], p[1] - R + 1); ctx.closePath(); ctx.fill();
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * TAU;
        ctx.fillStyle = Math.floor(v.t * 4 + k) % 2 ? '#fff6c8' : '#ff8c1a';
        ctx.beginPath(); ctx.arc(p[0] + Math.cos(a) * (R + 3), p[1] + Math.sin(a) * (R + 3), 1.4, 0, TAU); ctx.fill();
      }
    })]);
  };

  /* ------------------------- Pulse video wall ------------------------- */

  D.wallCube = (ctx, it, def, fr, v, els) => {
    const W = fr.W, Dd = fr.D;
    els.push([0, () => {
      [[0.15, 0.15], [W - 0.45, 0.15], [0.15, Dd - 0.45], [W - 0.45, Dd - 0.45]].forEach((q) => lbox(ctx, fr, q[0], q[1], q[0] + 0.3, q[1] + 0.3, 0, 52, '#2a3140'));
      lbox(ctx, fr, 0.1, 0.1, W - 0.1, Dd - 0.1, 52, 54, '#0b0f1a', { top: '#1a2236' });
      if (vis(fr)) {
        const f = lface(fr, 0.1, W - 0.1, 0.1, 0.1, 52, 106);
        const sub = (u0, v0, u1, v1) => (u, v) => f(u0 + (u1 - u0) * u, v0 + (v1 - v0) * v);
        neonGrid(ctx, sub(0.04, 0.06, 0.96, 0.94), 10, 5, v.t, 190, it.uid);
        poly(ctx, [f(0, 0), f(1, 0), f(1, 1), f(0, 1)], null, def.accent, 1.6);
      }
      const t = lflat(fr, 0.1, W - 0.1, 0.1, Dd - 0.1, 106);
      neonGrid(ctx, t, 6, 6, v.t * 0.8, 280, it.uid + 3);
    }]);
  };

  D.wallTower = (ctx, it, def, fr, v, els) => {
    els.push([0, () => {
      lbox(ctx, fr, 0.25, 0.25, 0.75, 0.75, 0, 8, '#2a3140');
      lbox(ctx, fr, 0.32, 0.32, 0.68, 0.68, 8, 84, '#0b0f1a', { top: '#1a2236' });
      if (vis(fr)) {
        const f = lface(fr, 0.32, 0.68, 0.32, 0.32, 8, 92);
        neonGrid(ctx, f, 2, 9, v.t * 1.1, 300, it.uid);
        poly(ctx, [f(0, 0), f(1, 0), f(1, 1), f(0, 1)], null, def.accent, 1.2);
      }
      const c = fr.pt(0.5, 0.5);
      const p = P(c[0], c[1], 96);
      S.dyn(ctx, (ctx) => {
        ctx.fillStyle = 'hsla(' + ((v.t * 60) % 360).toFixed(0) + ',100%,65%,0.9)';
        ctx.beginPath(); ctx.arc(p[0], p[1], 3, 0, TAU); ctx.fill();
      });
    }]);
  };

  D.ledFloor = (ctx, it, def, fr, v, els) => {
    els.push([-50, () => {
      const f = lflat(fr, 0.05, fr.W - 0.05, 0.05, fr.D - 0.05, 1.2);
      quad(ctx, f, 0, 0, 1, 1, '#0b0f1a', def.accent, 1.5);
      const n = Math.max(4, Math.round(fr.W * 2));
      S.dyn(ctx, (ctx) => {
        for (let r = 0; r < n; r++) {
          for (let c = 0; c < n; c++) {
            const w = (Math.sin(v.t * 3 + (c + r) * 0.8 + it.uid) + Math.sin(v.t * 2 - c * 0.6 + r * 0.5)) * 0.25 + 0.5;
            const h = (130 + w * 150 + c * 8) % 360;
            quad(ctx, f, (c + 0.08) / n, (r + 0.08) / n, (c + 0.92) / n, (r + 0.92) / n, 'hsla(' + h.toFixed(0) + ',85%,' + (22 + w * 34).toFixed(0) + '%,0.95)');
          }
        }
      });
    }]);
  };

  /* ------------------------- Oder ------------------------- */

  D.stage = (ctx, it, def, fr, v, els) => {
    const W = fr.W, Dd = fr.D;
    els.push([0, () => {
      const g = gs();
      const live = g && CT.Venue && CT.Venue.live(g);
      lbox(ctx, fr, 0.05, 0.05, W - 0.05, Dd - 0.05, 0, 9, '#3a2a22', { top: '#6a4a36' });
      const top = lflat(fr, 0.2, W - 0.2, 0.2, Dd - 0.5, 9.2);
      S.dyn(ctx, (ctx) => quad(ctx, top, 0, 0, 1, 1, live ? 'rgba(120,70,200,0.35)' : 'rgba(60,40,30,0.5)'));
      // zvočniki
      [[0.1], [W - 0.5]].forEach((q) => {
        lbox(ctx, fr, q[0], Dd - 0.9, q[0] + 0.4, Dd - 0.5, 9, 34, '#15151c', { top: '#242432' });
        const c = fr.pt(q[0] + 0.2, Dd - 0.9);
        [14, 26].forEach((z) => { const p = P(c[0], c[1], 9 + z); ctx.fillStyle = '#3a3a4a'; ctx.beginPath(); ctx.ellipse(p[0], p[1], 3.6, 2.2, 0, 0, TAU); ctx.fill(); });
      });
      // LED ozadje
      lbox(ctx, fr, 0.7, Dd - 0.45, W - 0.7, Dd - 0.2, 9, 70, '#0b0f1a', { top: '#1a2236' });
      if (vis(fr)) {
        const f = lface(fr, 0.7, W - 0.7, Dd - 0.45, Dd - 0.45, 9, 79);
        if (live) neonGrid(ctx, f, 12, 6, v.t, 250, it.uid);
        else S.dyn(ctx, (ctx) => { quad(ctx, f, 0.02, 0.04, 0.98, 0.96, '#10162b'); quad(ctx, f, 0.1, 0.4, 0.9, 0.6, 'rgba(122,92,255,0.35)'); });
        poly(ctx, [f(0, 0), f(1, 0), f(1, 1), f(0, 1)], null, def.accent, 1.5);
      }
      // izvajalci (silhouette) in žarometi med prireditvijo
      S.dyn(ctx, (ctx) => {
      if (live) {
        const kind = g.stats.event.kind;
        const n = kind === 'gala' ? 4 : 3;
        for (let k = 0; k < n; k++) {
          const c = fr.pt(W * (0.3 + 0.4 * (k / Math.max(1, n - 1))), Dd * 0.55);
          const p = P(c[0], c[1], 9.4);
          const bob = Math.sin(v.t * 6 + k * 1.7) * 2;
          ctx.fillStyle = ['#111', '#2a1a44', '#1a2a44', '#2a2a2a'][k % 4];
          ctx.fillRect(p[0] - 4, p[1] - 18 + bob, 8, 14);
          ctx.fillStyle = '#e0ac69'; ctx.beginPath(); ctx.arc(p[0], p[1] - 22 + bob, 4, 0, TAU); ctx.fill();
        }
        for (let k = 0; k < 4; k++) {
          const c = fr.pt(W * (0.15 + 0.23 * k), 0.4);
          const p = P(c[0], c[1], 9.4);
          const ang = Math.sin(v.t * 1.3 + k) * 0.5;
          const grad = ctx.createLinearGradient(p[0], p[1] - 70, p[0] + ang * 70, p[1]);
          grad.addColorStop(0, 'hsla(' + ((v.t * 70 + k * 80) % 360).toFixed(0) + ',100%,70%,0.0)');
          grad.addColorStop(1, 'hsla(' + ((v.t * 70 + k * 80) % 360).toFixed(0) + ',100%,70%,0.32)');
          ctx.fillStyle = grad;
          ctx.beginPath(); ctx.moveTo(p[0] - 2, p[1] - 70); ctx.lineTo(p[0] + 2, p[1] - 70); ctx.lineTo(p[0] + ang * 70 + 14, p[1]); ctx.lineTo(p[0] + ang * 70 - 14, p[1]); ctx.closePath(); ctx.fill();
        }
      }
      const cc = fr.pt(W / 2, Dd - 0.5);
      const p = P(cc[0], cc[1], 90);
      const nt = g && CT.Venue ? CT.Venue.next(g) : null;
      S.billboard(ctx, p[0], p[1], live ? g.stats.event.emoji + ' ' + g.stats.event.name.toUpperCase() : (nt ? (nt.act ? nt.act.name.toUpperCase() : 'IZBERI PROGRAM') + ' · ' + CT.Venue.wdName(nt.day) : 'ODER'), { size: 9, bg: '#150f2e', color: '#d9ccff', border: def.accent });
      });
    }]);
  };

  /* ------------------------- Varnost ------------------------- */

  D.secOffice = (ctx, it, def, fr, v, els) => {
    const W = fr.W, Dd = fr.D;
    els.push([0, () => {
      lbox(ctx, fr, 0.05, 0.05, W - 0.05, Dd - 0.05, 0, 46, '#1c2a3d', { top: '#2a3c55' });
      if (vis(fr)) {
        const f = lface(fr, 0.05, W - 0.05, 0.05, 0.05, 0, 46);
        quad(ctx, f, 0.04, 0.5, 0.96, 0.9, 'rgba(150,210,255,0.28)', 'rgba(180,230,255,0.6)', 1);
        // monitorji
        S.dyn(ctx, (ctx) => {
          for (let k = 0; k < 5; k++) {
            const u0 = 0.08 + k * 0.18;
            const w = (Math.sin(v.t * 1.5 + k * 1.3) + 1) / 2;
            quad(ctx, f, u0, 0.58, u0 + 0.15, 0.82, 'rgba(' + (60 + w * 60).toFixed(0) + ',' + (170 + w * 60).toFixed(0) + ',255,0.75)', '#0a1220', 0.6);
          }
        });
        quad(ctx, f, 0.1, 0.08, 0.9, 0.26, '#0e1520', def.accent, 1);
      }
      const t = lflat(fr, 0.05, W - 0.05, 0.05, Dd - 0.05, 46);
      quad(ctx, t, 0, 0, 1, 1, '#33465f', null);
      const cc = fr.pt(W / 2, Dd / 2);
      const p = P(cc[0], cc[1], 62);
      S.billboard(ctx, p[0], p[1], 'SECURITY', { size: 9, bg: '#0b1626', color: '#9fd8ff', border: def.accent });
    }]);
  };

  D.cctv = (ctx, it, def, fr, v, els) => {
    els.push([0, () => {
      const c = fr.pt(0.5, 0.5);
      const a = P(c[0], c[1], 0), b = P(c[0], c[1], 54);
      ctx.strokeStyle = '#5b6573'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(a[0], a[1], 8, 4, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#dfe5ec'; ctx.beginPath(); ctx.ellipse(b[0], b[1], 8, 5, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#1a1e26'; ctx.beginPath(); ctx.arc(b[0] + 3, b[1] + 1, 3.2, 0, TAU); ctx.fill();
      S.dyn(ctx, (ctx) => {
        ctx.fillStyle = Math.floor(v.t * 2) % 2 ? '#ff3b3b' : '#6b1010';
        ctx.beginPath(); ctx.arc(b[0] - 4, b[1] - 1, 1.5, 0, TAU); ctx.fill();
      });
    }]);
  };

  /* ------------------------- Dekor ------------------------- */

  D.decorBed = (ctx, it, def, fr, v, els) => {
    els.push([0, () => {
      lbox(ctx, fr, 0.1, 0.2, fr.W - 0.1, fr.D - 0.2, 0, 10, '#d8d2c4', { top: '#efe9dd' });
      lbox(ctx, fr, 0.2, 0.3, fr.W - 0.2, fr.D - 0.3, 10, 2, '#4a3220');
      const n = Math.round(fr.W * 6);
      S.dyn(ctx, (ctx) => {
      for (let k = 0; k < n; k++) {
        const c = fr.pt(0.25 + (k / n) * (fr.W - 0.5) + (k % 2) * 0.03, 0.35 + (k % 3) * 0.1);
        const p = P(c[0], c[1], 12);
        const sway = Math.sin(v.t * 1.4 + k) * 1.2;
        ctx.strokeStyle = '#2e8b57'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(p[0] + sway, p[1] - 10); ctx.stroke();
        ctx.fillStyle = [def.color, def.accent, '#ffffff', '#ff6b6b'][k % 4];
        ctx.beginPath(); ctx.arc(p[0] + sway, p[1] - 11, 3.2, 0, TAU); ctx.fill();
      }
      });
    }]);
  };

  D.decorLamp = (ctx, it, def, fr, v, els) => {
    els.push([0, () => {
      const c = fr.pt(0.5, 0.5);
      const a = P(c[0], c[1], 0), b = P(c[0], c[1], 46);
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(a[0], a[1], 7, 3.5, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = def.color; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
      const g = ctx.createRadialGradient(b[0], b[1] - 4, 2, b[0], b[1] - 4, 44);
      g.addColorStop(0, def.accent + 'cc'); g.addColorStop(1, def.accent + '00');
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(b[0], b[1] + 8, 44, 22, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = shade(def.accent, 0.1);
      ctx.beginPath(); ctx.moveTo(b[0] - 8, b[1]); ctx.lineTo(b[0] + 8, b[1]); ctx.lineTo(b[0] + 5, b[1] - 12); ctx.lineTo(b[0] - 5, b[1] - 12); ctx.closePath(); ctx.fill();
    }]);
  };

  D.decorPillar = (ctx, it, def, fr, v, els) => {
    els.push([0, () => {
      const c = fr.pt(0.5, 0.5);
      const cap = def.capCols || ['#d4af37', '#f5d17a'];
      S.cylinder(ctx, c[0], c[1], 0, 8, 0.34, cap[0], cap[1]);
      S.cylinder(ctx, c[0], c[1], 8, 78, 0.24, def.color, shade(def.color, 0.12));
      S.cylinder(ctx, c[0], c[1], 78, 86, 0.34, cap[0], cap[1]);
    }]);
  };

  D.decorTank = (ctx, it, def, fr, v, els) => {
    const W = fr.W, Dd = fr.D;
    els.push([0, () => {
      lbox(ctx, fr, 0.1, 0.2, W - 0.1, Dd - 0.2, 0, 16, '#2b2118', { top: '#3a2c20' });
      lbox(ctx, fr, 0.15, 0.25, W - 0.15, Dd - 0.25, 16, 40, def.color, { mat: 'glass', top: S.shade(def.color, 0.45) });
      if (vis(fr)) {
        const f = lface(fr, 0.15, W - 0.15, 0.25, 0.25, 16, 56);
        quad(ctx, f, 0.02, 0.04, 0.98, 0.96, 'rgba(60,170,230,0.45)', 'rgba(200,240,255,0.7)', 1);
        if (def.coral) {
          // korale ob dnu
          ['#ff7043', '#ec407a', '#ffca28', '#ab47bc', '#ff8a65'].forEach((col, k) => {
            const p = f(0.1 + k * 0.2, 0.08);
            ctx.fillStyle = col;
            for (let j = 0; j < 3; j++) { ctx.beginPath(); ctx.ellipse(p[0] + (j - 1) * 3, p[1] - 4 - j * 2, 1.6, 4 + j, (j - 1) * 0.4, 0, TAU); ctx.fill(); }
          });
        }
        S.dyn(ctx, (ctx) => {
        for (let k = 0; k < 7; k++) {
          const u = (v.t * 0.07 * (1 + k * 0.2) + k * 0.31) % 1;
          const vv = 0.2 + 0.6 * ((Math.sin(k * 2.3) + 1) / 2);
          const a = f(u, vv), b = f(Math.min(1, u + 0.04), vv);
          ctx.fillStyle = [def.accent, '#ffd166', '#ff6b6b', '#e8f6ff'][k % 4];
          ctx.beginPath(); ctx.ellipse(a[0], a[1], 4.2, 2.2, 0, 0, TAU); ctx.fill();
          ctx.beginPath(); ctx.moveTo(a[0] - 3, a[1]); ctx.lineTo(a[0] - 7, a[1] - 2.5); ctx.lineTo(a[0] - 7, a[1] + 2.5); ctx.closePath(); ctx.fill();
        }
        });
      }
    }]);
  };

  D.decorPiano = (ctx, it, def, fr, v, els) => {
    const W = fr.W, Dd = fr.D;
    els.push([0, () => {
      lbox(ctx, fr, 0.2, 0.2, W - 0.2, Dd - 0.25, 0, 22, '#0d0d12', { top: '#1a1a22' });
      lbox(ctx, fr, 0.2, 0.05, W - 0.2, 0.28, 18, 6, '#f4f1de');
      for (let k = 0; k < 8; k++) {
        const a = fr.pt(0.3 + (k / 8) * (W - 0.6), 0.06), b = fr.pt(0.3 + (k / 8) * (W - 0.6), 0.27);
        const pa = P(a[0], a[1], 24.2), pb = P(b[0], b[1], 24.2);
        ctx.strokeStyle = '#333'; ctx.lineWidth = 0.7; ctx.beginPath(); ctx.moveTo(pa[0], pa[1]); ctx.lineTo(pb[0], pb[1]); ctx.stroke();
      }
      // dvignjen pokrov
      const c = fr.pt(W / 2, Dd * 0.62);
      const p = P(c[0], c[1], 22), q = P(c[0], c[1] - 0.2, 44);
      ctx.fillStyle = '#16161e'; ctx.beginPath(); ctx.moveTo(p[0] - 20, p[1] + 2); ctx.lineTo(p[0] + 20, p[1] + 2); ctx.lineTo(q[0] + 14, q[1]); ctx.lineTo(q[0] - 14, q[1]); ctx.closePath(); ctx.fill();
      const sp = fr.pt(W / 2, -0.15);
      const s0 = P(sp[0], sp[1], 0), s1 = P(sp[0], sp[1], 9);
      ctx.fillStyle = '#3a2418'; ctx.beginPath(); ctx.ellipse(s1[0], s1[1], 6, 3, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#555'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(s0[0], s0[1]); ctx.lineTo(s1[0], s1[1]); ctx.stroke();
    }]);
  };

  D.decorArt = (ctx, it, def, fr, v, els) => {
    els.push([0, () => {
      lbox(ctx, fr, 0.2, 0.4, 0.8, 0.6, 0, 6, '#3a2c20');
      lbox(ctx, fr, 0.42, 0.46, 0.58, 0.54, 6, 38, '#3a2c20');
      lbox(ctx, fr, 0.1, 0.42, 0.9, 0.56, 28, 38, '#d4af37');
      if (vis(fr)) {
        const f = lface(fr, 0.14, 0.86, 0.42, 0.42, 31, 63);
        quad(ctx, f, 0, 0, 1, 1, def.color);
        quad(ctx, f, 0.1, 0.1, 0.55, 0.7, '#e63946');
        quad(ctx, f, 0.45, 0.3, 0.9, 0.9, '#ffd166');
        quad(ctx, f, 0.2, 0.55, 0.45, 0.92, '#06d6a0');
        poly(ctx, [f(0, 0), f(1, 0), f(1, 1), f(0, 1)], null, '#f5d17a', 1);
      }
    }]);
  };

  /* ------------------------- v4.5: okrogel bar, kadilnica, cigar lounge ------------------------- */

  // v5.0.1: polmer kroga na zaslonu neodvisno od smeri kamere (prej negativen pri eni smeri)
  const rxOf = (cx, cy, r) => { const o = P(cx, cy)[0], k = r / Math.SQRT2; return Math.abs(P(cx + k, cy)[0] - o) + Math.abs(P(cx, cy - k)[0] - o); };
  function barStool(ctx, x, y, col) {
    const a = P(x, y, 0), b = P(x, y, 13);
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(a[0], a[1], 5, 2.5, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#c9d1da'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(a[0], a[1] - 5, 3, 1.4, 0, 0, TAU); ctx.stroke();
    ctx.fillStyle = shade(col, -0.35); ctx.beginPath(); ctx.ellipse(b[0], b[1] + 1.2, 5.2, 2.6, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(b[0], b[1], 5.2, 2.6, 0, 0, TAU); ctx.fill();
  }

  D.barRound = (ctx, it, def, fr, v, els) => {
    const c = fr.pt(fr.W / 2, fr.D / 2);
    const R = 1.3, Ri = 0.8, H = 21;
    if (!v.icon) CT.Grid.seats(it).forEach((st) => els.push([S.dkp(st.ax, st.ay) - 0.05, () => barStool(ctx, st.ax, st.ay, '#7a1430')]));
    els.push([S.dkp(c[0], c[1]), () => {
      // zunanji pult z LED pasom
      S.cylinder(ctx, c[0], c[1], 0, H - 3, R, def.color, shade(def.color, 0.15));
      const pb = P(c[0], c[1], 5), rx = rxOf(c[0], c[1], R);
      ctx.save();
      ctx.shadowColor = def.accent; ctx.shadowBlur = 10;
      ctx.strokeStyle = def.accent; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.ellipse(pb[0], pb[1], rx, rx / 2, 0, 0, Math.PI); ctx.stroke();
      ctx.restore();
      // marmorni vrh in notranjost
      S.isoEllipse(ctx, c[0], c[1], H, R + 0.07, '#f1e9dc', '#c9a24a', 1.6);
      S.isoEllipse(ctx, c[0], c[1], H, Ri, '#160d0a');
      const pc = P(c[0], c[1], H), rxi = rxOf(c[0], c[1], Ri);
      // barmana sta premična (krožita): risba z rezom notranjosti je v S.dyn, steber s policami je pečen
      const clipIn = (ctx) => {
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(pc[0], pc[1], rxi, rxi / 2, 0, 0, TAU);
        ctx.rect(pc[0] - 400, pc[1] - 600, 800, 600);
        ctx.clip();
      };
      // dva barmana, ki krožita okoli stebra
      const tend = [0, Math.PI].map((o) => {
        const a = v.t * 0.35 + o;
        const x = c[0] + Math.cos(a) * 0.58, y = c[1] + Math.sin(a) * 0.58;
        return { x, y, d: S.dkp(x, y) };
      });
      const cd = S.dkp(c[0], c[1]);
      const person = (ctx, b) => { const p = P(b.x, b.y, 0); S.person(ctx, p[0], p[1], { style: 'staff', skin: '#c68642', hair: '#111', phase: v.t + b.x }); };
      S.dyn(ctx, (ctx) => { clipIn(ctx); tend.filter((b) => b.d < cd).forEach((b) => person(ctx, b)); ctx.restore(); });
      // osrednji steber s policami steklenic (z istim rezom: spodnji del je skrit za pultom)
      clipIn(ctx);
      S.cylinder(ctx, c[0], c[1], 0, 54, 0.4, '#2a1a10', '#3b2414');
      const cols = ['#2ecc71', '#e67e22', '#9b59b6', '#f1c40f', '#3498db', '#e74c3c'];
      for (let row = 0; row < 3; row++) {
        for (let k = 0; k < 7; k++) {
          const a = Math.PI * (0.1 + (k / 6) * 0.8);
          const q = P(c[0] + Math.cos(a) * 0.29 + Math.sin(a) * 0.29, c[1] + Math.sin(a) * 0.29 - Math.cos(a) * 0.29 + 0.0, 26 + row * 10);
          const qq = P(c[0] + Math.cos(a + Math.PI / 4) * 0.42, c[1] + Math.sin(a + Math.PI / 4) * 0.42, 26 + row * 10);
          ctx.fillStyle = cols[(k + row * 2) % 6];
          ctx.fillRect(qq[0] - 1.4, qq[1] - 8, 2.8, 8);
          ctx.fillRect(qq[0] - 0.5, qq[1] - 10.5, 1, 2.5);
          void q;
        }
      }
      ctx.restore();
      S.dyn(ctx, (ctx) => { clipIn(ctx); tend.filter((b) => b.d >= cd).forEach((b) => person(ctx, b)); ctx.restore(); });
      // kozarci na pultu pri zasedenih sedežih
      if (!v.icon) S.dyn(ctx, (ctx) => CT.Grid.seats(it).forEach((st, i) => {
        if (!v.occ[i]) return;
        const dx = st.ax - c[0], dy = st.ay - c[1], L = Math.hypot(dx, dy) || 1;
        const g = P(c[0] + (dx / L) * 1.12, c[1] + (dy / L) * 1.12, H);
        ctx.fillStyle = 'rgba(255,255,255,0.8)';
        ctx.beginPath(); ctx.moveTo(g[0] - 3, g[1] - 7); ctx.lineTo(g[0] + 3, g[1] - 7); ctx.lineTo(g[0], g[1] - 3); ctx.fill();
        ctx.fillRect(g[0] - 0.5, g[1] - 3, 1, 3);
        ctx.fillStyle = def.accent; ctx.beginPath(); ctx.arc(g[0], g[1] - 6.5, 1.2, 0, TAU); ctx.fill();
      }));
      // viseč obroč s kozarci in neonom
      const top = P(c[0], c[1], 100), ringZ = 70;
      const rr = rxOf(c[0], c[1], 1.0), pr = P(c[0], c[1], ringZ);
      ctx.strokeStyle = 'rgba(200,200,210,0.6)'; ctx.lineWidth = 1;
      [[-1, 0], [1, 0], [0, -1]].forEach((d) => { ctx.beginPath(); ctx.moveTo(top[0] + d[0] * rr * 0.6, top[1]); ctx.lineTo(pr[0] + d[0] * rr, pr[1] + d[1] * rr * 0.5); ctx.stroke(); });
      ctx.save();
      ctx.shadowColor = def.accent; ctx.shadowBlur = 14;
      ctx.strokeStyle = def.accent; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(pr[0], pr[1], rr, rr / 2, 0, 0, TAU); ctx.stroke();
      ctx.restore();
      ctx.strokeStyle = '#e2b24a'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.ellipse(pr[0], pr[1] + 4, rr * 0.96, rr * 0.48, 0, 0, TAU); ctx.stroke();
      ctx.fillStyle = 'rgba(230,240,255,0.75)';
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * TAU;
        const gx = pr[0] + Math.cos(a) * rr * 0.96, gy = pr[1] + 4 + Math.sin(a) * rr * 0.48;
        ctx.beginPath(); ctx.moveTo(gx - 2, gy + 6); ctx.lineTo(gx + 2, gy + 6); ctx.lineTo(gx, gy + 2); ctx.fill();
        ctx.fillRect(gx - 0.4, gy, 0.8, 2);
      }
      ctx.font = '900 11px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.save(); ctx.shadowColor = def.accent; ctx.shadowBlur = 10; ctx.fillStyle = '#ffe1f2'; ctx.fillText('BAR', pr[0], pr[1] - 8); ctx.restore();
    }]);
  };

  /** Ogrodje kabine: zadnji stranici (pred gosti) in sprednji (za gosti). */
  function cabinFaces(fr, u0, v0, u1, v1) {
    const pts = [fr.pt(u0, v0), fr.pt(u1, v0), fr.pt(u1, v1), fr.pt(u0, v1)];
    let bi = 0, fi = 0;
    pts.forEach((p, i) => { if (S.dkp(p[0], p[1]) < S.dkp(pts[bi][0], pts[bi][1])) bi = i; if (S.dkp(p[0], p[1]) > S.dkp(pts[fi][0], pts[fi][1])) fi = i; });
    const side = (i) => [[pts[i], pts[(i + 1) % 4]], [pts[(i + 3) % 4], pts[i]]];
    return { pts, back: side(bi), front: side(fi) };
  }
  function wall(ctx, a, b, z0, z1, fill, stroke) {
    poly(ctx, [P(a[0], a[1], z0), P(b[0], b[1], z0), P(b[0], b[1], z1), P(a[0], a[1], z1)], fill, stroke, 1);
  }
  function puffs(ctx, fr, v, H, n) {
    for (let k = 0; k < n; k++) {
      const ph = (v.t * 0.25 + k / n) % 1;
      const p = fr.pt(0.4 + ((k * 0.37) % 1) * (fr.W - 0.8), 0.4 + ((k * 0.61) % 1) * (fr.D - 0.8));
      const q = P(p[0], p[1], 22 + ph * (H - 22));
      ctx.fillStyle = 'rgba(220,225,235,' + (0.32 * (1 - ph)).toFixed(2) + ')';
      ctx.beginPath(); ctx.arc(q[0] + Math.sin(v.t + k) * 3, q[1], 4 + ph * 9, 0, TAU); ctx.fill();
    }
  }

  D.smokeCabin = (ctx, it, def, fr, v, els) => {
    const H = 52;
    const cf = cabinFaces(fr, 0.06, 0.06, fr.W - 0.06, fr.D - 0.06);
    const r0 = fr.rect(0.06, 0.06, fr.W - 0.06, fr.D - 0.06);
    const busy = v.occ && v.occ.some(Boolean);
    els.push([S.dkr(r0) - 1.2, () => {
      box(ctx, r0, 0, 2, '#1c222c', { top: '#2a323e' });
      cf.back.forEach((w) => wall(ctx, w[0], w[1], 2, H, 'rgba(140,200,240,0.16)', 'rgba(190,230,255,0.55)'));
      // pepelnik na stebričku v sredini
      const c = fr.pt(fr.W / 2, fr.D / 2);
      S.cylinder(ctx, c[0], c[1], 2, 22, 0.08, '#9aa3ad', '#c9d1da');
      S.isoEllipse(ctx, c[0], c[1], 22, 0.18, '#3a3f48', '#c9d1da', 1);
      // prepovedan/dovoljen znak na zadnji steni
      const w = cf.back[0], m = [(w[0][0] + w[1][0]) / 2, (w[0][1] + w[1][1]) / 2], sp = P(m[0], m[1], 40);
      ctx.fillStyle = '#e8f6ff'; ctx.beginPath(); ctx.arc(sp[0], sp[1], 6, 0, TAU); ctx.fill();
      ctx.font = '10px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('🚬', sp[0], sp[1] + 0.5);
    }]);
    els.push([S.dkr(r0) + 1.2, () => {
      S.dyn(ctx, (ctx) => { if (busy) puffs(ctx, fr, v, H, 6); });
      cf.front.forEach((w) => wall(ctx, w[0], w[1], 2, H, 'rgba(140,200,240,0.13)', 'rgba(190,230,255,0.7)'));
      // kovinsko ogrodje in strop
      cf.pts.forEach((p) => { const a = P(p[0], p[1], 2), b = P(p[0], p[1], H); ctx.strokeStyle = '#8c96a3'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); });
      poly(ctx, cf.pts.map((p) => P(p[0], p[1], H)), 'rgba(60,70,85,0.45)', '#8c96a3', 1.5);
      // odsesovalni ventilator na strehi
      const c = fr.pt(fr.W / 2, fr.D / 2), fc = P(c[0], c[1], H + 1);
      S.isoEllipse(ctx, c[0], c[1], H + 1, 0.42, '#1d232c', def.accent, 1.2);
      S.dyn(ctx, (ctx) => {
        ctx.strokeStyle = '#c9d1da'; ctx.lineWidth = 2;
        for (let k = 0; k < 3; k++) {
          const a = v.t * (busy ? 9 : 2) + (k * TAU) / 3;
          ctx.beginPath(); ctx.moveTo(fc[0], fc[1]); ctx.lineTo(fc[0] + Math.cos(a) * 11, fc[1] + Math.sin(a) * 5.5); ctx.stroke();
        }
      });
      // napis
      S.billboard(ctx, fc[0], fc[1] - 14, 'SMOKING', { size: 8, bg: 'rgba(12,18,28,0.9)', color: def.accent, border: def.accent, radius: 5, pad: 6 });
    }]);
  };

  D.cigarLounge = (ctx, it, def, fr, v, els) => {
    const H = 46;
    const cf = cabinFaces(fr, 0.05, 0.05, fr.W - 0.05, fr.D - 0.05);
    const r0 = fr.rect(0.05, 0.05, fr.W - 0.05, fr.D - 0.05);
    const busy = v.occ && v.occ.some(Boolean);
    els.push([S.dkr(r0) - 1.2, () => {
      box(ctx, r0, 0, 2, '#3a2014', { top: '#5a3420' });
      // parket
      for (let k = 1; k < 6; k++) {
        const a = fr.pt(0.05 + (k / 6) * (fr.W - 0.1), 0.05), b = fr.pt(0.05 + (k / 6) * (fr.W - 0.1), fr.D - 0.05);
        const pa = P(a[0], a[1], 2.1), pb = P(b[0], b[1], 2.1);
        ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(pa[0], pa[1]); ctx.lineTo(pb[0], pb[1]); ctx.stroke();
      }
      // lesene zadnje stene z zlatimi letvami in humidorjem
      cf.back.forEach((w, i) => {
        wall(ctx, w[0], w[1], 2, H, i ? '#4a2818' : '#5a3020', '#2a160c');
        wall(ctx, w[0], w[1], H - 4, H - 2, '#e2b24a', null);
        wall(ctx, w[0], w[1], 14, 15.2, '#c99a3a', null);
      });
      const w = cf.back[0];
      const h0 = [w[0][0] + (w[1][0] - w[0][0]) * 0.3, w[0][1] + (w[1][1] - w[0][1]) * 0.3];
      const h1 = [w[0][0] + (w[1][0] - w[0][0]) * 0.7, w[0][1] + (w[1][1] - w[0][1]) * 0.7];
      wall(ctx, h0, h1, 16, 38, 'rgba(255,200,120,0.25)', '#e2b24a');
      for (let k = 0; k < 6; k++) {
        const t = 0.1 + k * 0.16, q = P(h0[0] + (h1[0] - h0[0]) * t, h0[1] + (h1[1] - h0[1]) * t, 20 + (k % 2) * 8);
        ctx.fillStyle = '#6b3a1c'; ctx.fillRect(q[0] - 3, q[1] - 2, 6, 3);
      }
      // stenski luči
      [0.15, 0.85].forEach((t) => {
        const q = P(w[0][0] + (w[1][0] - w[0][0]) * t, w[0][1] + (w[1][1] - w[0][1]) * t, 34);
        const g = ctx.createRadialGradient(q[0], q[1], 1, q[0], q[1], 16);
        g.addColorStop(0, 'rgba(255,210,140,0.6)'); g.addColorStop(1, 'rgba(255,190,100,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(q[0], q[1], 16, 0, TAU); ctx.fill();
        ctx.fillStyle = '#fff1cf'; ctx.beginPath(); ctx.arc(q[0], q[1], 2.4, 0, TAU); ctx.fill();
      });
    }]);
    // usnjeni fotelji na sedežih
    CT.Grid.seats(it).forEach((st) => els.push([S.dkp(st.ax, st.ay) - 0.06, () => {
      const r = { x: st.ax - 0.22, y: st.ay - 0.22, w: 0.44, h: 0.44 };
      box(ctx, r, 0, 9, '#5a2a14', { top: '#7a3a1c' });
      const q = P(st.ax, st.ay, 9);
      ctx.fillStyle = '#3a1a0c'; ctx.beginPath(); ctx.ellipse(q[0], q[1] - 6, 6, 5, 0, 0, TAU); ctx.fill();
    }]));
    els.push([S.dkr(r0) + 1.2, () => {
      S.dyn(ctx, (ctx) => { if (busy) puffs(ctx, fr, v, H, 5); });
      cf.front.forEach((w) => {
        wall(ctx, w[0], w[1], 2, 14, '#4a2818', '#2a160c');
        wall(ctx, w[0], w[1], 14, H, 'rgba(255,220,170,0.08)', 'rgba(226,178,74,0.8)');
      });
      cf.pts.forEach((p) => { const a = P(p[0], p[1], 2), b = P(p[0], p[1], H); ctx.strokeStyle = '#c99a3a'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); });
      const c = fr.pt(fr.W / 2, fr.D / 2), tp = P(c[0], c[1], H + 6);
      S.billboard(ctx, tp[0], tp[1], 'CIGAR LOUNGE', { size: 8.5, bg: 'rgba(40,20,10,0.92)', color: '#ffd98f', border: '#e2b24a', radius: 5, pad: 7 });
    }]);
  };

  Object.assign(S.BADGE_Z, { barRound: 96, smokeCabin: 74, cigarLounge: 66 });

  Object.assign(S.BADGE_Z, {
    cabLever: 70, cabWheel: 190, wallCube: 112, wallTower: 100, ledFloor: 20, stage: 100, secOffice: 70, cctv: 60,
    decorBed: 30, decorLamp: 58, decorPillar: 90, decorTank: 66, decorPiano: 50, decorArt: 72, livePoker: 62, liveWheel: 62,
  });
})(window.CT);

