// 右下角的全身剪影：用她静止姿势的真实网格投影成一张剪影，换过的部位用同样的办法画成红色。只在换件时重画，平时不花时间。
import * as T from 'three';
import { V, J } from './rig.js';
const W = 260, H = 440, S = 200, A = .7, C = Math.cos(A), N = Math.sin(A);
const px = (x, y, z) => [W * .46 + (x * C - z * N) * S, H - 14 - y * S];
export class Shade {
  constructor(her, grafts, el) { this.her = her; this.grafts = grafts; el.width = W; el.height = H; this.x = el.getContext('2d'); this.key = null; }
  layer(draw, fill, edge) { // 剪影加一圈细边
    const a = document.createElement('canvas'), b = document.createElement('canvas'); a.width = b.width = W; a.height = b.height = H; const g = a.getContext('2d'); g.fillStyle = g.strokeStyle = '#fff'; g.lineWidth = .7; draw((p, q, r) => { g.beginPath(); g.moveTo(...p); g.lineTo(...q); g.lineTo(...r); g.closePath(); g.fill(); g.stroke(); });
    const h = b.getContext('2d'); for (let i = 0; i < 12; i++) h.drawImage(a, Math.cos(i * .5236) * 1.8, Math.sin(i * .5236) * 1.8); h.globalCompositeOperation = 'source-in'; h.fillStyle = edge; h.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-in'; g.fillStyle = fill; g.fillRect(0, 0, W, H); h.globalCompositeOperation = 'source-over'; h.drawImage(a, 0, 0); return b;
  }
  body() { const { R0: R, BI, index: I, bones } = this.her, gone = this.grafts.cut(), skip = i => { const b = BI[i * 4], n = bones[b]?.n; return gone.has(b) && R[i * 3 + 1] < gone.get(b) || n === 'knife' || n === 'rod'; }, at = i => px(R[i * 3], R[i * 3 + 1], R[i * 3 + 2]); return this.layer(t => { for (let i = 0; i < I.length; i += 3) if (!skip(I[i])) t(at(I[i]), at(I[i + 1]), at(I[i + 2])); }, '#171110', '#7d6d65'); }
  update() {
    const key = Object.entries(this.grafts.on).map(([s, g]) => s + g.k + g.lv + (g.hp < .4)).concat(Object.keys(this.grafts.stub)).join(); if (key === this.key) return; this.key = key; const cut = Object.keys(this.grafts.stub).join(); if (!this.base || cut !== this.cutK) { this.cutK = cut; this.base = this.body(); } const g = this.x; g.clearRect(0, 0, W, H); g.drawImage(this.base, 0, 0); if (!key) return;
    const m = new T.Matrix4(), v = V(); for (const [torn, fill, edge] of [[false, '#8e0f12', '#e0604f'], [true, '#2a0607', '#ffb09c']]) g.drawImage(this.layer(t => { for (const it of this.grafts.items) { const geo = it.mesh.geometry, P = geo.attributes.position, I = geo.index.array; for (const [n, [bone, q, off, sc]] of it.at.entries()) { const o = this.grafts.on[it.slots[n]]; if (o?.k !== it.part || o.hp < .4 !== torn) continue; const k = .88 + .12 * o.lv; m.compose(V(...off).applyQuaternion(sc[1] > .2 ? q : new T.Quaternion()).add(J[bone]), q, V(sc[0] * k, sc[1], sc[2] * k)); const at = i => { v.fromBufferAttribute(P, i).applyMatrix4(m); return px(v.x, v.y, v.z); }; for (let i = 0; i < I.length; i += 3) t(at(I[i]), at(I[i + 1]), at(I[i + 2])); } } }, fill, edge), 0, 0);
  }
}
