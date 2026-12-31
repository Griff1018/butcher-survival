// 屠夫自己的声音：笑、怪叫、喉咙里的响动。身上缝的怪物组织越多，出声越勤，越不像人。
// 录音在 assets/voice（tools/voice.py 混出来的）：g 轻笑、l 大笑、m 两张嘴一起笑、s 凄厉尖笑、t 喉音、h 挨打、d 断气。
import { utter, mouth } from './sound.js';
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), N = { g: 3, l: 3, m: 4, s: 4, t: 4, h: 3, d: 1 };
export class Voice {
  constructor() { this.last = {}; this.said = {}; this.clear(); }
  clear() { this.wait = 3.5; this.till = this.pri = this.sore = this.cor = 0; this.was = null; this.t = 0; }
  // 张多大嘴，0–1，跟着真实的音量走
  get open() { return this.t < this.till ? mouth() : 0; }
  // 按被改造的程度挑一种笑：没缝东西时只有轻笑，缝满了几乎全是尖叫
  kind(up = 0) { const c = clamp(this.cor + up, 0, 1), W = { g: Math.max(0, 1 - 2.2 * c), l: Math.max(0, 1 - Math.abs(c - .35) * 3), m: Math.max(0, 1 - Math.abs(c - .65) * 2.6), s: Math.max(0, (c - .5) * 2.6) }; let r = Math.random() * Object.values(W).reduce((a, b) => a + b); for (const k in W) if ((r -= W[k]) <= 0) return k; return 'l'; }
  // pri：0 自己冒出来的，1 杀出来的，2 处决、缝合、挨打，3 断气。低的不打断高的，同级也不抢
  say(k, pri = 0, vol = 1) {
    if (this.t < this.till && pri <= this.pri) return false; let i = Math.random() * N[k] | 0; if (N[k] > 1 && i === this.last[k]) i = (i + 1) % N[k]; const c = this.cor, s = utter(k + i, { rate: (1.03 - .10 * c) * (1 + (Math.random() - .5) * (.08 + .16 * c)), vol: vol * (.62 + .38 * c), twin: k !== 'h' && Math.random() < c * 1.1 - .25 ? .45 + .4 * c : 0 }); if (!s) return false;
    this.last[k] = i; this.said[k] = (this.said[k] || 0) + 1; this.till = this.t + s; this.pri = pri; this.wait = Math.max(this.wait, s + this.gap()); return true;
  }
  gap() { return (3.2 + 17 * (1 - this.cor) ** 1.7) * (.65 + .7 * Math.random()); } // 平均：没缝 20 秒一次，缝满 3 秒多一次
  // s：live 在玩、quiet 该安静、limbs 缝了几处、lv 等级合计、kills、rank 连杀档、hp、exec 正在处决、won 刚弹开、dead
  update(dt, s) {
    this.t += dt; const w = this.was; this.was = s; this.sore -= dt; this.cor += (clamp(s.limbs / 7, 0, 1) * .7 + clamp(s.lv / 18, 0, 1) * .3 - this.cor) * Math.min(1, dt * 3); if (!w) return;
    if (s.dead && !w.dead) return void this.say('d', 3, 1.15); if (!s.live || s.quiet) return;
    if (s.limbs > w.limbs || s.lv > w.lv) this.say(s.limbs > 3 ? 's' : 'm', 2, 1.1); // 血肉长进身体里的那一下
    else if (s.hp < w.hp - 3 && this.sore <= 0) { this.sore = 1.6; this.say('h', 2, .9); }
    else if (s.exec && !w.exec) this.say(this.kind(.22), 2, 1.05);
    else if (s.rank > w.rank && s.rank > 0) this.say(this.kind(.12 * s.rank), 1);
    else if (s.won && !w.won) Math.random() < .4 && this.say('g', 1, .9);
    else if (s.kills > w.kills && Math.random() < .03 + .09 * this.cor) this.say(this.kind(.1), 1);
    if ((this.wait -= dt) <= 0) { this.wait = this.gap(); this.say(Math.random() < .34 ? 't' : this.kind(), 0, .8); }
  }
}
