// 霰弹枪手：右前臂裂开，骨头和筋肉绞成两根枪管，把磨刀棒也吞在里面。打出去的是碎骨和血。
// 杀怪长出新的骨弹；弹丸逐颗判定，贴脸全中、远了散开，每颗最多穿过两只。
import * as T from 'three';
import { surface } from './world.js';
import { J, V } from './rig.js';
export const GUN = { max: 6, pellets: 16, spread: .105, range: 17, dmg: .85, cool: .4, recoil: 9 };
const rnd = (a, b) => a + Math.random() * (b - a), Y = V(0, -1, 0);
export function weld(list) { const p = [], ix = []; for (const g of list) { const at = p.length / 3; p.push(...g.attributes.position.array); for (const i of g.index.array) ix.push(i + at); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g; }
// 沿一条曲线的管子，半径随长度变
export function limb(pts, rad, n = 26, m = 11, wob = 0) { const c = new T.CatmullRomCurve3(pts.map(p => V(...p))), g = new T.TubeGeometry(c, n, 1, m, false), P = g.attributes.position, q = V(), o = V(); for (let i = 0; i <= n; i++) { c.getPointAt(i / n, o); for (let j = 0; j <= m; j++) { const k = i * (m + 1) + j; q.fromBufferAttribute(P, k).sub(o); const r = rad(i / n) * (1 + wob * Math.sin(j / m * 12.566 + i * .9) + wob * .7 * Math.sin(i * 2.3)); q.multiplyScalar(r).add(o); P.setXYZ(k, q.x, q.y, q.z); } } return g; }
function build() { // y 朝下是枪口方向，原点在肘
  const bone = [], meat = [], L = .74;
  for (const s of [-1, 1]) { // 两根掏空的长骨：两头的关节结还在，内壁单独一层
    const pts = [[s * .030, -.10, .012], [s * .037, -.28, .006], [s * .033, -.52, .012], [s * .034, -L, .008]], knob = t => .030 + .013 * Math.exp(-(((t - .97) / .055) ** 2)) + .008 * Math.exp(-(((t - .60) / .06) ** 2)); bone.push(limb(pts, knob, 34, 14, .045)); const inner = limb(pts.map(([x, y, z]) => [x, y - .002, z]), () => .021, 12, 12); inner.index.array.reverse(); meat.push(inner);
    const lip = new T.TorusGeometry(.031, .011, 7, 14).rotateX(Math.PI / 2); lip.translate(s * .034, -L, .008); bone.push(lip); }
  // 肋骨从肉里翻出来，扣住枪管；枪口一圈碎牙
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { const y = -.20 - i * .088, w = .088 - i * .006; bone.push(limb([[s * .02, y + .05, -.055], [s * w, y + .02, -.03], [s * w * 1.05, y - .02, .03], [s * .018, y - .05, .062]], t => .0105 * (1 - .72 * t), 12, 6)); }
  for (let i = 0; i < 13; i++) { const a = i / 13 * 6.283, x = Math.cos(a) * .073, z = Math.sin(a) * .045 + .008; bone.push(limb([[x * .92, -L + .05, z * .9], [x * 1.05, -L - .01, z * 1.08], [x * .9, -L - .035 - .03 * (i * .618 % 1), z * .9]], t => .0085 * (1 - .9 * t), 5, 5)); }
  // 背上一排骨刺，像准星和散热片
  for (let i = 0; i < 6; i++) bone.push(limb([[0, -.16 - i * .09, -.045], [.004, -.19 - i * .09, -.085 - .012 * (i % 2)], [0, -.24 - i * .09, -.105 - .02 * (i % 2)]], t => .012 * (1 - .92 * t), 6, 6));
  // 筋肉：根部一大团，几股拧着往前缠
  meat.push(limb([[0, .03, 0], [0, -.09, 0], [0, -.2, .004], [0, -.34, .008], [0, -.46, .008]], t => .040 + .044 * Math.sin(Math.min(1, t * 1.5 + .12) * 3.1), 30, 18, .11));
  for (let i = 0; i < 7; i++) { const p = [], a0 = i / 7 * 6.283, tw = i % 2 ? 2.6 : -2.2, end = -.44 - .24 * (i * .618 % 1); for (let k = 0; k <= 7; k++) { const t = k / 7, a = a0 + tw * t, r = 1.02 - .1 * t; p.push([Math.cos(a) * .076 * r, .0 + (end) * t, Math.sin(a) * .058 * r + .006]); } meat.push(limb(p, t => .0125 * (1 - .55 * t) + .003 * Math.sin(t * 19 + i), 30, 7)); }
  return { bone: weld(bone), meat: weld(meat) };
}
export class Gun {
  constructor(scene, her) {
    this.her = her; const g = build(), inst = (geo, m, n) => { geo.setAttribute('wasI', new T.InstancedBufferAttribute(new Float32Array(n * 16), 16).setUsage(T.DynamicDrawUsage)); const o = new T.InstancedMesh(geo, m, n); o.instanceMatrix.setUsage(T.DynamicDrawUsage); o.frustumCulled = false; o.castShadow = o.receiveShadow = true; o.visible = false; scene.add(o); return o; };
    this.meshes = [inst(g.bone, surface('bone'), 1), inst(g.meat, surface('sinew'), 1)]; const sg = new T.ConeGeometry(.014, .15, 5, 2); { const P = sg.attributes.position; for (let i = 0; i < P.count; i++) P.setX(i, P.getX(i) + .012 * Math.sin(P.getY(i) * 40)); sg.computeVertexNormals(); } this.N = 72; this.shard = inst(sg, surface('bone'), this.N); this.shard.castShadow = false; this.shard.count = this.N; this.shard.instanceMatrix.array.fill(0); this.fly = []; this.i = 0;
    this.bodies = [...this.meshes, this.shard].map(mesh => ({ mesh, inst: true })); this.rest = new T.Quaternion().setFromUnitVectors(Y, J.handR.clone().sub(J.foreR).normalize()); this.w = 0; this.v = 0; this.back = 0; this.grip = this.turn = 0; this.m = new T.Matrix4(); this.spin = new T.Matrix4(); this.tip = V(); this.fresh = true; this.o = new T.Object3D();
  }
  clear() { this.fly = []; this.w = this.v = this.back = this.grip = this.turn = 0; this.shard.instanceMatrix.array.fill(0); this.shard.instanceMatrix.needsUpdate = true; }
  // on：举着枪。长出来带一点弹性，收回去是干脆地缩掉
  update(dt, real, on) {
    this.v += ((on ? 1 : 0) - this.w) * (on ? 620 : 420) * real - this.v * (on ? 30 : 40) * real; this.w = Math.max(0, this.w + this.v * real); this.back *= Math.exp(-real * 13); const show = this.w > .04, B = this.her.b.foreR, q = B.q.clone().multiply(this.rest), k = this.w, p = V(0, .03 + this.back * .10, 0).applyQuaternion(q).add(B.p); const g = 1 - .17 * this.grip; this.turn = this.grip >= this.turn ? this.grip : this.turn > .99 ? 0 : this.turn * Math.exp(-real * 22); /* 锁满正好转一整圈，归零看不出来 */ this.m.compose(p, q, V((.35 + .65 * k) * g, Math.max(.05, k) * (1 + .07 * this.grip), (.35 + .65 * k) * g)).premultiply(this.her.root.matrixWorld); this.tip.set(0, -.78, .008).applyMatrix4(this.m);
    for (const o of this.meshes) { o.visible = show; if (!show) continue; const W = o.geometry.attributes.wasI; W.array.set(o.instanceMatrix.array); o.setMatrixAt(0, this.spin.makeRotationY(this.turn * 6.2832 * (o === this.meshes[0] ? 1 : -1)).premultiply(this.m)); /* 每锁一格，骨管拧三分之一圈，筋肉反着拧 */ if (this.fresh) W.array.set(o.instanceMatrix.array); W.needsUpdate = o.instanceMatrix.needsUpdate = true; } this.fresh = !show;
    const S = this.shard, W = S.geometry.attributes.wasI, o = this.o; S.visible = this.fly.length > 0; if (!S.visible) return; W.array.set(S.instanceMatrix.array);
    this.fly = this.fly.filter(f => { f.t += dt; const s = f.t * 74, done = s > f.d; if (done && f.t > f.d / 74 + .02) { S.instanceMatrix.array.fill(0, f.i * 16, f.i * 16 + 16); W.array.fill(0, f.i * 16, f.i * 16 + 16); return false; } o.position.copy(f.x).addScaledVector(f.v, Math.min(s, f.d)); o.quaternion.setFromUnitVectors(V(0, 1, 0), f.v); o.rotateY(f.i); o.scale.setScalar(f.s); o.updateMatrix(); S.setMatrixAt(f.i, o.matrix); if (f.n) { W.array.set(o.matrix.elements, f.i * 16); f.n = false; } return true; }); W.needsUpdate = S.instanceMatrix.needsUpdate = true;
  }
  // 逐颗打：回传每只怪中了几颗
  fire(a, pitch, foes, world, tight = 1) {
    this.back = 1; const hits = new Map(), x = this.tip.clone(), wall = (d, q) => { const p = V(); for (let s = .5; s < q; s += .5) { p.copy(x).addScaledVector(d, s); const c = { x: p.x, z: p.z }; world.collide(c, .05); if (p.y < .02 || Math.hypot(c.x - p.x, c.z - p.z) > .01) return s; } return q; };
    for (let i = 0; i < GUN.pellets; i++) { const g = () => (Math.random() + Math.random() - 1) * GUN.spread * 1.5 * tight, y = a + (i ? g() : 0), e = clampPitch(pitch) + (i ? g() * .7 : 0), d = V(Math.sin(y) * Math.cos(e), -Math.sin(e), Math.cos(y) * Math.cos(e)); let far = wall(d, GUN.range), n = 0; const line = []; for (const m of foes) { const dx = m.x.x - x.x, dz = m.x.z - x.z, t = dx * d.x + dz * d.z; if (t < -.9 || t > far) continue; if (Math.abs(dx * d.z - dz * d.x) < m.K.r + .16 && Math.abs(x.y + d.y * Math.max(0, t) - m.x.y - 1 * m.s) < 1.35 * m.s + .2) line.push([t, m]); }
      line.sort((p, q) => p[0] - q[0]); for (const [t, m] of line.slice(0, 2)) { hits.set(m, (hits.get(m) || 0) + (n ? .6 : 1) * (1 - .55 * Math.max(0, Math.min(1, (t - 4) / 11)))); if (++n > 1) far = Math.max(.5, t); }
      const s = this.i = (this.i + 1) % this.N; this.fly = this.fly.filter(f => f.i !== s); this.fly.push({ i: s, x, v: d, d: far, t: 0, s: rnd(.7, 1.5), n: true }); }
    return hits;
  }
  // 独头弹：从镜头正中一条直线穿过去，路上每只都打中。eye(m) 给出弱点的位置和半径，线经过它就记进 sight
  slug(O, D, near, foes, world, eye) {
    this.back = 1; const p = V(), hits = new Map(), sight = new Set(), line = []; let far = 34; for (let s = near + .4; s < far; s += .3) { p.copy(O).addScaledVector(D, s); const c = { x: p.x, z: p.z }; world.collide(c, .02); if (p.y < .02 || p.y > 7 || Math.hypot(c.x - p.x, c.z - p.z) > .01) { far = s; break; } }
    const flat = Math.hypot(D.x, D.z) || 1; for (const m of foes) { const E = eye(m); let t = null; if (E) { const s = p.copy(E.x).sub(O).dot(D); if (s > near * .6 && s < far + 1 && Math.sqrt(Math.max(0, p.lengthSq() - s * s)) < E.r) { t = s; sight.add(m); } }
      const dx = m.x.x - O.x, dz = m.x.z - O.z, s = (dx * D.x + dz * D.z) / (flat * flat); if (t === null && s > near * .6 && s < far && Math.abs(dx * D.z - dz * D.x) / flat < m.K.r + .14 && Math.abs(O.y + D.y * s - m.x.y - 1 * m.s) < 1.35 * m.s + .2) t = s; if (t !== null) line.push([t, m]); }
    line.sort((a, b) => a[0] - b[0]).forEach(([, m], i) => hits.set(m, 11 * .9 ** i)); return { hits, sight, end: O.clone().addScaledVector(D, far) };
  }
}
const clampPitch = p => Math.max(-.35, Math.min(.12, p));
