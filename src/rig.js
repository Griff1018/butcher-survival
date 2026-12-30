// 羊角屠夫的身体：读模型、建骨架、蒙皮、把衣服和头发交给 cloth.js。骨骼姿势由 motion.js 给。
import * as T from 'three';
import { Cloth, Colliders, key } from './cloth.js';

export const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const sat = t => t < 0 ? 0 : t > 1 ? 1 : t, soft = t => { t = sat(t); return t * t * (3 - 2 * t); };

// 静止骨架（米）。身高 1.86（到头顶）
export const J = {
  hips: V(0, .93, 0), spine: V(0, 1.06, -.005), chest: V(0, 1.21, -.012), neck: V(0, 1.47, -.012), head: V(0, 1.565, .0),
  clavR: V(-.03, 1.43, .02), upR: V(-.181, 1.4, -.004), foreR: V(-.212, 1.13, -.01), handR: V(-.27, .885, .06),
  clavL: V(.03, 1.43, .02), upL: V(.181, 1.4, -.008), foreL: V(.212, 1.13, -.014), handL: V(.27, .885, .056),
  thighR: V(-.076, .9, 0), shinR: V(-.096, .47, .018), footR: V(-.106, .1, -.012), toeR: V(-.12, .02, .075),
  thighL: V(.076, .9, 0), shinL: V(.108, .47, .058), footL: V(.124, .1, .036), toeL: V(.15, .02, .12), tag: V(0, 1.462, .052), knife: V(.0174, 1.74721, .0214), rod: V(-.171, 1.0294, .095),
};
for (const [s, x] of [['R', -1], ['L', 1]]) for (let k = 0; k < 4; k++) { const z = [.109, .0915, .074, .0565][k] - (x > 0 ? .004 : 0); J['finger' + s + k] = V(x * .282, .813, z); J['tip' + s + k] = V(x * [.298, .292, .286, .282][k], [.7799, .7752, .777, .7842][k], z + .003); }
export const NAMES = Object.keys(J), ID = Object.fromEntries(NAMES.map((n, i) => [n, i]));
export const TURN = { R: -.16, L: .3 };

// 材质种类，着色器用：0 布 1 皮革 2 皮肤 3 头发 4 角 5 钢 6 指甲
const KIND = { cloth: 0, leather: 1, skin: 2, hair: 3, horn: 4, steel: 5, nail: 6 };
const ROUGH = [.88, .5, .52, .42, .6, .22, .18], METAL = [0, 0, 0, 0, 0, 1, 0];

export async function loadHer(base = 'assets/') {
  const [d, bin] = await Promise.all([fetch(base + 'her.json').then(r => r.json()), fetch(base + 'her.bin').then(r => r.arrayBuffer())]);
  return new Her(d, new Float32Array(bin), base);
}

class Her {
  constructor(d, F, base) {
    this.root = new T.Group();
    this.bones = NAMES.map(n => ({ n, p: J[n].clone(), q: new T.Quaternion() })); this.b = Object.fromEntries(this.bones.map(b => [b.n, b]));
    this.M = new Float32Array(NAMES.length * 12);
    const parts = d.parts.map(p => { const n = p.n, a = p.at; return { ...p, P: F.subarray(a, a + n * 3), C: F.subarray(a + n * 3, a + n * 6), U: F.subarray(a + n * 6, a + n * 8) }; });
    this.verts = { rest: [], nor: [], col: [], uv: [], kind: [], bi: [], bw: [] }; this.index = [];
    this.colliders(); this.build(parts); this.faces(parts, base); this.geometry(base);
    this.pend = { x: 0, vx: 0 };
  }

  // ---- 权重：由静止位置决定，紧挨着的衣服和身体因此一起动
  torso(x, y) {
    const s = soft((y - 1.0) / .12), c = soft((y - 1.12) / .17), n = soft((y - 1.462) / .06), k = .85 * soft((Math.abs(x) - .075) / .1) * soft((y - 1.27) / .14), w = [];
    const put = (b, v) => { if (v > .004) w.push([ID[b], v]); };
    put('hips', 1 - s); put('spine', s * (1 - c)); put('chest', s * c * (1 - n) * (1 - k)); put(x < 0 ? 'clavR' : 'clavL', s * c * (1 - n) * k); put('neck', n); return w;
  }
  weights(p, x, y, z) {
    const b = p.bone, S = b.slice(-1);
    if (p.leg >= 0) {
      const s = p.leg ? 'L' : 'R', shin = soft((.54 - y) / .14), foot = soft(((p.boot ? .17 : .13) - y) / .08), f = J['foot' + s], t = TURN[s], along = (x - f.x) * Math.sin(t) + (z - f.z) * Math.cos(t), toe = p.boot && y < .13 ? soft((along - .075) / .03) : 0, hip = .7 * soft((y - .84) / .07);
      return [['hips', (1 - shin) * hip], ['thigh' + s, (1 - shin) * (1 - hip)], ['shin' + s, shin * (1 - foot)], ['foot' + s, shin * foot * (1 - toe)], ['toe' + s, shin * foot * toe]].filter(w => w[1] > .004).map(w => [ID[w[0]], w[1]]);
    }
    if (b.startsWith('upperIn') || b.startsWith('foreIn')) { const e = J['fore' + S].y, f = soft((e + .03 - y) / .06), c = soft((y - 1.375) / .06); return [[ID['clav' + S], c], [ID['up' + S], (1 - c) * (1 - f)], [ID['fore' + S], (1 - c) * f]].filter(w => w[1] > .004); }
    if (b === 'up' || b === 'hips') return this.torso(x, y);
    if (b === 'head') { const n = soft((1.535 - y) / .05); return Math.hypot(x, z) < .06 && n > .004 ? [[ID.neck, n], [ID.head, 1 - n]] : [[ID.head, 1]]; }
    return [[ID[b], 1]];
  }
  kindOf(p, c) {
    if (p.bone === 'knife' || p.bone === 'rod') return c[0] > .4 && c[2] > .35 ? KIND.steel : KIND.leather;
    if (p.kind === 'hair') return KIND.hair; if (p.leg >= 0) return p.boot ? KIND.leather : KIND.cloth;
    if (p.kind === 'apron') return KIND.leather; if (p.worn) return KIND.cloth;
    if (c[0] > .4 && c[1] < .1) return KIND.nail; if (c[0] > .8 && c[1] > .4 && c[1] < .9) return KIND.skin;
    if (p.bone === 'head') return c[0] < .4 ? KIND.horn : KIND.skin; if (p.bone === 'hips') return c[0] > c[2] * 1.8 ? KIND.leather : KIND.cloth; return KIND.cloth;
  }

  // ---- 把一个部件并成有共用顶点的网格；法线在夹角小于 crease 时抹平
  weld(p, crease, take = p.n) {
    const at = new Map(), pid = [], pos = []; for (let i = 0; i < take; i++) { const k = key(p.P[i * 3], p.P[i * 3 + 1], p.P[i * 3 + 2]); if (!at.has(k)) { at.set(k, pos.length / 3); pos.push(p.P[i * 3], p.P[i * 3 + 1], p.P[i * 3 + 2]); } pid.push(at.get(k)); }
    const tris = [], fn = []; const A = V(), B = V(), C = V();
    for (let i = 0; i < take; i += 3) { const t = [pid[i], pid[i + 1], pid[i + 2]]; if (t[0] === t[1] || t[1] === t[2] || t[0] === t[2]) continue; A.fromArray(pos, t[0] * 3); B.fromArray(pos, t[1] * 3).sub(A); C.fromArray(pos, t[2] * 3).sub(A); const n = B.clone().cross(C); if (n.length() < 1e-10) continue; tris.push([i, ...t]); fn.push(n); }
    const by = pos.map(() => 0) && Array.from({ length: pos.length / 3 }, () => []); tris.forEach((t, f) => { for (let e = 1; e < 4; e++) by[t[e]].push(f); });
    return { pos: new Float32Array(pos), tris, fn, by, cos: Math.cos(crease) };
  }
  add(rest, n, c, uv, kind, w) {
    const v = this.verts, id = v.rest.length / 3; v.rest.push(...rest); v.nor.push(...n); v.col.push(...c); v.uv.push(...uv); v.kind.push(kind);
    w = w.slice().sort((a, b) => b[1] - a[1]).slice(0, 4); const s = w.reduce((a, b) => a + b[1], 0); for (let k = 0; k < 4; k++) { v.bi.push(w[k] ? w[k][0] : 0); v.bw.push(w[k] ? w[k][1] / s : 0); } return id;
  }
  skinned(p, crease) {
    const m = this.weld(p, crease), seen = new Map(), c = [0, 0, 0], round = p.bone === 'head' && p.n === 1056 * 3, u = V(), q = V();
    m.tris.forEach(([i0, ...t], f) => {
      const n0 = m.fn[f].clone().normalize(), ids = t.map((pi, e) => {
        const i = i0 + e; u.set(0, 0, 0); for (const g of m.by[pi]) { q.copy(m.fn[g]).normalize(); if (Math.abs(q.dot(n0)) > m.cos) u.addScaledVector(m.fn[g], Math.sign(q.dot(n0))); } u.normalize();
        q.fromArray(m.pos, pi * 3); if (round) { const r = q.clone().sub(V(0, 1.69, -.01)).multiply(V(1, .8, 1)).normalize(); if (u.dot(r) < 0) u.negate(); u.lerp(r, .62).normalize(); }
        c[0] = p.C[i * 3]; c[1] = p.C[i * 3 + 1]; c[2] = p.C[i * 3 + 2];
        const k = [pi, u.x.toFixed(2), u.y.toFixed(2), u.z.toFixed(2), c[0].toFixed(2), p.U[i * 2].toFixed(4), p.U[i * 2 + 1].toFixed(4)].join();
        if (!seen.has(k)) { const kd = this.kindOf(p, c); seen.set(k, this.add(q.toArray(), u.toArray(), c, [p.U[i * 2], p.U[i * 2 + 1]], kd, this.weights(p, q.x, q.y, q.z))); } return seen.get(k);
      }); this.index.push(...ids);
    });
  }

  colliders() {
    const v = () => V(), L = this.cap = {}; const put = (n, tag, a, b, ra, rb) => L[n] = { a: v(), b: v(), ra, rb, tag, A: a, B: b };
    for (const s of ['R', 'L']) {
      put('thigh' + s, 'leg', ['thigh' + s, J['thigh' + s]], ['shin' + s, J['shin' + s]], .088, .068); put('shin' + s, 'leg', ['shin' + s, J['shin' + s]], ['foot' + s, J['foot' + s].clone().setY(.19)], .067, .07);
      put('boot' + s, 'leg', ['foot' + s, J['foot' + s].clone().setY(.2)], ['foot' + s, J['foot' + s].clone().setY(.07)], .07, .06); put('sole' + s, 'leg', ['foot' + s, J['foot' + s].clone().setY(.05)], ['toe' + s, J['toe' + s].clone().add(V(Math.sin(TURN[s]) * .05, .02, Math.cos(TURN[s]) * .05))], .055, .05);
      put('fore' + s, 'arm', ['fore' + s, J['fore' + s]], ['hand' + s, J['hand' + s]], .04, .03); put('hand' + s, 'arm', ['hand' + s, J['hand' + s]], ['hand' + s, J['hand' + s].clone().add(V(0, -.09, .02))], .035, .04);
      put('up' + s, 'arm', ['up' + s, J['up' + s].clone().add(V(0, -.02, 0))], ['fore' + s, J['fore' + s]], .066, .062); put('clav' + s, 'body', ['neck', V(0, 1.44, -.012)], ['clav' + s, V(s === 'R' ? -.15 : .15, 1.415, -.012)], .062, .066);
    }
    put('pelvis', 'hip', ['hips', V(-.058, .9, -.008)], ['hips', V(.058, .9, -.008)], .116, .116); put('waist', 'hip', ['spine', V(-.045, 1.05, 0)], ['spine', V(.045, 1.05, 0)], .096, .096); put('ribs', 'body', ['chest', V(-.06, 1.28, -.002)], ['chest', V(.06, 1.28, -.002)], .125, .125);
    put('skull', 'head', ['head', V(0, 1.7, .0)], ['head', V(0, 1.728, -.012)], .102, .108); put('jaw', 'head', ['head', V(0, 1.62, .045)], ['head', V(0, 1.66, .035)], .045, .07); put('nape', 'head', ['neck', V(0, 1.48, -.008)], ['head', V(0, 1.6, 0)], .054, .05);
    this.caps = Object.values(L); this.place(true); this.col = new Colliders(this.caps); this.col.read(); this.col.blend(1);
  }
  place() { for (const c of this.caps) for (const [k, [n, r]] of [['a', c.A], ['b', c.B]]) { const b = this.b[n]; c[k].copy(r).sub(J[n]).applyQuaternion(b.q).add(b.p); } }

  build(parts) {
    const isFace = p => p.sheet || (p.bone === 'head' && p.n === 800 * 3), coat = parts.find(p => p.name === 'coat'), apron = parts.find(p => p.name === 'apron');
    this.cloths = []; this.shells = []; this.bound = []; this.hairs = [];
    for (const p of parts) {
      if (isFace(p) || p === coat || p === apron || p.kind) continue;
      if (p.bone === 'up' && p.worn && p.n === 928 * 3) { this.collar = p; continue; }
      if (p.bone === 'up' && p.n === 64 * 3) continue; // 肩窝里的填充块，锁骨会动之后不再需要
      this.skinned(p, p.worn ? 1.4 : p.bone === 'head' ? 1.0 : p.bone.startsWith('knife') ? .5 : .9);
    }
    this.skinEnd = this.verts.rest.length / 3;
    // 围裙：腰带以下全部自由
    const a = this.weld(apron, 1.4, apron.n - 88 * 3), ar = a.pos;
    this.apron = new Cloth({ rest: ar, tris: this.flat(a, true), col: this.col, touch: ['leg', 'hip'], gap: .017, bend: 4e-6, drag: .9, damp: 2.2, free: i => ar[i * 3 + 1] > 1.035 ? 0 : 1, goal: i => 7 * soft((ar[i * 3 + 1] - .82) / .2) });
    // 外套：半腰带以上贴身，以下自由
    const c = this.weld(coat, 1.4, coat.n - 120 * 3), cr = c.pos;
    this.coat = new Cloth({ rest: cr, tris: this.flat(c, true), col: this.col, touch: ['leg', 'hip', 'arm'], gap: .03, bend: 1.5e-6, drag: 1.5, damp: 1.6, under: this.apron, layer: .013, free: i => cr[i * 3 + 1] > 1.1 ? 0 : 1, goal: i => 16 * soft((cr[i * 3 + 1] - .97) / .13) + 1.2 });
    this.clothSkin(this.apron); this.clothSkin(this.coat);
    this.shell(this.apron, a, apron, .0028, KIND.leather); this.shell(this.coat, c, coat, .0024, KIND.cloth);
    // 领子、扣子、口袋、半腰带：钉在外套的面上
    for (const p of parts) if (p === this.collar || p.kind === 'shirt' && p !== coat) this.bind(p, this.coat);
    for (const p of parts) if (p.kind === 'hair') {
      const m = this.weld(p, 1.2), r = m.pos, fr = i => soft((1.68 - r[i * 3 + 1]) / .2);
      const h = new Cloth({ rest: r, tris: this.flat(m, false), col: this.col, touch: ['head', 'body', 'arm'], gap: .008, bend: 3e-7, drag: .55, damp: 3.2, gravity: 2.2, free: i => fr(i) < .02 ? 0 : 1, goal: i => 4.5 + 60 * (1 - fr(i)) ** 2 });
      this.clothSkin(h, () => [[ID.head, 1]]); this.hairs.push(h); this.sheet(h, m, p, KIND.hair);
    }
    this.cloths = [this.apron, this.coat, ...this.hairs];
  }
  // 面朝外的三角形表
  flat(m, out) { const r = [], q = V(), c = V(); m.tris.forEach(([, a, b, d], f) => { c.set(m.pos[a * 3], 0, m.pos[a * 3 + 2]); q.copy(m.fn[f]).setY(0); const y = m.pos[a * 3 + 1]; if (out && y < 1.42 && q.dot(c) < 0) r.push(a, d, b); else r.push(a, b, d); }); if (out) this.orient(r, m.pos); return new Uint32Array(r); }
  // 相邻的面方向一致（从第一个面传开）
  orient(r, pos) {
    const E = new Map(), n = r.length / 3; for (let f = 0; f < n; f++) for (let e = 0; e < 3; e++) { const a = r[f * 3 + e], b = r[f * 3 + (e + 1) % 3], k = Math.min(a, b) + '_' + Math.max(a, b); if (!E.has(k)) E.set(k, []); E.get(k).push([f, a < b]); }
    const nb = Array.from({ length: n }, () => []); for (const l of E.values()) if (l.length === 2) { const same = l[0][1] === l[1][1]; nb[l[0][0]].push([l[1][0], same]); nb[l[1][0]].push([l[0][0], same]); }
    let s = 0, lo = 9; for (let f = 0; f < n; f++) { const y = pos[r[f * 3] * 3 + 1]; if (y < lo) { lo = y; s = f; } } const flip = new Int8Array(n).fill(-1), Q = [s]; flip[s] = 0; while (Q.length) { const f = Q.pop(); for (const [g, same] of nb[f]) if (flip[g] < 0) { flip[g] = same ? 1 - flip[f] : flip[f]; Q.push(g); } }
    for (let f = 0; f < n; f++) if (flip[f] === 1) [r[f * 3 + 1], r[f * 3 + 2]] = [r[f * 3 + 2], r[f * 3 + 1]];
  }
  clothSkin(c, w = (x, y) => this.torso(x, y)) { c.bi = new Uint8Array(c.n * 4); c.bw = new Float32Array(c.n * 4); for (let i = 0; i < c.n; i++) { const l = w(c.rest[i * 3], c.rest[i * 3 + 1]).sort((a, b) => b[1] - a[1]).slice(0, 4), s = l.reduce((a, b) => a + b[1], 0); l.forEach(([b, v], k) => { c.bi[i * 4 + k] = b; c.bw[i * 4 + k] = v / s; }); } }
  uvs(m, p) { const uv = new Float32Array(m.pos.length / 3 * 2), c = new Float32Array(m.pos.length); for (const [i0, ...t] of m.tris) t.forEach((v, e) => { const i = i0 + e; uv[v * 2] = p.U[i * 2]; uv[v * 2 + 1] = p.U[i * 2 + 1]; for (let k = 0; k < 3; k++) c[v * 3 + k] = p.C[i * 3 + k]; }); return { uv, c }; }
  // 有厚度的布：外面一层、里面一层、四边封口
  shell(c, m, p, half, kind) {
    const { uv, c: col } = this.uvs(m, p), at = this.verts.rest.length / 3, n = c.n, one = [[0, 1]];
    for (const s of [1, -1]) for (let i = 0; i < n; i++) this.add([c.rest[i * 3], c.rest[i * 3 + 1], c.rest[i * 3 + 2]], [0, 1, 0], s > 0 ? [col[i * 3], col[i * 3 + 1], col[i * 3 + 2]] : [.42, .4, .44], [uv[i * 2], uv[i * 2 + 1]], kind, one);
    const t = c.tris, E = new Map(); for (let i = 0; i < t.length; i += 3) { this.index.push(at + t[i], at + t[i + 1], at + t[i + 2], at + n + t[i], at + n + t[i + 2], at + n + t[i + 1]); for (let e = 0; e < 3; e++) { const a = t[i + e], b = t[i + (e + 1) % 3], k = a < b ? a + '_' + b : b + '_' + a; E.set(k, E.has(k) ? null : [a, b]); } }
    for (const e of E.values()) if (e) { const [a, b] = e; this.index.push(at + a, at + n + a, at + b, at + b, at + n + a, at + n + b); }
    this.shells.push({ c, at, half });
  }
  sheet(c, m, p, kind) { const { uv, c: col } = this.uvs(m, p), at = this.verts.rest.length / 3; for (let i = 0; i < c.n; i++) this.add([c.rest[i * 3], c.rest[i * 3 + 1], c.rest[i * 3 + 2]], [0, 1, 0], [col[i * 3], col[i * 3 + 1], col[i * 3 + 2]], [uv[i * 2], uv[i * 2 + 1]], kind, [[ID.head, 1]]); for (const t of c.tris) this.index.push(at + t); this.shells.push({ c, at, half: 0 }); }
  bind(p, c) {
    const m = this.weld(p, 1.0), { uv, c: col } = this.uvs(m, p), at = this.verts.rest.length / 3, n = m.pos.length / 3, tri = new T.Triangle(), q = V(), v = V(), b = V(), X = V(), Y = V(), N = V(), R = c.rest, t = c.tris, D = new Float32Array(n * 6), I = new Uint32Array(n * 3);
    for (let i = 0; i < n; i++) {
      v.fromArray(m.pos, i * 3); let best = 9, f = 0; for (let j = 0; j < t.length; j += 3) { const o = t[j] * 3; if (Math.abs(R[o + 1] - v.y) > .08 || Math.abs(R[o] - v.x) > .1) continue; tri.a.fromArray(R, o); tri.b.fromArray(R, t[j + 1] * 3); tri.c.fromArray(R, t[j + 2] * 3); tri.closestPointToPoint(v, q); const d = q.distanceTo(v); if (d < best) { best = d; f = j; } }
      tri.a.fromArray(R, t[f] * 3); tri.b.fromArray(R, t[f + 1] * 3); tri.c.fromArray(R, t[f + 2] * 3); tri.closestPointToPoint(v, q); tri.getBarycoord(q, b); X.copy(tri.b).sub(tri.a).normalize(); tri.getNormal(N); Y.crossVectors(N, X); v.sub(q);
      I.set([t[f], t[f + 1], t[f + 2]], i * 3); D.set([b.x, b.y, b.z, v.dot(X), v.dot(Y), v.dot(N)], i * 6);
      this.add([m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]], [0, 1, 0], [col[i * 3], col[i * 3 + 1], col[i * 3 + 2]], [uv[i * 2], uv[i * 2 + 1]], KIND.cloth, [[0, 1]]);
    }
    const tr = this.flat(m, false); for (const k of tr) this.index.push(at + k); this.bound.push({ c, at, n, D, I, tr });
  }

  faces(parts, base) {
    const L = new T.TextureLoader(), tex = this.tex = {}; for (const n of ['eye_open', 'eye_red', 'eye_redhalf', 'eye_shut', 'eye_glad', 'say_0', 'say_1', 'say_2', 'maw_0', 'maw_1', 'maw_2', 'nose', 'flush']) { tex[n] = L.load(base + n + '.png'); tex[n].colorSpace = T.SRGBColorSpace; tex[n].anisotropy = 4; }
    this.sheets = {}; this.headGroup = new T.Group(); this.root.add(this.headGroup);
    for (const p of parts) if (p.sheet && ['eye', 'say', 'maw'].includes(p.sheet)) {
      const g = new T.BufferGeometry(), P = p.P.slice(); for (let i = 0; i < P.length; i += 3) { P[i] -= J.head.x; P[i + 1] -= J.head.y; P[i + 2] -= J.head.z; }
      g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('uv', new T.BufferAttribute(p.U.slice(), 2)); const N = P.slice(); for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1] - .12, N[i + 2]); N[i] /= l; N[i + 1] = (N[i + 1] - .12) / l; N[i + 2] /= l; } g.setAttribute('normal', new T.BufferAttribute(N, 3));
      const eye = p.sheet === 'eye', m = new T.MeshStandardMaterial({ map: tex[eye ? 'eye_red' : p.sheet + '_0'], transparent: true, roughness: .4, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: T.DoubleSide, depthWrite: false });
      // 只有红色的瞳孔自己发光
      if (eye) m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=vec3(1.,.05,.03)*14.*smoothstep(.16,.5,diffuseColor.r-max(diffuseColor.g,diffuseColor.b)*1.25)*diffuseColor.a;'); };
      const o = new T.Mesh(g, m); o.renderOrder = 2; o.frustumCulled = false; o.visible = p.sheet !== 'maw'; this.sheets[p.sheet] = o; this.headGroup.add(o);
    }
  }
  geometry(base) {
    const v = this.verts, n = v.rest.length / 3, g = this.geo = new T.BufferGeometry(); this.n = n;
    this.R0 = new Float32Array(v.rest); this.N0 = new Float32Array(v.nor); this.BI = new Uint8Array(v.bi); this.BW = new Float32Array(v.bw);
    const dyn = (k, a) => { const b = new T.BufferAttribute(a, 3); b.setUsage(T.DynamicDrawUsage); g.setAttribute(k, b); return b; };
    this.aP = dyn('position', this.R0.slice()); this.aN = dyn('normal', this.N0.slice()); this.aQ = dyn('prev', this.R0.slice());
    g.setAttribute('rest', new T.BufferAttribute(this.R0, 3)); g.setAttribute('color', new T.BufferAttribute(new Float32Array(v.col), 3)); g.setAttribute('uv', new T.BufferAttribute(new Float32Array(v.uv), 2)); g.setAttribute('kind', new T.BufferAttribute(new Float32Array(v.kind), 1));
    g.setIndex(new T.BufferAttribute(new Uint32Array(this.index), 1));
    const map = new T.TextureLoader().load(base + 'worn.webp'); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 8; map.flipY = false;
    this.gore = { value: 0 };
    const m = this.mat = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 1, metalness: 1 });
    m.onBeforeCompile = s => {
      s.uniforms.worn = { value: map }; s.uniforms.gore = this.gore;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 rest;attribute float kind;varying vec3 vRest;varying float vKind;varying vec2 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest=rest;vKind=kind;vW=uv;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D worn;uniform float gore;varying vec3 vRest;varying float vKind;varying vec2 vW;
float h3(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){return .5*n3(p)+.27*n3(p*2.1+3.)+.15*n3(p*4.3+7.)+.08*n3(p*9.+1.);}
float relief(){vec3 p=vRest;int k=int(vKind+.5);
 if(k==0)return .00035*n3(p*620.)+.0024*fbm(p*30.);
 if(k==1)return .0016*n3(p*260.)+.004*fbm(p*38.);
 if(k==3){float a=atan(p.x,p.z+.004);return .0034*n3(vec3(a*70.,p.y*5.,1.))+.0022*n3(vec3(a*190.,p.y*9.,4.));}
 if(k==4)return .007*fbm(p*vec3(60.,120.,60.));if(k==5)return .00025*n3(p*vec3(80.,900.,900.));if(k==2)return .0005*n3(p*700.);return 0.;}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
 int kd=int(vKind+.5);if(vW.x>=0.){vec3 t=texture2D(worn,vW).rgb;diffuseColor.rgb=pow(t,vec3(1.25))*vColor;/*贴图是画给平光看的，压一点亮部*/}
 float rough=${ROUGH.map((r, i) => `kd==${i}?${r.toFixed(2)}:`).join('')}.8,met=kd==5?1.:0.;float gr=fbm(vRest*9.);
 if(kd==0){diffuseColor.rgb*=.4*mix(.6,1.1,gr);}if(kd==1){diffuseColor.rgb*=mix(.35,.85,gr);rough=mix(.36,.72,n3(vRest*30.));}if(kd==2)diffuseColor.rgb*=vec3(.74,.62,.58);
 if(kd==3){float a=atan(vRest.x,vRest.z+.004);diffuseColor.rgb*=.42*mix(.5,1.1,n3(vec3(a*70.,vRest.y*5.,1.)));}if(kd==4){diffuseColor.rgb*=mix(.25,.9,fbm(vRest*vec3(40.,90.,40.)));}
 if(kd==5)rough=mix(.14,.42,n3(vRest*vec3(60.,400.,400.)));
 /*血：先湿后渗，从下往上，前面多*/{float b=fbm(vRest*vec3(15.,7.,15.)+2.),s=smoothstep(1.02-gore*.62,1.06-gore*.6,b+.16*(1.1-vRest.y)+.05*vRest.z);if(kd==3)s*=.55;if(kd==2)s*=.7;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.07,.002,.003),s*.93);rough=mix(rough,kd==0?.42:.16,s);met*=1.-s;}`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=rough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=met;')
        .replace('#include <normal_fragment_maps>', `{float h=relief();vec3 px=dFdx(-vViewPosition),py=dFdy(-vViewPosition),r1=cross(py,normal),r2=cross(normal,px);float det=dot(px,r1);float fade=exp(-length(vViewPosition)*.16);vec3 gd=sign(det)*(dFdx(h)*r1+dFdy(h)*r2);normal=normalize(abs(det)*normal-gd*fade);}`)
        .replace('#include <opaque_fragment>', `{/*皮肤里透出来的红，头发边缘的亮*/float f=pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.);if(kd==2)outgoingLight+=vec3(.05,.008,.006)*f;}\n#include <opaque_fragment>`);
    };
    const o = this.mesh = new T.Mesh(g, m); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; this.root.add(o);
  }

  // ---- 每帧：骨骼已摆好之后
  matrices() {
    const M = this.M; this.bones.forEach((b, i) => { const { x, y, z, w } = b.q, o = i * 12, j = J[b.n], x2 = x + x, y2 = y + y, z2 = z + z, xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = w * x2, wy = w * y2, wz = w * z2;
      M[o] = 1 - yy - zz; M[o + 1] = xy - wz; M[o + 2] = xz + wy; M[o + 4] = xy + wz; M[o + 5] = 1 - xx - zz; M[o + 6] = yz - wx; M[o + 8] = xz - wy; M[o + 9] = yz + wx; M[o + 10] = 1 - xx - yy;
      M[o + 3] = b.p.x - M[o] * j.x - M[o + 1] * j.y - M[o + 2] * j.z; M[o + 7] = b.p.y - M[o + 4] * j.x - M[o + 5] * j.y - M[o + 6] * j.z; M[o + 11] = b.p.z - M[o + 8] * j.x - M[o + 9] * j.y - M[o + 10] * j.z; });
  }
  skin(R, N, BI, BW, n, P, Q) {
    const M = this.M; for (let i = 0, o = 0, k = 0; i < n; i++, o += 3, k += 4) {
      const x = R[o], y = R[o + 1], z = R[o + 2]; let a = 0, b = 0, c = 0, d = 0, e = 0, f = 0; const nx = N ? N[o] : 0, ny = N ? N[o + 1] : 0, nz = N ? N[o + 2] : 0;
      for (let j = 0; j < 4; j++) { const w = BW[k + j]; if (!w) break; const m = BI[k + j] * 12; a += w * (M[m] * x + M[m + 1] * y + M[m + 2] * z + M[m + 3]); b += w * (M[m + 4] * x + M[m + 5] * y + M[m + 6] * z + M[m + 7]); c += w * (M[m + 8] * x + M[m + 9] * y + M[m + 10] * z + M[m + 11]); if (N) { d += w * (M[m] * nx + M[m + 1] * ny + M[m + 2] * nz); e += w * (M[m + 4] * nx + M[m + 5] * ny + M[m + 6] * nz); f += w * (M[m + 8] * nx + M[m + 9] * ny + M[m + 10] * nz); } }
      P[o] = a; P[o + 1] = b; P[o + 2] = c; if (N) { Q[o] = d; Q[o + 1] = e; Q[o + 2] = f; }
    }
  }
  // wind/accel：角色局部坐标里的风（负的速度）和惯性力；spin：这一帧转过的角
  update(dt, { wind, accel, spin = 0 }) {
    this.aQ.array.set(this.aP.array); this.matrices(); this.place(); this.col.read();
    for (const c of this.cloths) { this.skin(c.rest, null, c.bi, c.bw, c.n, c.goalAt, null); if (c.near && c.fresh) c.near = c.near; c.begin(spin); }
    const n = Math.max(2, Math.min(8, Math.round(dt * 300))), h = dt / n; for (let s = 1; s <= n; s++) { this.col.blend(s / n); for (const c of this.cloths) { c.step(h, s / n, wind.x, wind.y, wind.z, accel.x, accel.y, accel.z); if (c === this.apron && s % 2) c.normals(); } }
    for (const c of this.cloths) c.end();
    this.write();
  }
  write() {
    const P = this.aP.array, Q = this.aN.array; this.skin(this.R0, this.N0, this.BI, this.BW, this.skinEnd, P, Q);
    for (const { c, at, half } of this.shells) for (const s of half ? [1, -1] : [1]) { let o = (at + (s < 0 ? c.n : 0)) * 3; const p = c.p, n = c.nor; for (let i = 0; i < c.n * 3; i++, o++) { P[o] = p[i] + n[i] * half * s; Q[o] = n[i] * s; } }
    for (const { c, at, n, D, I, tr } of this.bound) {
      const p = c.p; for (let i = 0; i < n; i++) {
        const a = I[i * 3] * 3, b = I[i * 3 + 1] * 3, d = I[i * 3 + 2] * 3, e = i * 6; let ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2]; const vx = p[d] - p[a], vy = p[d + 1] - p[a + 1], vz = p[d + 2] - p[a + 2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; l = Math.hypot(ux, uy, uz) || 1; ux /= l; uy /= l; uz /= l;
        const wx = ny * uz - nz * uy, wy = nz * ux - nx * uz, wz = nx * uy - ny * ux, o = (at + i) * 3, [r, s, t, X, Y, Z] = [D[e], D[e + 1], D[e + 2], D[e + 3], D[e + 4], D[e + 5]];
        P[o] = p[a] * r + p[b] * s + p[d] * t + ux * X + wx * Y + nx * Z; P[o + 1] = p[a + 1] * r + p[b + 1] * s + p[d + 1] * t + uy * X + wy * Y + ny * Z; P[o + 2] = p[a + 2] * r + p[b + 2] * s + p[d + 2] * t + uz * X + wz * Y + nz * Z; Q[o] = Q[o + 1] = Q[o + 2] = 0;
      }
      for (let i = 0; i < tr.length; i += 3) { const a = (at + tr[i]) * 3, b = (at + tr[i + 1]) * 3, d = (at + tr[i + 2]) * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[d] - P[a], vy = P[d + 1] - P[a + 1], vz = P[d + 2] - P[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const o of [a, b, d]) { Q[o] += x; Q[o + 1] += y; Q[o + 2] += z; } }
      for (let i = 0; i < n; i++) { const o = (at + i) * 3, l = Math.hypot(Q[o], Q[o + 1], Q[o + 2]) || 1; Q[o] /= l; Q[o + 1] /= l; Q[o + 2] /= l; }
    }
    this.aP.needsUpdate = this.aN.needsUpdate = this.aQ.needsUpdate = true; this.headGroup.position.copy(this.b.head.p); this.headGroup.quaternion.copy(this.b.head.q);
  }
  settle() { for (const c of this.cloths) c.reset(); this.col.fresh = true; }
}
