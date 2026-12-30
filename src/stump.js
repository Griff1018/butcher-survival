// 断手、断脚和伤口。断口是一圈撕烂的肉，中间戳出两根骨头：断手用骨头夹住刀柄（或磨刀棒），断脚用骨头当假腿撑地。
// 缝着的肢体快坏时，肉会裂开一块、骨茬往外戳，越伤越大。
import * as T from 'three';
import { surface } from './world.js';
import { weld } from './gun.js';
import { inst, keep } from './props.js';
import { J, V } from './rig.js';
export const LIMBS = ['armL', 'armR', 'legL', 'legR'], CUT = .5; // 断在小臂、小腿的正中
// par 断的那截骨头，end 原来的手脚；r 断口多粗；low 静止时低于这个高度的都没了
export const STUB = Object.fromEntries(LIMBS.map(s => { const d = s.slice(-1), arm = s.startsWith('arm'), par = (arm ? 'fore' : 'shin') + d, end = (arm ? 'hand' : 'foot') + d; return [s, { arm, par, end, sx: d === 'L' ? 1 : -1, r: arm ? .046 : .066, low: arm ? 1.03 /* 她小臂的网格正好在 1.00 有一圈，从那里断 */ : T.MathUtils.lerp(J[par].y, J[end].y, CUT), whole: arm ? ['hand' + d, ...[0, 1, 2, 3].flatMap(k => ['finger' + d + k, 'tip' + d + k])] : ['foot' + d, 'toe' + d], q: new T.Quaternion().setFromUnitVectors(V(0, -1, 0), J[end].clone().sub(J[par]).normalize()) }]; }));
const geo = (p, ix) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); return g; };
// 断口，半径 1，朝 -y：外皮往外翻，边缘撕得长短不一，往里凹，挂着几条肉丝
function torn() {
  const R = [[1.5, .80], [.9, .92], [.35, 1.06], [0, 1.16], [-.34, 1.04], [-.30, .76], [-.02, .50], [.10, .22], [.10, .001]], n = 30, p = [], ix = []; for (let j = 0; j < R.length; j++) for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, u = Math.abs(Math.sin(a * 2.5 + 1)) ** 3 * .55 + .16 * Math.sin(a * 7) + .1 * Math.sin(a * 11 + 2), k = j > 2 && j < 6 ? 1 : 0, r = R[j][1] * (1 + .07 * Math.sin(a * 5 + j * 1.7) + .05 * Math.sin(a * 9 - j)); p.push(Math.cos(a) * r, R[j][0] - u * k * (j === 3 ? .5 : 1), Math.sin(a) * r); }
  const w = n + 1; for (let j = 0; j < R.length - 1; j++) for (let i = 0; i < n; i++) { const a = j * w + i; ix.push(a, a + 1, a + w, a + 1, a + w + 1, a + w); } const L = [geo(p, ix)];
  for (let i = 0; i < 6; i++) { const a = i * 1.07 + .3, l = .9 + 1.3 * (i * .618 % 1), c = new T.CatmullRomCurve3([V(Math.cos(a) * .95, -.1, Math.sin(a) * .95), V(Math.cos(a) * 1.05, -.1 - l * .4, Math.sin(a) * 1.05), V(Math.cos(a + .35) * .9, -.1 - l * .75, Math.sin(a + .35) * .9), V(Math.cos(a + .5) * .95, -.1 - l, Math.sin(a + .5) * .95)]), g = new T.TubeGeometry(c, 12, .13, 7), P = g.attributes.position; for (let v = 0; v < P.count; v++) { const t = Math.floor(v / 8) / 12, o = c.getPointAt(t), k = 1 - .85 * t; P.setXYZ(v, o.x + (P.getX(v) - o.x) * k, o.y + (P.getY(v) - o.y) * k, o.z + (P.getZ(v) - o.z) * k); } L.push(g); }
  return weld(L);
}
// 一根断骨：从原点伸到 y = -1，粗细 1，头上斜着崩掉一块
function shaft() { const g = new T.CylinderGeometry(1.25, .62, 1, 10, 9); g.translate(0, -.5, 0); const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = 1 + .10 * Math.sin(y * 9 + x * 2) + .22 * Math.exp(-((y + .04) ** 2) * 90); P.setXYZ(i, x * k + .35 * Math.sin(y * 3.1), y < -.95 ? y + .05 * x + .025 * Math.sin(z * 6) : y, z * k); } return weld([g]); }
function clot() { const g = new T.SphereGeometry(1, 18, 12), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = 1 + .16 * Math.sin(x * 7 + z * 4) + .12 * Math.sin(z * 9 - y * 6); P.setXYZ(i, x * k, y * k, z * k); } g.computeVertexNormals(); return g; }
// 从肚子里拖出来的几圈肠子：根部在原点，往外鼓一下再垂下去
function guts() { const L = [[-.055, .20, .5], [.0, .30, 1.7], [.05, .23, 2.9]].map(([x, d, a]) => { const p = []; for (let i = 0; i <= 14; i++) { const t = i / 14, u = Math.sin(t * Math.PI); p.push(V(x + (t - .5) * .09 + .018 * Math.sin(t * 11 + a), -d * u + .012 * Math.sin(t * 17 + a), .035 * Math.sin(Math.min(1, t * 3) * 1.57) * Math.min(1, (1 - t) * 3) + .012 * Math.cos(t * 9 + a))); } return new T.TubeGeometry(new T.CatmullRomCurve3(p), 60, .0165, 9); }); return weld(L); }
// 身上的洞：挂在哪根骨头上、离骨头多远、多大
const HOLE = { heart: ['chest', V(.040, .03, .158), .070], gut: ['hips', V(.0, .13, .135), .070], eyeL: ['head', V(.032, .138, .076), .017], eyeR: ['head', V(-.032, .138, .076), .017] }, OUT = new T.Quaternion().setFromUnitVectors(V(0, -1, 0), V(0, 0, 1));
// 每种缝上去的肢体有多粗，伤口要长在它的表面
const GIRTH = { arm: .082, mitt: .050, spine: .040, legs: .066, stilt: .056 };
export class Stump {
  constructor(scene, her) { this.her = her; this.meat = inst(scene, torn(), surface('flesh'), 8); this.bone = inst(scene, shaft(), surface('bone'), 40); this.clot = inst(scene, clot(), surface('flesh'), 12); this.guts = inst(scene, guts(), surface('growth'), 1); this.meshes = [this.meat, this.bone, this.clot, this.guts]; this.bodies = this.meshes.map(mesh => ({ mesh, inst: true })); this.live = new Set(); }
  // stub：哪几处断着；on：缝着什么、还剩多少
  update(stub, on) {
    const show = Object.keys(stub).length > 0 || LIMBS.some(s => on[s]?.hp < .75); if (!show && !this.live.size) return; const B = this.her.b, M = this.her.root.matrixWorld, m = new T.Matrix4(), now = new Set();
    for (const o of this.meshes) { o.visible = show; keep(o); o.instanceMatrix.array.fill(0); }
    const put = (o, i, p, q, s) => { o.setMatrixAt(i, m.compose(p, q, s).premultiply(M)); const k = o.id + '.' + i; now.add(k); if (!this.live.has(k)) o.geometry.attributes.wasI.array.set(m.elements, i * 16); }, rod = (i, a, b, r) => { const d = b.clone().sub(a), l = d.length(); put(this.bone, i, a, new T.Quaternion().setFromUnitVectors(V(0, -1, 0), d.divideScalar(l || 1)), V(r, l, r)); };
    LIMBS.forEach((s, n) => {
      const S = STUB[s], A = B[S.par], E = B[S.end], q = A.q.clone().multiply(S.q), side = V(1, 0, 0).applyQuaternion(q), dir = E.p.clone().sub(A.p).normalize(), c = A.p.clone().lerp(E.p, CUT);
      if (stub[s]) { put(this.meat, n, c, q, V(S.r, S.r, S.r)); const a0 = c.clone().addScaledVector(dir, -.02), to = S.arm ? V(-S.sx * .021, -.068, .02).applyQuaternion(E.q).add(E.p) : E.p.clone().addScaledVector(dir, .093);
        if (S.arm) { rod(n * 2, a0.clone().addScaledVector(side, .015), to.clone().addScaledVector(side, .010).addScaledVector(dir, .018), .0085); rod(n * 2 + 1, a0.clone().addScaledVector(side, -.015), to.clone().addScaledVector(side, -.012).addScaledVector(dir, .010), .0075); put(this.clot, n, to, E.q, V(.026, .021, .030)); }
        else { rod(n * 2, a0.clone().addScaledVector(side, .010), to, .0165); rod(n * 2 + 1, a0.clone().addScaledVector(side, -.024), c.clone().lerp(to, .42).addScaledVector(side, -.030), .0085); } return; }
      const g = on[s]; if (!g || g.hp >= .75) return; const w = 1 - g.hp / .75, r = GIRTH[g.k] * (.88 + .12 * g.lv); // 裂口：一块翻出来的肉，戳着骨茬；第二块要伤得更重才有
      // 朝外偏后，从背后看得见；每处一块翻开的肉，扎出三根长短不一的骨茬
      for (const [k, f, x, need] of [[0, .30, .75, 0], [1, .68, .25, .4]]) { const u = (w - need) / (1 - need); if (u <= 0) continue; const out = V(x * S.sx, 0, -Math.sqrt(1 - x * x)).applyQuaternion(q), p = A.p.clone().lerp(E.p, f).addScaledVector(out, r * .80), z = .55 + .6 * u; put(this.clot, 2 + n * 2 + k, p, q, V(r * .75 * z, r * 1.2 * z, r * .75 * z)); for (let b = 0; b < 3; b++) rod(8 + (n * 2 + k) * 3 + b, p.clone().addScaledVector(dir, (b - 1) * .022), p.clone().addScaledVector(out, r * .75 + (.045 + .075 * u) * (1 - .22 * b)).addScaledVector(dir, (b - .7) * .05).addScaledVector(side, (b - 1) * .028), .0105); }
    });
    Object.keys(HOLE).forEach((s, n) => { if (!stub[s]) return; const [bone, off, r] = HOLE[s], b = B[bone], q = b.q.clone().multiply(OUT), L = (x, y, z) => V(x, y, z).add(off).applyQuaternion(b.q).add(b.p); put(this.meat, 4 + n, L(0, 0, 0), q, V(r, r * .55, r * 1.1));
      if (s === 'heart') for (let i = 0; i < 8; i++) { const m = i % 2 ? 1 : -1, y = (i >> 1) * .034 - .05, x = m * (.076 - .006 * (i >> 1)); rod(32 + i, L(x, y, -.004), L(m * (.020 + .014 * ((i * .618) % 1)), y - .012, .046 + .016 * ((i * .37) % 1)), .0078); } // 断开往外翘的肋骨
      if (s === 'gut') put(this.guts, 0, L(0, -.01, .012), b.q, V(1, 1, 1)); if (n > 1) put(this.clot, 8 + n, L(0, -.022, .004), b.q, V(.006, .030, .005)); }); this.live = now;
  }
}
