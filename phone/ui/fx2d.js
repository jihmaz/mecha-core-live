/* Table effects on one canvas, drawn the way anime effects are: flat shapes with a white core and a coloured edge, redrawn "on twos",
   over a soft light. They read on the bright deck and on the dark one. `calm` (less motion) keeps the messages and drops the show. */
const TAU = Math.PI * 2, rnd = (a = 0, b = 1) => a + Math.random() * (b - a), out3 = (k) => 1 - (1 - k) ** 3, SP = {};
function light(c) { // one soft light per colour, made once
  if (SP[c]) return SP[c];
  const s = document.createElement('canvas'); s.width = s.height = 96; const x = s.getContext('2d'), g = x.createRadialGradient(48, 48, 0, 48, 48, 48);
  x.fillStyle = c; x.fillRect(0, 0, 1, 1); const [r, gg, b] = x.getImageData(0, 0, 1, 1).data; x.clearRect(0, 0, 1, 1);
  const q = (a) => `rgba(${r},${gg},${b},${a})`; g.addColorStop(0, q(0.95)); g.addColorStop(0.25, q(0.5)); g.addColorStop(0.6, q(0.13)); g.addColorStop(1, q(0)); x.fillStyle = g; x.fillRect(0, 0, 96, 96); return (SP[c] = s);
}
export class FX2D {
  constructor(cv) { this.cv = cv; this.x = cv.getContext('2d'); this.L = []; this.on = false; this.speed = 1; this.auras = {}; this.fit(); addEventListener('resize', (this._r = () => this.fit())); }
  fit() { const d = Math.min(1.75, devicePixelRatio || 1), r = this.cv.getBoundingClientRect(); this.d = d; this.cv.width = r.width * d; this.cv.height = r.height * d; this.W = r.width; this.H = r.height; this.rem = parseFloat(getComputedStyle(document.documentElement).fontSize); this.u = this.rem * 0.82; }
  kill() { removeEventListener('resize', this._r); this.L = []; this.auras = {}; this.dead = 1; }
  start() { if (!this.on) { this.on = true; this.cv.style.visibility = 'visible'; this.last = performance.now(); requestAnimationFrame(() => this.tick()); } }
  add(dur, f, at = 0) { return new Promise((res) => { this.L.push({ t: -at, dur, f, res }); this.start(); }); }
  tick() {
    if (this.dead) return;
    const n = performance.now(), dt = Math.min(0.05, (n - this.last) / 1000) * this.speed, x = this.x, live = Object.values(this.auras);
    this.last = n; this.clock = (this.clock || 0) + dt;
    x.setTransform(this.d, 0, 0, this.d, 0, 0); x.clearRect(0, 0, this.W, this.H);
    for (const a of live) if (Math.random() < dt * 22) { const p = a.p(); if (p) this.ember(p, a.c, a.w, a.h); }
    for (let i = this.L.length - 1; i >= 0; i--) { const e = this.L[i]; e.t += dt; if (e.t < 0) continue; const k = Math.min(1, e.t / e.dur); x.save(); e.f(x, k, dt, Math.floor(e.t * 24)); x.restore(); if (k >= 1) { this.L.splice(i, 1); e.res(); } }
    if (this.L.length || live.length) requestAnimationFrame(() => this.tick()); else { this.on = false; x.clearRect(0, 0, this.W, this.H); this.cv.style.visibility = 'hidden'; }
  }
  n(k) { return this.calm ? Math.ceil(k / 4) : k; }
  /* ---- pieces ---- */
  lit(x, c, X, Y, r, a = 1) { x.save(); x.globalAlpha *= a; if (this.dark) x.globalCompositeOperation = 'lighter'; x.drawImage(light(c), X - r, Y - r, r * 2, r * 2); x.restore(); }
  glow(x, c, X, Y, r, a = 1) { this.lit(x, c, X, Y, r * this.u, a); }
  wedge(x, a, b, w) { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = (-dy / l) * w, ny = (dx / l) * w; x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(a[0] + dx * 0.72 + nx, a[1] + dy * 0.72 + ny); x.lineTo(b[0], b[1]); x.lineTo(a[0] + dx * 0.72 - nx, a[1] + dy * 0.72 - ny); x.fill(); }
  /* a spiked flash: colour outside, white inside */
  star(p, c, r = 7, dur = 0.26, at = 0) {
    const u = this.u, N = 13, mk = () => Array.from({ length: N * 2 }, (_, i) => (i % 2 ? rnd(0.24, 0.36) : rnd(0.6, 1.1))), S = [mk(), mk(), mk(), mk()], a0 = rnd(0, 6);
    return this.add(dur, (x, k, dt, f) => {
      const s = S[(f >> 1) % 4], R = r * u * (k < 0.35 ? out3(k / 0.35) : 1 - 0.25 * (k - 0.35)), hole = Math.max(0, (k - 0.45) / 0.55);
      this.glow(x, c, p.x, p.y, r * 1.5, (1 - k) * 0.9);
      const poly = (m) => { x.moveTo(p.x + Math.cos(a0) * s[0] * m, p.y + Math.sin(a0) * s[0] * m); for (let i = 1; i <= N * 2; i++) { const q = s[i % (N * 2)] * m, a = a0 + (i / (N * 2)) * TAU; x.lineTo(p.x + Math.cos(a) * q, p.y + Math.sin(a) * q); } };
      if (hole) { x.beginPath(); x.rect(0, 0, this.W, this.H); x.arc(p.x, p.y, R * hole, 0, TAU, true); x.clip('evenodd'); } // it opens from the middle
      for (const [m, col] of [[1, c], [0.7, '#fff']]) { x.fillStyle = col; x.beginPath(); poly(R * m); x.fill(); }
    }, at);
  }
  /* bits thrown out, as thin tapered darts */
  sparks(p, c, n = 16, r = 9, dur = 0.45, o = {}) {
    const u = this.u, P = Array.from({ length: this.n(n) }, () => { const a = o.a != null ? o.a + rnd(-0.5, 0.5) * (o.sp ?? 1) : rnd(0, TAU); return [Math.cos(a), Math.sin(a), rnd(0.35, 1) * r * u, rnd(0.08, 0.22) * u, Math.random() < 0.4]; }), g = (o.g ?? 7) * u;
    return this.add(dur, (x, k) => { const e = out3(k); for (const [X, Y, d, w, wh] of P) { const q = d * e, l = d * 0.34 * (1 - k), f = g * k * k; x.fillStyle = wh ? '#fff' : c; if (wh && !this.dark) x.fillStyle = '#ffe9c8'; this.wedge(x, [p.x + X * (q - l), p.y + Y * (q - l) + f], [p.x + X * q, p.y + Y * q + f], w * (1 - k * 0.6)); } });
  }
  burst(p, c, n = 22, r = 9, dur = 0.5) { this.star(p, c, r * 0.62, dur * 0.55); return this.sparks(p, c, n, r * 1.15, dur); }
  /* drawn smoke: clumps of round lobes in two flat tones, thinning out from the middle as it drifts */
  puffs(p, n = 9, r = 7, dur = 0.7, tone = null, flat = 0.55, r0 = 0) {
    const u = this.u, t = tone || (this.dark ? ['#323b4b', '#5b6880'] : ['#a9b6c7', '#f4f7fb']), m = Math.max(3, Math.round(this.n(n) * 0.6)), o0 = rnd(0, TAU);
    const P = Array.from({ length: m }, (_, i) => { const a = o0 + (i / m) * TAU + rnd(-0.22, 0.22), s = rnd(0.95, 1.7) * u, L = Array.from({ length: 6 }, (_, j) => { const b = (j / 5) * TAU + rnd(-0.3, 0.3), q = j ? rnd(0.75, 1.05) : 0; return [Math.cos(b) * q * s * 1.25, Math.sin(b) * q * s * 0.8, s * (j ? rnd(0.5, 0.85) : 1)]; }); return [Math.cos(a), Math.sin(a) * flat, rnd(0.75, 1) * r * u, L, rnd(0, 0.12)]; });
    return this.add(dur, (x, k) => {
      for (const [X, Y, d, L, l] of P) {
        const q = Math.max(0, (k - l) / (1 - l)), e = out3(q), g = q < 0.25 ? out3(q / 0.25) : 1, h = q < 0.45 ? 0 : (q - 0.45) / 0.55, D = r0 * u + (d - r0 * u) * e, cx = p.x + X * D, cy = p.y + Y * D - q * 1.2 * u;
        for (const c of [0, 1]) { x.fillStyle = t[c]; x.beginPath(); L.forEach(([ox, oy, s], j) => { const R = s * g * (1 + q * 0.35) * (1 - h * h * (j % 3 ? 1 : 1.15)) * (c ? 0.8 : 1); if (R <= 0) return; const gx = cx + ox * (1 + e * 0.35) * (1 - h * 0.8) - (c ? s * 0.16 : 0), gy = cy + oy * (1 + e * 0.35) * (1 - h * 0.8) - (c ? s * 0.2 : 0); x.moveTo(gx + R, gy); x.arc(gx, gy, R, 0, TAU); }); x.fill(); }
      }
    });
  }
  /* lines rushing toward a point */
  lines(p, c, dur = 0.35, r0 = 9, n = 34, a = 0.85) {
    if (this.calm) return Promise.resolve();
    const u = this.u, R = Math.hypot(this.W, this.H), mk = () => Array.from({ length: n }, () => [rnd(0, TAU), rnd(1, 1.9), rnd(0.25, 1.1)]), S = [mk(), mk(), mk()];
    return this.add(dur, (x, k, dt, f) => { x.globalAlpha = a * (k < 0.15 ? k / 0.15 : k > 0.7 ? (1 - k) / 0.3 : 1); x.fillStyle = c; for (const [t, s, w] of S[(f >> 1) % 3]) { const C = Math.cos(t), D = Math.sin(t), q = r0 * u * s; x.beginPath(); x.moveTo(p.x + C * q, p.y + D * q); x.lineTo(p.x + C * R - D * w * u, p.y + D * R + C * w * u); x.lineTo(p.x + C * R + D * w * u, p.y + D * R - C * w * u); x.fill(); } });
  }
  /* a ring lying on the deck */
  ring(p, c, r = 8, dur = 0.5, w = 0.55, flat = 0.86, at = 0) {
    const u = this.u; return this.add(dur, (x, k) => { const R = r * u * out3(k), W = w * u * (1 - k) * 2.2; if (R < 1) return; this.glow(x, c, p.x, p.y, r * 0.9, (1 - k) * 0.4); for (const [m, col] of [[1, c], [0.4, '#fff']]) { x.fillStyle = col; x.beginPath(); x.ellipse(p.x, p.y, R, R * flat, 0, 0, TAU); x.ellipse(p.x, p.y, Math.max(0, R - W * m), Math.max(0, (R - W * m) * flat), 0, 0, TAU, true); x.fill('evenodd'); } }, at);
  }
  /* six-sided plate of light: armour */
  hex(p, c, r = 6, dur = 0.5) {
    const u = this.u; return this.add(dur, (x, k) => { const e = out3(Math.min(1, k * 1.6)), a = k > 0.45 ? 1 - (k - 0.45) / 0.55 : 1; const h = (cx, cy, R) => { x.beginPath(); for (let i = 0; i < 7; i++) x.lineTo(cx + Math.cos((i * TAU) / 6 + 0.5236) * R, cy + Math.sin((i * TAU) / 6 + 0.5236) * R * 0.92); }; this.glow(x, c, p.x, p.y, r * 1.3, a * 0.6); const s = r * u * 0.36; for (let i = -1; i < 6; i++) { const d = i < 0 ? 0 : s * 1.76, q = (i * TAU) / 6, l = Math.max(0, Math.min(1, e * 1.7 - (i < 0 ? 0 : 0.35 + i * 0.05))); if (!l) continue; h(p.x + Math.cos(q) * d, p.y + Math.sin(q) * d * 0.92, s * l); x.globalAlpha = a * 0.42; x.fillStyle = c; x.fill(); x.globalAlpha = a; x.lineWidth = 0.16 * u; x.strokeStyle = '#fff'; x.stroke(); } });
  }
  /* a column of light standing on a card */
  column(p, c, w = 3.4, h = 26, dur = 0.55) {
    const u = this.u; return this.add(dur, (x, k) => { const e = k < 0.25 ? out3(k / 0.25) : 1, W = w * u * (k < 0.25 ? e : 1 - ((k - 0.25) / 0.75) ** 2), H = h * u * e; for (const [m, col, a] of [[1, c, 0.42], [0.56, c, 0.85], [0.24, '#fff', 1]]) { const g = x.createLinearGradient(0, p.y, 0, p.y - H); g.addColorStop(0, col); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.globalAlpha = a; x.beginPath(); x.moveTo(p.x - W * m, p.y); x.lineTo(p.x - W * m * 0.8, p.y - H); x.lineTo(p.x + W * m * 0.8, p.y - H); x.lineTo(p.x + W * m, p.y); x.ellipse(p.x, p.y, W * m, W * m * 0.34, 0, 0, Math.PI); x.fill(); } });
  }
  /* one ember climbing off a mech in overdrive */
  ember(p, c, w = 6, h = 8) { const u = this.u, X = p.x + rnd(-w, w) * u, Y = p.y + rnd(-0.2, 1) * h * u * 0.5, s = rnd(0.25, 0.7) * u, d = rnd(3, 7) * u, q = rnd(-1, 1) * u; this.L.push({ t: 0, dur: rnd(0.5, 0.95), res() {}, f: (x, k) => { const y = Y - d * k, r = s * (1 - k); x.fillStyle = c; x.beginPath(); x.moveTo(X + q * k, y - r * 2.4); x.quadraticCurveTo(X + q * k + r, y, X + q * k, y + r); x.quadraticCurveTo(X + q * k - r, y, X + q * k, y - r * 2.4); x.fill(); } }); }
  aura(key, o) { if (o && !this.calm) { this.auras[key] = o; this.start(); } else delete this.auras[key]; }
  /* small lights carried from one place to another: energy being spent */
  orbs(a, b, c, n = 5, dur = 0.42) {
    const u = this.u, P = Array.from({ length: Math.max(1, this.n(Math.min(9, n))) }, (_, i) => [i * 0.05, rnd(-5, 5) * u, rnd(-4, 1) * u]), T = dur + P.length * 0.05;
    return this.add(T, (x, k) => { const t = k * T; for (const [d, ox, oy] of P) { const q = (t - d) / dur; if (q < 0 || q > 1) continue; for (let j = 0; j < 5; j++) { const s = Math.max(0, q - j * 0.035), e = s * s * (3 - 2 * s), m = Math.sin(e * Math.PI), X = a.x + (b.x - a.x) * e + ox * m, Y = a.y + (b.y - a.y) * e + oy * m; if (!j) { this.glow(x, c, X, Y, 1.3, 0.9); x.fillStyle = '#fff'; } else x.fillStyle = c; x.globalAlpha = 1 - j * 0.2; x.beginPath(); x.arc(X, Y, (0.34 - j * 0.05) * u, 0, TAU); x.fill(); x.globalAlpha = 1; } } });
  }
  implode(p, c, r = 8, dur = 0.35) { const u = this.u, P = Array.from({ length: this.n(24) }, () => [rnd(0, TAU), rnd(0.6, 1.1), rnd(0, 0.35)]); return this.add(dur, (x, k) => { this.glow(x, c, p.x, p.y, r * 0.55, k); for (const [a, q, l] of P) { const e = Math.max(0, (k - l) / (1 - l)); if (!e) continue; const R = r * u * q * (1 - e * e), L = r * u * 0.34 * e; x.fillStyle = c; this.wedge(x, [p.x + Math.cos(a) * (R + L), p.y + Math.sin(a) * (R + L)], [p.x + Math.cos(a) * R, p.y + Math.sin(a) * R], 0.13 * u); } }); }
  /* ---- attacks ---- */
  streak(a, b, c, w = 0.4, dur = 0.16) { const u = this.u; return this.add(dur, (x, k) => { const p = (q) => [a.x + (b.x - a.x) * q, a.y + (b.y - a.y) * q], h = p(k), t = p(Math.max(0, k - 0.5)); this.glow(x, c, h[0], h[1], w * 5, 0.8); x.fillStyle = c; this.wedge(x, t, h, w * u * 1.15); x.fillStyle = '#fff'; this.wedge(x, p(Math.max(0, k - 0.36)), h, w * u * 0.5); }); }
  aimLine(a, b, c, dur = 0.3) { const u = this.u; return this.add(dur, (x, k) => { const e = out3(Math.min(1, k * 1.5)); x.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1; x.strokeStyle = c; x.lineWidth = 0.2 * u; x.setLineDash([0.9 * u, 0.6 * u]); x.lineDashOffset = -k * 6 * u; x.beginPath(); x.moveTo(a.x, a.y); x.lineTo(a.x + (b.x - a.x) * e, a.y + (b.y - a.y) * e); x.stroke(); x.setLineDash([]); if (k > 0.35) { const R = (3.6 - 1.5 * out3((k - 0.35) / 0.65)) * u; x.lineWidth = 0.26 * u; for (let i = 0; i < 4; i++) { x.beginPath(); x.arc(b.x, b.y, R, i * 1.5708 + 0.35 + k, i * 1.5708 + 1.22 + k); x.stroke(); } } }); }
  arcShot(a, b, c, dur = 0.4, h = 9) { const T = [], u = this.u; return this.add(dur, (x, k) => { const X = a.x + (b.x - a.x) * k, Y = a.y + (b.y - a.y) * k - Math.sin(k * Math.PI) * h * u; T.push([X, Y]); const L = T.slice(-16); x.fillStyle = this.dark ? '#6d7890' : '#fff'; L.forEach(([p, q], i) => { x.globalAlpha = 0.75; x.beginPath(); x.arc(p, q, (0.15 + (i / 16) * 0.55) * u, 0, TAU); x.fill(); }); x.globalAlpha = 1; this.glow(x, c, X, Y, 2.4, 1); x.fillStyle = c; x.beginPath(); x.arc(X, Y, 0.6 * u, 0, TAU); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.arc(X, Y, 0.3 * u, 0, TAU); x.fill(); }); }
  beam(a, b, c, w = 1.1, dur = 0.45) {
    const u = this.u, l = Math.hypot(b.x - a.x, b.y - a.y), g = Math.atan2(b.y - a.y, b.x - a.x);
    return this.add(dur, (x, k, dt, f) => { const e = k < 0.12 ? k / 0.12 : k > 0.6 ? (1 - k) / 0.4 : 1, L = l * Math.min(1, k / 0.12), q = (f >> 1) % 2 ? 1.12 : 0.94; this.glow(x, c, a.x, a.y, w * 4 * e, 1); this.glow(x, c, a.x + Math.cos(g) * L, a.y + Math.sin(g) * L, w * 5 * e, 1); x.translate(a.x, a.y); x.rotate(g); for (const [m, col, al] of [[2.1, c, 0.35], [1.25, c, 1], [0.55, '#fff', 1]]) { const h = w * u * m * e * q; x.globalAlpha = al; x.fillStyle = col; x.beginPath(); x.moveTo(-h * 0.4, 0); x.quadraticCurveTo(0, -h, h * 1.6, -h * 0.8); x.lineTo(L, -h); x.quadraticCurveTo(L + h * 1.2, 0, L, h); x.lineTo(h * 1.6, h * 0.8); x.quadraticCurveTo(0, h, -h * 0.4, 0); x.fill(); } });
  }
  bolt(x, a, b, w, sp, c) { const N = 11, P = [], dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1; for (let i = 0; i <= N; i++) { const o = i && i < N ? rnd(-1, 1) * sp : 0; P.push([a.x + (dx * i) / N - (dy / l) * o, a.y + (dy * i) / N + (dx / l) * o]); } x.lineJoin = 'miter'; for (const [m, col] of [[1, c], [0.42, '#fff']]) { x.strokeStyle = col; x.lineWidth = w * m; x.beginPath(); P.forEach((p) => x.lineTo(...p)); x.stroke(); } }
  zap(a, b, c, dur = 0.35, w = 0.5) { let last = -1, im = 0; const u = this.u; return this.add(dur, (x, k, dt, f) => { x.globalAlpha = k > 0.75 ? (1 - k) / 0.25 : 1; this.glow(x, c, b.x, b.y, 5, 0.8); const s = Math.random; let r = (f >> 1) * 7919 + 13; Math.random = () => (r = (r * 16807) % 2147483647) / 2147483647; try { this.bolt(x, a, b, w * u, 1.7 * u, c); this.bolt(x, a, b, w * 0.5 * u, 2.8 * u, c); } finally { Math.random = s; } }); }
  /* a crescent cut */
  slash(p, c, ang = -0.7, s = 9, dur = 0.3) { const u = this.u; return this.add(dur, (x, k) => { const e = out3(Math.min(1, k * 2.2)), q = k > 0.35 ? (k - 0.35) / 0.65 : 0, L = s * u; this.glow(x, c, p.x, p.y, s * 0.9, (1 - k) * 0.8); x.translate(p.x, p.y); x.rotate(ang); for (const [m, col] of [[1, c], [0.5, '#fff']]) { const h = L * 0.20 * m * (1 - q), x0 = -L + 2 * L * q * q, x1 = -L + 2 * L * e; x.fillStyle = col; x.beginPath(); x.moveTo(x0, 0); x.quadraticCurveTo((x0 + x1) / 2, -h * 2.1, x1, 0); x.quadraticCurveTo((x0 + x1) / 2, -h * 0.5, x0, 0); x.fill(); } }); }
  /* white sheet for one blink: never more than half strength, never repeated in a burst */
  flash(c = '#fff', a = 0.5, dur = 0.18) { if (this.calm) return Promise.resolve(); const n = performance.now(); if (n - (this.fl || -999) < 450) a *= 0.3; this.fl = n; return this.add(dur, (x, k) => { x.globalAlpha = a * (1 - k); x.fillStyle = c; x.fillRect(0, 0, this.W, this.H); }); }
  /* a light running along a strip of the deck */
  run(a, b, c, dur = 0.7) { const u = this.u; return this.add(dur, (x, k) => { const e = k * k * (3 - 2 * k), p = (q) => [a.x + (b.x - a.x) * q, a.y + (b.y - a.y) * q], h = p(e), t = p(Math.max(0, e - 0.4)); x.globalAlpha = k > 0.8 ? (1 - k) / 0.2 : 1; this.glow(x, c, h[0], h[1], 4, 1); x.fillStyle = c; this.wedge(x, t, h, 0.5 * u); x.fillStyle = '#fff'; this.wedge(x, p(Math.max(0, e - 0.22)), h, 0.24 * u); }); }
  /* a seal that unfolds under a sprung protocol */
  seal(p, c, r = 15, dur = 0.9) { const u = this.u; return this.add(dur, (x, k) => { const e = out3(Math.min(1, k * 2.4)), a = k > 0.7 ? (1 - k) / 0.3 : 1; this.glow(x, c, p.x, p.y, r * 1.25, a * 0.55); x.translate(p.x, p.y); x.globalAlpha = a; for (const [R, n, sp, w] of [[1, 6, 0.6, 0.34], [0.84, 6, -0.9, 0.16], [0.62, 3, 1.3, 0.24], [0.62, 3, 1.3 + 1.0472 * 0, 0.12]]) { x.save(); x.rotate((sp * k + (n === 3 && w < 0.2 ? 1.0472 : 0)) * 1); x.strokeStyle = c; x.lineWidth = w * u; x.beginPath(); for (let i = 0; i <= n; i++) x.lineTo(Math.cos((i * TAU) / n) * R * r * u * e, Math.sin((i * TAU) / n) * R * r * u * e); x.closePath(); x.stroke(); x.restore(); } x.strokeStyle = '#fff'; x.lineWidth = 0.12 * u; x.beginPath(); x.arc(0, 0, r * 0.92 * u * e, 0, TAU * e); x.stroke(); }); }
  /* a card torn into plates */
  shatter(rect, url, c) {
    const im = new Image(); im.src = url; const R = this.cv.getBoundingClientRect(), L = rect.left - R.left, U = rect.top - R.top;
    const N = 4, M = 5, S = []; for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) for (const t of [0, 1]) { const w = rect.width / N, h = rect.height / M, x0 = i * w, y0 = j * h, cx = x0 + w * (t ? 0.33 : 0.67), cy = y0 + h * (t ? 0.67 : 0.33); S.push({ p: t ? [[x0, y0], [x0 + w, y0 + h], [x0, y0 + h]] : [[x0, y0], [x0 + w, y0], [x0 + w, y0 + h]], cx, cy, vx: (cx - rect.width / 2) * rnd(3, 6) + rnd(-60, 60), vy: (cy - rect.height / 2) * rnd(3, 6) - rnd(80, 260), r: rnd(-7, 7), l: Math.random() < 0.3 }); }
    this.star({ x: L + rect.width / 2, y: U + rect.height / 2 }, c, (rect.width / this.u) * 0.95, 0.24);
    return this.add(this.calm ? 0.3 : 0.75, (x, k) => { const t = k * 0.75; for (const s of S) { x.save(); x.globalAlpha = k > 0.6 ? (1 - k) / 0.4 : 1; x.translate(L + s.cx + s.vx * t, U + s.cy + s.vy * t + 900 * t * t); x.rotate(s.r * t); x.beginPath(); s.p.forEach(([a, b]) => x.lineTo(a - s.cx, b - s.cy)); x.closePath(); if (s.l || !im.complete || !im.naturalWidth) { x.fillStyle = c; x.fill(); } else { x.save(); x.clip(); x.drawImage(im, -s.cx, -s.cy, rect.width, rect.height); x.restore(); } x.strokeStyle = '#fff'; x.lineWidth = 0.09 * this.u; x.stroke(); x.restore(); } });
  }
}
