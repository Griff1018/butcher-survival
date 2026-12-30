// 怪叫是真实录音（assets/sfx，CC0）；刀、脚步、撞击、闸门还是现场合成，等真实素材来换。
import { yieldTo, setup } from './music.js';
let c = null, out, buf, room, bus, muf, quiet = 0, faintV = 0;
// ---- 怪叫。a 是低沉喉音，b 是尖细嘶哑；wind 挑音高往上扬的，die 挑往下坠的。rate 越小体型越大
const CRY = {
  runner: { rate: 1, come: ['a2', 'a9'], wind: ['a4', 'a5'], hurt: ['a3', 'a7'], die: ['a10', 'a6'] },
  hound: { rate: 1.12, come: ['b4', 'b7', 'b10'], wind: ['b17', 'b11', 'b9'], hurt: ['b8', 'b5'], die: ['b13', 'b3'] },
  spit: { rate: .88, come: ['b12', 'b6'], wind: ['b16', 'b2', 'b18'], hurt: ['b5', 'b8'], die: ['b14', 'b1', 'b15'] },
  brute: { rate: .58, vol: 1.35, come: ['a8'], wind: ['a1', 'a4'], hurt: ['a7'], die: ['a6', 'a10'] },
  elite: { rate: .7, vol: 1.4, come: ['a6', 'a8'], wind: ['a1', 'a4'], hurt: ['a3', 'a9'], die: ['a8'], both: 1 },
};
const VOL = { come: .4, wind: .95, hurt: .5, die: .8 }, GAP = { come: .3, wind: .05, hurt: .09, die: .06 }, MAX = 9;
const files = Object.fromEntries([...new Set(Object.values(CRY).flatMap(k => ['come', 'wind', 'hurt', 'die'].flatMap(a => k[a])))].map(n => [n, fetch(`assets/sfx/${n}.wav`).then(r => r.ok ? r.arrayBuffer() : null).catch(() => null)]));
const clip = {}, last = {}, me = { x: 0, z: 0, s: 0, c: 1 }; let voices = 0;
export const ear = (x, z, yaw) => { me.x = x; me.z = z; me.s = Math.sin(yaw); me.c = Math.cos(yaw); };
export const stats = { clips: clip, played: {} };
const cry = (kind, act, at) => {
  const K = CRY[kind], t = c.currentTime, key = act === 'wind' ? kind + act : act; if (t - (last[key] ?? -9) < GAP[act] || voices >= MAX && act !== 'wind') return; last[key] = t;
  const dx = at.x - me.x, dz = at.z - me.z, d = Math.hypot(dx, dz), L = K[act], pick = K.both && act === 'come' ? L : [L[Math.random() * L.length | 0]];
  for (const n of pick) { if (!clip[n]) continue; const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner(), w = c.createGain(); s.buffer = clip[n]; s.playbackRate.value = K.rate * (.92 + Math.random() * .16); f.type = 'lowpass'; f.frequency.value = Math.max(1600, 16000 / (1 + d * .16)); g.gain.value = VOL[act] * (K.vol || 1) / (1 + d * .11); p.pan.value = Math.max(-.85, Math.min(.85, (dz * me.s - dx * me.c) / Math.max(d, 3))); w.gain.value = Math.min(.7, .2 + d * .03); s.connect(f).connect(g).connect(p).connect(out); p.connect(w).connect(room); voices++; s.onended = () => voices--; s.start(); stats.played[kind + '.' + act] = (stats.played[kind + '.' + act] || 0) + 1; }
};
export const wake = () => { if (c) return c.resume(); c = new AudioContext({ latencyHint: 'interactive' }); buf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const z = c.createDynamicsCompressor(); z.threshold.value = -16; z.ratio.value = 6; out = c.createGain(); out.gain.value = .7; bus = z; muf = c.createBiquadFilter(); muf.type = 'lowpass'; muf.frequency.value = 20000; out.connect(muf).connect(z).connect(c.destination);
  // 空间：瓷砖大厅的回响，1.7 秒，高频先散掉。所有声音都进去一点，怪越远进去越多
  room = c.createConvolver(); { const n = c.sampleRate * 1.7 | 0, b = c.createBuffer(2, n, c.sampleRate); for (let k = 0; k < 2; k++) { const q = b.getChannelData(k); let l = 0; for (let i = 0; i < n; i++) { const t = i / n; l += (Math.random() * 2 - 1 - l) * (.75 - .62 * t); q[i] = l * Math.exp(-t * 6.2) * (i < c.sampleRate * .012 ? 0 : 1); } for (const [ms, a] of [[17, .7], [29, .5], [43, .42], [61, .3]]) q[(ms + k * 3) * c.sampleRate / 1000 | 0] += a; } room.buffer = b; } const wet = c.createGain(), dry = c.createGain(); wet.gain.value = .5; dry.gain.value = .1; room.connect(wet).connect(z); out.connect(dry).connect(room);
  for (const n in files) files[n].then(a => a && c.decodeAudioData(a)).then(b => { if (b) clip[n] = b; }).catch(() => { }); setup(c, buf, room, muf); };
const env = (v, a, d, t) => { const g = c.createGain(); g.gain.setValueAtTime(1e-4, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(1e-4, t + a + d); g.connect(out); return g; };
const tone = (f, g, v, d, type = 'sine', a = .002) => { const t = c.currentTime, o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(g, t + d); o.connect(env(v, a, d, t)); o.start(t); o.stop(t + d + .1); };
const hiss = (f, g, v, d, q = 1, a = .003, type = 'bandpass') => { const t = c.currentTime, s = c.createBufferSource(), b = c.createBiquadFilter(); s.buffer = buf; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(g, t + d); s.connect(b).connect(env(v, a, d, t)); s.start(t, Math.random()); s.stop(t + d + .1); };
const r = (a, b) => a + Math.random() * (b - a), S = { swing: h => { hiss(r(700, 900), h ? 5200 : 3800, h ? .8 : .55, .13, 1.4, .03); }, flesh: h => { tone(r(150, 190), 34, h ? 1.3 : 1, h ? .24 : .15); hiss(r(2600, 3400), 380, h ? 1.2 : 1, .09, .7, .001); hiss(700, 1700, .55, .17, 3, .02); tone(r(1900, 2300), 1500, .09, .12, 'square', .001); }, ring: () => { tone(2900, 2820, .5, .5, 'triangle', .001); tone(4350, 4300, .25, .35, 'sine', .001); hiss(6000, 2600, .8, .08, 1, .001); tone(120, 40, .9, .18); }, split: () => { tone(92, 26, 1.4, .34); hiss(1100, 150, 1.1, .34, .8, .001); for (let i = 0; i < 4; i++) setTimeout(() => hiss(r(1200, 2600), r(300, 700), .5, .05, 3, .001), 14 + i * 26); }, dash: () => { hiss(260, 2600, .75, .16, .8, .02); tone(110, 50, .5, .15); }, jump: () => { hiss(300, 1500, .4, .12, 1, .01); tone(150, 260, .25, .09); }, land: k => { tone(95, 38, .7 * k, .16); hiss(500, 150, .5 * k, .12); }, cry, hurt: () => { tone(130, 46, .9, .22); hiss(1200, 260, .7, .16, 1); }, gate: () => { tone(58, 44, .8, 1.7, 'sawtooth', .1); hiss(320, 900, .6, 1.7, 2, .1); hiss(2600, 1800, .12, 1.6, 9, .05); }, over: () => { tone(98, 27, 1, 1.8); hiss(500, 80, .6, 1.4, .8); }, skid: k => { hiss(2600, 500, .55 * k, .2, 1.6); tone(170, 70, .25 * k, .1); }, hone: k => { hiss(k ? 5200 : 3600, k ? 7600 : 5400, .3, .13, 6, .01); tone(k ? 3300 : 2700, k ? 3700 : 3000, .05, .14, 'triangle', .02); }, kill: (n, big) => { const k = 1 + n * .045; tone(118, 29, big ? 1.9 : 1.35, big ? .34 : .17, 'sine', .001); hiss(6800 * k, 1500, .75, .035, 1.2, .001); tone(520 * k, 150 * k, .42, .05, 'triangle', .001); hiss(900, 170, .6, .16, 1.6, .012); }, grow: () => { hiss(500, 2200, .5, .16, 3, .03); for (let i = 0; i < 4; i++) setTimeout(() => tone(r(500, 1100), r(90, 180), .45, .03, 'square', .001), i * 28); }, vent: k => { k === 'fire' ? (hiss(240, 1200, .5, 2.2, 2, .6), tone(46, 70, .5, 2.2, 'sawtooth', .5)) : k === 'grow' ? (tone(52, 90, .7, 2, 'sine', .5), hiss(260, 700, .5, 2, 4, .5)) : k === 'cold' ? hiss(5200, 1600, .35, 2.2, 1.5, .5) : (tone(70, 44, .7, 1.8, 'sine', .3), hiss(300, 160, .6, 1.8, 2, .3)); }, gush: k => { k === 'fire' ? (hiss(180, 900, 1.5, .9, .6, .04), tone(70, 28, 1.3, .8)) : k === 'grow' ? (hiss(700, 160, 1.1, .5, 2.5, .02), tone(80, 30, .9, .5)) : k === 'cold' ? hiss(3000, 500, .9, 1.2, .7, .05) : (hiss(900, 200, 1.1, .8, .8, .03), tone(90, 34, .8, .5)); }, cut: () => { tone(220, 24, 1.1, .9, 'sawtooth', .002); hiss(4000, 90, .8, .3, .8, .001); }, hush: () => { tone(41, 38, 1.2, 4.5, 'sine', .3); }, knock: () => { tone(120, 46, 1.6, .16); hiss(420, 120, 1.1, .1, 1.5, .001); }, stab: () => { for (const f of [466, 494, 933, 987]) tone(f * 1.04, f, .22, 1.1, 'sawtooth', .004); hiss(2400, 700, .5, .5, 2, .003); }, stuck: k => { hiss(900, 170, .9 * k + .3, .2, 1.4, .002); tone(118, 52, .8 * k + .2, .16); hiss(r(1500, 2100), 500, .35 * k, .12, 6, .02); }, pull: () => { hiss(380, 1900, .7, .15, 2.4, .05); hiss(1300, 420, .45, .12, 1, .06); }, throw: () => { hiss(900, 3600, .4, .14, 2, .02); }, slam: () => { tone(120, 24, 1.3, .5); hiss(1400, 90, 1.1, .45, .7); hiss(3200, 900, .4, .2, 2); }, step: v => { hiss(r(260, 340), 120, .22 * v, .05, 1.2); hiss(r(2200, 3000), 1500, .07 * v, .06, 2); }, thud: () => { tone(80, 34, .7, .22); hiss(400, 140, .5, .2); } };
// 弹反、处决、刀升级
Object.assign(S, {
  clang: () => { for (const [f, v, d] of [[2093, .6, .9], [3136, .42, .7], [4720, .28, .5], [6630, .16, .35]]) tone(f, f * .985, v, d, 'triangle', .001); hiss(7200, 2400, 1.1, .10, .8, .001); tone(150, 38, 1.4, .30); hiss(900, 160, .8, .5, .7, .01); },
  thud: () => { tone(130, 60, .9, .12); hiss(900, 300, .6, .09, 2, .001); tone(310, 250, .25, .12, 'triangle', .001); },
  exec: () => { tone(78, 22, 1.7, .55); hiss(1500, 110, 1.4, .42, .7, .001); hiss(420, 90, .9, .8, .8, .05); for (let i = 0; i < 6; i++) hiss(r(1200, 3000), r(260, 700), .45, .05, 3, .001); tone(r(240, 280), 60, .8, .2); },
  breath: () => { hiss(300, 1100, .22, .5, 1.6, .3); tone(52, 30, .7, .4); }, forge: () => { for (const f of [523, 784, 1175]) tone(f, f * 1.01, .14, .9, 'triangle', .02); hiss(5200, 1800, .5, .35, 2, .01); },
});
// 预告声和枪声单独走，不经过会被闷掉的那一层，响的时候配乐让开：满血、配乐最满的时候也听得清
const hit1 = (at, f, g, v, d, type, to) => { const t = c.currentTime + at, o = c.createOscillator(), k = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(g, t + d); k.gain.setValueAtTime(1e-4, t); k.gain.linearRampToValueAtTime(v, t + .0015); k.gain.exponentialRampToValueAtTime(1e-4, t + d); o.connect(k).connect(to); o.start(t); o.stop(t + d + .02); };
const air1 = (at, f, g, v, d, to, type = 'lowpass', q = .6) => { const t = c.currentTime + at, s = c.createBufferSource(), b = c.createBiquadFilter(), k = c.createGain(); s.buffer = buf; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(g, t + d); k.gain.setValueAtTime(1e-4, t); k.gain.linearRampToValueAtTime(v, t + .001); k.gain.exponentialRampToValueAtTime(1e-4, t + d); s.connect(b).connect(k).connect(to); s.start(t, Math.random()); s.stop(t + d + .02); };
let grit = null; const crush = () => { if (!grit) { grit = c.createWaveShaper(); const k = new Float32Array(1024); for (let i = 0; i < 1024; i++) k[i] = Math.tanh((i / 512 - 1) * 3.2); grit.curve = k; grit.oversample = '2x'; const g = c.createGain(); g.gain.value = .62; grit.connect(g).connect(bus); const w = c.createGain(); w.gain.value = .55; grit.connect(w).connect(room); } return grit; };
Object.assign(S, {
  // 预告：刀刃出鞘的一声「唰—铮」。先是刃口划过的沙声，再是很薄的钢音，干净收住
  // 不加低音、不用单一音高的「叮」（设计者嫌活泼）；几个钢音挨得很近又不成调，才像刀不像铃。far 是隔着距离冲过来的那种：更长更响
  tell: far => {
    yieldTo(.3, far ? .3 : .18); const t = c.currentTime, v = far ? .60 : .38, l = far ? .17 : .10;
    for (const [f, g, q, a] of [[2600, 6800, 3.5, 1.5], [4800, 9800, 5, .9]]) { const s = c.createBufferSource(), b = c.createBiquadFilter(), k = c.createGain(); s.buffer = buf; b.type = 'bandpass'; b.Q.value = q; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(g, t + l); k.gain.setValueAtTime(v * a * .35, t); k.gain.linearRampToValueAtTime(v * a, t + l * .7); k.gain.exponentialRampToValueAtTime(1e-4, t + l * 1.35); s.connect(b).connect(k).connect(bus); s.start(t, Math.random()); s.stop(t + l * 1.4); }
    for (const [f, a, d] of [[3180, .16, .20], [3265, .13, .17], [4710, .20, .24], [5930, .16, .20], [7640, .11, .15], [9150, .07, .10]]) hit1(l * .55, f, f * .996, v * a, d * (far ? 1.25 : .8), 'sine', bus);
  },
  // 枪：先是炸裂的一下，然后胸口一沉的低音，最后整个大厅的回声和骨头碎屑
  boom: () => { yieldTo(.18, .3); const g = crush(); air1(0, 12000, 2500, 1.7, .025, g, 'highpass'); air1(0, 5200, 90, 2.6, .42, g); air1(.012, 900, 60, 1.8, .8, g); hit1(0, 145, 27, 2.4, .5, 'sine', g); hit1(.01, 62, 24, .85, .95, 'sine', bus); air1(.06, 420, 70, .8, 1.5, bus); for (let i = 0; i < 7; i++) air1(.12 + Math.random() * .35, r(1800, 4200), r(900, 1500), .16, .035, out, 'bandpass', 5); hit1(.30, 210, 90, .55, .07, 'square', out); air1(.30, 2400, 700, .6, .06, out, 'bandpass', 2); air1(.40, 1500, 420, .7, .08, out, 'bandpass', 2); hit1(.40, 150, 60, .7, .08, 'triangle', out); },
});
// 声音从发出到听见要多久（声卡、蓝牙耳机都算在内）。事先知道哪一刻会响的声音，就提前这么多发出去
export const lag = () => c ? Math.min(.18, (c.baseLatency || 0) + (c.outputLatency || 0)) : 0;
export const play = (n, ...a) => { if (c && c.state === 'running') S[n](...a); };

// 被注视：两根快要重合的低音互相打架，上面一层听不清的耳语，越来越近；后半段是心跳。v 0–1
let dr = null, beat = 0;
export const dread = (v, dt) => {
  if (!c || c.state !== 'running') return; if (!dr) { if (v < .01) return; const g = c.createGain(), o = [55, 58.3, 116.9].map((f, i) => { const o = c.createOscillator(), k = c.createGain(); o.type = i > 1 ? 'triangle' : 'sawtooth'; o.frequency.value = f; k.gain.value = i > 1 ? .10 : .16; o.connect(k).connect(g); o.start(); return o; }), s = c.createBufferSource(), b = c.createBiquadFilter(), w = c.createGain(), l = c.createOscillator(), lg = c.createGain(), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 220; s.buffer = buf; s.loop = true; s.playbackRate.value = .7; b.type = 'bandpass'; b.frequency.value = 2300; b.Q.value = 5; w.gain.value = 0; l.frequency.value = 5.3; lg.gain.value = 900; l.connect(lg).connect(b.frequency); l.start(); s.connect(b).connect(w); w.connect(room); w.connect(out); s.start(); g.gain.value = 0; g.connect(lp).connect(out); dr = { g, w, o, lp }; }
  const t = c.currentTime; dr.g.gain.setTargetAtTime(v * 1.5, t, .15); dr.w.gain.setTargetAtTime(v * v * .5, t, .1); dr.lp.frequency.setTargetAtTime(160 + 700 * v * v, t, .2); dr.o[1].frequency.setTargetAtTime(58.3 + 7 * v, t, .3);
  if (v > .3 && (beat -= dt) <= 0) { beat = 1.05 - .62 * v; tone(62, 34, .9 * v, .16); setTimeout(() => tone(54, 30, .65 * v, .18), 150); }
};
// 残血：别的声音像隔着水，只剩心跳。v 0–1；心跳绕过闷掉的那一层
export const faint = (v, hit) => {
  if (!c || c.state !== 'running') return; faintV = v; muf.frequency.setTargetAtTime(Math.min(quiet ? 240 : 20000, v > .01 ? 2600 - 1900 * v : 20000), c.currentTime, .12);
  if (hit) for (const [at, f, a] of [[0, 64, 1.5], [.14, 52, 1.05]]) { const t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(f * 1.5, t); o.frequency.exponentialRampToValueAtTime(f * .6, t + .13); g.gain.setValueAtTime(1e-4, t); g.gain.linearRampToValueAtTime(a * (.5 + .5 * v), t + .012); g.gain.exponentialRampToValueAtTime(1e-4, t + .2); o.connect(g).connect(bus); o.start(t); o.stop(t + .25); }
};
// 别动：世界的声音全闷掉
export const hush = v => { quiet = v; };
// 大东西吼一声（祭坛、缝合巨物、血肉）：两条真怪叫压到很低很慢叠在一起，底下垫一层低频。v 0–1
export const roar = (v = 1) => {
  if (!c || c.state !== 'running') return; const L = [...CRY.brute.wind, ...CRY.brute.die].filter(n => clip[n]), t = c.currentTime;
  for (const [rate, a, at] of [[.42, 1.5, 0], [.58, 1, .09]]) { const n = L[Math.random() * L.length | 0]; if (!n) break; const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = clip[n]; s.playbackRate.value = rate * (.94 + Math.random() * .12); f.type = 'lowpass'; f.frequency.value = 2600; g.gain.value = a * v; s.connect(f).connect(g).connect(out); g.connect(room); s.start(t + at); }
  tone(58, 27, 1.1 * v, 1.5, 'sawtooth', .12); tone(41, 30, 1.2 * v, 1.9, 'sine', .08); stats.played.roar = (stats.played.roar || 0) + 1;
};
// 三种危险持续的声音，v 是 { fire, cold, blood } 各自的响度 0–1
let rr = null;
export const danger = v => {
  if (!c || c.state !== 'running') return; if (!rr) { if (!(v.fire > .01 || v.cold > .01 || v.blood > .01)) return; rr = {}; for (const [k, type, f, q, rate] of [['fire', 'lowpass', 520, .8, .8], ['cold', 'bandpass', 1500, .9, .6], ['blood', 'bandpass', 3100, .5, 1]]) { const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.value = 0; s.connect(b).connect(g).connect(out); g.connect(room); s.start(); rr[k] = g; } }
  const t = c.currentTime; rr.fire.gain.setTargetAtTime(v.fire * (.85 + .3 * Math.random()), t, .05); rr.cold.gain.setTargetAtTime(v.cold * .34, t, .2); rr.blood.gain.setTargetAtTime(v.blood * .30, t, .15);
};
