// 配乐和环境音，全部现场合成。配乐是工业感的低音和重鼓，按「多危险」一层层叠上去；环境音每个场地一套，外加随机的小声响。
let c, bus, buf, room, clang; const rnd = (a, b) => a + Math.random() * (b - a), pick = L => L[Math.random() * L.length | 0];
const BPM = 146, STEP = 60 / BPM / 4, D = 36.71, semi = n => D * 2 ** (n / 12);
// 低音每小节 16 步，半音数（D 起，弗里吉亚：小二度和减五度最不安）；null 是休止。四小节一轮
const RIFF = [[0, null, 0, 0, null, 0, null, 1, 0, null, 0, 0, null, 6, null, 1], [0, null, 0, 0, null, 0, null, 1, 0, null, 0, 0, 3, null, 1, null], [0, null, 0, 0, null, 0, null, 1, 0, null, 0, 0, null, 6, null, 1], [-2, null, -2, -2, null, -2, null, 1, 1, null, 1, 1, 6, 6, 7, 6]];
const M = { lv: 0, step: 0, next: 0, g: null, amb: null, hit: 0, played: {} };
export const music = M;
const mark = k => { M.played[k] = (M.played[k] || 0) + 1; };
const gain = (v, to) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; };
const env = (t, v, d, to, a = .002) => { const g = c.createGain(); g.gain.setValueAtTime(1e-4, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(1e-4, t + a + d); g.connect(to); return g; };
const noise = (t, f, q, v, d, to, type = 'bandpass', a = .002, f2 = f) => { const s = c.createBufferSource(), b = c.createBiquadFilter(); s.buffer = buf; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(f2, t + a + d); s.connect(b).connect(env(t, v, d, to, a)); s.start(t, Math.random()); s.stop(t + a + d + .05); };
const osc = (t, f, f2, v, d, to, type = 'sine', a = .002) => { const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t + a + d); o.connect(env(t, v, d, to, a)); o.start(t); o.stop(t + a + d + .05); };
const loop = (type, f, q, rate, v, to) => { const s = c.createBufferSource(), b = c.createBiquadFilter(), g = gain(v, to); s.buffer = buf; s.loop = true; s.playbackRate.value = rate; b.type = type; b.frequency.value = f; b.Q.value = q; s.connect(b).connect(g); s.start(0, Math.random()); return { b, g }; };
const drone = (f, type, v, to) => { const o = c.createOscillator(), g = gain(v, to); o.type = type; o.frequency.value = f; o.connect(g); o.start(); return o; };
const lfo = (hz, depth, param) => { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = hz; g.gain.value = depth; o.connect(g).connect(param); o.start(); };
export function setup(ctx, b, rm, to) {
  c = ctx; buf = b; room = rm; bus = to; M.hole = gain(1, bus); M.g = gain(0, M.hole); M.lp = c.createBiquadFilter(); M.lp.type = 'lowpass'; M.lp.frequency.value = 9000; M.lp.connect(M.g); M.duck = gain(1, M.lp);
  const k = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; k[i] = Math.tanh(x * 4.5); } const dist = v => { const w = c.createWaveShaper(); w.curve = k; w.oversample = '2x'; w.connect(gain(v, M.duck)); return w; };
  M.bass = c.createBiquadFilter(); M.bass.type = 'lowpass'; M.bass.frequency.value = 300; M.bass.Q.value = 5; M.bass.connect(dist(.30)); M.kick = dist(.62); M.metal = gain(.5, M.duck); M.metal.connect(gain(.35, room));
  // 底下一直在的那层：两把走音的锯齿，互相打架
  M.pad = gain(0, M.duck); { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 190; f.Q.value = 3; f.connect(M.pad); lfo(.07, 90, f.frequency); for (const [h, v] of [[D, .5], [D * 1.012, .5], [D * 2.12, .16], [D * 1.5, .1]]) drone(h, 'sawtooth', v, f); }
  // 高处的弦：一簇挤在一起的半音，怪越多越往上爬
  M.high = gain(0, M.duck); M.high.connect(gain(.6, room)); { const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1100; f.Q.value = 1.2; f.connect(M.high); M.str = [587, 622, 659, 698].map((h, i) => { const o = drone(h, 'sawtooth', .16, f); lfo(4.6 + i * .37, 5, o.frequency); return o; }); }
  // ---- 环境音
  const A = M.amb = gain(0, bus), P = n => gain(0, A); M.place = [P(), P(), P(), P(), P()]; const [hall, cold, fire, blood, wild] = M.place;
  { const w = loop('lowpass', 210, .8, .7, .55, hall); lfo(1.05, .26, w.g.gain); drone(50, 'sine', .10, hall); drone(100.4, 'triangle', .030, hall); }
  { drone(98, 'sawtooth', .022, cold); drone(147.6, 'triangle', .05, cold); drone(49, 'sine', .14, cold); const w = loop('highpass', 5200, .5, .9, .028, cold); lfo(.13, .014, w.g.gain); }
  { const w = loop('lowpass', 260, .7, .55, .85, fire); lfo(.31, .22, w.g.gain); loop('bandpass', 720, .7, .5, .10, fire); }
  { loop('lowpass', 150, .8, .5, .5, blood); drone(41, 'sine', .15, blood); const w = loop('bandpass', 2600, .8, .8, .016, blood); lfo(.2, .010, w.g.gain); }
  { const w = loop('bandpass', 420, 1.6, .6, .50, wild); lfo(.09, 210, w.b.frequency); lfo(.17, .22, w.g.gain); const v = loop('bandpass', 1300, 3, .7, .06, wild); lfo(.13, 420, v.b.frequency); drone(38, 'sine', .10, wild); }
  // 肉在长的声音：很闷、很湿，增生越多越明显
  M.flesh = gain(0, A); { const w = loop('lowpass', 330, 7, .45, .5, M.flesh); lfo(.83, 190, w.b.frequency); lfo(2.7, .3, w.g.gain); } M.t = 2;
}
// 场地里偶尔的一声，走回响
const SPOT = [
  t => pick([() => noise(t, 700, 9, .22, .5, room, 'bandpass', .05, 380), () => osc(t, rnd(700, 1000), 420, .05, .09, room), () => { osc(t, 61, 38, .35, 1.4, room, 'triangle', .02); }])(),
  t => pick([() => { for (let i = 0; i < 4; i++) noise(t + i * rnd(.03, .07), rnd(2500, 6000), 12, .20, .04, room); }, () => osc(t, 190, 172, .06, 1.8, room, 'sawtooth', .5)])(),
  t => { for (let i = 0, n = rnd(4, 11) | 0; i < n; i++) noise(t + rnd(0, .8), rnd(1200, 4200), 5, rnd(.05, .25), .02, room); },
  t => { for (let i = 0, n = rnd(1, 4) | 0; i < n; i++) osc(t + i * rnd(.18, .4), rnd(900, 1500), rnd(300, 500), .14, .07, room); if (Math.random() < .4) noise(t, 1800, 14, .16, .6, room, 'bandpass', .1, 1100); },
  t => pick([() => osc(t, rnd(110, 150), rnd(58, 74), .16, 2.2, room, 'sawtooth', .7), () => noise(t, 260, 6, .6, .28, room, 'bandpass', .04, 120), () => { for (let i = 0; i < 3; i++) noise(t + i * .11, rnd(1500, 2600), 9, .10, .03, room); }])(),
];
// lv 目标强度 0–1；o：air 五个场地的环境音各占多少（弯道里是两头混着，越靠近哪头越像哪头）、mute 全静、rot 被注视的程度、weak 残血、flesh 增生、mv/av 两个音量
export function update(dt, lv, o) {
  if (!c || c.state !== 'running' && !c.startRendering) return; /* 离线渲染时也能跑，方便量响度 */ const t = c.currentTime; M.lv += (lv - M.lv) * (1 - Math.exp(-dt * (lv > M.lv ? 1.1 : .35))); const L = M.lv, sm = (p, v, k = .25) => p.setTargetAtTime(v, t, k), up = (a, b) => Math.max(0, Math.min(1, (L - a) / (b - a)));
  sm(M.g.gain, o.mute ? 0 : o.mv * .55, o.mute ? .05 : .4); sm(M.lp.frequency, (9000 * (1 - o.rot) ** 2 + 240) * (1 - .8 * o.weak), .2); sm(M.pad.gain, .20 + .16 * up(0, .6)); sm(M.bass.frequency, 170 + 900 * up(.25, 1)); sm(M.high.gain, .17 * up(.62, 1) + .10 * o.rot); M.str.forEach((s, i) => sm(s.frequency, [587, 622, 659, 698][i] * (1 + .5 * up(.7, 1) - .1 * o.rot), 1.5));
  sm(M.amb.gain, o.mute ? .06 : o.av * .9, o.mute ? .08 : .5); M.place.forEach((g, i) => sm(g.gain, o.air[i], .6)); sm(M.flesh.gain, o.flesh * .34);
  if ((M.t -= dt) <= 0) { M.t = rnd(2.2, 6.5); if (o.av > 0 && !o.mute) { let u = Math.random() * o.air.reduce((a, b) => a + b, 0), k = o.air.findIndex(w => (u -= w) <= 0); if (k < 0) k = 0; SPOT[k](t + .02); mark('spot' + k); } }
  // 排拍子：提前 0.15 秒排好，掉帧也不会乱
  if (M.next < t) { M.next = t + .05; } while (M.next < t + .15) { beat(M.next, M.step, up); M.next += STEP; M.step = (M.step + 1) % 64; }
}
function beat(t, n, up) {
  const s = n % 16, bar = n >> 4, k = up(.16, .3), b = up(.24, .42), m = up(.42, .65), x = up(.72, .95);
  if (k > 0 && (s % 4 === 0 || x > .3 && (s === 14 || s === 7))) { osc(t, 170, 40, .95 * (.5 + .5 * k), .19, M.kick); noise(t, 3200, 1, .20 * k, .012, M.kick); M.duck.gain.setTargetAtTime(.72, t, .004); M.duck.gain.setTargetAtTime(1, t + .05, .05); mark('kick'); }
  const r = RIFF[bar][s]; if (b > 0 && r !== null) { const v = .55 * b * (s % 4 ? .8 : 1); osc(t, semi(r) * 2, semi(r) * 2, v, STEP * 1.1, M.bass, 'sawtooth'); osc(t, semi(r), semi(r), v, STEP * 1.2, M.bass, 'square'); mark('bass'); }
  if (m > 0) { if (s === 4 || s === 12) { noise(t, 1700, .8, .8 * m, .15, M.metal); osc(t, 210, 120, .4 * m, .09, M.metal, 'triangle'); mark('snare'); } if (s % 2 === 0) noise(t, 8200, 1.5, (s % 4 ? .24 : .12) * m, .028, M.metal); if (bar % 2 && s === 10 || bar === 3 && s === 6) for (const f of [1, 1.47, 2.09, 2.76]) osc(t, 311 * f, 309 * f, .12 * m, .5, M.metal, 'square'); }
  if (x > 0 && s % 2) noise(t, 9800, 2, .13 * x, .018, M.metal);
}

// 有要紧的声音时，配乐让开一下：压到 v，d 秒后回来
export const yieldTo = (v, d) => { if (!M.hole) return; const g = M.hole.gain, t = c.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(v, t, .008); g.setTargetAtTime(1, t + d, .12); };
