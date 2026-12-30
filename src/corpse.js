// 倒下：她（和「另一个你」）断气的那一刻，整副骨架交给刚体物理。
// 关节的位置和角度都从断气那一刻的姿势量出来，所以不会弹一下；膝、肘是有限位的铰链，颈、腰、肩、髋是有角度上限的球关节。
// 被重的打死会断开：断口两边的皮肤真的分成两块，断面补上肉和骨头。
import * as T from 'three';
import R from 'rapier';
import { J, ID, V } from './rig.js';
import { surface } from './world.js';
const BODY = 16, WALL = 1, GR = (BODY << 16) | WALL | BODY, rnd = (a, b) => a + Math.random() * (b - a), Q = () => new T.Quaternion(), Y = V(0, 1, 0), S2 = ['R', 'L'];
// 部位：骨头、父、质量、[从, 到, 半径] 的胶囊（静止坐标）；hinge 是只能往一边弯的关节，lim 是球关节最多转多少
const SEG = [
  { n: 'hips', m: 11, caps: [[V(-.05, .93, 0), V(.05, .93, 0), .105]] },
  { n: 'chest', par: 'hips', m: 22, lim: .75, caps: [[V(-.06, 1.3, 0), V(.06, 1.3, 0), .115], [V(0, 1.1, 0), V(0, 1.2, 0), .09]] },
  { n: 'head', par: 'chest', m: 5, lim: .7, caps: [[V(0, 1.69, -.005), V(0, 1.72, -.005), .1]] },
  ...S2.flatMap(s => [
    { n: 'up' + s, par: 'chest', m: 2.4, lim: 1.9, caps: [[J['up' + s], J['fore' + s], .042]] },
    { n: 'fore' + s, par: 'up' + s, m: 1.8, hinge: V(-1, 0, 0), next: 'hand' + s, caps: [[J['fore' + s], J['hand' + s].clone().add(V(0, -.07, 0)), .036]] },
    { n: 'thigh' + s, par: 'hips', m: 8, lim: 1.35, caps: [[J['thigh' + s].clone().add(V(0, -.09, 0)), J['shin' + s], .064]] },
    { n: 'shin' + s, par: 'thigh' + s, m: 4.5, hinge: V(1, 0, 0), next: 'foot' + s, caps: [[J['shin' + s], J['foot' + s], .05], [J['foot' + s].clone().add(V(0, -.05, 0)), J['toe' + s].clone().add(V(0, .03, .04)), .042]] },
  ]),
];
// 可以断的地方：断口、跟着走的骨头、断面半径
const SITES = Object.fromEntries([['head', ['head'], .05], ...S2.flatMap(s => { const h = ['hand' + s, ...[0, 1, 2, 3].flatMap(k => ['finger' + s + k, 'tip' + s + k])]; return [['fore' + s, ['fore' + s, ...h], .043], ['up' + s, ['up' + s, 'fore' + s, ...h], .062], ['shin' + s, ['shin' + s, 'foot' + s, 'toe' + s], .058]]; })].map(([n, set, r]) => [n, { set: set.map(b => ID[b]), r, par: SEG.find(q => q.n === n).par }]));
export const CUTS = Object.keys(SITES);

export class Corpse {
  constructor(scene, her, phys, gore) {
    Object.assign(this, { scene, her, phys, gore }); this.on = false; this.at = V(); her.faces2(); this.keep = { BI: her.BI.slice(), BW: her.BW.slice() };
    // 刀和磨刀棒：外形从模型量出来
    this.loose = ['knife', 'rod'].map(n => { const lo = V(9, 9, 9), hi = V(-9, -9, -9), p = V(); for (let i = 0; i < her.skinEnd; i++) if (her.BI[i * 4] === ID[n]) { p.fromArray(her.R0, i * 3).sub(J[n]); lo.min(p); hi.max(p); } return { n, c: lo.clone().add(hi).multiplyScalar(.5), h: hi.sub(lo).multiplyScalar(.5).max(V(.008, .008, .008)) }; });
    { const L = [V(), V()]; for (let i = 0; i < her.skinEnd; i++) if (her.BI[i * 4] === ID.head && her.verts.kind[i] === 4) { const x = her.R0[i * 3], o = L[x > 0 ? 1 : 0]; if (Math.abs(x) > Math.abs(o.x)) o.fromArray(her.R0, i * 3); } this.horn = L.filter(p => p.x).map(p => p.sub(J.head)); }
    const make = (geo, kind) => { const n = CUTS.length * 2; geo.setAttribute('wasI', new T.InstancedBufferAttribute(new Float32Array(n * 16), 16).setUsage(T.DynamicDrawUsage)); const m = new T.InstancedMesh(geo, surface(kind), n); m.instanceMatrix.array.fill(0); m.frustumCulled = false; m.castShadow = true; m.visible = false; scene.add(m); return m; };
    const lump = new T.SphereGeometry(1, 18, 12), P = lump.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = 1 + .10 * Math.sin(x * 9 + z * 4) + .08 * Math.sin(z * 11 - x * 5); P.setXYZ(i, x * k, y * (1 + .3 * Math.sin(x * 8) * Math.sin(z * 7)), z * k); } lump.computeVertexNormals();
    this.meat = make(lump, 'flesh'); this.bone = make(new T.CylinderGeometry(.8, 1, 1, 9, 1), 'bone'); this.bodies = [this.meat, this.bone].map(mesh => ({ mesh, inst: true }));
  }
  // v 断气前的速度，dir 被打的方向，power 多狠，cuts 断哪几处
  start(v, dir, power = 3, cuts = []) {
    this.clear(); this.on = true; this.t = 0; this.calm = 0; this.still = false; this.cuts = cuts = cuts.filter(c => !(c.startsWith('fore') && cuts.includes('up' + c.slice(-1)))); const w = this.phys.w, B = this.her.b, root = this.her.root; root.updateMatrixWorld(true); const M = root.matrixWorld, rq = root.quaternion.clone(); this.b = {}; this.rel = {}; this.ball = [];
    const wp = n => B[n].p.clone().applyMatrix4(M), wq = n => rq.clone().multiply(B[n].q);
    for (const s of SEG) {
      const p = wp(s.n), q = wq(s.n), par = s.par && this.b[s.par]; let qb = q.clone(), ax = null, ang = 0;
      if (s.hinge) { // 铰链：弯的轴从现在的姿势量；扭转以外的小偏差收进 off，关节一开始就没有误差
        const qp = wq(s.par), d1 = p.clone().sub(wp(s.par)).normalize(), d2 = wp(s.next).sub(p).normalize(); ax = d1.cross(d2); ax = ax.length() > .12 ? ax.normalize().applyQuaternion(qp.clone().invert()) : s.hinge.clone(); const r = qp.clone().invert().multiply(q), k = r.x * ax.x + r.y * ax.y + r.z * ax.z; ang = 2 * Math.atan2(k, r.w); ang = Math.atan2(Math.sin(ang), Math.cos(ang)); qb = qp.multiply(Q().setFromAxisAngle(ax, ang)); }
      const off = qb.clone().invert().multiply(q), cut = cuts.includes(s.n), loose = cut || SEG.some(k => k.n === s.par && this.free?.has(k.n)); (this.free ||= new Set()); if (loose) this.free.add(s.n);
      const up = p.y / 1.4, f = power * (.35 + .65 * up), lv = V(v.x * .45 + dir.x * f, v.y * .5 + .12 * power, v.z * .45 + dir.z * f); if (cut) lv.add(V(dir.x * rnd(.4, 1.6) + rnd(-1.3, 1.3), rnd(1.8, 3.4), dir.z * rnd(.4, 1.6) + rnd(-1.3, 1.3)));
      const spin = loose ? 9 : 1.2, body = w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(p.x, Math.max(.05, p.y), p.z).setRotation(qb).setLinvel(lv.x, lv.y, lv.z).setAngvel({ x: dir.z * power * .5 * up + rnd(-1, 1) * spin, y: rnd(-1, 1) * spin, z: -dir.x * power * .5 * up + rnd(-1, 1) * spin }).setLinearDamping(.1).setAngularDamping(1.8).setCcdEnabled(true));
      const put = (a, b, r, m) => { a = a.clone().sub(J[s.n]).applyQuaternion(off); b = b.clone().sub(J[s.n]).applyQuaternion(off); const d = b.clone().sub(a), l = d.length(), c = a.add(b).multiplyScalar(.5), q = Q().setFromUnitVectors(Y, l > 1e-4 ? d.normalize() : Y); w.createCollider(R.ColliderDesc.capsule(l / 2, r).setTranslation(c.x, c.y, c.z).setRotation(q).setMass(m).setFriction(.9).setRestitution(.02).setCollisionGroups(GR), body); };
      for (const [a, b, r] of s.caps) put(a, b, r, s.m / s.caps.length); if (s.n === 'head') for (const h of this.horn) { const a = h.clone().add(J.head); put(a, a, .025, .1); }
      this.b[s.n] = { body, off, s };
      if (par && !cut) { const pt = par.body.translation(), pr = Q().copy(par.body.rotation()), a = p.clone().sub(V(pt.x, pt.y, pt.z)).applyQuaternion(pr.invert()), O = { x: 0, y: 0, z: 0 }, jn = w.createImpulseJoint(s.hinge ? R.JointData.revolute(a, O, ax) : R.JointData.spherical(a, O), par.body, body, true); jn.setContactsEnabled(false); if (s.hinge) jn.setLimits(Math.min(ang, -.02), Math.max(ang, 2.35)); else this.ball.push([par, this.b[s.n], s.lim]); }
    }
    this.free = null;
    const tie = (n, par) => { const q = B[par].q.clone().invert(); this.rel[n] = { par, p: B[n].p.clone().sub(B[par].p).applyQuaternion(q), q: q.multiply(B[n].q) }; };
    for (const n of ['neck', 'clavR', 'clavL', 'tag']) tie(n, 'chest'); for (const s of S2) { tie('hand' + s, 'fore' + s); tie('foot' + s, 'shin' + s); tie('toe' + s, 'foot' + s); }
    for (const { n, c, h } of this.loose) { const p = wp(n), q = wq(n), body = w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z).setRotation(q).setLinvel(v.x * .5 + dir.x * power * .5 + rnd(-1, 1), rnd(1, 2.4), v.z * .5 + dir.z * power * .5 + rnd(-1, 1)).setAngvel({ x: rnd(-6, 6), y: rnd(-6, 6), z: rnd(-6, 6) }).setLinearDamping(.05).setAngularDamping(.6).setCcdEnabled(true)); w.createCollider(R.ColliderDesc.cuboid(h.x, h.y, h.z).setTranslation(c.x, c.y, c.z).setMass(.9).setFriction(.5).setRestitution(.18).setCollisionGroups((BODY << 16) | WALL), body); this.b[n] = { body, off: Q(), s: { n } }; }
    this.slice(cuts); this.hook = () => this.limit(); (this.phys.hooks ||= new Set()).add(this.hook); this.update(0);
  }
  // 球关节的上限：每个物理小步，超出的部分往回拨
  limit() {
    const A = Q(), C = Q(), n = V(); for (const [p, c, lim] of this.ball) { A.copy(p.body.rotation()).multiply(p.off).invert(); C.copy(c.body.rotation()).multiply(c.off); const r = A.multiply(C); if (r.w < 0) r.set(-r.x, -r.y, -r.z, -r.w); const a = 2 * Math.acos(Math.min(1, r.w)); if (a <= lim) continue; n.set(r.x, r.y, r.z).normalize().applyQuaternion(Q().copy(p.body.rotation()).multiply(p.off)); const u = p.body.angvel(), v = c.body.angvel(), rate = (v.x - u.x) * n.x + (v.y - u.y) * n.y + (v.z - u.z) * n.z, d = -Math.min(6, (a - lim) * 12) - rate; if (d >= 0) continue; const k = .7 * d, j = -.3 * d; c.body.setAngvel({ x: v.x + n.x * k, y: v.y + n.y * k, z: v.z + n.z * k }, true); p.body.setAngvel({ x: u.x + n.x * j, y: u.y + n.y * j, z: u.z + n.z * j }, true); }
  }
  // 把断口两边的皮肤分开：每个顶点只跟一边走，跨过断口的面不画
  slice(cuts) {
    const H = this.her, K = this.keep, N = H.skinEnd, side = new Uint8Array(N); H.BI.set(K.BI); H.BW.set(K.BW); 
    cuts.forEach((c, i) => { const set = new Set(SITES[c].set); for (let v = 0; v < N; v++) { const o = v * 4; let a = 0, t = 0; for (let j = 0; j < 4; j++) { t += H.BW[o + j]; if (set.has(H.BI[o + j])) a += H.BW[o + j]; } const inn = a > t * .5; if (inn) side[v] |= 1 << i; if (a < 1e-4 || a > t - 1e-4) continue; const l = []; for (let j = 0; j < 4; j++) if (H.BW[o + j] && set.has(H.BI[o + j]) === inn) l.push([H.BI[o + j], H.BW[o + j]]); const s = l.reduce((x, y) => x + y[1], 0); for (let j = 0; j < 4; j++) { H.BI[o + j] = l[j]?.[0] ?? 0; H.BW[o + j] = l[j] ? l[j][1] / s : 0; } } });
    H.faces2(cuts.length ? side : null);
  }
  update(dt) {
    if (!this.on) return; this.t += dt; const H = this.her, B = H.b, root = H.root, inv = root.matrixWorld.clone().invert(), rq = root.quaternion.clone().invert(), o = { position: V(), quaternion: Q() }; let fast = 0;
    for (const n in this.b) { const { body, off } = this.b[n]; this.phys.copy(body, o); B[n].p.copy(o.position).applyMatrix4(inv); B[n].q.copy(rq).multiply(o.quaternion).multiply(off); const l = body.linvel(); fast = Math.max(fast, Math.hypot(l.x, l.y, l.z)); }
    for (const n in this.rel) { const { par, p, q } = this.rel[n], P = B[par]; B[n].p.copy(p).applyQuaternion(P.q).add(P.p); B[n].q.copy(P.q).multiply(q); }
    B.spine.q.copy(B.hips.q).slerp(B.chest.q, .5); B.spine.p.copy(B.hips.p).lerp(B.chest.p, .46); if (!this.cuts.includes('head')) B.neck.q.slerp(B.head.q, .45);
    const open = 1 - Math.exp(-this.t * 5); for (const [s, x] of [['R', -1], ['L', 1]]) for (let k = 0; k < 4; k++) { const h = B['hand' + s], c = T.MathUtils.lerp(1.15, .38 + k * .07, open), f = B['finger' + s + k], t = B['tip' + s + k], e = a => Q().setFromAxisAngle(V(0, 0, 1), -x * a); f.q.copy(h.q).multiply(e(c)); f.p.copy(J['finger' + s + k]).sub(J['hand' + s]).applyQuaternion(h.q).add(h.p); t.q.copy(h.q).multiply(e(c + T.MathUtils.lerp(1.35, .5, open))); t.p.copy(J['tip' + s + k]).sub(J['finger' + s + k]).applyQuaternion(f.q).add(f.p); }
    this.at.copy(B.chest.p).lerp(B.hips.p, .5).applyMatrix4(root.matrixWorld); this.calm = fast < .4 ? this.calm + dt : 0; if (this.calm > .3 || this.t > 4.5) this.still = true; this.stumps(dt);
  }
  // 断面：两边各一团肉、一截骨头；头一秒半往外喷，之后慢慢淌成一滩
  stumps(dt) {
    const B = this.her.b, M = this.her.root.matrixWorld, m = new T.Matrix4(), q = Q(); for (const g of [this.meat, this.bone]) { g.visible = this.cuts.length > 0; g.geometry.attributes.wasI.array.set(g.instanceMatrix.array); g.geometry.attributes.wasI.needsUpdate = g.instanceMatrix.needsUpdate = true; }
    this.cuts.forEach((c, i) => { const S = SITES[c], bone = c === 'head' ? 'neck' : S.par, down = c === 'head' ? V(0, 1, 0) : J[c].clone().sub(J[S.par]).normalize(); [[bone, 1], [c, -1]].forEach(([n, sg], k) => { const b = B[n], at = (n === c ? V() : J[c].clone().sub(J[n])).addScaledVector(down, -sg * .012).applyQuaternion(b.q).add(b.p), d = down.clone().multiplyScalar(sg).applyQuaternion(b.q); q.setFromUnitVectors(Y, d); this.meat.setMatrixAt(i * 2 + k, m.compose(at, q, V(S.r, S.r * .42, S.r)).premultiply(M)); this.bone.setMatrixAt(i * 2 + k, m.compose(at.clone().addScaledVector(d, S.r * .5), q, V(S.r * .27, S.r * (k ? .7 : 1.1), S.r * .27)).premultiply(M));
      if (dt > 0 && this.t < 1.5 && Math.random() < dt * (k ? 14 : 34)) { const w = at.applyMatrix4(M); this.gore.spray(w, d.transformDirection(M).multiplyScalar(.9).add(V(0, .25, 0)), k ? 3 : 9, 5.5 * (1.15 - this.t * .6), .22); } }); });
    if (dt > 0 && this.t > .5 && this.t < 4 && (this.drip = (this.drip || 0) - dt) < 0 && this.at.y < .7) { this.drip = .12; const k = Math.min(1, (this.t - .4) / 2.6), r = k * .5; this.gore.mark(this.at.x + rnd(-r, r), this.at.z + rnd(-r, r), .28 + .42 * k); }
  }
  clear() { if (!this.on) return; this.on = false; if (this.hook) this.phys.hooks.delete(this.hook); this.phys.drop(Object.values(this.b).map(b => b.body)); this.b = {}; this.ball = []; this.cuts = []; this.slice([]); for (const g of [this.meat, this.bone]) { g.visible = false; g.instanceMatrix.array.fill(0); } }
}
