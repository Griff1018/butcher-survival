// 肉芽增生看得见的那部分：地里一簇簇拱出来的肉粒和肉须，和粘住脚、越扯越细最后崩断的肉丝。
// 只长在玩家周围一圈格子里，格子的位置是固定的，所以走开再回来还是同一簇。地面本身变成肉由 world.js 的材质画。
import * as T from 'three';
import { surface } from './world.js';
import { inst, keep } from './props.js';
import { V } from './rig.js';
const STEP = .95, SIDE = 23, N = SIDE * SIDE, FAR = STEP * SIDE / 2, M = 14, SNAP = .95, UP = V(0, 1, 0);
const hash = (i, j, k) => { const s = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); }, soft = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
// 一簇：贴地的一堆肉粒，大小不一挤在一起，缝里钻出几根细长带弯钩的肉须
function tuft() {
  const p = [], ix = [], tube = (rows, ring) => { const at = p.length / 3; rows.forEach(([x, y, z, r, flat], q) => { for (let j = 0; j < ring; j++) { const b = j / ring * 6.283 + q * .4; p.push(x + Math.cos(b) * r, y + (flat || 0), z + Math.sin(b) * r); } }); for (let q = 0; q < rows.length - 1; q++) for (let j = 0; j < ring; j++) { const o = at + q * ring + j, n = at + q * ring + (j + 1) % ring; ix.push(o, o + ring, n, n, o + ring, n + ring); } };
  for (let i = 0; i < 13; i++) { const a = i * 2.4, d = .085 * Math.sqrt(i) * (1 + .15 * Math.sin(i * 5)), r = .065 + .055 * hash(i, 3, 1) + (i < 3 ? .03 : 0), y = .10 * Math.max(0, 1 - d / .34); tube([0, .38, .72, .93, 1].map(u => [Math.cos(a) * d, y + r * (1.5 * u - .5), Math.sin(a) * d, r * [.75, 1.05, .82, .42, .001][Math.round(u * 4)]]), 7); }
  for (let f = 0; f < 5; f++) { const a = f * 1.9 + .6, h = .24 + .24 * hash(f, 7, 2), w = .022 + .014 * hash(f, 9, 3), c = .10 + .16 * hash(f, 5, 4), b0 = .07 + .03 * f; tube(Array.from({ length: 9 }, (_, q) => { const u = q / 8, k = b0 + c * Math.sin(u * 2.9) * (.4 + u), t = a + .9 * u * (f % 2 ? 1 : -1); return [Math.cos(t) * k, h * (u - .38 * u ** 4) + .02, Math.sin(t) * k, w * (1 - u) ** .7 * (1 + .25 * Math.sin(q * 2.3)) + .0008]; }), 6); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
export class Sprout {
  constructor(scene, her, on) {
    this.her = her; this.on = on; this.o = new T.Object3D(); this.a = V(); this.b = V(); this.press = new Map(); this.list = []; this.wait = 0;
    this.mesh = new T.InstancedMesh(tuft(), surface('sinew'), N); this.mesh.frustumCulled = false; this.mesh.castShadow = false; this.mesh.receiveShadow = true; this.mesh.visible = false; this.mesh.instanceMatrix.array.fill(0); scene.add(this.mesh);
    // 肉丝：两头粗中间细，竖着一单位长
    const g = new T.CylinderGeometry(1, 1, 1, 7, 8, true), q = g.attributes.position; for (let i = 0; i < q.count; i++) { const k = .30 + 2.8 * q.getY(i) ** 2; q.setX(i, q.getX(i) * k); q.setZ(i, q.getZ(i) * k); } g.computeVertexNormals();
    this.cord = inst(scene, g, surface('sinew'), M); this.bodies = [{ mesh: this.cord, inst: true }]; this.cord.visible = false; this.t = 0;
  }
  clear() { this.list.length = 0; this.press.clear(); this.mesh.visible = this.cord.visible = false; }
  // grown(x, z) 那一点的场地长到几成；k 拖人的力度 0–1；down 脚踩在地上
  update(dt, x, grown, k, down) {
    this.t += dt; const M0 = this.mesh, o = this.o, t = this.t, ci = Math.round(x.x / STEP), cj = Math.round(x.z / STEP), H = SIDE >> 1; let n = 0;
    for (let i = ci - H; i <= ci + H; i++) for (let j = cj - H; j <= cj + H; j++) {
      const at = .10 + .72 * hash(i, j, 1), px = (i + hash(i, j, 2) - .5) * STEP, pz = (j + hash(i, j, 3) - .5) * STEP, d = Math.hypot(px - x.x, pz - x.z); if (d > FAR) continue; const g = grown(px, pz); if (g <= at) continue;
      // 踩过的被压扁，松开后慢慢鼓回来
      const id = i * 4096 + j; let s = this.press.get(id) || 0; if (down && d < .55) s = Math.min(1, s + dt * 14); else if (s) s = Math.max(0, s - dt * 1.1); if (s) this.press.set(id, s); else this.press.delete(id);
      const big = hash(i, j, 4), r = soft((g - at) / .20) * soft((FAR - d) / 1.6) * (.85 + 1.0 * big * big) * (.8 + .4 * g), beat = 1 + .07 * Math.sin(t * 3.1 + big * 9), near = Math.max(0, 1 - d / 2.6) * (1 - s) * .55;
      // 靠近的那几簇会朝人歪过来
      o.position.set(px, 0, pz); o.rotation.set((x.z - pz) / (d + .1) * near + .10 * Math.sin(t * 1.7 + big * 20), hash(i, j, 5) * 6.283, -(x.x - px) / (d + .1) * near + .10 * Math.cos(t * 1.4 + big * 30), 'ZXY'); o.scale.set(r * (1 + .5 * s), r * beat * (1 - .75 * s), r * (1 + .5 * s)); o.updateMatrix(); M0.setMatrixAt(n++, o.matrix);
    }
    M0.count = n; M0.visible = n > 0; M0.instanceMatrix.needsUpdate = true; this.cords(dt, k, down);
  }
  cords(dt, k, down) {
    const C = this.cord, o = this.o, R = this.her.root.matrixWorld; this.wait -= dt;
    if (k > .06 && down && this.wait <= 0 && this.list.length < M) for (const n of ['footL', 'footR']) { const f = this.a.copy(this.her.b[n].p).applyMatrix4(R); if (f.y > .17 || this.list.filter(c => c.n === n).length >= M / 2) continue; this.wait = .11 - .06 * k; const a = Math.random() * 6.283; this.list.push({ n, at: V(f.x + Math.cos(a) * .16, -.02, f.z + Math.sin(a) * .16), h: .02 + Math.random() * .16, r: .020 + .022 * Math.random() * (.5 + k), t: 0, max: SNAP * (.6 + .6 * Math.random()), cut: 0 }); break; }
    this.list = this.list.filter(c => c.cut < .16 && c.t < 3); C.visible = this.list.length > 0; if (!C.visible) return; keep(C); C.instanceMatrix.array.fill(0);
    this.list.forEach((c, i) => { c.t += dt; const e = this.a.copy(this.her.b[c.n].p).applyMatrix4(R); e.y += c.h; const L = e.distanceTo(c.at); if (!c.cut && (L > c.max || !down && L > .5)) { c.cut = .001; c.end = e.clone(); this.on(c.end, k); }
      if (c.cut) { c.cut += dt; e.copy(c.end).lerp(c.at, soft(c.cut / .16)); } const d = this.b.subVectors(e, c.at), l = Math.max(.02, d.length()), w = c.r * Math.min(1.4, .55 / Math.sqrt(l + .08)) * soft(c.t / .08); o.position.copy(c.at).addScaledVector(d, .5); o.quaternion.setFromUnitVectors(UP, d.normalize()); o.scale.set(w, l, w); o.updateMatrix(); C.setMatrixAt(i, o.matrix); });
    C.instanceMatrix.needsUpdate = true;
  }
}
