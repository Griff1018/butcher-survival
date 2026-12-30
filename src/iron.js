// 铁桶身上的铁：十一块，各自铆在一个部件上。弱点每爆一次就崩飞一块，露出底下的肉；死的时候剩下的全崩开。
// 掉下来的铁有自己的重量：飞、撞墙、弹两下、躺平，过一阵沉下去。
import * as T from 'three';
import { surface } from './world.js';
import { weld } from './gun.js';
import { GEO } from './foes.js';
import { inst, keep, tumble } from './props.js';
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), rnd = (a, b) => a + Math.random() * (b - a), ROWS = 8, LOOSE = 12;
// 一块弯铁板：角度 a（0 是正面）、高度 y，两面加边；f 改每个高度的粗细，砸痕和铆钉都是真的凹凸
function plate(a0, a1, y0, y1, rx, rz, f = () => 1, rows = 3, t = .013) {
  const n = 20, m = 10, p = [], ix = [], ring = Math.abs(a1 - a0) > 6.2, at = (i, j, o) => { const a = a0 + (a1 - a0) * i / n, v = j / m, y = y0 + (y1 - y0) * v, k = f(v, a), d = .006 * Math.sin(a * 5.3 + y * 31) * Math.sin(y * 23 - a * 3) - .012 * Math.exp(-((a - a0 - .6 * (a1 - a0)) ** 2 * 9 + (v - .4) ** 2 * 30)), lip = v < .06 || v > .94 ? .007 : 0; p.push(Math.sin(a) * (rx * k + d + lip - o), y, Math.cos(a) * (rz * k + d + lip - o)); };
  for (const o of [0, t]) for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) at(i, j, o); const W = m + 1, S = (n + 1) * W, q = (a, b, c, d) => ix.push(a, b, c, b, d, c);
  const up = y1 > y0 ? 1 : -1, turn = (a, b, c, d) => up > 0 ? q(a, b, c, d) : q(a, c, b, d);
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * W + j, b = a + W; turn(a, b, a + 1, b + 1); turn(S + a, S + a + 1, S + b, S + b + 1); } for (let i = 0; i < n; i++) { const a = i * W, b = a + W; turn(a, S + a, b, S + b); turn(a + m, b + m, S + a + m, S + b + m); } if (!ring) for (let j = 0; j < m; j++) { turn(j, j + 1, S + j, S + j + 1); const e = n * W + j; turn(e, S + e, e + 1, S + e + 1); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); const L = [g];
  for (const v of [.09, .91].slice(0, rows)) for (let i = 0; i < 7; i++) { const a = a0 + (a1 - a0) * (i + .5) / 7, k = f(v, a), s = new T.SphereGeometry(.011, 6, 5); s.translate(Math.sin(a) * (rx * k + .008), y0 + (y1 - y0) * v, Math.cos(a) * (rz * k + .008)); L.push(s); } return weld(L);
}
const PI = Math.PI, G = {
  helm: () => GEO.helm(),
  breast: () => plate(-1.38, 1.38, -.02, .46, .292, .262, (v, a) => .90 + .16 * Math.sin(Math.min(1, v * 1.15) * PI) + .05 * Math.exp(-a * a * 14)),
  back: () => plate(PI - 1.36, PI + 1.36, -.02, .48, .290, .245, v => .92 + .12 * Math.sin(v * PI)),
  waist: () => plate(-PI, PI, -.20, .17, .285, .225, v => 1.12 - .16 * v),
  shoulder: () => weld([plate(-PI, PI, -.29, -.05, .122, .122, v => .95 + .12 * v), plate(-PI, PI, -.10, .085, .168, .160, v => 1.05 - .62 * v * v)]),
  bracer: () => plate(-PI, PI, -.34, -.02, .108, .108, v => .82 + .28 * v),
  cuisse: () => plate(-PI, PI, -.40, -.02, .158, .165, v => .86 + .18 * v),
  greave: () => weld([plate(-PI, PI, -.42, -.03, .118, .124, v => .84 + .22 * v), plate(-1.1, 1.1, -.07, .08, .140, .152, v => .8 + .25 * Math.sin(v * PI))]),
};
// 每块：形状、长在哪个部件上、从哪个方位打得到、眼睛长在哪、叫什么
export const PLATES = {
  helm: ['helm', 2, 0, [0, .12, .16]], breast: ['breast', 1, 0, [0, .24, .30]], back: ['back', 1, PI, [0, .25, -.28]], waist: ['waist', 0, 0, [0, .0, .27]],
  shoulderL: ['shoulder', 3, 1.25, [.17, -.02, 0]], bracerL: ['bracer', 4, .9, [.11, -.16, .04]], cuisseL: ['cuisse', 5, .9, [.16, -.2, .06]], greaveL: ['greave', 6, .9, [.12, -.18, .06]],
  shoulderR: ['shoulder', 7, -1.25, [-.17, -.02, 0]], bracerR: ['bracer', 8, -.9, [-.11, -.16, .04]], cuisseR: ['cuisse', 9, -.9, [-.16, -.2, .06]], greaveR: ['greave', 10, -.9, [-.12, -.18, .06]],
};
const KEYS = Object.keys(PLATES);
export class Iron {
  constructor(scene, world) { this.world = world; this.m = {}; this.per = {}; const mat = surface('iron'); for (const k of KEYS) { const g = PLATES[k][0]; (this.per[g] ||= []).push(k); } for (const g in this.per) this.m[g] = inst(scene, G[g](), mat, ROWS * this.per[g].length + LOOSE); this.bodies = Object.values(this.m).map(mesh => ({ mesh, inst: true })); this.rows = Array(ROWS).fill(null); this.loose = []; this.n = {}; this.o = new T.Object3D(); }
  // 给一只铁桶穿上；八只以上就不穿（同场本来到不了）
  wear(e) { const r = this.rows.indexOf(null); if (r < 0) return; this.rows[r] = e; e.iron = { r, on: new Set(KEYS), fresh: true }; e.bare = []; }
  // 从她站的方位打过去，是打在铁上还是肉上
  hits(e, a) { return !e.iron || !e.iron.on.size || e.bare.some(b => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) < .9); }
  pick(e) { const L = [...e.iron.on]; return L[Math.random() * L.length | 0]; }
  // 崩掉一块；power 越大飞得越远
  pop(e, k, dir, power = 1) {
    if (!e.iron?.on.delete(k)) return null; const [g, part, a] = PLATES[k], M = e.M[part], x = V(), q = new T.Quaternion(), s = V(); M.decompose(x, q, s); e.bare.push(a); const N = this.per[g].length * ROWS, i = this.n[g] = ((this.n[g] ?? -1) + 1) % LOOSE; this.loose = this.loose.filter(l => l.g !== g || l.i !== N + i); const b = e.face + a, out = V(Math.sin(b), 0, Math.cos(b)).multiplyScalar(4.5 * power).addScaledVector(dir, 2.5 * power);
    this.loose.push({ g, i: N + i, x, q, s: s.x, v: out.setY(rnd(3.5, 6.5) * power), w: V(rnd(-14, 14), rnd(-10, 10), rnd(-14, 14)), t: 0, n: 0, fresh: true }); return x.clone();
  }
  free(e) { if (e.iron) { this.rows[e.iron.r] = null; e.iron = null; } }
  clear() { this.rows.fill(null); this.loose = []; for (const g in this.m) { const m = this.m[g]; m.instanceMatrix.array.fill(0); m.instanceMatrix.needsUpdate = true; m.visible = false; } }
  update(dt, list, clank) {
    const o = this.o, busy = this.rows.some(Boolean) || this.loose.length; for (const g in this.m) { const m = this.m[g]; m.visible = !!busy; if (busy) { keep(m); m.instanceMatrix.array.fill(0); } } if (!busy) return;
    this.rows.forEach((e, r) => { if (!e) return; if (!list.includes(e)) { this.free(e); return; } for (const g in this.per) this.per[g].forEach((k, j) => { if (!e.iron.on.has(k)) return; const m = this.m[g], i = r * this.per[g].length + j, E = e.M[PLATES[k][1]]; m.setMatrixAt(i, E); m.instanceColor.array.set([e.flash * e.flash * .6, e.glow * .5, .1], i * 3); if (e.iron.fresh) m.geometry.attributes.wasI.array.set(E.elements, i * 16); }); e.iron.fresh = false; });
    this.loose = this.loose.filter(l => { l.t += dt; if (l.t > 16) return false; l.low = .07 * l.s; tumble(l, dt, this.world, clank); const m = this.m[l.g]; o.position.copy(l.x); if (l.t > 14) o.position.y -= (l.t - 14) * .25; o.quaternion.copy(l.q); o.scale.setScalar(l.s); o.updateMatrix(); m.setMatrixAt(l.i, o.matrix); m.instanceColor.array.set([0, 0, .1], l.i * 3); if (l.fresh) { m.geometry.attributes.wasI.array.set(o.matrix.elements, l.i * 16); l.fresh = false; } return true; });
  }
}
