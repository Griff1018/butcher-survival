// 血肉钩：从右手甩出去的一根筋，头上是磨尖的骨钩。这里只管长什么样；钩谁、拉谁在 main.js
import * as T from 'three';
import { surface } from './world.js';
import { limb, weld } from './gun.js';
import { J, V } from './rig.js';
const N = 30;
export const rope = () => weld([0, 2.1, 4.2].map(a => limb([0, .33, .67, 1].map(y => [Math.cos(a + y * 4.2) * .014, y - .5, Math.sin(a + y * 4.2) * .014]), t => .013 + .004 * Math.sin(t * 6.28 + a), 8, 6))); // 三股拧在一起，每节接着上一节拧
export class Hook {
  constructor(scene, her) {
    this.her = her; const inst = (g, m, n) => { g.setAttribute('wasI', new T.InstancedBufferAttribute(new Float32Array(n * 16), 16).setUsage(T.DynamicDrawUsage)); const o = new T.InstancedMesh(g, m, n); o.instanceMatrix.setUsage(T.DynamicDrawUsage); o.frustumCulled = false; o.castShadow = o.receiveShadow = true; o.visible = false; scene.add(o); return o; };
    const cord = rope();
    const claw = weld([limb([[0, -.14, 0], [0, .04, 0], [.01, .17, 0], [.09, .27, 0], [.19, .20, 0], [.20, .08, 0]], t => .030 * (1 - .9 * t * t) + .006, 26, 9, .05), limb([[0, -.02, .01], [-.05, .10, .02], [-.13, .13, .01], [-.16, .04, 0]], t => .017 * (1 - .9 * t), 14, 7), new T.SphereGeometry(.036, 10, 8).translate(0, -.13, 0)]);
    this.cord = inst(cord, surface('sinew'), N); this.claw = inst(claw, surface('bone'), 1); this.bodies = [this.cord, this.claw].map(mesh => ({ mesh, inst: true })); this.o = new T.Object3D(); this.fresh = true; this.arm = J.handR.clone().sub(J.foreR); this.hand = V(); this.up = V(0, 1, 0); this.a = V(); this.b = V(); this.t = 0;
  }
  grip() { const B = this.her.b.foreR; return this.hand.copy(this.arm).applyQuaternion(B.q).add(B.p).applyMatrix4(this.her.root.matrixWorld); }
  // tip：钩头在哪；slack：0 绷直，1 松着甩
  update(dt, tip, slack) {
    const on = !!tip; for (const m of [this.cord, this.claw]) { m.visible = on; m.geometry.attributes.wasI.array.set(m.instanceMatrix.array); } if (!on) { this.fresh = true; return; }
    this.t += dt; const h = this.grip(), d = this.b.copy(tip).sub(h), l = d.length() || 1; d.divideScalar(l); const side = V(d.z, 0, -d.x).normalize(), at = (u, q) => { const w = Math.sin(u * Math.PI) * slack * Math.min(1, l / 4); return q.copy(h).addScaledVector(d, u * l).addScaledVector(side, w * .34 * Math.sin(u * 13 - this.t * 46)).addScaledVector(this.up, w * (.26 * Math.sin(u * 9 - this.t * 38) - .2)); }, p = V(), q = V(), o = this.o;
    for (let i = 0; i < N; i++) { at(i / N, p); at((i + 1) / N, q); const k = q.clone().sub(p), n = k.length() || 1e-3; o.position.copy(p).lerp(q, .5); o.quaternion.setFromUnitVectors(this.up, k.divideScalar(n)); const f = 1 + .25 * Math.sin(i * 2.7); o.scale.set(f, n * 1.06, f); o.updateMatrix(); this.cord.setMatrixAt(i, o.matrix); }
    o.position.copy(tip); o.quaternion.setFromUnitVectors(this.up, d); o.scale.setScalar(1.25); o.updateMatrix(); this.claw.setMatrixAt(0, o.matrix);
    for (const m of [this.cord, this.claw]) { const w = m.geometry.attributes.wasI; if (this.fresh) w.array.set(m.instanceMatrix.array); w.needsUpdate = m.instanceMatrix.needsUpdate = true; } this.fresh = false;
  }
}
