/* All sound is synthesised in the browser: effects and room tone only, no music. */
let A = null, out, sfx, amb, NB, ambN = null, sh = 0;
export const vol = { master: 0.8, sfx: 0.9, amb: 0.5 };
function ctx() {
  if (A) return A;
  A = new (window.AudioContext || window.webkitAudioContext)();
  const c = A.createDynamicsCompressor();
  c.threshold.value = -14; c.ratio.value = 5;
  out = A.createGain(); sfx = A.createGain(); amb = A.createGain();
  sfx.connect(out); amb.connect(out); out.connect(c); c.connect(A.destination);
  NB = A.createBuffer(1, A.sampleRate * 2, A.sampleRate);
  const d = NB.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  setVol();
  return A;
}
export function setVol() { if (!A) return; out.gain.value = vol.master; sfx.gain.value = vol.sfx; amb.gain.value = vol.amb * 0.5; }
export function unlock() { try { ctx(); if (A.state === 'suspended') A.resume(); } catch { /* no audio device */ } }
const env = (g, t, a, d, v) => { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); };
/* noise burst through a sweeping filter */
function noise(o) {
  const t = A.currentTime + sh + (o.at || 0), s = A.createBufferSource(), f = A.createBiquadFilter(), g = A.createGain();
  s.buffer = NB; s.loop = true; s.playbackRate.value = o.rate || 1;
  f.type = o.type || 'bandpass'; f.Q.value = o.q ?? 1;
  f.frequency.setValueAtTime(o.f, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, o.f2 || o.f), t + (o.a || 0.002) + o.d);
  env(g, t, o.a || 0.002, o.d, o.v ?? 0.5);
  s.connect(f); f.connect(g); g.connect(o.to || sfx); s.start(t, Math.random()); s.stop(t + (o.a || 0) + o.d + 0.05);
}
function tone(o) {
  const t = A.currentTime + sh + (o.at || 0), s = A.createOscillator(), g = A.createGain();
  s.type = o.type || 'sine';
  s.frequency.setValueAtTime(o.f, t); s.frequency.exponentialRampToValueAtTime(Math.max(12, o.f2 || o.f), t + (o.a || 0.002) + o.d);
  env(g, t, o.a || 0.002, o.d, o.v ?? 0.3);
  if (o.lp) { const f = A.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; s.connect(f); f.connect(g); } else s.connect(g);
  g.connect(o.to || sfx); s.start(t); s.stop(t + (o.a || 0) + o.d + 0.05);
}
const S = {
  hover() { tone({ f: 1900, f2: 2100, d: 0.025, v: 0.03 }); },
  click() { tone({ f: 900, f2: 1500, d: 0.05, v: 0.12, type: 'triangle' }); noise({ f: 4200, d: 0.02, v: 0.12 }); },
  back() { tone({ f: 900, f2: 520, d: 0.07, v: 0.12, type: 'triangle' }); },
  deny() { tone({ f: 190, f2: 150, d: 0.13, v: 0.2, type: 'square', lp: 900 }); tone({ f: 170, f2: 130, d: 0.13, v: 0.18, type: 'square', lp: 900, at: 0.1 }); },
  draw() { noise({ f: 1400, f2: 4200, d: 0.09, v: 0.24, q: 1.4 }); },
  flip() { noise({ f: 2600, f2: 900, d: 0.07, v: 0.22 }); },
  lift() { noise({ f: 900, f2: 1900, d: 0.06, v: 0.12 }); },
  install() { noise({ f: 700, f2: 240, d: 0.12, v: 0.55, q: 0.8 }); tone({ f: 320, f2: 110, d: 0.14, v: 0.3, type: 'square', lp: 1200 }); noise({ f: 3800, d: 0.05, v: 0.25, at: 0.11 }); tone({ f: 1250, d: 0.09, v: 0.07, at: 0.12, type: 'triangle' }); },
  set() { noise({ f: 520, f2: 1700, d: 0.09, v: 0.3 }); tone({ f: 150, f2: 90, d: 0.12, v: 0.3, at: 0.05 }); [880, 1174].forEach((f, i) => tone({ f, d: 0.12, v: 0.05, at: 0.07 + i * 0.05, type: 'triangle' })); },
  cut() { noise({ f: 700, f2: 5200, d: 0.16, a: 0.05, v: 0.5, q: 0.8 }); tone({ f: 70, f2: 42, d: 0.5, v: 0.55, at: 0.1 }); noise({ f: 2600, f2: 700, d: 0.4, v: 0.14, at: 0.12 }); },
  boot() { [440, 660, 990].forEach((f, i) => tone({ f, d: 0.12, v: 0.1, at: i * 0.07, type: 'triangle' })); },
  gun() { noise({ f: 1800, f2: 260, d: 0.15, v: 0.9, type: 'lowpass' }); tone({ f: 190, f2: 46, d: 0.14, v: 0.6 }); noise({ f: 5200, d: 0.03, v: 0.4, type: 'highpass' }); },
  gatling() { for (let i = 0; i < 4; i++) { noise({ f: 2300, f2: 420, d: 0.06, v: 0.55, type: 'lowpass', at: i * 0.045 }); tone({ f: 230, f2: 80, d: 0.05, v: 0.3, at: i * 0.045 }); } },
  mortar() { tone({ f: 130, f2: 34, d: 0.32, v: 0.95 }); noise({ f: 700, f2: 90, d: 0.3, v: 0.8, type: 'lowpass' }); },
  missile() { noise({ f: 500, f2: 2600, d: 0.5, a: 0.05, v: 0.45, q: 0.7 }); noise({ f: 320, f2: 140, d: 0.5, v: 0.4, type: 'lowpass' }); },
  rail() { tone({ f: 2600, f2: 90, d: 0.26, v: 0.35, type: 'sawtooth', lp: 5200 }); noise({ f: 6000, f2: 500, d: 0.3, v: 0.6, type: 'lowpass' }); tone({ f: 90, f2: 32, d: 0.3, v: 0.8 }); },
  charge() { tone({ f: 140, f2: 1500, d: 0.05, a: 0.42, v: 0.16, type: 'sawtooth', lp: 2400 }); },
  beam() { tone({ f: 420, f2: 170, d: 0.6, v: 0.28, type: 'sawtooth', lp: 2600 }); tone({ f: 427, f2: 160, d: 0.6, v: 0.28, type: 'sawtooth', lp: 2600 }); noise({ f: 3000, f2: 900, d: 0.55, v: 0.28, q: 0.6 }); tone({ f: 70, f2: 40, d: 0.5, v: 0.5 }); },
  spray() { noise({ f: 2600, f2: 1300, d: 0.5, a: 0.04, v: 0.42, q: 0.6 }); },
  slash() { noise({ f: 900, f2: 6500, d: 0.16, a: 0.02, v: 0.55, q: 1.2 }); tone({ f: 2200, f2: 3100, d: 0.22, v: 0.08, type: 'triangle', at: 0.08 }); },
  punch() { tone({ f: 120, f2: 40, d: 0.18, v: 0.95 }); noise({ f: 900, f2: 200, d: 0.12, v: 0.7, type: 'lowpass' }); },
  hit() { tone({ f: 100, f2: 30, d: 0.35, v: 0.9 }); noise({ f: 1500, f2: 120, d: 0.4, v: 0.85, type: 'lowpass' }); },
  plate() { [523, 811, 1370, 2110].forEach((f, i) => tone({ f: f * (0.97 + Math.random() * 0.06), d: 0.26 - i * 0.04, v: 0.12, type: 'triangle' })); noise({ f: 3600, d: 0.05, v: 0.4 }); },
  break() { S.hit(); for (let i = 0; i < 7; i++) tone({ f: 700 + Math.random() * 2600, d: 0.12 + Math.random() * 0.2, v: 0.08, type: 'triangle', at: Math.random() * 0.25 }); noise({ f: 4200, f2: 1200, d: 0.35, v: 0.4 }); },
  dodge() { noise({ f: 420, f2: 2600, d: 0.22, a: 0.03, v: 0.42, q: 0.8 }); },
  rdtick() { tone({ f: 1720, f2: 1500, d: 0.035, v: 0.11, type: 'triangle' }); noise({ f: 5200, d: 0.012, v: 0.05, q: 2 }); },
  rdsafe() { [740, 1110, 1480].forEach((f, i) => tone({ f, d: 0.16, v: 0.1, at: i * 0.05, type: 'triangle' })); },
  rdlock() { [0, 0.09].forEach((at) => tone({ f: 520, d: 0.07, v: 0.16, type: 'square', lp: 1800, at })); tone({ f: 150, f2: 70, d: 0.22, v: 0.4, at: 0.09 }); },
  shield() { tone({ f: 330, f2: 660, d: 0.4, a: 0.04, v: 0.14, type: 'triangle' }); tone({ f: 495, f2: 990, d: 0.4, a: 0.06, v: 0.1, type: 'sine' }); noise({ f: 5200, d: 0.3, a: 0.05, v: 0.08 }); },
  zap() { for (let i = 0; i < 5; i++) noise({ f: 2000 + Math.random() * 4200, d: 0.05, v: 0.4, at: i * 0.045, q: 2 }); tone({ f: 90, f2: 60, d: 0.26, v: 0.25, type: 'sawtooth', lp: 1500 }); },
  down() { tone({ f: 420, f2: 38, d: 1.0, v: 0.3, type: 'sawtooth', lp: 1300 }); noise({ f: 1100, f2: 120, d: 0.9, v: 0.2, type: 'lowpass' }); },
  up() { tone({ f: 60, f2: 520, d: 0.1, a: 0.75, v: 0.24, type: 'sawtooth', lp: 1700 }); tone({ f: 1040, d: 0.24, v: 0.1, at: 0.8, type: 'triangle' }); },
  drop() { tone({ f: 80, f2: 24, d: 0.7, v: 1 }); noise({ f: 1100, f2: 70, d: 0.8, v: 0.9, type: 'lowpass' }); [410, 640].forEach((f) => tone({ f, d: 0.35, v: 0.07, type: 'triangle', at: 0.03 })); },
  boom() { tone({ f: 75, f2: 20, d: 1.1, v: 1 }); noise({ f: 1700, f2: 60, d: 1.2, v: 1, type: 'lowpass' }); noise({ f: 3200, f2: 700, d: 0.5, v: 0.4, at: 0.05 }); },
  alarm() { for (let i = 0; i < 3; i++) { tone({ f: 740, d: 0.1, v: 0.12, type: 'square', lp: 2200, at: i * 0.22 }); tone({ f: 560, d: 0.1, v: 0.12, type: 'square', lp: 2200, at: 0.11 + i * 0.22 }); } },
  proto() { [1320, 990, 1480].forEach((f, i) => tone({ f, d: 0.07, v: 0.1, type: 'square', lp: 3800, at: i * 0.06 })); noise({ f: 2400, f2: 5200, d: 0.24, v: 0.14 }); },
  turn() { noise({ f: 260, f2: 1300, d: 0.35, a: 0.05, v: 0.34, q: 0.7 }); tone({ f: 196, d: 0.32, v: 0.2, at: 0.22, type: 'triangle' }); },
  phase() { tone({ f: 700, d: 0.06, v: 0.09, type: 'triangle' }); tone({ f: 1050, d: 0.08, v: 0.08, type: 'triangle', at: 0.06 }); },
  od() { S.alarm(); tone({ f: 55, f2: 110, d: 0.9, a: 0.2, v: 0.5, type: 'sawtooth', lp: 420 }); },
  coin() { [1568, 2093].forEach((f, i) => tone({ f, d: 0.13, v: 0.1, type: 'triangle', at: i * 0.07 })); },
  win() { [262, 392, 523, 784].forEach((f, i) => tone({ f, d: 0.7, a: 0.02, v: 0.16, type: 'triangle', at: i * 0.05 })); noise({ f: 500, f2: 5200, d: 1.1, a: 0.1, v: 0.26 }); },
  lose() { tone({ f: 220, f2: 55, d: 1.5, v: 0.34, type: 'sawtooth', lp: 700 }); noise({ f: 600, f2: 70, d: 1.4, v: 0.4, type: 'lowpass' }); },
  open() { noise({ f: 300, f2: 6000, d: 0.5, a: 0.06, v: 0.42, q: 0.8 }); [660, 880, 1320].forEach((f, i) => tone({ f, d: 0.3, v: 0.08, at: 0.2 + i * 0.07, type: 'triangle' })); },
};
let last = {};
export function play(n) {
  if (globalThis.__rec) { __rec.push([n, performance.now()]); return; }
  if (!A || A.state !== 'running' || !S[n] || vol.master <= 0 || vol.sfx <= 0) return;
  const t = A.currentTime;
  if (last[n] && t - last[n] < 0.03) return;
  last[n] = t;
  S[n]();
}
/* room tone per place */
const AMB = { rim: [240, 0.5, 52, 0.02], foundry: [130, 0.5, 41, 0.09], citadel: [900, 0.16, 62, 0.05], sovereign: [420, 0.12, 36, 0.1], stadium: [620, 0.42, 58, 0.03], hangar: [170, 0.3, 50, 0.06] };
export function ambience(name) {
  if (!A) { ambience.want = name; return; }
  if (ambN) { const o = ambN; o.g.gain.linearRampToValueAtTime(0.0001, A.currentTime + 0.8); setTimeout(() => o.n.forEach((x) => { try { x.stop(); } catch { /* already stopped */ } }), 1000); ambN = null; }
  const p = AMB[name];
  if (!p) return;
  const g = A.createGain(), s = A.createBufferSource(), f = A.createBiquadFilter(), l = A.createOscillator(), lg = A.createGain(), h = A.createOscillator(), hg = A.createGain();
  g.gain.setValueAtTime(0.0001, A.currentTime); g.gain.linearRampToValueAtTime(1, A.currentTime + 1.6);
  s.buffer = NB; s.loop = true; f.type = 'lowpass'; f.frequency.value = p[0]; const ng = A.createGain(); ng.gain.value = p[1];
  l.frequency.value = 0.09; lg.gain.value = p[0] * 0.4; l.connect(lg); lg.connect(f.frequency);
  h.type = 'sawtooth'; h.frequency.value = p[2]; hg.gain.value = p[3]; const hf = A.createBiquadFilter(); hf.type = 'lowpass'; hf.frequency.value = 160;
  s.connect(f); f.connect(ng); ng.connect(g); h.connect(hf); hf.connect(hg); hg.connect(g); g.connect(amb);
  s.start(); l.start(); h.start();
  ambN = { g, n: [s, l, h] };
}

/* the same sounds rendered to a file, for a recording: list of [name, ms] */
export async function track(list, secs) {
  const keep = [A, out, sfx, amb]; A = new OfflineAudioContext(1, Math.ceil(secs * 44100), 44100);
  const c = A.createDynamicsCompressor(); c.threshold.value = -14; c.ratio.value = 5; sfx = A.createGain(); sfx.gain.value = 0.7; sfx.connect(c); c.connect(A.destination);
  NB = A.createBuffer(1, 88200, 44100); const d = NB.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  for (const [n, t] of list) { sh = t / 1000; if (S[n]) S[n](); } sh = 0;
  const b = await A.startRendering(); [A, out, sfx, amb] = keep; return b.getChannelData(0);
}
