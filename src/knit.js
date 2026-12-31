// 补伤：几块肉从怪身上扯下来，翻着飞到她伤的那一处，一块块拍上去、摊平、往里长。最后一块贴稳了，伤才算补上。
import * as T from 'three';
import { surface } from './world.js';
import { inst, keep } from './props.js';
import { V } from './rig.js';
const N = 24, R = (a, b) => a + Math.random() * (b - a), PRESS = .62, UP = V(0, 1, 0);
export class Knit {
  constructor(scene, gore) {
    this.gore = gore; this.list = []; const g = new T.SphereGeometry(1, 14, 10), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + .20 * Math.sin(x * 4.1 + z * 2.3) + .13 * Math.sin(y * 7 + x * 5); p.setXYZ(i, x * k, y * k * .62, z * k * (1 + .25 * x)); } g.computeVertexNormals();
    this.mesh = inst(scene, g, surface('growth'), N); this.bodies = [{ mesh: this.mesh, inst: true }]; this.o = new T.Object3D(); this.a = V(); this.q = new T.Quaternion();
  }
  clear() { this.list.length = 0; this.mesh.visible = false; }
  // from 从哪块肉上扯；goal() 伤口现在的世界坐标（她会动，每帧重问）；n 几块；wait 先等多久；done 全贴上之后
  send(from, goal, { n = 4, r = .06, wait = 0, land, done } = {}) {
    for (let i = 0; i < n; i++) { if (this.list.length >= N) break; const a = Math.random() * 6.283, d = V(Math.cos(a), R(-.6, .6), Math.sin(a)).normalize(); this.list.push({ i, from: V(from.x + R(-.18, .18), from.y + R(-.2, .25), from.z + R(-.18, .18)), side: V(R(-1, 1), R(.5, 1.1), R(-1, 1)), goal, d, r: r * R(.75, 1.25) * (i === n - 1 ? 1.25 : 1), t: -wait - i * .055, fly: R(.34, .40), q: new T.Quaternion().setFromEuler(new T.Euler(R(0, 6), R(0, 6), 0)), ax: V(R(-1, 1), R(-1, 1), R(-1, 1)).normalize(), w: R(9, 16), x: V(), land, done: i === n - 1 ? done : null, fresh: true }); }
  }
  update(dt) {
    const M = this.mesh, o = this.o; if (!this.list.length) { M.visible = false; return; } M.visible = true; keep(M); M.instanceMatrix.array.fill(0); const W = M.geometry.attributes.wasI.array;
    this.list = this.list.filter(c => { c.t += dt; if (c.on && c.t > PRESS) return false; return true; });
    this.list.forEach((c, i) => {
      if (c.t < 0) { c.fresh = true; return; } const to = this.a.copy(c.goal()).addScaledVector(c.d, .045);
      if (!c.on) { // 飞：先被扯得往外一甩，再越来越快地吸过去
        const u = Math.min(1, c.t / c.fly), k = u * u * (1.6 - .6 * u), s = Math.sin(Math.PI * Math.min(1, u * 1.15)) * (1 - u) * 1.5; if (!c.torn) { c.torn = true; this.gore.spray(c.from, V(c.side.x * .5, .8, c.side.z * .5), 12, 4, .5); }
        c.v = o.position.clone(); o.position.copy(c.from).lerp(to, k).addScaledVector(c.side, s * .55); c.v = V().copy(o.position).sub(c.x); c.x.copy(o.position); c.q.premultiply(this.q.setFromAxisAngle(c.ax, c.w * dt)); o.quaternion.copy(c.q); const e = 1 + .5 * u; o.scale.set(c.r / Math.sqrt(e), c.r / Math.sqrt(e), c.r * e);
        if ((c.drip = (c.drip || 0) - dt) <= 0) { c.drip = .03; this.gore.spray(o.position, V(0, -.2, 0), 2, 1.2, .5); }
        if (u >= 1) { c.on = true; c.t = 0; c.flat = this.q.clone().setFromUnitVectors(UP, c.d); this.gore.spray(to, V(c.d.x * .7, .3, c.d.z * .7), 14, 3.2, .7); c.land?.(c.i); c.done?.(); }
      }
      if (c.on) { // 贴：拍扁、弹一下、摊开，再往里缩，跟着那处骨头走
        const u = c.t / PRESS, b = Math.exp(-u * 7) * Math.cos(u * 26), sink = Math.min(1, Math.max(0, (u - .45) / .55)), wide = (1.25 - .35 * b) * (1 - .55 * sink * sink), thin = (.42 + .30 * b) * (1 - .9 * sink * sink); o.position.copy(c.goal()).addScaledVector(c.d, .045 - .05 * sink * sink); o.quaternion.copy(c.flat); o.scale.set(c.r * wide, c.r * thin, c.r * wide);
      }
      o.updateMatrix(); M.setMatrixAt(i, o.matrix); if (c.fresh || c.slot !== i) W.set(o.matrix.elements, i * 16); c.fresh = false; c.slot = i;
    });
  }
}
