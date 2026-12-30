// 几样东西共用的零件：带动态模糊记录的实例网格、把雕出来的曲面变成网格、祭坛和巨物身上伸出来的手
import * as T from 'three';
import { GEO } from './foes.js';
export const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), rnd = (a, b) => a + Math.random() * (b - a), ease = t => t * t * (3 - 2 * t);
export const geoOf = n => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(n.P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n.N, 3)); g.setIndex(n.I); return g; };
// wasI：上一帧的位置，动态模糊要用
export function inst(scene, g, m, n) { g.setAttribute('wasI', new T.InstancedBufferAttribute(new Float32Array(n * 16), 16).setUsage(T.DynamicDrawUsage)); const o = new T.InstancedMesh(g, m, n); o.instanceMatrix.setUsage(T.DynamicDrawUsage); o.instanceMatrix.array.fill(0); for (let i = 0; i < n; i++) o.setColorAt(i, new T.Color(0, 0, 0)); o.frustumCulled = false; o.castShadow = o.receiveShadow = true; o.visible = false; scene.add(o); return o; }
export const keep = o => { const W = o.geometry.attributes.wasI; W.array.set(o.instanceMatrix.array); W.needsUpdate = o.instanceMatrix.needsUpdate = true; if (o.instanceColor) o.instanceColor.needsUpdate = true; };
export const hide = (...L) => { for (const o of L) { o.visible = false; o.instanceMatrix.array.fill(0); o.geometry.attributes.wasI.array.fill(0); } };
// 一整条死人的手臂，肩在原点，朝 +y 伸，手肘弯着
export function reachArm() {
  const p = [], n = [], ix = []; const add = (g, m) => { g = g.clone(); g.applyMatrix4(m); const o = p.length / 3; p.push(...g.attributes.position.array); n.push(...g.attributes.normal.array); if (g.index) for (const i of g.index.array) ix.push(i + o); else for (let i = 0; i < g.attributes.position.count; i++) ix.push(i + o); };
  const flip = new T.Matrix4().makeRotationX(Math.PI), fore = new T.Matrix4().makeRotationX(.55).setPosition(0, .31, 0).multiply(flip); add(GEO.armU(), flip); add(GEO.armF(), fore); add(GEO.hand(), fore); const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); g.setIndex(ix); return g;
}
// 掉下来的东西：飞、撞墙、弹两下、躺平。l：{ x 位置, q 角度, v 速度, w 转速, n 弹过几次, low 躺着时离地多高 }；bump 落地时叫一次
const spin = new T.Quaternion(), axis = new T.Vector3();
export function tumble(l, dt, world, bump) {
  if (l.n >= 4) return; l.v.y -= 17 * dt; l.x.addScaledVector(l.v, dt); const w = l.w.length(); if (w > .01) l.q.premultiply(spin.setFromAxisAngle(axis.copy(l.w).divideScalar(w), w * dt)); const c = { x: l.x.x, z: l.x.z }; world.collide(c, .15); if (Math.hypot(c.x - l.x.x, c.z - l.x.z) > .001) { l.v.x *= -.35; l.v.z *= -.35; l.x.x = c.x; l.x.z = c.z; }
  if (l.x.y < l.low && l.v.y < 0) { l.x.y = l.low; l.v.y *= -.34; l.v.x *= .6; l.v.z *= .6; l.w.multiplyScalar(.45); if (++l.n < 3) bump?.(l.x); }
}
