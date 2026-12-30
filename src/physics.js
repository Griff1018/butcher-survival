// 刚体物理：Rapier。肉、铁链、墙、柱子、台子都是真正的刚体，互相碰撞；她是一个会推开东西的胶囊。
// 质量按真实密度给（肉约 1000 kg/m³ 的一半，因为剖开了），重力 9.81。
import R from 'rapier';
import * as T from 'three';
export const ready = () => R.init();
const G = (a, b) => (a << 16) | b, WALL = 1, MEAT = 2, HER = 4, CHAIN = 8;
export class Physics {
  constructor(H, solid, halls, door, gap, doors, arcs) {
    const w = this.w = new R.World({ x: 0, y: -9.81, z: 0 }); this.acc = 0; this.was = new Map(); w.timestep = 1 / 90; w.numSolverIterations = 4;
    const fix = (d, x, y, z) => w.createCollider(d.setTranslation(x, y, z).setFriction(.55).setRestitution(.05).setCollisionGroups(G(WALL, 0xffff)));
    fix(R.ColliderDesc.cuboid(90, 1, 90), 0, -1, 0); const wall = (x, z, a, b) => fix(R.ColliderDesc.cuboid(a, 8, b), x, 4, z), e = H + .5, L = (H - door) / 2, m = door + L, S = (H + 1 - gap) / 2, n = gap + S; this.fix = fix; this.doors = doors.map(() => null); this.doorAt = doors.map(d => [d.x, d.z, d.n[0] ? .3 : d.hw, d.n[0] ? d.hw : .3]);
    halls.forEach(h => { if (!h.g) return; const [gx, gz] = h.g, [cx, cz] = h.c; for (const s of [-1, 1]) { gx ? wall(gx * e, s * m, .5, L) : wall(s * m, gz * e, L, .5); for (const o of [-1, 1]) gx ? wall(cx + o * n, s * e, S, .5) : wall(s * e, cz + o * n, .5, S); } gx ? wall(cx + gx * e, 0, .5, H + 1) : wall(0, cz + gz * e, H + 1, .5); });
    for (const { A, at, r } of arcs) for (let i = 0; i < 12; i++) { const q = (i + .5) / 12 * Math.PI / 2, a = Math.atan2(-A.s[1] * Math.sin(q), A.s[0] * Math.cos(q)); for (const [k, o] of [[r[0], -.5], [r[1], .5]]) { const p = at(q, k + o); fix(R.ColliderDesc.cuboid(.5, 8, k * Math.PI / 48 + .1).setRotation({ x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) }), p[0], 4, p[1]); } }
    doors.forEach((d, i) => this.gate(i, false));
    for (const s of solid) s.r < 1 ? fix(R.ColliderDesc.cuboid(.55, 4, .55), s.x, 4, s.z) : fix(R.ColliderDesc.cylinder(.47, .85), s.x, .47, s.z);
    this.her = w.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(0, .95, 0)); w.createCollider(R.ColliderDesc.capsule(.6, .34).setFriction(.2).setCollisionGroups(G(HER, MEAT)), this.her);
  }
  gate(i, open) { if (open) { if (this.doors[i]) this.w.removeCollider(this.doors[i], true); this.doors[i] = null; } else if (!this.doors[i]) { const [x, z, a, b] = this.doorAt[i]; this.doors[i] = this.fix(R.ColliderDesc.cuboid(a, 4, b), x, 4, z); } }
  // 离她远的肉直接睡着，不占计算；走近或被碰到会自己醒
  rest(m) { for (const b of [m.top, m.low, ...m.chain]) if (!b.isSleeping()) b.sleep(); }
  still(m) { return m.top.isSleeping() && m.low.isSleeping() && m.chain[0].isSleeping(); }
  // 尸体：每个部件一个刚体，关节用球铰连着，被砍断的关节不连
  ragdoll(M, parts, s, cut, v, dir, power) {
    const w = this.w, p = new T.Vector3(), q = new T.Quaternion(), k = new T.Vector3(), out = [], r = () => (Math.random() - .5);
    M.forEach((m, i) => { m.decompose(p, q, k); const [c, h, rad, mass] = parts[i].c, up = p.y / 1.2, f = power * (.55 + .5 * up), b = w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(p.x, Math.max(p.y, .06), p.z).setRotation(q).setLinvel(v.x * .5 + dir.x * f + r() * 1.5, 1.6 + 1.8 * up + r(), v.z * .5 + dir.z * f + r() * 1.5).setAngvel({ x: dir.z * 5 * up + r() * 7, y: r() * 9, z: -dir.x * 5 * up + r() * 7 }).setLinearDamping(.15).setAngularDamping(1.6)); w.createCollider(R.ColliderDesc.capsule(h * s, rad * s).setTranslation(0, c * s, 0).setMass(mass).setFriction(.8).setRestitution(.03).setCollisionGroups(G(MEAT, WALL | HER)), b); out.push(b); });
    parts.forEach((t, i) => { if (t.par < 0 || cut(i)) return; w.createImpulseJoint(R.JointData.spherical({ x: t.at[0] * s, y: t.at[1] * s, z: t.at[2] * s }, { x: 0, y: 0, z: 0 }), out[t.par], out[i], true); }); return out;
  }
  drop(bodies) { for (const b of bodies || []) { this.was.delete(b.handle); this.w.removeRigidBody(b); } }
  hang(x, y, z, len, s, turn) {
    const w = this.w, n = 4, l = len / n, q = { x: 0, y: Math.sin(turn / 2), z: 0, w: Math.cos(turn / 2) }, body = (py, d) => w.createRigidBody(d.setTranslation(x, py, z).setRotation(q)), joint = (a, b, p, r) => w.createImpulseJoint(R.JointData.spherical(p, r), a, b, true);
    let last = body(y, R.RigidBodyDesc.fixed()), from = { x: 0, y: 0, z: 0 }; const chain = [];
    for (let i = 0; i < n; i++) { const c = body(y - l * (i + .5), R.RigidBodyDesc.dynamic().setLinearDamping(.15).setAngularDamping(.6)); w.createCollider(R.ColliderDesc.capsule(l / 2 - .03, .03).setMass(4).setCollisionGroups(G(CHAIN, WALL)), c); joint(last, c, from, { x: 0, y: l / 2, z: 0 }); last = c; from = { x: 0, y: -l / 2, z: 0 }; chain.push(c); }
    const cy = y - len - s, half = (o) => { const b = body(cy, R.RigidBodyDesc.dynamic().setLinearDamping(.12).setAngularDamping(.5).setCcdEnabled(true)); for (const [py, h, r, m] of o) w.createCollider(R.ColliderDesc.capsule(h * s, r * s).setTranslation(0, py * s, 0).setMass(m * s ** 3).setFriction(.7).setRestitution(.04).setCollisionGroups(G(MEAT, WALL | MEAT | HER)), b); return b; };
    const top = half([[.27, .1, .22, 22], [.7, .16, .1, 8]]), low = half([[-.3, .12, .25, 26], [-.74, .12, .13, 8]]); joint(last, top, from, { x: 0, y: s, z: 0 });
    const I = { x: 0, y: 0, z: 0, w: 1 }, O = { x: 0, y: 0, z: 0 }, hold = w.createImpulseJoint(R.JointData.fixed(O, I, O, I), top, low, true); hold.setContactsEnabled(false); return { chain, top, low, hold, s, cut: 0 };
  }
  // 白房间在很远的地方，地和墙另外给
  room(x, z, h) { const C = R.ColliderDesc; this.fix(C.cuboid(h + 1, 1, h + 1), x, -1, z); for (const s of [-1, 1]) { this.fix(C.cuboid(.5, 5, h + 1), x + s * (h + .5), 5, z); this.fix(C.cuboid(h + 1, 5, .5), x, 5, z + s * (h + .5)); } }
  hit(m, at, dir, power) { const b = m.cut && at.y < .9 ? m.low : m.top, k = 24 * power; b.applyImpulseAtPoint({ x: dir.x * k, y: 0, z: dir.z * k }, at, true); }
  // 下劈砸地：周围的肉被掀起来，越近越狠
  blast(at, r, power) { this.w.forEachRigidBody(b => { if (!b.isDynamic()) return; const t = b.translation(), dx = t.x - at.x, dz = t.z - at.z, d = Math.hypot(dx, dz); if (d > r) return; const k = (1 - d / r) * power * b.mass(), l = d || 1; b.applyImpulse({ x: dx / l * k, y: k * .8, z: dz / l * k }, true); }); }
  sever(m, dir) { this.w.removeImpulseJoint(m.hold, true); m.hold = null; m.cut = 1; const k = m.low.mass(); m.low.applyImpulse({ x: dir.x * 3 * k, y: 1.2 * k, z: dir.z * 3 * k }, true); m.low.applyTorqueImpulse({ x: dir.z * k * .5, y: (Math.random() - .5) * k * .3, z: -dir.x * k * .5 }, true); }
  // 她撞到东西：东西被推开，她自己也被挡住一点。静止的墙和柱子在 main.js 里处理
  block(p) { this.her.setNextKinematicTranslation({ x: p.x, y: .95 + p.y, z: p.z }); }
  // 固定 90Hz；画面取前后两步之间的位置，慢动作时也平滑
  step(dt) { this.acc = Math.min(this.acc + dt, .05); const h = this.w.timestep; while (this.acc >= h) { this.w.forEachRigidBody(b => { if (b.isDynamic()) { if (b.isSleeping()) { this.was.delete(b.handle); return; } const t = b.translation(), q = b.rotation(); this.was.set(b.handle, [t.x, t.y, t.z, q.x, q.y, q.z, q.w]); } }); if (this.hooks) for (const k of this.hooks) k(); this.w.step(); this.acc -= h; } this.u = this.acc / h; }
  copy(b, o) { const t = b.translation(), q = b.rotation(), w = this.was.get(b.handle), u = this.u; if (!w) { o.position.copy(t); o.quaternion.copy(q); return; } o.position.set(w[0] + (t.x - w[0]) * u, w[1] + (t.y - w[1]) * u, w[2] + (t.z - w[2]) * u); const d = q.x * w[3] + q.y * w[4] + q.z * w[5] + q.w * w[6] < 0 ? -1 : 1; o.quaternion.set(w[3] + (q.x * d - w[3]) * u, w[4] + (q.y * d - w[4]) * u, w[5] + (q.z * d - w[5]) * u, w[6] + (q.w * d - w[6]) * u).normalize(); }
}
