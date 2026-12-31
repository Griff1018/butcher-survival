// 血肉祭坛和拴住她的那根桩：这里只管长什么样；谁来献祭、什么时候断，都在 events.js
import * as T from 'three';
import { limb, weld } from './gun.js';
import { surface } from './world.js';
import { nets, mix, ball, bone, cut } from './figure.js';
import { lump } from './grafts.js';
import { V, rnd, geoOf, inst, keep, hide, reachArm } from './props.js';
const rope = () => weld([0, 2.1, 4.2].map(a => limb([0, .33, .67, 1].map(y => [Math.cos(a + y * 4.2) * .014, y - .5, Math.sin(a + y * 4.2) * .014]), t => .013 + .004 * Math.sin(t * 6.28 + a), 8, 6))); // 三股拧在一起，每节接着上一节拧
// 坛：一堆叠在一起的人，中间塌下去一个坑，坑里一颗还在跳的心
const mound = () => geoOf(nets((x, y, z) => {
  let d = ball(x, y, z, 0, .12, 0, 1.0, .62, 1.0); d = mix(d, ball(x, y, z, 0, .62, 0, .62, .36, .62), .18); if (d > .6) return d;
  for (let i = 0; i < 9; i++) { const a = i * .698, r = .86 - .03 * (i % 3), h = .18 + .2 * (i % 3), A = [Math.sin(a) * r, h, Math.cos(a) * r], B = [Math.sin(a + .75) * (r - .06), h + .24, Math.cos(a + .75) * (r - .06)], C = [Math.sin(a + 1.0) * .56, h + .42, Math.cos(a + 1.0) * .56]; d = mix(d, bone(x, y, z, A, B, .15, .105), .05); d = mix(d, bone(x, y, z, B, C, .085, .055), .04); const hd = [Math.sin(a - .16) * (r + .06), h + .05, Math.cos(a - .16) * (r + .06)]; if (i % 2 === 0) d = mix(d, ball(x, y, z, ...hd, .125, .15, .135), .04); }
  d = cut(d, ball(x, y, z, 0, 1.0, 0, .36, .30, .36), .08); return d + .012 * Math.sin(x * 15 + y * 9) * Math.sin(z * 14 - y * 11); }, [-1.4, -.1, -1.4], [1.4, 1.25, 1.4], .055));
// 桩：几股肉拧上去，顶上裂开一张没有牙的口子，脐带从那儿出来
const post = () => geoOf(nets((x, y, z) => { let d = bone(x, y, z, [0, -.1, 0], [.05, 1.35, .04], .24, .13); for (let i = 0; i < 4; i++) for (let j = 0; j < 7; j++) { const a = i * 1.571 + j * .5, b = a + .5, r = .21 - .018 * j, q = .20 - .018 * j; d = mix(d, bone(x, y, z, [Math.sin(a) * r, j * .21 - .05, Math.cos(a) * r], [Math.sin(b) * q, j * .21 + .16, Math.cos(b) * q], .075, .068), .03); } for (let i = 0; i < 6; i++) { const a = i * 1.047; d = mix(d, bone(x, y, z, [Math.sin(a) * .2, .1, Math.cos(a) * .2], [Math.sin(a) * .55, -.05, Math.cos(a) * .55], .09, .035), .07); } d = mix(d, ball(x, y, z, .05, 1.42, .04, .21, .19, .21), .08); return cut(d, ball(x, y, z, .05, 1.56, .04, .10, .16, .10), .05); }, [-.7, -.15, -.7], [.7, 1.75, .7], .036));
const N = 34, ARMS = 20;
export class Altar {
  constructor(scene) {
    const m = surface('mass'); this.mound = inst(scene, mound(), m, 1); this.heart = inst(scene, lump(), surface('growth'), 1); this.arms = inst(scene, reachArm(), surface('flesh'), ARMS); this.post = inst(scene, post(), surface('mass'), 1); this.cord = inst(scene, rope(), surface('growth'), N); this.bodies = [this.mound, this.heart, this.arms, this.post, this.cord].map(mesh => ({ mesh, inst: true })); this.o = new T.Object3D(); this.t = 0;
    this.at = Array.from({ length: ARMS }, (_, i) => { const a = i * 2.4, r = i < 7 ? .55 : .92, h = i < 7 ? .72 : .3; return { p: V(Math.sin(a) * r, h, Math.cos(a) * r), q: new T.Quaternion().setFromUnitVectors(V(0, 1, 0), V(Math.sin(a) * .55, 1, Math.cos(a) * .55).normalize()), ph: rnd(0, 6), s: rnd(1.0, 1.3), g: 0 }; });
  }
  clear() { hide(this.mound, this.heart, this.arms, this.post, this.cord); for (const a of this.at) a.g = 0; }
  // k 长出来多少，fed 喂了几只，beat 刚吃下一只，flash 挨打
  altar(dt, x, k, fed, beat, flash) {
    this.t += dt; const t = this.t, o = this.o, s = (1 + .022 * fed) * (1 + .05 * beat), L = [this.mound, this.heart, this.arms], first = !this.mound.visible; for (const m of L) { m.visible = true; keep(m); } const y = -1.5 * (1 - k); o.rotation.set(0, x.x, 0); o.position.set(x.x, y, x.z); o.scale.set(s, s * (1 + .02 * Math.sin(t * 3)), s); o.updateMatrix(); this.mound.setMatrixAt(0, o.matrix); const base = o.matrix.clone();
    const p = .5 + .5 * Math.max(Math.sin(t * 6), .7 * Math.sin(t * 6 - 1.1)) ** 3, h = (.23 + .05 * p + .08 * beat) * (1 + .03 * fed); o.position.set(x.x, y + (.88 + .1 * beat) * s, x.z); o.rotation.set(.2, t * .3, 0); o.scale.set(h, h * 1.15, h); o.updateMatrix(); this.heart.setMatrixAt(0, o.matrix);
    this.at.forEach((a, i) => { a.g += ((i < 7 + fed ? 1 : 0) - a.g) * Math.min(1, dt * 6); o.position.copy(a.p); o.quaternion.copy(a.q); o.rotateX(.4 * Math.sin(t * 1.4 + a.ph)); o.rotateZ(.35 * Math.sin(t * 1.1 + a.ph * 2)); o.scale.setScalar(Math.max(.001, a.g * a.s)); o.updateMatrix(); o.matrix.premultiply(base); this.arms.setMatrixAt(i, o.matrix); });
    for (const m of L) for (let i = 0; i < m.count; i++) m.instanceColor.array[i * 3] = flash * .7; if (first) for (const m of L) m.geometry.attributes.wasI.array.set(m.instanceMatrix.array);
  }
  // 桩和脐带。to 是她肚子的位置；taut 0 松、1 绷紧
  stake(dt, x, k, to, taut, flash) {
    this.t += dt; const t = this.t, o = this.o, first = !this.post.visible; for (const m of [this.post, this.cord]) { m.visible = true; keep(m); } o.position.set(x.x, -1.7 * (1 - k), x.z); o.rotation.set(.05 * Math.sin(t * 2), x.z, .05 * Math.sin(t * 1.7) + flash * .08); o.scale.setScalar(1); o.updateMatrix(); this.post.setMatrixAt(0, o.matrix); this.post.instanceColor.array[0] = flash * .7;
    const a = V(x.x + .05, 1.45 * k, x.z + .04), up = V(0, 1, 0), at = (u, q) => { const sag = (1 - taut) * 1.05 * Math.sin(u * Math.PI); q.lerpVectors(a, to, u); q.y = Math.max(.07, q.y - sag); q.x += .05 * Math.sin(u * 14 + t * 5) * Math.sin(u * Math.PI); q.z += .05 * Math.cos(u * 12 + t * 4) * Math.sin(u * Math.PI); return q; }, p = V(), q = V();
    for (let i = 0; i < N; i++) { at(i / N, p); at((i + 1) / N, q); const d = q.clone().sub(p), l = d.length() || 1e-3; o.position.copy(p).lerp(q, .5); o.quaternion.setFromUnitVectors(up, d.divideScalar(l)); const w = 2.1 + .55 * Math.sin(i * .9 - t * 9) ** 4; /* 一鼓一鼓往她身上抽 */ o.scale.set(w, l * 1.08, w); o.updateMatrix(); this.cord.setMatrixAt(i, o.matrix); } if (first) for (const m of [this.post, this.cord]) m.geometry.attributes.wasI.array.set(m.instanceMatrix.array);
  }
}
// 偷肉贼背上的那一块：每种器官备一份
export class Loot {
  constructor(scene, held) { this.m = {}; for (const k in held) { const { mesh, sc } = held[k]; this.m[k] = { mesh: inst(scene, mesh.geometry.clone(), mesh.material, 1), sc }; } this.bodies = Object.values(this.m).map(i => ({ mesh: i.mesh, inst: true })); this.o = new T.Object3D(); }
  show(k, chest) { for (const n in this.m) { const { mesh, sc } = this.m[n]; if (n !== k) { mesh.visible = false; continue; } const first = !mesh.visible; mesh.visible = true; keep(mesh); this.o.position.set(k === 'heart' || k === 'eye' ? 0 : .14, k === 'heart' || k === 'eye' ? .28 : .62, -.2); this.o.rotation.set(.25, 0, .35); const f = k === 'heart' || k === 'eye' ? 2.4 : 1.5; this.o.scale.set(sc[0] * f, sc[1] * f, sc[2] * f); this.o.updateMatrix(); this.o.matrix.premultiply(chest); mesh.setMatrixAt(0, this.o.matrix); if (first) mesh.geometry.attributes.wasI.array.set(mesh.instanceMatrix.array); } }
  clear() { for (const n in this.m) this.m[n].mesh.visible = false; }
}
