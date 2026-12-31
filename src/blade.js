// 刀的成长：只有用刀杀才涨。每涨一级伤害更高、钝得更慢，再从三种刀性里挑一种；刀的样子跟着变（锯齿真的长牙，长刃真的变长）。
import * as T from 'three';
import { surface } from './world.js';
import { J, V, ID } from './rig.js';
export const EDGE = {
  saw: { name: '锯齿', gain: '对大型怪物伤害提高。刀钝时，刀刃较少卡入骨骼' }, bleed: { name: '放血槽', gain: '命中后造成持续出血' }, long: { name: '长刃', gain: '刀身加长，攻击距离提高' },
  quick: { name: '薄刃', gain: '出刀速度提高' }, thirst: { name: '饮血', gain: '用刀宰杀时，血量回复提高' },
  gust: { name: '血气', gain: '连斩末段释放血雾剑气。等级越高，射程越远' },
};
export const TOP = 12, MAX = 3, TOOTH = 26;
const HEEL = .12, edge = x => 1.7355 + (x - HEEL) * .066; // 刀刃那条边在静止坐标里的高度
export class Blade {
  constructor(scene, her) {
    this.her = her; this.at = []; for (let i = 0; i < her.n; i++) if (her.BI[i * 4] === ID.knife && her.BW[i * 4] > .5 && her.R0[i * 3] < HEEL + .008) this.at.push(i); this.base = this.at.map(i => [her.R0[i * 3], her.R0[i * 3 + 1], her.R0[i * 3 + 2]]);
    const g = new T.ConeGeometry(.0062, .021, 4); g.rotateX(Math.PI); g.scale(1, 1, .42); g.translate(0, -.006, 0); g.setAttribute('wasI', new T.InstancedBufferAttribute(new Float32Array(TOOTH * 16), 16).setUsage(T.DynamicDrawUsage)); this.mesh = new T.InstancedMesh(g, surface('bone'), TOOTH); this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage); this.mesh.frustumCulled = false; this.mesh.visible = false; scene.add(this.mesh); this.bodies = [{ mesh: this.mesh, inst: true }]; this.m = new T.Matrix4(); this.k = new T.Matrix4(); this.p = V(); this.clear();
  }
  clear() { this.lv = this.xp = this.owe = 0; this.on = {}; this.offer = null; this.forge(); }
  has(k) { return this.on[k] || 0; }
  get dmg() { return 1 + .24 * this.lv; } get keen() { return .89 ** this.lv; } // 每级伤害 +24%，变钝的速度打 89 折
  get need() { return 8 + 6 * this.lv; }
  feed(n) { if (this.lv >= TOP) return false; this.xp += n; let up = false; while (this.lv < TOP && this.xp >= this.need) { this.xp -= this.need; this.lv++; this.owe++; up = true; } if (up) { this.roll(); this.forge(); } return up; }
  roll() { if (this.offer || !this.owe) return; const L = Object.keys(EDGE).filter(k => this.has(k) < MAX).sort(() => Math.random() - .5).slice(0, 3); this.offer = L.length ? L : null; if (!L.length) this.owe = 0; }
  pick(i) { const k = this.offer?.[i]; if (!k) return null; this.on[k] = this.has(k) + 1; this.owe--; this.offer = null; this.roll(); this.forge(); return k; }
  // 按等级重新打一遍刀身：整体略宽，长刃往外延长
  forge() { const R = this.her.R0, L = 1 + .2 * this.has('long') + .012 * this.lv, W = 1 + .035 * this.lv - .10 * this.has('quick'); this.L = L; this.at.forEach((i, n) => { const [x, y, z] = this.base[n], t = Math.min(1, Math.max(0, (HEEL - x) / .06)); R[i * 3] = HEEL + (x - HEEL) * L; R[i * 3 + 1] = y + (y - 1.752 - (x - HEEL) * .03) * (W - 1) * t; R[i * 3 + 2] = z + (x < HEEL ? (x - HEEL) * (L - 1) * -.105 : 0); }); this.W = W; this.her.edgeT.value.set(this.has('bleed') / MAX, this.has('thirst') / MAX, this.lv / TOP); }
  update() {
    const n = this.has('saw'), o = this.mesh; o.visible = n > 0; if (!n) return; const B = this.her.b.knife, W = o.geometry.attributes.wasI; W.array.set(o.instanceMatrix.array); this.k.makeRotationFromQuaternion(B.q); this.p.copy(J.knife).negate().applyQuaternion(B.q).add(B.p); this.k.setPosition(this.p).premultiply(this.her.root.matrixWorld); const c = 8 + 6 * n;
    for (let i = 0; i < TOOTH; i++) { if (i >= c) { this.m.makeScale(0, 0, 0); } else { const t = (i + .5) / c, x = HEEL - .02 - t * .29 * this.L, x0 = HEEL + (x - HEEL) / this.L, s = (.75 + .28 * n) * (1 - .45 * t) * (i % 2 ? .72 : 1.1); this.m.makeRotationZ(.45).scale(V(s, s, s)).setPosition(x, edge(x0) - .002 * this.W, .0065 + (HEEL - x) * .175).premultiply(this.k); } o.setMatrixAt(i, this.m); } if (this.fresh !== n) { W.array.set(o.instanceMatrix.array); this.fresh = n; } W.needsUpdate = o.instanceMatrix.needsUpdate = true;
  }
}
