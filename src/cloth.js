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
  constructor({ rest, tris, free, goal, col, touch, gap = .012, bend = 2e-6, drag = 1.2, damp = 1.5, gravity = 9.8, under = null, layer = .009, floor = .012, front = null }) {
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
    // front：[右大腿, 左大腿] 的胶囊序号。静止时离大腿正面多远，之后就不许退到那条线后面
    this.front = front; if (front) { this.fd = new Float32Array(n); for (const i of this.sim) this.fd[i] = Math.min(.03, this.ahead(col.now, i * 3, 0)[0]); }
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
      const rx = wx - vx, ry = wy - vy, rz = wz - vz, d = Math.min(this.drag * (1 + .12 * Math.sqrt(rx * rx + ry * ry + rz * rz)) * h, .5);
      vx += rx * d + ax * h; vy += ry * d + (ay - this.gravity) * h; vz += rz * d + az * h;
      const s = Math.sqrt(vx * vx + vy * vy + vz * vz); if (s > 9) { vx *= 9 / s; vy *= 9 / s; vz *= 9 / s; }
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
  // 两条大腿这一步的位置和正面方向，存进 lg，每步只算一次。每条 9 个数：x y z（髋）、轴 y z、长度倒数、膝的 x 偏移、两端半径
  legs(C) { const g = this.lg ||= new Float64Array(18); this.front.forEach((f, k) => { const c = f * 8, o = k * 9, uy = C[c + 5] - C[c + 1], uz = C[c + 6] - C[c + 2], l = Math.hypot(uy, uz) || 1; g[o] = C[c]; g[o + 1] = C[c + 1]; g[o + 2] = C[c + 2]; g[o + 3] = uy / l; g[o + 4] = uz / l; g[o + 5] = 1 / l; g[o + 6] = C[c + 4] - C[c]; g[o + 7] = C[c + 3]; g[o + 8] = C[c + 7]; }); return g; }
  // 点在「大腿正面」前方多远。大腿抬平时，正面就是上面。两腿之间按左右位置混合
  ahead(C, o) { const g = this.legs(C), p = this.p, y = p[o + 1], z = p[o + 2]; let w = (p[o] - g[0]) / (g[9] - g[0] || 1); w = w < 0 ? 0 : w > 1 ? 1 : w; return [((y - g[1]) * g[4] - (z - g[2]) * g[3]) * (1 - w) + ((y - g[10]) * g[13] - (z - g[11]) * g[12]) * w]; }
  // 胶囊碰撞只会推向最近的一侧：布一旦过了腿的中线就会从背面出去。这里把它固定在正面
  hold(C) {
    const { p, q, sim, fd, rest } = this, g = this.legs(C), pad = this.gap * .6, span = g[9] - g[0] || 1;
    for (let s = 0; s < sim.length; s++) {
      const i = sim[s], o = i * 3, x = p[o]; let w = (x - g[0]) / span; w = w < 0 ? 0 : w > 1 ? 1 : w; const v = 1 - w, ny = g[4] * v + g[13] * w, nz = -g[3] * v - g[12] * w, d = ((p[o + 1] - g[1]) * g[4] - (p[o + 2] - g[2]) * g[3]) * v + ((p[o + 1] - g[10]) * g[13] - (p[o + 2] - g[11]) * g[12]) * w; let m = fd[i] - d;
      if (m > 0) { m = (m > .05 ? .05 : m) / (Math.sqrt(ny * ny + nz * nz) || 1); p[o + 1] += ny * m; p[o + 2] += nz * m; q[o + 1] += ny * m; q[o + 2] += nz * m; }
      // 大腿抬平时（滑铲、蹲），风会把下摆从髋的上方吹过去，搭到背后。沿大腿方向最多退到髋后十厘米
      { const b = ((p[o + 1] - g[1]) * g[3] + (p[o + 2] - g[2]) * g[4]) * v + ((p[o + 1] - g[10]) * g[12] + (p[o + 2] - g[11]) * g[13]) * w; let e = -.10 - b; if (e > 0) { if (e > .06) e = .06; const uy = (g[3] * v + g[12] * w) * e, uz = (g[4] * v + g[13] * w) * e; p[o + 1] += uy; p[o + 2] += uz; q[o + 1] += uy; q[o + 2] += uz; } }
      for (let k = 0; k < 18; k += 9) { const uy = g[k + 3], uz = g[k + 4], y = p[o + 1] - g[k + 1], z = p[o + 2] - g[k + 2], t = (y * uy + z * uz) * g[k + 5]; if (t < -.1 || t > 1.1) continue; const h = t < 0 ? 0 : t > 1 ? 1 : t, dx = x - g[k] - g[k + 6] * h, r = g[k + 7] + (g[k + 8] - g[k + 7]) * h + pad, a = r * r - dx * dx; if (a <= 0) continue; let e = Math.sqrt(a) - (y * uz - z * uy); if (e <= 0 || rest[o + 2] < .05 && e > .04) continue; if (e > .05) e = .05; p[o + 1] += uz * e; p[o + 2] -= uy * e; q[o + 1] += uz * e * .8; q[o + 2] -= uy * e * .8; }
    }
  }
  collide() {
    const { p, q, sim, pad, tn, touch } = this, C = this.col ? this.col.at : null;
    if (this.under) this.over();
    // 每根胶囊先算一个外框，框外的点直接跳过，不用做除法；结果和逐个算完全一样
    const B = this.box ||= new Float32Array(tn * 6), G = this.gap + .003; if (C) for (let t = 0; t < tn; t++) { const c = touch[t] * 8, r = Math.max(C[c + 3], C[c + 7]) + G; for (let e = 0; e < 3; e++) { const a = C[c + e], b = C[c + 4 + e]; B[t * 6 + e] = (a < b ? a : b) - r; B[t * 6 + 3 + e] = (a > b ? a : b) + r; } }
    for (const i of sim) {
      const o = i * 3;
      for (let t = 0; t < tn; t++) {
        const e = t * 6, x = p[o], y = p[o + 1], z = p[o + 2]; if (x < B[e] || x > B[e + 3] || y < B[e + 1] || y > B[e + 4] || z < B[e + 2] || z > B[e + 5]) continue; const c = touch[t] * 8, ax = C[c], ay = C[c + 1], az = C[c + 2], dx = C[c + 4] - ax, dy = C[c + 5] - ay, dz = C[c + 6] - az;
        let s = ((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / (dx * dx + dy * dy + dz * dz + 1e-9); s = s < 0 ? 0 : s > 1 ? 1 : s;
        const nx = x - ax - dx * s, ny = y - ay - dy * s, nz = z - az - dz * s, r = C[c + 3] + (C[c + 7] - C[c + 3]) * s + pad[i * tn + t], d2 = nx * nx + ny * ny + nz * nz;
        if (d2 < r * r) { const d = Math.sqrt(d2) + 1e-9, m = (r - d) / d; p[o] += nx * m; p[o + 1] += ny * m; p[o + 2] += nz * m; q[o] += (p[o] - q[o]) * .3; q[o + 1] += (p[o + 1] - q[o + 1]) * .3; q[o + 2] += (p[o + 2] - q[o + 2]) * .3; }
      }
      if (p[o + 1] < this.floor) { p[o + 1] = this.floor; q[o] += (p[o] - q[o]) * .5; q[o + 2] += (p[o + 2] - q[o + 2]) * .5; }
    }
    if (this.front) this.hold(C);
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
      nor[a] += x; nor[a + 1] += y; nor[a + 2] += z; nor[b] += x; nor[b + 1] += y; nor[b + 2] += z; nor[c] += x; nor[c + 1] += y; nor[c + 2] += z;
    }
    for (let o = 0; o < nor.length; o += 3) { const l = Math.sqrt(nor[o] * nor[o] + nor[o + 1] * nor[o + 1] + nor[o + 2] * nor[o + 2]) || 1; nor[o] /= l; nor[o + 1] /= l; nor[o + 2] /= l; }
  }
}
