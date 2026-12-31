// 音效片段：不是用振荡器现场哔一声，而是按材质把声音算成立体声片段。金属是几十个不成调、各自衰减的共振；肉和骨头是上百粒细碎的湿响和断裂；风声是扫过的噪声。
// 每种四个版本轮着放，再加一点音高变化，所以连着听也不重样。第一次用到才算，载入后在菜单里分批先算好。
const SR = 48000, VARS = 4, { sin, exp, PI, random, tanh, abs, max, min, floor } = Math, R = (a, b) => a + random() * (b - a);
class Clip {
  constructor(sec) { this.n = sec * SR | 0; this.c = [new Float32Array(this.n), new Float32Array(this.n)]; }
  // 噪声扫频。f0→f1 频率，v 音量，a 起音，d 衰减，q 越大越尖；mode 0 低通 1 带通 2 高通。左右各用各的噪声，才有宽度
  air(t, f0, f1, v, a, d, q = .8, mode = 1, wide = .7) {
    const s = t * SR | 0, n = min(this.n - s, (a + d * 5) * SR | 0), k = 1 / q, L = Math.log(f1 / f0), T = a + d * 2.2; let l0 = 0, b0 = 0, l1 = 0, b1 = 0, g = 0, h = 0;
    for (let i = 0; i < n; i++) { const u = i / SR; if (!(i & 15)) { g = Math.tan(PI * min(.45, f0 * exp(L * min(1, u / T)) / SR)); h = 1 / (1 + g * (g + k)); } const e = v * (u < a ? u / a : exp(-(u - a) / d)), m = random() * 2 - 1, x = m, y = m * (1 - wide) + (random() * 2 - 1) * wide;
      const v1 = h * (b0 + g * (x - l0)), v2 = l0 + g * v1; b0 = 2 * v1 - b0; l0 = 2 * v2 - l0; const w1 = h * (b1 + g * (y - l1)), w2 = l1 + g * w1; b1 = 2 * w1 - b1; l1 = 2 * w2 - l1;
      this.c[0][s + i] += e * (mode === 1 ? v1 * k : mode ? x - k * v1 - v2 : v2); this.c[1][s + i] += e * (mode === 1 ? w1 * k : mode ? y - k * w1 - w2 : w2); } return this;
  }
  // 金属：n 个共振，频率按板子的规律散开再打乱，越高的死得越快；每个在左右的位置不同
  metal(t, f, n, v, d, stretch = 1.5, dull = 1) {
    const s = t * SR | 0; for (let j = 0; j < n; j++) { const F = f * (1 + j) ** stretch * R(.93, 1.07); if (F > 17000) break; const D = d * R(.6, 1.3) / (1 + F / 5200 * dull), A = v * R(.35, 1) / (1 + j * .16), p = R(.2, .8), w = 2 * PI * F / SR, k = exp(-1 / (D * SR)), m = min(this.n - s, D * 7 * SR | 0), c2 = 2 * Math.cos(w) * k, r2 = k * k; let y1 = 0, y2 = -sin(w) * A; for (let i = 0; i < m; i++) { const y = c2 * y1 - r2 * y2, at = min(1, i / 24); y2 = y1; y1 = y; this.c[0][s + i] += y * (1 - p) * at; this.c[1][s + i] += y * p * at; } } return this;
  }
  // 碎粒：dur 秒里撒 n 粒，每粒是一小段共振的噪声。湿的 up 大于 1（往上挑），干的小于 1（往下掉）；front 越大越挤在开头
  grains(t, dur, n, lo, hi, v, d, q = 4, up = .6, front = 1.6) { for (let i = 0; i < n; i++) { const x = random() ** front, f = lo * (hi / lo) ** random(); this.air(t + x * dur, f, f * up, v * R(.3, 1) * (1 - .6 * x), .0008, d * R(.5, 1.5), q, 1, R(.3, 1)); } return this; }
  // 有重量的一下：低频只留一点，主要靠三四百赫兹的「磕」——低音太多笔记本喇叭放不出来，还会把总压缩器顶住，听起来又闷又慢
  body(t, f0, f1, v, d) { const s = t * SR | 0, n = min(this.n - s, d * 6 * SR | 0); let p = 0, q = 0, l = 0; for (let i = 0; i < n; i++) { const u = i / SR, f = f1 + (f0 - f1) * exp(-u / (d * .28)); p += 2 * PI * f / SR; q += 2 * PI * f * 2.7 / SR; l += (random() * 2 - 1 - l) * .09; const a = min(1, u / .0012), y = v * a * (tanh((sin(p) + l) * 1.6) * .42 * exp(-u / (d * .75)) + (sin(q) * .5 + l * 1.5) * .75 * exp(-u / (d * .45))); this.c[0][s + i] += y; this.c[1][s + i] += y; } return this; }
  // 收尾：切掉 60 赫兹以下，轻微过载粘在一起；响度按最响的 50 毫秒、只算 150 赫兹以上（耳朵和小喇叭真正听得到的部分）对齐，头尾淡掉
  end(level, drive = 1.2) {
    let pk = 0; for (const c of this.c) { let l = 0; for (let i = 0; i < this.n; i++) { l += (c[i] - l) * .0078; c[i] -= l; pk = max(pk, abs(c[i])); } } const g = drive / (pk || 1), W = SR * .05 | 0, F = min(this.n, 900); let top = 0;
    for (const c of this.c) { let l = 0, m = 0, e = 0; const q = new Float32Array(this.n); for (let i = 0; i < this.n; i++) { c[i] = tanh(c[i] * g); l += (c[i] - l) * .0195; const x = c[i] - l; m += (x - m) * .0195; q[i] = (x - m) ** 2; e += q[i] - (i >= W ? q[i - W] : 0); top = max(top, e / W); } }
    const k = min(level / (Math.sqrt(top) || 1), .98); for (const c of this.c) for (let i = 0; i < this.n; i++) c[i] *= k * (i > this.n - F ? (this.n - i) / F : 1); return this;
  }
}
const C = s => new Clip(s);
export const MAKE = {
  edge: () => C(.20).air(0, 9500, 5200, 1, .0006, .010, .7, 2).grains(.001, .035, 9, 2600, 8800, .8, .004, 5, .6).air(.004, 5200, 1700, .7, .001, .022, 1.2).end(.18),
  rip: () => C(.55).grains(0, .24, 46, 700, 5200, .8, .008, 5, 1.5, 1.1).air(0, 2600, 700, .7, .006, .09, .9).grains(.05, .32, 16, 280, 900, .8, .018, 7, 1.9, 1.2).end(.13),
  ring: () => C(.8).air(0, 11000, 5000, 1.6, .0004, .010, .7, 2).metal(0, 1340, 26, .42, .035, .9, .5).metal(0, 1410, 22, .16, .20, .92).metal(.002, 2870, 12, .12, .12, .7).body(0, 210, 80, .8, .04).end(.30, 4),
  clang: () => C(1.4).air(0, 12000, 4200, 2, .0004, .014, .7, 2).metal(0, 930, 34, .60, .040, .95, .5).metal(0, 870, 30, .15, .42, .98, .8).metal(.002, 2210, 16, .12, .28, .75, .7).grains(.01, .16, 14, 4200, 11000, .3, .004, 6, .8).body(0, 190, 60, 1.4, .06).air(0, 900, 260, .8, .001, .06, .8).end(.44, 4.5),
  iron: () => C(.5).air(0, 7000, 2400, 1, .0005, .010, .8).metal(0, 390, 24, .40, .085, 1.1, 1.4).body(0, 240, 110, .6, .03).grains(.01, .07, 7, 2400, 6000, .3, .004, 6).end(.12),
  forge: () => C(1.1).air(0, 9000, 3800, .8, .001, .02, .8, 2).metal(0, 610, 26, .30, .34, .95, 1).grains(.0, .30, 34, 4200, 12500, .30, .005, 7, .9, 1).body(0, 170, 62, .6, .06).air(.03, 5200, 1500, .35, .05, .16, .9).end(.12),
  gate: () => { const c = C(2.0).air(0, 130, 230, 1, .12, .5, 1.4, 0).air(.05, 900, 1700, .35, .2, .45, 1.6); for (let i = 0; i < 26; i++) { const t = .06 + i * .062 + R(-.012, .012); c.metal(t, R(240, 420), 9, .06, .05, 1.2, 1.5).air(t, 3200, 1400, .22, .0006, .010, 1.2); } return c.metal(.1, 118, 16, .06, .7, 1.25, 1).body(1.62, 120, 38, 1.3, .12).air(1.62, 2600, 260, .9, .001, .09, .7).end(.13); },
  stab: () => C(1.2).air(0, 8200, 2000, 1, .0006, .02, .8).metal(0, 480, 26, .26, .34, .72, .9).grains(.0, .14, 20, 800, 4200, .5, .008, 5, 1.4).body(0, 150, 44, 1, .10).air(.02, 700, 180, .6, .01, .25, 1).end(.14),
  slam: () => C(1.0).body(0, 135, 30, 1.4, .16).air(0, 6800, 420, 1.1, .0006, .05, .7).air(.01, 520, 90, .9, .004, .20, .8, 0).grains(.02, .5, 44, 1100, 6200, .42, .006, 4, .65, 1.8).metal(0, 95, 10, .10, .16, 1.3, 1.6).end(.23),
  lop: () => C(.36).air(0, 7500, 2600, 1.8, .0004, .011, .7, 2).grains(0, .07, 26, 1800, 7800, 1.7, .006, 6, .6, 1.5).body(0, 340, 96, .7, .026).grains(.03, .16, 11, 380, 1300, .6, .014, 6, 1.7).end(.24),
  skid: () => C(.34).air(0, 3400, 900, .8, .006, .06, 1.3).grains(0, .16, 26, 1800, 6800, .4, .005, 5, .8, 1).end(.05),
  grow: () => C(.5).grains(0, .26, 40, 320, 2200, .9, .014, 7, 1.9, 1).air(0, 480, 1500, .5, .05, .07, 2).grains(.02, .2, 9, 1500, 4800, .5, .005, 6, .6, 1).end(.08),
  blast: () => C(.6).air(0, 14000, 6000, 1.5, .0002, .006, .7, 2).air(.001, 6500, 1300, 1.1, .0004, .030, .7).grains(.01, .30, 30, 2200, 9000, .35, .004, 5, .7, 1.8).air(.02, 2600, 700, .35, .01, .16, .8).end(.16),
  sweep: () => C(.75).air(0, 700, 8800, 1, .07, .06, .9).air(.03, 5200, 13000, .55, .05, .07, 1.2).metal(.09, 2300, 14, .05, .28, .8, .9).air(.05, 240, 90, .9, .02, .14, .9, 0).end(.15),
};
const store = {}, last = {};
const make = (c, n) => { const L = store[n] ||= []; const q = MAKE[n](), b = c.createBuffer(2, q.n, SR); b.copyToChannel(q.c[0], 0); b.copyToChannel(q.c[1], 1); L.push(b); return b; };
// 菜单停着的时候一次算一片，不卡画面
export const brew = c => { const L = Object.keys(MAKE).flatMap(n => Array(VARS).fill(n)).sort(() => random() - .5); const go = () => { const t = performance.now(); while (L.length && performance.now() - t < 5) { const n = L.pop(); if ((store[n]?.length || 0) < VARS) make(c, n); } if (L.length) setTimeout(go, 30); }; setTimeout(go, 30); };
// 放一片：不连着放同一个版本
export const foley = (c, n, to, v = 1, rate = 1, at = 0) => { const L = store[n]?.length ? store[n] : (make(c, n), store[n]); let i = random() * L.length | 0; if (L.length > 1 && i === last[n]) i = (i + 1) % L.length; last[n] = i; const s = c.createBufferSource(), g = c.createGain(); s.buffer = L[i]; s.playbackRate.value = rate * R(.95, 1.05); g.gain.value = v * R(.9, 1.08); s.connect(g).connect(to); s.start(c.currentTime + at); };
