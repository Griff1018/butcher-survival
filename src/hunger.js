// 饥饿反应：吃过八件器官以后，身体开始要肉。太久没吃就严重疲劳一阵，然后自己缓过来。吃得越多，饿得越快
export const EATEN = 8, FULLFOR = 40, WARN = 10, TIRED = 8;
export class Hunger {
  constructor(say, play) { this.say = say; this.play = play; this.clear(); }
  clear() { this.t = this.left = this.w = 0; this.warned = false; }
  fed() { this.t = 0; this.warned = false; if (this.left > 0) { this.left = 0; this.say('饥饿已缓解', '疲劳立即解除', 2.2); } }
  get slow() { return this.w; } // 0–1：疲劳的程度，跑步、出刀、回筋都看它
  // n：一共吃过几件；hold：boss 战里没有肉可吃，先停住
  update(dt, n, hold) {
    this.w += ((this.left > 0 ? 1 : 0) - this.w) * (1 - Math.exp(-dt * 3)); if (hold) { this.left = 0; return; }
    if (this.left > 0) { if ((this.left -= dt) <= 0) { this.t = 0; this.warned = false; this.say('体力已恢复', '', 1.6); } return; } if (n < EATEN) return;
    this.t += dt * Math.min(1.6, 1 + (n - EATEN) * .04);
    if (!this.warned && this.t > FULLFOR - WARN) { this.warned = true; this.play('gush', .5); this.say('极度饥饿', '尽快吞食血肉，否则将陷入衰竭', 3.2); }
    if (this.t > FULLFOR) { this.left = TIRED; this.play('gush', .8); this.say('恶病质', '移动与出刀速度降低。吞食一块血肉即可解除', 3.6); }
  }
}
