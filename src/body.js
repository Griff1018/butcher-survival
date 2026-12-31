// 身体自己的反应，三种：
//  败血　　坏死的手脚太久不清创，毒往全身走，慢慢掉血（掉到三成五就停，不会直接死）
//  肾上腺素　快死的时候冲上来一阵：跑得更快、出刀更快。隔一段时间才有下一次
//  嵌合　　缝上四种不同怪的肉，身体开始互相撕扯：每宰够一批怪，骨刺从身上炸出来。代价是排异更重
export const ROT = 25, SURGE = 6, REST = 45, KINDS = 4;
export class Body {
  constructor(o) { Object.assign(this, o); this.clear(); } // o：{ say, play, thorns }
  clear() { this.rot = {}; this.sick = 0; this.left = 0; this.wait = 0; this.w = 0; this.kinds = 0; this.n = 0; this.last = 0; this.tick = 0; this.met = false; }
  get rush() { return this.w; } // 0–1：肾上腺素有多猛
  // hp、full：现在的血和上限；on：缝着的器官；kills：一共宰了几只。返回这一帧要扣的血
  update(dt, hp, full, on, kills) {
    let worst = 0; for (const s in this.rot) if (!on[s]?.dead) delete this.rot[s]; for (const s in on) if (on[s].dead) worst = Math.max(worst, this.rot[s] = (this.rot[s] || 0) + dt);
    const was = this.sick, ill = worst > ROT; this.sick += ((ill ? 1 : 0) - this.sick) * (1 - Math.exp(-dt * 1.5)); if (ill && !this.ill) { this.play('gush', .7); this.say('败血', '坏死部位引发感染，血量持续流失。割肉清创即可终止', 4); } else if (!ill && this.ill) this.say('感染已清除', '', 1.8); this.ill = ill;
    this.wait -= dt; this.left -= dt; if (hp > 0 && hp < full * .3 && this.wait <= 0) { this.wait = REST; this.left = SURGE; this.play('gush', 1); this.say('肾上腺素', '六秒内，移动与出刀速度提高', 2.4); } this.w += ((this.left > 0 ? 1 : 0) - this.w) * (1 - Math.exp(-dt * 9));
    const k = new Set(Object.values(on).filter(g => !g.dead).map(g => g.k)).size; if (k >= KINDS && !this.met) { this.met = true; this.say('嵌合', `已移植 ${KINDS} 种异体组织。宰杀累积到一定数量，体内骨刺向四周迸发`, 4); } this.kinds = k;
    const need = k >= 6 ? 8 : 12; if (k >= KINDS) { this.n += Math.max(0, kills - this.last); if (this.n >= need) { this.n = 0; this.thorns(k); } } else this.n = 0; this.last = kills;
    return ill && hp > full * .35 ? 1.6 * dt : 0;
  }
}
