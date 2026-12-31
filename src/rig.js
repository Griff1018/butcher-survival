// 羊角屠夫的身体：读模型、建骨架、蒙皮、把衣服和头发交给 cloth.js。骨骼姿势由 motion.js 给。
import * as T from 'three';
import { POOL, poolLight, poolOn } from './world.js';
const FACE = .4; // 脸的亮度：看得清，但低于泛光的门槛，不会像灯
import { Cloth, Colliders, key } from './cloth.js';

// 噪声的格点：64 见方、首尾相接的立体贴图，里面就是着色器里 h3 在每个整数点上的值，所以中间那一段和现场算的一样
const lattice = { value: (() => { const N = 64, d = new Uint8Array(N ** 3), f = x => x - Math.floor(x); for (let z = 0, o = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let a = f((x < 32 ? x : x - N) * .1031), b = f((y < 32 ? y : y - N) * .1030), c = f((z < 32 ? z : z - N) * .0973); const k = a * (b + 33.33) + b * (a + 33.33) + c * (c + 33.33); a += k; b += k; c += k; d[o++] = f((a + b) * c) * 255.99; } const t = new T.Data3DTexture(d, N, N, N); t.format = T.RedFormat; t.minFilter = t.magFilter = T.LinearFilter; t.wrapS = t.wrapT = t.wrapR = T.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t; })() };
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
      }); if (round) ids.reverse(); // 原模型脸的面朝里，双面材质会把法线翻过去，正面的光照不到、背后的光反而照得到
      this.index.push(...ids);
    });
  }

  colliders() {
    const v = () => V(), L = {}; const put = (n, tag, a, b, ra, rb) => L[n] = { a: v(), b: v(), ra, rb, tag, A: a, B: b };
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
    this.apron = new Cloth({ rest: ar, tris: this.flat(a, true), col: this.col, touch: ['leg', 'hip'], gap: .017, bend: 4e-6, drag: .55, damp: 2.2, front: ['thighR', 'thighL'].map(k => this.caps.findIndex(c => c.A[0] === k)), free: i => ar[i * 3 + 1] > 1.035 ? 0 : 1, goal: i => 7 * soft((ar[i * 3 + 1] - .82) / .2) });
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

  // 脸和头发自己打光，但要染上周围灯的颜色和明暗，不然头像是贴上去的。只取一部分颜色：脸不会变红
  air = { value: new T.Color(1, 1, 1) }; lift = { value: 0 }; // lift：身体比头暗太多的地方补多少光。主厅是 0，那里的样子已经定了
  breathe(c, k = 1, up = 0) { this.lift.value += (up - this.lift.value) * k; this.air.value.lerp(c, k); for (const n in this.sheets) this.sheets[n].material.color.copy(this.air.value).multiplyScalar(FACE); }
  faces(parts, base) {
    this.organ ||= { value: V() }; this.eyed = { value: new T.Vector2() }; const L = new T.TextureLoader(), tex = this.tex = {}; for (const n of ['eye_open', 'eye_red', 'eye_redhalf', 'eye_shut', 'eye_glad', 'say_smile', 'say_0', 'say_1', 'say_2', 'maw_0', 'maw_1', 'maw_2', 'nose', 'flush']) { tex[n] = L.load(base + n + '.png'); tex[n].colorSpace = T.SRGBColorSpace; tex[n].anisotropy = 4; }
    this.sheets = {}; this.headGroup = new T.Group(); this.root.add(this.headGroup);
    for (const p of parts) if (p.sheet && ['eye', 'say', 'maw', 'nose', 'flush'].includes(p.sheet)) {
      const g = new T.BufferGeometry(), P = p.P.slice(); for (let i = 0; i < P.length; i += 3) { P[i] -= J.head.x; P[i + 1] -= J.head.y; P[i + 2] -= J.head.z; }
      g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('uv', new T.BufferAttribute(p.U.slice(), 2)); const N = P.slice(); for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1] - .12, N[i + 2]); N[i] /= l; N[i + 1] = (N[i + 1] - .12) / l; N[i + 2] /= l; } g.setAttribute('normal', new T.BufferAttribute(N, 3));
      { const e = V(), f = V(), q = V(), at = i => V(P[i], P[i + 1], P[i + 2]), U = g.attributes.uv.array; for (let i = 0; i < P.length; i += 9) { const a = at(i); e.copy(at(i + 3)).sub(a); f.copy(at(i + 6)).sub(a); if (q.crossVectors(e, f).dot(V(N[i], N[i + 1], N[i + 2])) < 0) { for (const [A, n] of [[P, 3], [N, 3], [U, 2]]) for (let k = 0; k < n; k++) { const x = i / 3 * n + n + k, y = x + n, t = A[x]; A[x] = A[y]; A[y] = t; } } } }
      const eye = p.sheet === 'eye', m = new T.MeshBasicMaterial({ fog: false, color: new T.Color().setScalar(FACE), map: tex[eye ? 'eye_redhalf' : p.sheet === 'say' ? 'say_smile' : p.sheet === 'maw' ? 'maw_0' : p.sheet], transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: T.DoubleSide, depthWrite: false });
      // 只有红色的瞳孔自己发光
      if (eye) m.onBeforeCompile = s => { s.uniforms.organ = this.organ; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float sX;').replace('#include <begin_vertex>', '#include <begin_vertex>\nsX=position.x;'); s.uniforms.eyed = this.eyed; /* organ：x 心（瞳孔缩成针尖、发抖）；eyed：左眼、右眼各自变黄多少 */ s.fragmentShader = s.fragmentShader.replace('#include <map_pars_fragment>', '#include <map_pars_fragment>\nuniform vec3 organ;uniform vec2 eyed;varying float sX;float redAt(vec2 p){vec4 q=texture2D(map,p);return q.a*smoothstep(.06,.2,q.r-max(q.g,q.b)*2.);}').replace('#include <opaque_fragment>', 'float ey=sX>0.?eyed.x:eyed.y;if(organ.x+ey>.01){float r0=redAt(vMapUv),e=.030*organ.x*(1.+.35*sin(organ.z*31.));float r1=r0;for(int i=0;i<8;i++){float a=float(i)*.7854;r1=min(r1,redAt(vMapUv+vec2(cos(a),sin(a))*e));}outgoingLight=mix(outgoingLight,vec3(.62,.55,.52),max(0.,r0-r1)*step(.01,organ.x));outgoingLight=mix(outgoingLight,vec3(1.,.72,.05)*(outgoingLight.r+.12),r1*min(1.,ey*1.6));}\noutgoingLight*=1.+2.2*smoothstep(.1,.25,diffuseColor.r-max(diffuseColor.g,diffuseColor.b)*2.5);\n#include <opaque_fragment>'); };
      const o = new T.Mesh(g, m); o.renderOrder = 2; o.frustumCulled = false; o.visible = p.sheet !== 'maw'; this.sheets[p.sheet] = o; this.headGroup.add(o);
    }
  }
  // 表情：平时眼皮半垂、浅笑；rank 是连击的级别（-1 没有连击），越高眼越大、嘴越裂；挨打闭眼咬牙
  mood(dt, hurt, rank = -1) {
    this.blink = (this.blink ?? 3) - dt; if (this.blink < -.13) this.blink = (rank > 1 ? 6 : 2.5) + Math.random() * 4; const S = this.sheets, X = this.tex, set = (o, t) => { if (o.material.map !== X[t]) o.material.map = X[t]; }, maw = !hurt && rank >= 3;
    set(S.eye, hurt || this.blink < 0 ? 'eye_shut' : rank >= 1 ? 'eye_red' : 'eye_redhalf'); if (S.say) { S.say.visible = !maw; set(S.say, hurt ? 'say_0' : rank < 1 ? 'say_smile' : rank < 2 ? 'say_1' : 'say_2'); } if (S.maw) { S.maw.visible = maw; if (maw) set(S.maw, 'maw_' + Math.min(2, rank - 3)); }
  }
  geometry(base) {
    const v = this.verts, n = v.rest.length / 3, g = this.geo = new T.BufferGeometry(); this.n = n;
    this.R0 = new Float32Array(v.rest); this.N0 = new Float32Array(v.nor); this.BI = new Uint8Array(v.bi); this.BW = new Float32Array(v.bw);
    const dyn = (k, a) => { const b = new T.BufferAttribute(a, 3); b.setUsage(T.DynamicDrawUsage); g.setAttribute(k, b); return b; };
    this.aP = dyn('position', this.R0.slice()); this.aN = dyn('normal', this.N0.slice()); this.aQ = dyn('prev', this.R0.slice());
    g.setAttribute('rest', new T.BufferAttribute(this.R0, 3)); g.setAttribute('color', new T.BufferAttribute(new Float32Array(v.col), 3)); g.setAttribute('uv', new T.BufferAttribute(new Float32Array(v.uv), 2)); g.setAttribute('kind', new T.BufferAttribute(new Float32Array(v.kind), 1));
    g.setIndex(new T.BufferAttribute(new Uint32Array(this.index), 1));
    const map = new T.TextureLoader().load(base + 'worn.webp'); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 8; map.flipY = false;
    this.gore = { value: 0 }; this.soak = { value: 0 }; this.fill = { value: 0 }; /* 「另一个你」：吸进去的血从脚往上涨到哪（0 到 1） */ this.smear = { value: 0 }; /* 滑铲：背面在血里拖过，糊了多少 */ // soak：杀了多少，溅在脸、头发、衣服上的血就有多少
    this.xray = { value: 0 }; this.edgeT = { value: V() }; /* 刀：x 放血槽 y 饮血 z 等级 */ this.inf = { value: Array.from({ length: 8 }, () => new T.Vector4(0, -9, 0, .001)) }; // xray：选装时身体压暗多少，让透出来的部位更清楚；inf：八个位置各自往外长的血管，xyz 中心 w 半径
    this.blade = { value: V() }; // blade：x 多钝，y 飞刀充能，z 攒满后的脉动
    this.rimD = { value: V(0, .5, -1).normalize() }; this.rimC = { value: new T.Color(0, 0, 0) }; // 轮廓光只照她，不照地板；方向在镜头坐标里
    const m = this.mat = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 1, metalness: 1 });
    m.onBeforeCompile = s => {
      s.uniforms.worn = { value: map }; s.uniforms.lat = lattice; s.uniforms.air = this.air; s.uniforms.lift = this.lift; s.uniforms.rimD = this.rimD; poolOn(s); s.uniforms.rimC = this.rimC; s.uniforms.gore = this.gore; s.uniforms.blade = this.blade; s.uniforms.soak = this.soak; s.uniforms.fill = this.fill; s.uniforms.smear = this.smear; s.uniforms.xray = this.xray; s.uniforms.edgeT = this.edgeT; s.uniforms.inf = this.inf;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 rest;attribute float kind;varying vec3 vRest;varying float vKind;varying vec2 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest=rest;vKind=kind;vW=uv;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform highp sampler3D lat;uniform sampler2D worn;uniform float gore,soak,smear,xray,fill;uniform vec4 inf[8];uniform vec3 air;uniform float lift;uniform vec3 rimD,rimC,blade,edgeT;${POOL}varying vec3 vRest;varying float vKind;varying vec2 vW;
float h3(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
/*噪声查表（lattice）。以前现场算，八个角各做一次哈希，展开后显卡编译这一个着色器要四十秒*/
float n3(vec3 p){vec3 i=floor(p),f=p-i;return textureLod(lat,(i+f*f*(3.-2.*f)+.5)/64.,0.).r;}
float fbm(vec3 p){return .5*n3(p)+.27*n3(p*2.1+3.)+.15*n3(p*4.3+7.)+.08*n3(p*9.+1.);}
float vSp=0.,vRs=0.,vSt=0.;vec2 vCr=vec2(0.); /*溅的血、背面的血、血管：每个像素只算一次，下面几处共用（算两三遍会让编译慢很多）*/
float vFl=0.; /*吸进去的血涨到哪：线以下是 1。只算一次，边缘用几道正弦，不用噪声，免得编译很久*/
/*溅上去的血：两种大小的滴点，下面拖一道往下流的细痕，再加成片糊住的地方。lv 0–1*/
float dots(vec2 q,float lv,float sd){vec2 i=floor(q),c=fract(q)-.5;float r1=h3(vec3(i,sd)),r2=h3(vec3(i,sd+3.)),r3=h3(vec3(i,sd+7.));if(r1>lv)return 0.;vec2 o=c-(vec2(r2,r3)-.5)*.5;float R=.05+.22*r3*r3+.05*r2;o*=1.+.25*sin(atan(o.y,o.x)*5.+r2*6.);float d=smoothstep(R,R*.72,length(o));float w=R*.34;return max(d,smoothstep(w,w*.5,abs(o.x))*step(o.y,0.)*smoothstep(-.5,-.3,o.y)*step(.55,r2));}
float rear(vec3 p){float n=fbm(p*vec3(13.,4.,13.)+7.),b=1.-smoothstep(-.035,.035,p.z+(n-.5)*.13);return b*smoothstep(0.,.22,smear*1.22-n*.62*(1.-.55*smear));}
float spat(vec3 p,float lv){vec2 q=p.xy+vec2(p.z*.6,0.);float b=p.z<0.?31.:0.;float a=dots(q*vec2(34.,30.),lv*.55,b+1.),c=dots(q*vec2(78.,70.),lv*.6,b+2.),e=dots(q*vec2(170.,160.),lv*.5,b+5.);float m=fbm(p*vec3(13.,9.,13.)+4.),l=smoothstep(1.02-lv*.52,1.05-lv*.5,m+.18);return max(max(a,c),max(e,l));}
/*换过的部位往四周长血管：离接口越近越红肿，再远只剩几条发黑的筋*/
vec2 creep(vec3 p){float q=9.;for(int i=0;i<8;i++)q=min(q,distance(p,inf[i].xyz)/inf[i].w);if(q>1.4)return vec2(0);float a=fbm(p*17.+3.),v=1.-smoothstep(.0,.045,abs(fbm(p*vec3(26.,15.,26.)+8.)-.47));return vec2(smoothstep(.75,.15,q+(a-.5)*.9),v*smoothstep(1.35,.55,q+(a-.5)*.5));}
float relief(){vec3 p=vRest;int k=int(vKind+.5);
 if(k==0)return .00035*n3(p*620.)+.0024*fbm(p*30.);
 if(k==1)return .0016*n3(p*260.)+.004*fbm(p*38.);
 if(k==3)return 0.;
 if(k==4)return .007*fbm(p*vec3(60.,120.,60.));if(k==5)return .00025*n3(p*vec3(80.,900.,900.));return 0.;}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
 int kd=int(vKind+.5);if(vW.x>=0.){vec3 t=texture2D(worn,vW).rgb;diffuseColor.rgb=pow(t,vec3(1.25))*vColor;/*贴图是画给平光看的，压一点亮部*/}
 float rough=${ROUGH.map((r, i) => `kd==${i}?${r.toFixed(2)}:`).join('')}.8,met=kd==5?1.:0.;float gr=fbm(vRest*9.);
 if(kd==0){diffuseColor.rgb*=.4*mix(.6,1.1,gr);}if(kd==1){diffuseColor.rgb*=mix(.35,.85,gr);rough=mix(.36,.72,n3(vRest*30.));}if(kd==2)diffuseColor.rgb*=vec3(.66,.62,.62);
 if(kd==3){float a=atan(vRest.x,vRest.z+.004);diffuseColor.rgb*=.42;}if(kd==4){diffuseColor.rgb*=mix(.25,.9,fbm(vRest*vec3(40.,90.,40.)));}
 if(kd==5)rough=mix(.14,.42,n3(vRest*vec3(60.,400.,400.)));
 bool fc=kd==2&&vRest.y>1.5;if(kd<5)vSp=spat(fc?vRest*1.25:kd==3?vec3(vRest.x,vRest.y*.55,vRest.z):vRest*.62,fc?soak*.85:soak);if(smear>.001&&kd<5&&!fc)vRs=rear(vRest);if(kd<3||kd==4)vCr=creep(vRest);
 /*血：先湿后渗，从下往上，前面多*/{float b=fbm(vRest*vec3(15.,7.,15.)+2.),s=smoothstep(1.02-gore*.62,1.06-gore*.6,b+.16*(1.1-vRest.y)+.05*vRest.z);if(kd==5&&vRest.y>1.5){/*刀：越钝糊得越厚，磨干净就露出亮钢*/float c2=fbm(vRest*vec3(34.,70.,70.));s=smoothstep(1.-blade.x*1.02,1.08-blade.x*1.0,c2*.75+.28);diffuseColor.rgb=mix(vec3(.86,.88,.92),diffuseColor.rgb,min(1.,blade.x*2.));}if(kd==3)s*=.55;if(kd==2)s*=vRest.y>1.5?0.:.7;/*脸保持干净*/if(kd<2||kd==4)s=max(s,vSp*(kd==0?1.:.7));float rs=kd==3?0.:vRs;s=max(s,rs);diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.07,.002,.003),vec3(.17,.004,.005),max(kd==0?.7:0.,rs*(.55+.6*fbm(vRest*vec3(22.,6.,22.))))),s*.93);rough=mix(rough,kd==0?.42:.16,s);met*=1.-s;vSt=s;}
 if(kd<3||kd==4){vec2 cr=vCr;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.21,.026,.020)*(.5+gr),cr.x*.85);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.34,.018,.022),cr.y*.9);rough=mix(rough,.18,max(cr.x,cr.y)*.8);}
 {float y=-.06+fill*1.98+.020*sin(vRest.x*19.+vRest.z*13.)+.010*sin(vRest.x*47.-vRest.z*31.+vRest.y*9.);vFl=kd==5?0.:step(.002,fill)*smoothstep(y+.012,y-.012,vRest.y);float fl=vFl;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.46,.006,.010),fl*.94);rough=mix(rough,.14,fl);met*=1.-fl;}`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=rough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=met;')
        .replace('#include <normal_fragment_maps>', `{float h=relief();vec3 px=dFdx(-vViewPosition),py=dFdy(-vViewPosition),r1=cross(py,normal),r2=cross(normal,px);float det=dot(px,r1);float fade=exp(-length(vViewPosition)*.16);vec3 gd=sign(det)*(dFdx(h)*r1+dFdy(h)*r2);normal=normalize(abs(det)*normal-gd*fade);}`)
        .replace('#include <lights_fragment_end>', `{IncidentLight rl;rl.direction=rimD;rl.color=rimC;rl.visible=true;RE_Direct(rl,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);}
` + poolLight('smoothstep(.95,.35,vRest.y)'))
        .replace('#include <opaque_fragment>', `{if(kd<3||kd==4)outgoingLight+=diffuseColor.rgb*air*.055;/*再暗也看得见身体的形*/if(kd==2)outgoingLight=mix(outgoingLight,vec3(dot(outgoingLight,vec3(.45,.45,.10)))*vec3(1.22,.95,.86),.62*(1.-vSt));
 if(kd<2)outgoingLight=mix(outgoingLight,vec3(dot(outgoingLight,vec3(.42,.45,.13)))*vec3(1.12,.98,.92),.34*(1.-vSt));/*衣服和腿不要整片橙红，往头部的颜色靠；沾血的地方不动*/
 /*吸进去的血：线以下整个是鲜红的*/outgoingLight=mix(outgoingLight,outgoingLight*.6+vec3(.34,.002,.006),vFl);/*皮肤里透出来的红，头发边缘的亮*/float f=pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.);if(kd==2)outgoingLight+=vec3(.05,.008,.006)*f;
 if(kd==5&&vRest.y>1.5){/*飞刀充能：红热从刀柄往刀尖烧，烧到尖就是满*/float c3=smoothstep(1.-blade.x*1.02,1.08-blade.x*1.,fbm(vRest*vec3(34.,70.,70.))*.75+.28);outgoingLight+=mix(vec3(.13,.145,.165)+vec3(.55,.6,.68)*f,vec3(.075,.004,.004),c3);float k=clamp((.03-vRest.x)/.23,0.,1.),on=smoothstep(k-.02,k+.06,blade.y*1.08-.04),v=fbm(vRest*vec3(60.,120.,120.));{/*放血槽：刀身中间一道凹槽，里面的血一直往刀尖流；饮血：钢里爬满血管*/float mid=1.743+(vRest.x-.12)*.05,gv=smoothstep(.0045,.0015,abs(vRest.y-mid))*step(vRest.x,.11),fl=.55+.45*sin(vRest.x*90.+blade.z*0.+n3(vRest*60.)*6.);outgoingLight=mix(outgoingLight,vec3(.16,.004,.005)+vec3(.30,.02,.02)*fl*f,gv*min(1.,edgeT.x*2.));float bv=1.-smoothstep(.0,.06,abs(fbm(vRest*vec3(40.,90.,60.)+2.)-.47));outgoingLight+=vec3(.42,.012,.016)*bv*edgeT.y*step(vRest.x,.11);}outgoingLight+=vec3(1.9,.17,.02)*on*(.25+1.1*v)*(.55+blade.z*1.9);}
 /*和脸同一个方向的柔光，只补比它还暗的地方：灯照得到的面不变，背光的面看得出形状*/
 if(lift>.001&&kd<5&&kd!=3&&!(kd==2&&vRest.y>1.5)){float hl=.5+.5*dot(normal,normalize(vec3(.38,.5,.78)));vec3 fl=(diffuseColor.rgb*1.15+.012)*air*(.10+.75*hl*hl)*lift;float a=dot(outgoingLight,vec3(.3,.5,.2)),b=dot(fl,vec3(.3,.5,.2));outgoingLight+=fl*clamp(1.-a/max(b,1e-4),0.,1.);}
 /*脸和头发是画出来的，不吃场景里杂乱的光：一个固定的柔光方向，只分亮暗两阶，边缘略软*/
 vec3 cn=normalize(vNormal)*faceDirection;float cl=dot(cn,normalize(vec3(.38,.5,.78)));
 if(kd==2&&vRest.y>1.5){float lit=smoothstep(.12,.3,cl)*smoothstep(1.772,1.735,vRest.y+.012*sin(vRest.x*95.))*smoothstep(1.562,1.575,vRest.y);vec3 sk=vColor.g>.5?vec3(.98,.80,.73):vColor;outgoingLight=sk*mix(vec3(.56,.40,.43),vec3(1.),lit)*${FACE.toFixed(2)};float bs=vSp;outgoingLight=mix(outgoingLight,vec3(.50,.018,.022)*mix(.5,1.,lit)*${FACE.toFixed(2)},bs*.92);vec2 cr=vCr;outgoingLight*=mix(air*air,air,lit);outgoingLight=mix(outgoingLight,vec3(.42,.05,.06)*mix(.5,1.,lit)*${FACE.toFixed(2)},max(cr.x*.45,cr.y*.95));}
 if(kd==3){float a=atan(vRest.x,vRest.z+.004),st=n3(vec3(a*13.,vRest.y*3.,2.)),lit=smoothstep(.0,.16,cl+(st-.5)*.3),hi=smoothstep(.03,.012,abs(vRest.y-1.79-.018*sin(a*9.)-.012*st))*smoothstep(.35,.6,cl);vec3 hc=vColor*mix(vec3(.40,.38,.50),vec3(.92,.93,1.),lit)*(.86+.14*st)+hi*.3;hc*=mix(air*air,air,lit)*mix(.72,1.,smoothstep(1.50,1.74,vRest.y));/*发梢和背光处更暗*/float bs=max(vSp,vRs*.9);hc=mix(hc,vec3(.44,.02,.026)*mix(.45,1.,lit),bs*.88);outgoingLight=mix(hc*${FACE.toFixed(2)},outgoingLight,.18*(1.-bs));}if(kd==3||kd==2&&vRest.y>1.5)outgoingLight=mix(outgoingLight,outgoingLight*vec3(.55,.04,.04)+vec3(.20,.001,.003),vFl*.94);}\n#include <opaque_fragment>`);
    };
    const o = this.mesh = new T.Mesh(g, m); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; this.root.add(o);
  }

  // 只有骨头、没有网格的一份：给在显卡上摆姿势的血身用（brood.js）
  ghost() { const bones = NAMES.map(n => ({ n, p: J[n].clone(), q: new T.Quaternion() })); return { bones, b: Object.fromEntries(bones.map(b => [b.n, b])), M: new Float32Array(NAMES.length * 12), matrices: this.matrices }; }
  // 整个身体的静止网格，每个顶点都带骨头权重；布料和钉在布上的零件也换成骨头带着走。loose：0 贴身 … 1 会被甩起来
  still() {
    const g = new T.BufferGeometry(), bi = Float32Array.from(this.BI), bw = this.BW.slice(), N = this.N0.slice(), P = this.R0, L = new Float32Array(this.n), I = (this.I0 || this.geo.index.array).slice(), give = (v, c, i) => { for (let k = 0; k < 4; k++) { bi[v * 4 + k] = c.bi[i * 4 + k]; bw[v * 4 + k] = c.bw[i * 4 + k]; } L[v] = c.w[i] ? Math.min(1, Math.max(0, ((this.hairs.includes(c) ? 1.68 : 1.05) - c.rest[i * 3 + 1]) / .5)) : 0; };
    for (const { c, at, half } of this.shells) for (let s = 0; s < (half ? 2 : 1); s++) for (let i = 0; i < c.n; i++) give(at + s * c.n + i, c, i); for (const { c, at, n, I: F } of this.bound) for (let i = 0; i < n; i++) give(at + i, c, F[i * 3]);
    N.fill(0, this.skinEnd * 3); const a = V(), b = V(), d = V(); for (let i = 0; i < I.length; i += 3) { if (I[i] < this.skinEnd) continue; a.fromArray(P, I[i] * 3); b.fromArray(P, I[i + 1] * 3).sub(a); d.fromArray(P, I[i + 2] * 3).sub(a); b.cross(d); for (let k = 0; k < 3; k++) { const o = I[i + k] * 3; N[o] += b.x; N[o + 1] += b.y; N[o + 2] += b.z; } } for (let i = this.skinEnd; i < this.n; i++) { const l = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) || 1; for (let k = 0; k < 3; k++) N[i * 3 + k] /= l; }
    for (const [k, v, n] of [['position', P.slice(), 3], ['normal', N, 3], ['bi', bi, 4], ['bw', bw, 4], ['loose', L, 1]]) g.setAttribute(k, new T.BufferAttribute(v, n)); g.setIndex(new T.BufferAttribute(I, 1)); return g;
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
  update(dt, { wind, accel, spin = 0, ground = 0 }) {
    for (const c of this.cloths) c.floor = .012 + ground;
    this.aQ.array.set(this.aP.array); this.matrices(); if (this.lazy) { /* 第二个身体：布料隔一帧算一次，每次算两帧的时间 */ this.owe = (this.owe || 0) + dt; this.owes = (this.owes || 0) + spin; if (this.odd = !this.odd) { this.write(); return; } dt = this.owe; spin = this.owes; this.owe = this.owes = 0; } this.place(); this.col.read();
    for (const c of this.cloths) { this.skin(c.rest, null, c.bi, c.bw, c.n, c.goalAt, null); if (c.near && c.fresh) c.near = c.near; c.begin(spin); }
    const n = Math.max(2, Math.min(this.steps || 5, Math.round(dt * 240))) /* 封顶 5 步：帧率低的时候不再越算越多、越卡越慢 */, h = dt / n; for (let s = 1; s <= n; s++) { this.col.blend(s / n); for (const c of this.cloths) { c.step(h, s / n, wind.x, wind.y, wind.z, accel.x, accel.y, accel.z); if (c === this.apron && s % 2) c.normals(); } }
    for (const c of this.cloths) c.end();
    this.write();
  }
  write() {
    const P = this.aP.array, Q = this.aN.array; this.skin(this.R0, this.N0, this.BI, this.BW, this.skinEnd, P, Q);
    for (const { c, at, half } of this.shells) for (const s of half ? [1, -1] : [1]) { let o = (at + (s < 0 ? c.n : 0)) * 3; const p = c.p, n = c.nor; for (let i = 0; i < c.n * 3; i++, o++) { P[o] = p[i] + n[i] * half * s; Q[o] = n[i] * s; } }
    for (const { c, at, n, D, I, tr } of this.bound) {
      const p = c.p; for (let i = 0; i < n; i++) {
        const a = I[i * 3] * 3, b = I[i * 3 + 1] * 3, d = I[i * 3 + 2] * 3, e = i * 6; let ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2]; const vx = p[d] - p[a], vy = p[d + 1] - p[a + 1], vz = p[d + 2] - p[a + 2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; nx /= l; ny /= l; nz /= l; l = Math.sqrt(ux * ux + uy * uy + uz * uz) || 1; ux /= l; uy /= l; uz /= l;
        const wx = ny * uz - nz * uy, wy = nz * ux - nx * uz, wz = nx * uy - ny * ux, o = (at + i) * 3, r = D[e], s = D[e + 1], t = D[e + 2], X = D[e + 3], Y = D[e + 4], Z = D[e + 5];
        P[o] = p[a] * r + p[b] * s + p[d] * t + ux * X + wx * Y + nx * Z; P[o + 1] = p[a + 1] * r + p[b + 1] * s + p[d + 1] * t + uy * X + wy * Y + ny * Z; P[o + 2] = p[a + 2] * r + p[b + 2] * s + p[d + 2] * t + uz * X + wz * Y + nz * Z; Q[o] = Q[o + 1] = Q[o + 2] = 0;
      }
      for (let i = 0; i < tr.length; i += 3) { const a = (at + tr[i]) * 3, b = (at + tr[i + 1]) * 3, d = (at + tr[i + 2]) * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[d] - P[a], vy = P[d + 1] - P[a + 1], vz = P[d + 2] - P[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; Q[a] += x; Q[a + 1] += y; Q[a + 2] += z; Q[b] += x; Q[b + 1] += y; Q[b + 2] += z; Q[d] += x; Q[d + 1] += y; Q[d + 2] += z; }
      for (let i = 0; i < n; i++) { const o = (at + i) * 3, l = Math.sqrt(Q[o] * Q[o] + Q[o + 1] * Q[o + 1] + Q[o + 2] * Q[o + 2]) || 1; Q[o] /= l; Q[o + 1] /= l; Q[o + 2] /= l; }
    }
    this.aP.needsUpdate = this.aN.needsUpdate = this.aQ.needsUpdate = true; this.headGroup.position.copy(this.b.head.p); this.headGroup.quaternion.copy(this.b.head.q);
  }
  settle() { for (const c of this.cloths) c.reset(); this.col.fresh = true; }
  // 重排要画的面：side 是断口（每个顶点属于哪一块，跨块的面不画），gone 是已经换成怪物肢体的骨头，她自己那一段不画
  faces2(side = this.side, gone = this.gone) {
    this.side = side; this.gone = gone; const I = this.geo.index.array, N = this.skinEnd, K = this.I0 ||= I.slice(); if (!this.top) { this.top = new Uint8Array(N); for (let v = 0; v < N; v++) { let b = 0; for (let j = 1; j < 4; j++) if (this.BW[v * 4 + j] > this.BW[v * 4 + b]) b = j; this.top[v] = this.BI[v * 4 + b]; } }
    I.set(K); const off = v => gone && gone.has(this.top[v]) && this.R0[v * 3 + 1] < (gone.get(this.top[v]) ?? 9); for (let i = 0; i < I.length; i += 3) { const a = I[i], b = I[i + 1], c = I[i + 2]; if (a >= N || b >= N || c >= N) continue; if (side && (side[a] !== side[b] || side[a] !== side[c]) || gone && off(a) && off(b) && off(c)) I[i + 1] = I[i + 2] = a; } this.geo.index.needsUpdate = true;
  }
}
