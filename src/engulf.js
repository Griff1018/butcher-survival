// 血肉吞掉场地：在同一个场地待着，那里的肉就越长越多，人变慢、怪更难砍；离开后慢慢退掉。
// 样子由 world.js 的材质画（gulp 是每个场地长到几成），这里只管涨、退和提醒。
import { gulp } from './world.js';
const GROW = 90, FADE = 55, FROM = .4; // 待满几秒长满、离开几秒退完、长到几成才开始拖人
export class Engulf {
  constructor(say, play) { this.say = say; this.play = play; this.clear(); }
  clear() { gulp.value.fill(0); this.k = 0; this.told = 0; this.at = -99; this.zone = 0; this.full = false; }
  // grow：现在能不能长（门锁着、boss 战时不长）
  update(dt, t, zone, grow, live) {
    const G = gulp.value; for (let i = 0; i < 9; i++) if (i === zone && live) { if (grow) G[i] = Math.min(1, G[i] + dt / GROW); } else G[i] = Math.max(0, G[i] - dt / FADE);
    if (zone !== this.zone) { this.zone = zone; this.full = false; } const g = G[zone], k = Math.min(1, Math.max(0, (g - FROM) / (1 - FROM))); this.k += (k - this.k) * (1 - Math.exp(-dt * 4)); if (!live || !grow) return;
    if (g > FROM && this.told < 2 && t - this.at > 60) { this.told++; this.at = t; this.play('grow'); this.say('肉芽增生', '此地正被血肉侵占。滞留越久，移动越慢，怪物受到的伤害越低。离开后血肉逐渐消退', 4.2); }
    if (g >= .85 && !this.full) { this.full = true; this.at = t; this.play('grow'); this.play('split'); this.say('此地即将被血肉吞没', '立即转移至其他场地', 3.2); }
  }
}
