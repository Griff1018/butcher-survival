// 刚体物理：Rapier。肉、铁链、墙、柱子、台子都是真正的刚体，互相碰撞；她是一个会推开东西的胶囊。
// 质量按真实密度给（肉约 1000 kg/m³ 的一半，因为剖开了），重力 9.81。
import R from 'rapier';
export const ready = () => R.init();
const G = (a, b) => (a << 16) | b, WALL = 1, MEAT = 2, HER = 4, CHAIN = 8;
export class Physics {
  constructor(H, solid) {
    const w = this.w = new R.World({ x: 0, y: -9.81, z: 0 }); this.acc = 0; this.was = new Map(); w.timestep = 1 / 120; w.numSolverIterations = 6;
    const fix = (d, x, y, z) => w.createCollider(d.setTranslation(x, y, z).setFriction(.55).setRestitution(.05).setCollisionGroups(G(WALL, 0xffff)));
    fix(R.ColliderDesc.cuboid(H + 1, 1, H + 1), 0, -1, 0); for (const s of [-1, 1]) { fix(R.ColliderDesc.cuboid(1, 8, H + 1), s * (H + 1), 4, 0); fix(R.ColliderDesc.cuboid(H + 1, 8, 1), 0, 4, s * (H + 1)); }
    for (const s of solid) s.r < 1 ? fix(R.ColliderDesc.cuboid(.55, 4, .55), s.x, 4, s.z) : fix(R.ColliderDesc.cylinder(.47, .85), s.x, .47, s.z);
    this.her = w.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(0, .95, 0)); w.createCollider(R.ColliderDesc.capsule(.6, .34).setFriction(.2).setCollisionGroups(G(HER, MEAT)), this.her);
  }
  hang(x, y, z, len, s, turn) {
    const w = this.w, n = 4, l = len / n, q = { x: 0, y: Math.sin(turn / 2), z: 0, w: Math.cos(turn / 2) }, body = (py, d) => w.createRigidBody(d.setTranslation(x, py, z).setRotation(q)), joint = (a, b, p, r) => w.createImpulseJoint(R.JointData.spherical(p, r), a, b, true);
    let last = body(y, R.RigidBodyDesc.fixed()), from = { x: 0, y: 0, z: 0 }; const chain = [];
    for (let i = 0; i < n; i++) { const c = body(y - l * (i + .5), R.RigidBodyDesc.dynamic().setLinearDamping(.15).setAngularDamping(.6)); w.createCollider(R.ColliderDesc.capsule(l / 2 - .03, .03).setMass(4).setCollisionGroups(G(CHAIN, WALL)), c); joint(last, c, from, { x: 0, y: l / 2, z: 0 }); last = c; from = { x: 0, y: -l / 2, z: 0 }; chain.push(c); }
    const cy = y - len - s, half = (o) => { const b = body(cy, R.RigidBodyDesc.dynamic().setLinearDamping(.12).setAngularDamping(.5).setCcdEnabled(true)); for (const [py, h, r, m] of o) w.createCollider(R.ColliderDesc.capsule(h * s, r * s).setTranslation(0, py * s, 0).setMass(m * s ** 3).setFriction(.7).setRestitution(.04).setCollisionGroups(G(MEAT, WALL | MEAT | HER)), b); return b; };
    const top = half([[.27, .1, .22, 22], [.7, .16, .1, 8]]), low = half([[-.3, .12, .25, 26], [-.74, .12, .13, 8]]); joint(last, top, from, { x: 0, y: s, z: 0 });
    const I = { x: 0, y: 0, z: 0, w: 1 }, O = { x: 0, y: 0, z: 0 }, hold = w.createImpulseJoint(R.JointData.fixed(O, I, O, I), top, low, true); hold.setContactsEnabled(false); return { chain, top, low, hold, s, cut: 0 };
  }
  hit(m, at, dir, power) { const b = m.cut && at.y < .9 ? m.low : m.top, k = 24 * power; b.applyImpulseAtPoint({ x: dir.x * k, y: 0, z: dir.z * k }, at, true); }
  sever(m, dir) { this.w.removeImpulseJoint(m.hold, true); m.hold = null; m.cut = 1; const k = m.low.mass(); m.low.applyImpulse({ x: dir.x * 3 * k, y: 1.2 * k, z: dir.z * 3 * k }, true); m.low.applyTorqueImpulse({ x: dir.z * k * .5, y: (Math.random() - .5) * k * .3, z: -dir.x * k * .5 }, true); }
  // 她撞到东西：东西被推开，她自己也被挡住一点。静止的墙和柱子在 main.js 里处理
  block(p) { this.her.setNextKinematicTranslation({ x: p.x, y: .95, z: p.z }); }
  // 固定 120Hz；画面取前后两步之间的位置，慢动作时也平滑
  step(dt) { this.acc = Math.min(this.acc + dt, .05); const h = this.w.timestep; while (this.acc >= h) { this.w.forEachRigidBody(b => { if (b.isDynamic()) { const t = b.translation(), q = b.rotation(); this.was.set(b.handle, [t.x, t.y, t.z, q.x, q.y, q.z, q.w]); } }); this.w.step(); this.acc -= h; } this.u = this.acc / h; }
  copy(b, o) { const t = b.translation(), q = b.rotation(), w = this.was.get(b.handle), u = this.u; if (!w) { o.position.copy(t); o.quaternion.copy(q); return; } o.position.set(w[0] + (t.x - w[0]) * u, w[1] + (t.y - w[1]) * u, w[2] + (t.z - w[2]) * u); const d = q.x * w[3] + q.y * w[4] + q.z * w[5] + q.w * w[6] < 0 ? -1 : 1; o.quaternion.set(w[3] + (q.x * d - w[3]) * u, w[4] + (q.y * d - w[4]) * u, w[5] + (q.z * d - w[5]) * u, w[6] + (q.w * d - w[6]) * u).normalize(); }
}
