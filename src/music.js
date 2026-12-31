// 配乐和环境音，全部现场合成。配乐是工业感的低音和重鼓，按「多危险」一层层叠上去；环境音每个场地一套，外加随机的小声响。
let c, bus, buf, room, clang; const rnd = (a, b) => a + Math.random() * (b - a), pick = L => L[Math.random() * L.length | 0];
const BPM = 146, PACE = 60 / BPM / 4, D = 36.71, semi = n => D * 2 ** (n / 12) * M.bend; let STEP = PACE; // 疲劳时变慢，肾上腺素时变快
// ---- 律动。每个字是一步（十六分音符），数字是轻重 1–9，点是休止。重音不全落在正拍上，中间夹很轻的鬼音，才会让人想跟着动
// 段落八小节一换：拖（半速，沉）、推（切分）、碎（打散的鼓）、冲（每拍一脚）。from 是多危险才会用到
const GROOVE = [
  { id: '拖', from: 0, k: ['9.....6..7......', '9..7......6..7..'], s: ['........9......3', '........9...3.25'], h: ['6...4...6...4.3.', '6...4..36...4.35'] },
  { id: '推', from: .2, k: ['9..6..8...7.....', '9..6..8...7..67.'], s: ['....9..3.2..9..2', '....9..3.2..9.34'], h: ['5.8.5.8.5.8.5.83', '5.8.538.5.8.5385'] },
  { id: '碎', from: .5, k: ['9.8.......87....', '9.8.......8..6..'], s: ['....9..5.4..9..5', '....9..5.4..3.9.'], h: ['7.5.7.5.7.5.7.53', '7.5.753.7.5.7535'] },
  { id: '冲', from: .66, k: ['9...8..69...8.6.', '9...8..69.6.8.67'], s: ['....9..3..2.9.3.', '....9..3..439.45'], h: ['48.548.548.548.5', '48.548.548.5485.'] },
];
// 低音：半音数（D 起，弗里吉亚：小二度和减五度最不安）。A 是原来那句，B 往切分上拉，C 是一问一答；十六步里总留几个空，鼓才有地方说话
const _ = null, RIFF = {
  A: [[0, _, 0, 0, _, 0, _, 1, 0, _, 0, 0, _, 6, _, 1], [0, _, 0, 0, _, 0, _, 1, 0, _, 0, 0, 3, _, 1, _]],
  B: [[0, _, _, 0, _, _, 12, _, 0, _, 1, _, _, 0, 6, _], [0, _, _, 0, _, _, 12, _, _, 3, _, 1, 0, _, -2, 1]],
  C: [[0, 0, _, 0, _, _, _, _, 6, _, 7, 6, _, _, _, 1], [0, 0, _, 0, _, _, 1, _, _, 12, _, 13, 12, _, 6, _]],
  尾: [[-2, _, -2, -2, _, -2, _, 1, 1, _, 1, 1, 6, 6, 7, 6]],
};
const M = { lv: 0, step: 0, next: 0, sec: null, wild: 0, bend: 1, den: 0, rej: 0, tired: 0, sick: 0, rush: 0, gulp: 0, weak: 0, clip: {}, howls: [], beats: [], siren: -999, on: false, g: null, amb: null, hit: 0, played: {} };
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
  c = ctx; buf = b; room = rm; bus = to; { const w = c.createWaveShaper(), q = new Float32Array(2048); for (let i = 0; i < 2048; i++) { const x = (i / 1023.5 - 1) * 2, v = Math.abs(x); q[i] = Math.sign(x) * (v < .5 ? v : .5 + .28 * Math.tanh((v - .5) / .28)); } w.curve = q; w.connect(bus); M.cap = gain(.5, w); } /* 配乐自己封顶在 .78：再乱也不会触发总压限、把刀声压下去 */ M.hole = gain(1, M.cap); M.g = gain(0, M.hole); M.lp = c.createBiquadFilter(); M.lp.type = 'lowpass'; M.lp.frequency.value = 9000; M.lp.connect(M.g); M.duck = gain(1, M.lp);
  const k = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; k[i] = Math.tanh(x * 4.5); } const dist = (v, to) => { const w = c.createWaveShaper(); w.curve = k; w.oversample = '2x'; w.connect(gain(v, to)); return w; }; M.bassAmp = gain(1, M.duck); M.kickAmp = gain(1, M.duck); /* 轻重加在失真后面：失真会把轻的压成一样响 */
  M.bass = c.createBiquadFilter(); M.bass.type = 'lowpass'; M.bass.frequency.value = 300; M.bass.Q.value = 5; M.bass.connect(dist(.36, M.bassAmp)); M.kick = dist(.70, M.kickAmp); M.metal = gain(.60, M.duck); M.metal.connect(gain(.35, room));
  // 压碎层：鼓和低音另过一道更重的失真。怪越密、身体越糟，混进来越多。吵靠它，不靠把音量推高，刀声才不会被盖住
  { const w = c.createWaveShaper(), q = new Float32Array(1024), pre = c.createBiquadFilter(); for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; q[i] = Math.round(Math.tanh(x * 14) * 5) / 5; } w.curve = q; pre.type = 'highpass'; pre.frequency.value = 160; M.crush = gain(0, M.duck); const hp = c.createBiquadFilter(); hp.type = 'lowpass'; hp.frequency.value = 5200; for (const g of [M.bassAmp, M.kickAmp, M.metal]) g.connect(pre); pre.connect(w).connect(hp).connect(M.crush); }
  // 远处：嘶吼和警报都走这里，大半是回响，只留一点直达声
  M.far = gain(1, M.lp); { const w = gain(1.1, room), dry = M.far; dry.gain.value = .28; M.far = c.createGain(); M.far.connect(dry); M.farWet = gain(0, w); M.far.connect(M.farWet); }
  // 怪群的低吼：一团湿的低频噪声，忽近忽远
  M.mob = gain(0, M.duck); { const w = loop('bandpass', 260, 2.2, .5, .9, M.mob); lfo(.9, 110, w.b.frequency); lfo(3.7, .4, w.g.gain); }
  // 底下一直在的那层：两把走音的锯齿，互相打架
  M.saws = []; M.pad = gain(0, M.duck); { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 190; f.Q.value = 3; f.connect(M.pad); lfo(.07, 90, f.frequency); for (const [h, v] of [[D, .5], [D * 1.012, .5], [D * 2.12, .16], [D * 1.5, .1]]) M.saws.push(drone(h, 'sawtooth', v, f)); }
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
// den 身边的怪有多密；rej 排异、tired 疲劳、sick 败血、rush 肾上腺素、gulp 场地被肉吞了几成，都是 0–1
export function update(dt, lv, o) {
  if (!c || c.state !== 'running' && !c.startRendering) return; /* 离线渲染时也能跑，方便量响度 */ const t = c.currentTime; for (const k of ['den', 'rej', 'tired', 'sick', 'rush', 'gulp', 'weak']) M[k] += ((o[k] || 0) - M[k]) * (1 - Math.exp(-dt * (k === 'rush' ? 6 : 1.8))); M.on = lv > 0 && o.mv > 0 && !o.mute; if (lv > 0) lv = Math.min(1, lv + .12 * M.rej + .22 * M.rush + .12 * M.sick + .10 * M.tired); M.lv += (lv - M.lv) * (1 - Math.exp(-dt * (lv > M.lv ? 1.1 : .35))); const L = M.lv, sm = (p, v, k = .25) => p.setTargetAtTime(v, t, k), up = (a, b) => Math.max(0, Math.min(1, (L - a) / (b - a)));
  sm(M.g.gain, o.mute ? 0 : o.mv * .61 * (1 + .16 * M.den + .08 * Math.max(M.rej, M.sick, M.rush)), o.mute ? .05 : .4); sm(M.lp.frequency, (9000 * (1 - o.rot) ** 2 + 240) * (1 - .8 * o.weak) * (1 - .6 * M.gulp) * (1 - .35 * M.tired), .2);
  STEP = PACE * (1 + .22 * M.tired) / (1 + .15 * M.rush); /* 败血：音准往下烂，还慢慢晃；排异：各走各的调 */ M.bend = 2 ** ((-1.4 * M.sick + 2 * M.rush + (M.sick + .5 * M.rej) * .5 * Math.sin(t * 1.3)) / 12); sm(M.crush.gain, up(.2, .5) * Math.min(.34, .20 * M.den + .12 * M.rej + .10 * M.sick + .12 * M.rush + .08 * M.tired), .4); sm(M.farWet.gain, o.mute ? 0 : o.mv * .75, .2); sm(M.mob.gain, .55 * M.den ** 1.3 + .2 * M.gulp, .5); [...M.saws, ...M.str].forEach((w, i) => sm(w.detune, (i % 2 ? 1 : -1) * (70 + 25 * i) * M.rej * Math.sin(t * (.4 + .17 * i)) - 140 * M.sick + 200 * M.rush, .3));
  sm(M.pad.gain, .20 + .16 * up(0, .6)); sm(M.bass.frequency, 170 + 900 * up(.25, 1)); sm(M.high.gain, .17 * up(.62, 1) + .10 * o.rot); M.str.forEach((s, i) => sm(s.frequency, [587, 622, 659, 698][i] * (1 + .5 * up(.7, 1) - .1 * o.rot), 1.5));
  sm(M.amb.gain, o.mute ? .06 : o.av * .9, o.mute ? .08 : .5); M.place.forEach((g, i) => sm(g.gain, o.air[i], .6)); sm(M.flesh.gain, o.flesh * .34);
  if ((M.t -= dt) <= 0) { M.t = rnd(2.2, 6.5); if (o.av > 0 && !o.mute) { let u = Math.random() * o.air.reduce((a, b) => a + b, 0), k = o.air.findIndex(w => (u -= w) <= 0); if (k < 0) k = 0; SPOT[k](t + .02); mark('spot' + k); } }
  // 排拍子：提前 0.15 秒排好，掉帧也不会乱
  if (M.next < t) { M.next = t + .05; } while (M.next < t + .15) { beat(M.next, M.step, up); M.next += STEP; M.step++; }
}
const vel = (row, s) => { const v = row.charCodeAt(s) - 48; return v > 0 && v < 10 ? (v / 9) ** 2 : 0; };
// 换段：不连着两段一样；危险越高，能选的越多，也越少回到「拖」
function section(L) {
  const old = M.sec?.g, able = GROOVE.filter(g => L >= g.from && g !== old && !(g.from === 0 && L > .7 && Math.random() < .75)), g = able.length ? pick(able) : old || GROOVE[0];
  mark('段' + g.id); return { g, riff: ['A', 'A', 'B', 'C'].filter(k => k !== M.sec?.riff || Math.random() < .3)[Math.random() * 3 | 0] || 'A', poly: pick([5, 7, 11]), at: M.step, tail: pick(['滚', '空', '三连', '卡']) };
}
const boom = (t, v) => { M.kickAmp.gain.setTargetAtTime(Math.min(1.25, .25 + v), t - .004, .002); osc(t, 170, 40, .95 * v, .19, M.kick); noise(t, 3200, 1, .2 * v, .012, M.kick); };
const snare = (t, v, p = 1) => { noise(t, 1700 * p, .8, .8 * v, .05 + .1 * v, M.metal); if (v > .3) osc(t, 210 * p, 120 * p, .4 * v, .09, M.metal, 'triangle'); };
// 一声远处的嘶吼。back：倒着放（排异时）
const flip = b => { const r = c.createBuffer(1, b.length, b.sampleRate), q = r.getChannelData(0), z = b.getChannelData(0); for (let i = 0; i < q.length; i++) q[i] = z[q.length - 1 - i]; return r; };
function howl(t, v, back) {
  const L = M.howls.filter(k => M.clip[k]); if (!L.length) return; const k = pick(L), s = c.createBufferSource(), f = c.createBiquadFilter(), g = gain(1.5 * v, M.far); s.buffer = back ? (M.back ||= {})[k] ||= flip(M.clip[k]) : M.clip[k]; s.playbackRate.value = rnd(.42, .72); f.type = 'lowpass'; f.frequency.value = 1100; f.Q.value = 1.5; s.connect(f).connect(g); s.start(t); mark(back ? '倒吼' : '嘶吼');
}
// 警报的一声：两个走音的方波顶上去再塌下来，高低轮流
const siren = (t, d, low) => { const f = low ? 415 : 587, b = c.createBiquadFilter(), g = c.createGain(); b.type = 'bandpass'; b.frequency.value = 620; b.Q.value = 1.1; g.gain.setValueAtTime(1e-4, t); g.gain.linearRampToValueAtTime(.42, t + d * .35); g.gain.setValueAtTime(.42, t + d * .7); g.gain.linearRampToValueAtTime(1e-4, t + d); b.connect(g).connect(M.far); for (const q of [1, 1.013]) { const o = c.createOscillator(); o.type = 'square'; o.frequency.setValueAtTime(f * .72 * q, t); o.frequency.linearRampToValueAtTime(f * q, t + d * .3); o.frequency.setValueAtTime(f * q, t + d * .7); o.frequency.linearRampToValueAtTime(f * .8 * q, t + d); o.connect(b); o.start(t); o.stop(t + d + .02); } };
// 心跳响的那一刻返回 true，屏幕跟着搏动；配乐没在响时返回 null，由画面自己计时
export const thump = () => { if (!M.on || !c || c.state !== 'running' || Math.max(M.weak * 1.2, M.tired, .85 * M.rush) < .1) { M.beats.length = 0; return null; } let hit = false; while (M.beats.length && M.beats[0] <= c.currentTime) { M.beats.shift(); hit = true; } return hit; };
// 卡带：整首曲子按三十二分音符一开一合，像机器咬住了
const chop = (t, n, d) => { const g = M.duck.gain; for (let i = 0; i < n; i++) { g.setValueAtTime(1, t + i * d); g.setValueAtTime(.06, t + (i + .55) * d); } g.setValueAtTime(1, t + n * d); mark('卡带'); };
function beat(t0, n, up) {
  const L = M.lv, s = n % 16, k = up(.16, .3), b = up(.24, .42), m = up(.42, .65), x = up(.72, .95), mad = k * Math.min(1.6, up(.45, 1) + .5 * M.den + .4 * M.rej + .35 * M.sick + .3 * M.rush), den = M.den * k;
  if (!M.sec || n - M.sec.at >= 128 || s === 0 && L > .6 && M.sec.g.from === 0 && (n - M.sec.at) % 64 === 0) { M.sec = section(L); M.wild = 0; if (m > 0) { noise(t0, 5200, .5, .34 * m, 1.1, M.metal, 'highpass'); osc(t0, 95, 30, .8 * m, .7, M.kick); } }
  const S = M.sec, bar = (n - S.at) / 16 | 0, g = S.g, alt = bar % 2, fill = bar === 7 && s >= 8 && k > 0 ? S.tail : '';
  // 摇摆：每两步的后一步晚一点点；军鼓再拖后几毫秒。越危险越往前赶
  const t = t0 + (s % 2 ? STEP * (.17 - .07 * x) : 0), late = .006 - .006 * x + .030 * M.tired, hum = () => rnd(0, .004);
  // 心跳：残血、疲劳、肾上腺素时都有，咚、哒两下，踩在鼓点上。平时四拍两次，残血很重或肾上腺素时每拍一次
  const heart = Math.min(1, Math.max(M.weak * 1.2, M.tired, .85 * M.rush)), fast = M.rush > .4 || M.weak > .55 ? 4 : 8;
  if (heart > .08 && n % fast === 0) { const a = .30 + .42 * heart; for (const [d, f, v] of [[0, 66, 1], [fast === 4 ? 1.4 : 2.2, 54, .72]]) { const u = t0 + d * STEP; osc(u, f * 1.5, f * .6, a * v, .19, M.lp, 'sine', .010); osc(u, f * 3, f * 1.4, .22 * a * v, .07, M.lp, 'triangle', .004); } M.beats.push(t0); mark('心跳'); }
  // 怪群的嘶吼：真实录音放慢压低，只走回响，听起来在远处。不用出手前那种叫声，免得和真的预警混在一起
  if (M.den > .12 && s % 4 === 0 && Math.random() < .03 + .19 * M.den) howl(t, .35 + .65 * M.den, M.rej > .35 && Math.random() < .5);
  // 警报：最危险时，隔着墙响四小节，再停二十多小节。音高压在九百赫兹以下，让开刀声和受击预警
  if (s === 0 && n - M.siren > 416 && (L > .84 && M.den > .45 || M.weak > .6)) { M.siren = n; mark('警报'); } if (n - M.siren < 64 && s % 8 === 0) siren(t0, STEP * 7, (n >> 3) % 2);
  // 底下的脉搏：还没打起来时就有，很轻，让前期也有步子
  { const v = vel('7.....4...5.....', s) * up(.05, .14) * (1 - .8 * k) * (1 - heart); if (v > 0) { osc(t, 82, 44, .42 * v, .24, M.duck, 'sine', .006); mark('脉搏'); } if (vel(alt ? '...3......5..2..' : '...3......4.....', s) && L > .08) noise(t, rnd(2600, 3400), 9, .05 * (1 - .5 * k), .05, M.metal); }
  const quiet = fill === '空' && s >= 12; // 收尾留一口气，下一小节整个砸下来
  if (k > 0 && !quiet) { let v = vel(g.k[alt], s); if (M.rush > .4 && s % 4 === 0) v = Math.max(v, .8); if (!v && s % 2 === 0 && Math.random() < .30 * den) v = .32; /* 怪密：空的地方也被踩满 */ if (v && s && Math.random() < .35 * M.tired) v = 0; /* 疲劳：漏拍 */ if (v > 0 && !(fill === '滚' || fill === '三连')) { boom(t, v * (.5 + .5 * k) * (s ? .92 : 1.25)); /* 第一拍最重：再乱也找得到落脚的地方 */ const d = v > .55 ? .50 - .16 * x : .82; M.duck.gain.setTargetAtTime(d, t, .004); M.duck.gain.setTargetAtTime(1, t + .05, .055); mark('kick'); } }
  { const R = bar % 4 === 3 ? RIFF.尾 : RIFF[S.riff]; let r = R[bar % R.length][s]; if (r !== null && mad > 0 && Math.random() < .10 * mad + .22 * M.rej) r = pick([r + 12, 1, 6, 13]); /* 偶尔咬错一个音 */ if (b > 0 && r !== null && !quiet) { const hit = vel(g.k[alt], s) > 0, v = .55 * b * (hit ? 1 : .7), f = semi(r), long = R[bar % R.length][(s + 1) % 16] === null ? 1.7 : 1; osc(t, f * 2 * (hit ? 1.06 : 1), f * 2, v, STEP * 1.1 * long, M.bass, 'sawtooth'); osc(t, f, f, v, STEP * 1.2 * long, M.bass, 'square'); M.bassAmp.gain.setTargetAtTime(s === 0 ? 1.45 : hit ? 1.15 : s % 4 === 0 ? .75 : .38, t, .006); mark('bass'); } }
  if (m > 0) {
    if (!quiet && !fill) { const v = vel(g.s[alt], s); if (v > 0) { snare(t + late + hum(), v * m * (v > .5 ? 1.25 : 1)); mark(v > .5 ? 'snare' : '鬼音'); if (v > .5 && M.sick > .2) { snare(t + .045 + rnd(0, .02), .7 * v * m * M.sick, .72); mark('重影'); } } }
    { const v = vel(g.h[alt], s); if (v > 0 && !quiet) noise(t + hum(), 8200, 1.5, .24 * v * m, s % 8 === 6 ? .07 : .026, M.metal); }
    // 五步、七步或十一步一轮的铁声：和四拍对不齐，每次落的地方都不同
    if ((n - S.at) % S.poly === 0 && !quiet) { const u = 1 + .19 * ((n - S.at) / S.poly % 3 | 0); for (const f of [1, 1.47, 2.09]) osc(t, 311 * f * u, 309 * f * u, .075 * m, .16, M.metal, 'square'); mark('铁'); }
  }
  if (!quiet && k > 0) {
    // 怪密：三十二分音符的碎铁，加第二层对不齐的铁声；肾上腺素：碎铁不停
    const rat = Math.max(den > .35 ? den : 0, M.rush); if (rat > 0 && Math.random() < .25 + .6 * rat) { noise(t, 7400, 2.5, .12 * rat, .02, M.metal); noise(t + STEP / 2, 8800, 2.5, .10 * rat, .016, M.metal); mark('碎铁'); }
    if (den > .5 && (n - S.at) % (S.poly + 2) === 0) { for (const f of [1, 1.41]) osc(t, 196 * f, 188 * f, .10 * den, .22, M.metal, 'square'); mark('铁二'); }
    // 排异、场地长肉：湿的一咕噜，落在反拍上
    const wet = Math.max(M.rej, .8 * M.gulp); if (wet > .1 && (s % 8 === 3 || s === 14) && Math.random() < .4 + .6 * wet) { noise(t, rnd(240, 420), 8, 1.1 * wet, .13, M.duck, 'lowpass', .012, rnd(700, 1300)); mark('湿'); }
    // 排异：高处突然撕一下
    if (M.rej > .3 && s === 10 && Math.random() < .5 * M.rej) { noise(t, 900, 4, .5 * M.rej, .28, M.metal, 'bandpass', .03, 4200); mark('撕'); }
  }
  if (x > 0 && s % 2 && !quiet) noise(t, 9800, 2, .11 * x, .018, M.metal);
  // 收尾八步：滚、三连、卡、空，四种轮着来
  if (fill && m > 0) { const q = (s - 8) / 8;
    if (fill === '滚') { snare(t0, (.35 + .65 * q) * m, 1 + .5 * q); if (s >= 12) snare(t0 + STEP / 2, (.3 + .5 * q) * m, 1.1 + .5 * q); if (s % 4 === 0) boom(t0, .8); mark('fill'); }
    if (fill === '三连' && s === 8) { for (let i = 0; i < 6; i++) { const u = t0 + i * STEP * 8 / 6; i % 3 ? snare(u, (.45 + .09 * i) * m, .8 + .08 * i) : boom(u, .95); } mark('fill'); }
    if (fill === '卡' && s === 8) { snare(t0, m); chop(t0, 16, STEP / 2); mark('fill'); }
    if (fill === '空' && s === 12) { noise(t0, 600, .7, .5 * m, STEP * .4, M.metal, 'bandpass', STEP * 3.4, 6000); mark('fill'); } }
  // 失控：越危险越常见。每小节最多一次，隔着至少一小节，不会糊成一片
  if (mad > 0 && s % 4 === 2 && !fill && n - M.wild > 28 - 18 * Math.min(1, M.den + .4 * M.rej) && Math.random() < .16 * mad) { M.wild = n; const w = Math.random();
    if (w < .34) chop(t0, 8, STEP / 2);
    else if (w < .7) { const f = semi(pick([25, 30, 37])) * 2, d = rnd(.2, .5); for (const q of [1, 1.06, 1.41]) osc(t, f * q, f * q * pick([.5, .8, 1.5]), .10 * mad, d, M.metal, 'sawtooth', .01); mark('尖叫'); }
    else { for (let i = 0; i < 5; i++) snare(t0 + i * STEP * .75, (.7 - .1 * i) * mad, 1.6 - .16 * i); mark('乱拍'); } }
}

// 有要紧的声音时，配乐让开一下：压到 v，d 秒后回来
export const yieldTo = (v, d) => { if (!M.hole) return; const g = M.hole.gain, t = c.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(v, t, .008); g.setTargetAtTime(1, t + d, .12); };
