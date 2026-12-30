// 布料与头发：小步长 XPBD。每个顶点都是质点，边、折边是约束，长程牵绳防止拉长；
// 身体是一组锥形胶囊，内层布料的表面是外层布料的碰撞面，所以顺序永远是 身体 → 围裙 → 外套。
// 全部在角色的局部坐标里算（原点在脚下，只随角色移动和转身），角色的高速位移变成风和惯性，不会让布料穿过身体。

export const key = (x, y, z) => Math.round(x * 5000) + ',' + Math.round(y * 5000) + ',' + Math.round(z * 5000);

export class Colliders {
  // list: [{a, b, ra, rb, tag}]，a/b 是每帧更新的 Vector3
  constructor(list) {
    this.list = list; this.n = list.length;
    this.now = new Float32Array(this.n * 8); this.was = new Float32Array(this.n * 8); this.at = new Float32Array(this.n * 8);
    this.fresh = true;
  }
  read() {
    this.was.set(this.now);
    this.list.forEach((c, i) => { const o = i * 8, A = this.now; A[o] = c.a.x; A[o + 1] = c.a.y; A[o + 2] = c.a.z; A[o + 3] = c.ra; A[o + 4] = c.b.x; A[o + 5] = c.b.y; A[o + 6] = c.b.z; A[o + 7] = c.rb; });
    if (this.fresh) { this.was.set(this.now); this.fresh = false; }
  }
  blend(u) { for (let i = 0; i < this.at.length; i++) this.at[i] = this.was[i] + (this.now[i] - this.was[i]) * u; }
}

// 点到锥形胶囊表面的距离（负数在里面）
export function capsuleDistance(C, o, x, y, z) {
  const ax = C[o], ay = C[o + 1], az = C[o + 2], dx = C[o + 4] - ax, dy = C[o + 5] - ay, dz = C[o + 6] - az;
  let t = ((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / (dx * dx + dy * dy + dz * dz + 1e-9); t = t < 0 ? 0 : t > 1 ? 1 : t;
  return Math.hypot(x - ax - dx * t, y - ay - dy * t, z - az - dz * t) - (C[o + 3] + (C[o + 7] - C[o + 3]) * t);
}

export class Cloth {
  /* rest: Float32Array(3n)；tris: Uint32Array；free(i): 0 钉死 … 1 完全自由；goal(i): 回到造型位置的力度（每秒）
     touch: 这块布会碰到的胶囊标签；gap: 和身体之间留的空；stretch/bend: 柔度 */
  constructor({ rest, tris, free, goal, col, touch, gap = .012, bend = 2e-6, drag = 1.2, damp = 1.5, gravity = 9.8, under = null, layer = .009, floor = .012 }) {
    const n = this.n = rest.length / 3; Object.assign(this, { rest, tris, col, gap, bend, drag, damp, gravity, under, layer, floor });
    this.p = rest.slice(); this.q = rest.slice(); this.goalAt = rest.slice(); this.goalWas = rest.slice(); this.nor = new Float32Array(n * 3); this.fresh = true;
    this.w = new Float32Array(n); this.k = new Float32Array(n);
    for (let i = 0; i < n; i++) { this.w[i] = free(i); this.k[i] = goal(i); }
    this.sim = []; for (let i = 0; i < n; i++) if (this.w[i] > 0) this.sim.push(i); this.sim = new Uint32Array(this.sim);
    // 边与折边
    const E = new Map(), add = (a, b, c) => { const k = a < b ? a * 65536 + b : b * 65536 + a, e = E.get(k); if (e) e.push(c); else E.set(k, [c]); };
    for (let i = 0; i < tris.length; i += 3) { const [a, b, c] = [tris[i], tris[i + 1], tris[i + 2]]; add(a, b, c); add(b, c, a); add(c, a, b); }
    const L = [], D = (a, b) => Math.hypot(rest[a * 3] - rest[b * 3], rest[a * 3 + 1] - rest[b * 3 + 1], rest[a * 3 + 2] - rest[b * 3 + 2]);
    for (const [k, o] of E) { const a = Math.floor(k / 65536), b = k % 65536; if (this.w[a] + this.w[b] > 0) L.push([a, b, D(a, b), 0]); if (o.length === 2 && this.w[o[0]] + this.w[o[1]] > 0) L.push([o[0], o[1], D(o[0], o[1]), bend]); }
    for (let i = L.length - 1, s = 7; i > 0; i--) { s = (s * 16807) % 2147483647; const j = s % (i + 1); [L[i], L[j]] = [L[j], L[i]]; }
    this.ca = new Uint32Array(L.map(l => l[0])); this.cb = new Uint32Array(L.map(l => l[1])); this.cl = new Float32Array(L.map(l => l[2])); this.cc = new Float32Array(L.map(l => l[3]));
    // 长程牵绳：每个自由点到最近几个钉死点的距离不能超过布面上的距离
    const nb = Array.from({ length: n }, () => []); for (const k of E.keys()) { const a = Math.floor(k / 65536), b = k % 65536, d = D(a, b); nb[a].push([b, d]); nb[b].push([a, d]); }
    const dist = new Float64Array(n).fill(1e9), from = new Int32Array(n).fill(-1), Q = []; for (let i = 0; i < n; i++) if (!this.w[i]) { dist[i] = 0; from[i] = i; Q.push(i); }
    while (Q.length) { const i = Q.shift(); for (const [j, d] of nb[i]) if (dist[i] + d < dist[j] - 1e-6) { dist[j] = dist[i] + d; from[j] = from[i]; Q.push(j); } }
    this.anchor = from; this.leash = Float32Array.from(dist, d => d * 1.03);
    // 静止时本来就贴得很近的地方，不强行撑开
    this.touch = col ? col.list.map((c, i) => i).filter(i => touch.includes(col.list[i].tag)) : [];
    this.tn = this.touch.length; this.pad = new Float32Array(n * this.tn);
    if (col) { col.list.forEach(() => 0); col.fresh = true; col.read(); for (const i of this.sim) this.touch.forEach((c, k) => { this.pad[i * this.tn + k] = Math.max(.002, Math.min(gap, capsuleDistance(col.now, c * 8, rest[i * 3], rest[i * 3 + 1], rest[i * 3 + 2]))); }); }
    if (under) {
      this.near = new Int32Array(n).fill(-1); const R = under.rest;
      for (const i of this.sim) { let b = 1e9; for (let j = 0; j < under.n; j++) { const d = (R[j * 3] - rest[i * 3]) ** 2 + (R[j * 3 + 1] - rest[i * 3 + 1]) ** 2 + (R[j * 3 + 2] - rest[i * 3 + 2]) ** 2; if (d < b) { b = d; this.near[i] = j; } } }
      this.unb = under.nb;
    }
    this.nb = nb.map(l => Uint32Array.from(l, e => e[0]));
    this.normals();
  }
  reset() { this.fresh = true; }
  // 风与惯性都已换到局部坐标；spin 是这一帧角色转过的角度
  begin(spin) {
    const { p, q, goalAt, goalWas } = this;
    if (this.fresh) { p.set(goalAt); q.set(goalAt); goalWas.set(goalAt); this.fresh = false; return; }
    if (spin) { // 转身时布料留在原来的方向上一部分
      const a = -spin * .35, c = Math.cos(a), s = Math.sin(a);
      for (const i of this.sim) { const o = i * 3; for (const A of [p, q]) { const x = A[o], z = A[o + 2]; A[o] = x * c + z * s; A[o + 2] = z * c - x * s; } }
    }
  }
  step(h, u, wx, wy, wz, ax, ay, az) {
    const { p, q, w, k, goalAt, goalWas, sim, rest } = this, dm = Math.exp(-this.damp * h), h2 = h * h;
    for (let i = 0, o = 0; i < this.n; i++, o += 3) if (!w[i]) for (let e = 0; e < 3; e++) { q[o + e] = p[o + e]; p[o + e] = goalWas[o + e] + (goalAt[o + e] - goalWas[o + e]) * u; }
    for (const i of sim) {
      const o = i * 3; let vx = (p[o] - q[o]) / h * dm, vy = (p[o + 1] - q[o + 1]) / h * dm, vz = (p[o + 2] - q[o + 2]) / h * dm;
      const rx = wx - vx, ry = wy - vy, rz = wz - vz, d = Math.min(this.drag * (1 + .12 * Math.hypot(rx, ry, rz)) * h, .5);
      vx += rx * d + ax * h; vy += ry * d + (ay - this.gravity) * h; vz += rz * d + az * h;
      const s = Math.hypot(vx, vy, vz); if (s > 9) { vx *= 9 / s; vy *= 9 / s; vz *= 9 / s; }
      q[o] = p[o]; q[o + 1] = p[o + 1]; q[o + 2] = p[o + 2]; p[o] += vx * h; p[o + 1] += vy * h; p[o + 2] += vz * h;
      const g = 1 - Math.exp(-k[i] * h); if (g > 0) for (let e = 0; e < 3; e++) p[o + e] += (goalWas[o + e] + (goalAt[o + e] - goalWas[o + e]) * u - p[o + e]) * g;
    }
    const { ca, cb, cl, cc } = this;
    for (let i = 0; i < ca.length; i++) {
      const a = ca[i] * 3, b = cb[i] * 3, wa = w[ca[i]], wb = w[cb[i]], dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2], l = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-9, c = (l - cl[i]) / l / (wa + wb + cc[i] / h2);
      p[a] += dx * c * wa; p[a + 1] += dy * c * wa; p[a + 2] += dz * c * wa; p[b] -= dx * c * wb; p[b + 1] -= dy * c * wb; p[b + 2] -= dz * c * wb;
    }
    const { anchor, leash } = this;
    for (const i of sim) { const a = anchor[i]; if (a < 0) continue; const o = i * 3, b = a * 3, dx = p[o] - p[b], dy = p[o + 1] - p[b + 1], dz = p[o + 2] - p[b + 2], l = Math.sqrt(dx * dx + dy * dy + dz * dz); if (l > leash[i]) { const c = leash[i] / l; p[o] = p[b] + dx * c; p[o + 1] = p[b + 1] + dy * c; p[o + 2] = p[b + 2] + dz * c; } }
    this.collide();
  }
  collide() {
    const { p, q, sim, pad, tn, touch } = this, C = this.col ? this.col.at : null;
    if (this.under) this.over();
    for (const i of sim) {
      const o = i * 3;
      for (let t = 0; t < tn; t++) {
        const c = touch[t] * 8, x = p[o], y = p[o + 1], z = p[o + 2], ax = C[c], ay = C[c + 1], az = C[c + 2], dx = C[c + 4] - ax, dy = C[c + 5] - ay, dz = C[c + 6] - az;
        let s = ((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / (dx * dx + dy * dy + dz * dz + 1e-9); s = s < 0 ? 0 : s > 1 ? 1 : s;
        const nx = x - ax - dx * s, ny = y - ay - dy * s, nz = z - az - dz * s, r = C[c + 3] + (C[c + 7] - C[c + 3]) * s + pad[i * tn + t], d2 = nx * nx + ny * ny + nz * nz;
        if (d2 < r * r) { const d = Math.sqrt(d2) + 1e-9, m = (r - d) / d; p[o] += nx * m; p[o + 1] += ny * m; p[o + 2] += nz * m; q[o] += (p[o] - q[o]) * .3; q[o + 1] += (p[o + 1] - q[o + 1]) * .3; q[o + 2] += (p[o + 2] - q[o + 2]) * .3; }
      }
      if (p[o + 1] < this.floor) { p[o + 1] = this.floor; q[o] += (p[o] - q[o]) * .5; q[o + 2] += (p[o + 2] - q[o + 2]) * .5; }
    }
  }
  // 外层永远在内层外面：沿内层网格走到最近的点，保持在它外侧
  over() {
    const U = this.under, P = U.p, N = U.nor, { p, near, layer } = this;
    for (const i of this.sim) {
      const o = i * 3, x = p[o], y = p[o + 1], z = p[o + 2]; let j = near[i], b = (P[j * 3] - x) ** 2 + (P[j * 3 + 1] - y) ** 2 + (P[j * 3 + 2] - z) ** 2;
      for (let g = 0; g < 6; g++) { let m = -1; for (const k of U.nb[j]) { const d = (P[k * 3] - x) ** 2 + (P[k * 3 + 1] - y) ** 2 + (P[k * 3 + 2] - z) ** 2; if (d < b) { b = d; m = k; } } if (m < 0) break; j = m; }
      near[i] = j; if (b > .0049) continue;
      const a = j * 3, d = (x - P[a]) * N[a] + (y - P[a + 1]) * N[a + 1] + (z - P[a + 2]) * N[a + 2], side2 = b - d * d; if (side2 > .0009) continue; // 超出边缘的不管
      if (d < layer) { const m = layer - d; p[o] += N[a] * m; p[o + 1] += N[a + 1] * m; p[o + 2] += N[a + 2] * m; }
    }
  }
  end() { this.goalWas.set(this.goalAt); this.normals(); }
  normals() {
    const { p, nor, tris } = this; nor.fill(0);
    for (let i = 0; i < tris.length; i += 3) {
      const a = tris[i] * 3, b = tris[i + 1] * 3, c = tris[i + 2] * 3, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
      for (const o of [a, b, c]) { nor[o] += x; nor[o + 1] += y; nor[o + 2] += z; }
    }
    for (let o = 0; o < nor.length; o += 3) { const l = Math.hypot(nor[o], nor[o + 1], nor[o + 2]) || 1; nor[o] /= l; nor[o + 1] /= l; nor[o + 2] /= l; }
  }
}
