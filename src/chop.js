// 砍哪断哪：怪没死也会断手断脚。断下来的那一段还是它自己的部件，只是不再跟着骨架走，自己飞、自己落地；断口两头补上碎肉和骨茬。
// 尸体超出物理名额（一刀宰很多只）时也用这套倒下，不会站着定住。
import * as T from 'three';
import { surface } from './world.js';
import { limb, weld } from './gun.js';
import { V } from './rig.js';
const NAMES = ['pelvis', 'chest', 'head', 'armUL', 'armFL', 'thighL', 'shinL', 'armUR', 'armFR', 'thighR', 'shinR'], PAR = [-1, 0, 1, 1, 3, 0, 5, 1, 7, 0, 9], ID = Object.fromEntries(NAMES.map((n, i) => [n, i]));
const WIDE = { chest: .088, head: .046, armU: .046, armF: .036, thigh: .068, shin: .044 }, LONG = { pelvis: 0, chest: .4, head: .2, armU: -.3, armF: -.6, thigh: -.42, shin: -.42 }, bare = n => n.replace(/[LR]$/, ''), CAPS = 72;
const CAN = new Set(['runner', 'spit', 'doll', 'thief']), R = (a, b) => a + Math.random() * (b - a), one = L => L[Math.random() * L.length | 0];
export class Chop {
  constructor(scene, foes) {
    this.foes = foes; const inst = (g, m) => { g.setAttribute('wasI', new T.InstancedBufferAttribute(new Float32Array(CAPS * 16), 16).setUsage(T.DynamicDrawUsage)); const o = new T.InstancedMesh(g, m, CAPS); o.instanceMatrix.setUsage(T.DynamicDrawUsage); o.count = 0; o.frustumCulled = false; o.receiveShadow = true; scene.add(o); return o; };
    // 断口：半径 1、朝 +y 的一团烂肉，边上翻起几片；中间一截劈裂的骨头
    const lump = new T.SphereGeometry(1, 16, 9), p = lump.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), r = Math.hypot(x, z), k = 1 + .16 * Math.sin(a * 5 + 1) + .10 * Math.sin(a * 11); p.setXYZ(i, x * k, y * (y > 0 ? .30 + .28 * Math.max(0, Math.sin(a * 5 + 1)) * r : .35), z * k); } lump.computeVertexNormals();
    const bone = weld([limb([[0, -.2, 0], [.03, .45, .02], [.10, .95, .05]], t => .27 * (1 - .75 * t * t), 10, 8, .06), limb([[-.10, .1, .05], [-.2, .62, .1]], t => .13 * (1 - .9 * t), 6, 6)]);
    this.meat = inst(lump, surface('growth')); this.bone = inst(bone, surface('bone')); this.bodies = [this.meat, this.bone].map(mesh => ({ mesh, inst: true })); this.o = new T.Object3D(); this.m = new T.Matrix4(); this.n = new T.Matrix4(); this.q = new T.Quaternion(); this.p = V(); this.seen = 0;
  }
  // 这一刀先碰到它哪一边：刀往它左边走，就先碰到右手
  side(e, how) { return how.x * Math.cos(e.face) - how.z * Math.sin(e.face) > 0 ? 'R' : 'L'; }
  // 死的时候断哪几处：横着拦腰或削头，上撩卸肩，下劈连肩带腿，转身扫腿，剑气多半拦腰
  fatal(e, how, heavy) {
    if (how.cuts) return new Set(how.cuts); // 处决：断哪里由那一套动作定
    const s = this.side(e, how), o = s === 'L' ? 'R' : 'L', w = how.id, c = w === 0 ? one([['chest'], ['head'], ['armU' + s, 'chest']]) : w === 1 ? one([['armU' + s, 'head'], ['armU' + s], ['chest', 'armF' + s]]) : w === 2 ? one([['armU' + s, 'thigh' + s], ['head', 'armU' + s], ['head', 'chest']]) : w === 3 ? one([['thighL', 'thighR'], ['chest', 'armF' + s], ['thigh' + s, 'armU' + o]]) : w === 4 ? one([['chest', 'armU' + s], ['chest', 'head']]) : one([['chest'], ['chest'], ['head'], ['thighL', 'thighR'], ['chest', 'armU' + s]]);
    const S = new Set(c); if (heavy && w < 5) S.add('chest'); return S;
  }
  // 没死：可能断一段。返回断了哪一段
  wound(e, how, dir, heavy) {
    if (!CAN.has(e.kind) && !e.off || !how || e.st === 'fall') return null; const n = e.off ? e.off.size : 0; if (n >= 3 || Math.random() > (heavy ? .95 : .6)) return null;
    const s = this.side(e, how), o = s === 'L' ? 'R' : 'L', L = (how.id === 3 ? ['shin' + s, 'thigh' + s, 'shin' + o] : how.id === 1 ? ['armF' + s, 'armU' + s, 'shin' + s] : ['armU' + s, 'armF' + s, 'armF' + o]).filter(k => this.whole(e, k)); if (!L.length) return null; const k = L[Math.random() < .6 ? 0 : Math.random() * L.length | 0]; this.lop(e, k, dir); return k;
  }
  whole(e, k) { for (let i = ID[k]; i >= 0; i = PAR[i]) if (e.off?.has(i)) return false; return true; }
  kin(i, stop) { return NAMES.map((_, j) => j).filter(j => { if (j === 0 && i !== 0) return false; let q = j; while (q >= 0) { if (q === i) return true; if (stop?.has(q)) return false; q = PAR[q]; } return false; }); }
  lop(e, k, dir) {
    const i = ID[k], F = this.foes; F.pack(e); const ids = this.kin(i, e.off); e.off ||= new Map(); e.off.set(i, this.piece(e, ids, V(dir.x * R(3, 6.5) + R(-1.5, 1.5), R(3, 5.5), dir.z * R(3, 6.5) + R(-1.5, 1.5)), dir, R(9, 17)));
    if (e.body3) F.fig[e.K.fig].sever(e.body3, j => e.off.has(j)); e.drip = 1.6; const at = V().setFromMatrixPosition(e.M[i]); F.gore.spray(at, V(dir.x * .8, .7, dir.z * .8), 46, 8, .5); F.gore.spray(at, V(-dir.x * .3, 1, -dir.z * .3), 18, 6, .4); if (F.felt.n) F.felt.bone = 1;
    const leg = /thigh|shin/.test(k); if (leg && !e.lame) { e.lame = true; e.sp *= .5; } if (!leg) { e.arms = (e.arms || 0) + 1; e.weak = e.arms > 1 ? .4 : .65; if (e.kind === 'spit' && k.endsWith('R')) { e.kind = 'runner'; e.K = { ...e.K, cry: 'spit', range: 3.6, wind: .5, leap: .2 }; e.wind = Math.min(e.wind, .6); if (e.st === 'wind' || e.st === 'throw') { e.st = 'hurt'; e.t = 0; } } } // 掷骨的手没了：扔不出骨矛，只好扑上来
  }
  piece(e, ids, v, dir, w) { const c = V(), M = ids.map(i => e.M[i].clone()); for (const m of M) c.add(this.p.setFromMatrixPosition(m)); c.divideScalar(M.length || 1); return { ids, M, c0: c.clone(), c, v, ax: V(dir.z, 0, -dir.x).normalize(), a: 0, w, s: e.s, t: 0, rest: false }; }
  // 整具尸体不走物理：按断口分成几块，各自翻倒
  spill(e, cuts, dir, heavy) { const S = new Set([...cuts].map(k => ID[k])), old = e.off; e.loose = []; const keep = Float64Array.from(e.p); e.jit = 0; e.p.set(LIMP); this.foes.pack(e); const soft = e.M.map(m => m.clone()); e.p.set(keep); this.foes.pack(e); if (old) this.live(e, 0); /* 倒下时四肢先瘫软，不然张着的骨刀会把尸体撑在半空 */ for (const i of [0, ...S]) { const p = old?.get(i); if (p) { e.loose.push(p); continue; } const ids = NAMES.map((_, j) => j).filter(j => { let q = j; while (q > 0 && !S.has(q)) q = PAR[q]; return q === i; }); if (!ids.length) continue; const up = i === 0 ? 0 : 1; e.loose.push(this.piece(e, ids, V(dir.x * R(3, 5 + 3 * up) + R(-1, 1), R(.5, 1.5 + 2.5 * up), dir.z * R(3, 5 + 3 * up) + R(-1, 1)), dir, i === 0 ? R(4, 6) : R(5, 9))); e.loose[e.loose.length - 1].L = ids.map(j => soft[j]); } }
  step(P, e, dt) {
    if (!P.rest && dt > 0) {
      P.t += dt; P.v.y -= 20 * dt; P.c.addScaledVector(P.v, dt); P.a += P.w * dt; this.foes.world.confine(P.c, .2); this.place(P, e); let low = 9; for (const i of P.ids) { const m = e.M[i].elements, l = LONG[bare(NAMES[i])], r = .055 * P.s; low = Math.min(low, m[13] - r, m[13] + m[5] * l - r); }
      if (low < 0) { P.c.y -= low; if (P.v.y < -2) { P.v.y *= -.22; this.foes.gore.mark(P.c.x, P.c.z, .3 + .1 * P.ids.length); } else P.v.y = 0; const k = Math.exp(-dt * 8); P.v.x *= k; P.v.z *= k; const y = e.M[P.ids[P.ids.length > 2 && P.ids.includes(1) ? P.ids.indexOf(1) : 0]].elements, flat = Math.abs(y[5]) / P.s; if (flat < .22 && P.t > .25) { P.w = 0; if (Math.hypot(P.v.x, P.v.z) < .3) P.rest = true; } else P.w = Math.max(3, Math.min(P.w, 7)); } if (P.t > 4) P.rest = true;
    }
    this.place(P, e);
  }
  place(P, e) { this.q.setFromAxisAngle(P.ax, P.a); this.n.makeRotationFromQuaternion(this.q).setPosition(P.c).multiply(this.m.makeTranslation(-P.c0.x, -P.c0.y, -P.c0.z)); const u = P.L ? Math.min(1, P.t / .22) : 0; P.ids.forEach((i, k) => { const m = e.M[i]; m.copy(P.M[k]); if (u) { const a = m.elements, b = P.L[k].elements; for (let j = 0; j < 16; j++) a[j] += (b[j] - a[j]) * u; } m.premultiply(this.n); }); }
  // 活着的：骨架摆好之后，把断掉的那几段换成自己飞的位置
  live(e, dt) { if (!e.off) return; for (const P of e.off.values()) this.step(P, e, dt); if (e.drip > 0) { e.drip -= dt; if ((e.dripT = (e.dripT || 0) - dt) <= 0) { e.dripT = .09; const i = [...e.off.keys()].pop(); this.cap(e, i, true); this.foes.gore.spray(this.o.position, V(0, .5, 0), 5, 3.5, .7); } } }
  dead(e, dt) { for (const P of e.loose) this.step(P, e, dt); }
  cap(e, i, stay) { // stay：留在身上的那头；否则是断下来的那头
    const n = NAMES[i], r = WIDE[bare(n)] * e.s, o = this.o, w = e.K.sh > 1.3 ? 1.35 : 1; if (stay) { const [, , , at] = this.foes.PART[i]; o.position.fromArray(this.foes.joint(e.K, n, at)).applyMatrix4(e.M[PAR[i]]); e.M[PAR[i]].decompose(this.p, o.quaternion, o.scale); } else e.M[i].decompose(o.position, o.quaternion, o.scale);
    const up = n === 'chest' || n === 'head'; if (stay !== up) o.quaternion.multiply(FLIP); if (stay && /armU/.test(n)) o.quaternion.multiply(n.endsWith('L') ? OUTL : OUTR); o.scale.setScalar(r * w); o.updateMatrix(); return o.matrix;
  }
  update() {
    const F = this.foes, A = [this.meat, this.bone], W = A.map(m => m.geometry.attributes.wasI); let n = 0; const put = m => { if (n >= CAPS) return; for (let k = 0; k < 2; k++) { A[k].setMatrixAt(n, m); } n++; };
    for (const k of [0, 1]) W[k].array.set(A[k].instanceMatrix.array); for (const e of F.slots) { if (!e || !e.off && !e.cuts || e.K.burst) continue; if (Math.hypot(e.x.x - F.at.x, e.x.z - F.at.z) > 15) continue; const S = e.cuts || e.off.keys(); for (const i of S) { put(this.cap(e, i, true)); put(this.cap(e, i, false)); } }
    if (n !== this.seen) for (const k of [0, 1]) W[k].array.set(A[k].instanceMatrix.array); this.seen = n; for (const k of [0, 1]) { A[k].count = n; A[k].visible = n > 0; A[k].instanceMatrix.needsUpdate = W[k].needsUpdate = true; }
  }
}
const LIMP = [0, 0, 0, 0, .1, .15, .12, .1, -.12, -.1, -.1, .05, -.05, .1, .1], FLIP = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), Math.PI), OUTL = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), -Math.PI / 2), OUTR = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), Math.PI / 2);
export const PARTS11 = NAMES;
