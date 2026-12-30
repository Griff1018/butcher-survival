// 动作：不逐帧 K，而是「姿势向量 + 反向运动学」。每个姿势只说骨盆、躯干、双手、刀、双脚在哪里，
// 关节角度由解算得出，并夹在真人的活动范围内。
//
// 参考（写在这里，后来的动作都照这个来）：
//  关节活动度 AAOS：髋屈 120 伸 20、膝 0–140、踝背屈 20 跖屈 50、胸腰屈 80 伸 25 侧屈 35 旋转 45、颈旋转 80、
//    肘 0–150、腕屈 80 伸 70 桡偏 20 尺偏 30；抬臂超过 30° 后肩胛承担约 1/3（肩肱节律 2:1）。
//  节段质量 de Leva 1996：头 6.9%、躯干 43.5%、上臂 2.7%、前臂 1.6%、手 0.6%、大腿 14.2%、小腿 4.3%、脚 1.4%。
//  冲刺步态（Mann / Novacheck）：10 m/s 时每秒约 2.3 个复步，触地约占两成；离地后膝折到 120° 左右，摆动腿髋屈约 70°。
//  挥砍的发力顺序由近到远：脚与骨盆 → 躯干 → 肩肘 → 腕与刀，每节晚 10–20 毫秒。
import * as T from 'three';
import { J, V, TURN } from './rig.js';

const D = Math.PI / 180, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, sat = t => clamp(t, 0, 1), soft = t => { t = sat(t); return t * t * (3 - 2 * t); };
export const LEN = 31; // 0 骨盆位移 3 骨盆转 6 躯干转 9 头看向 12 左手 15 刀指向 18 右手 21 右踝(xyz 朝向 俯仰) 26 左踝
const table = (K, t) => { if (t <= K[0][0]) return K[0][1]; for (let i = 1; i < K.length; i++) if (t < K[i][0]) return lerp(K[i - 1][1], K[i][1], soft((t - K[i - 1][0]) / (K[i][0] - K[i - 1][0]))); return K[K.length - 1][1]; };
// 脚底平放在 (x,z)、绕脚掌抬脚跟 pitch 度时踝关节的位置
const foot = (x, z, yaw = 0, pitch = 0, lift = 0) => { const p = pitch * D, c = Math.cos(p), s = Math.sin(p), k = p >= 0 ? .088 : -.05, y = .1 * c + k * s, f = k - k * c + .1 * s, a = yaw * D; return [x + Math.sin(a) * f, y + lift, z + Math.cos(a) * f, a, p]; };
const pose = o => { const r = [...(o.hip || [0, -.08, 0]), ...(o.pel || [0, 0, 0]).map(v => v * D), ...(o.sp || [0, 0, 0]).map(v => v * D), ...(o.head || [0, 0, 0]).map(v => v * D), ...o.L, ...(o.k || [0, .2, 1]), ...o.R, ...foot(...o.fR), ...foot(...o.fL)]; return Float64Array.from(r); };

// ---- 站：重心压低，前后脚，刀在前下方，钢棒贴在腰侧
const IDLE = pose({ hip: [0, -.1, -.01], pel: [6, -18, 0], sp: [10, -6, 0], head: [2, 0, 3], L: [.3, 1.03, .3], k: [-.25, .35, 1], R: [-.26, 1.1, .2], fR: [-.13, -.2, -30, 14], fL: [.15, .2, 12] });

// ---- 跑：摆动腿按角度表，着地腿锁在地面上往后走，速度多快就退多快，所以不滑步
const HIP = [[0, -20], [.2, -6], [.4, 30], [.6, 62], [.76, 72], [.9, 50], [1, 30]], KNEE = [[0, 22], [.2, 88], [.38, 122], [.54, 112], [.7, 76], [.86, 36], [1, 24]];
export const stride = v => { const n = sat((v - 1) / 10), hz = lerp(1.25, 2.35, Math.sqrt(n)), on = lerp(.44, .2, n); return { hz, on, n, reach: v / hz * on }; };
function run(ph, v, out) {
  const { on, n, reach } = stride(Math.max(v, 1.2)), hy = .84, back = reach * .62, fore = reach * .38, legs = [];
  for (const [s, off] of [[-1, 0], [1, .5]]) {
    const u = (ph + off) % 1, x = s * lerp(.1, .055, n); let f;
    const stand = k => foot(x, lerp(fore, -back, k), s * 5, k < .3 ? lerp(-6, 0, k / .3) : lerp(0, 52, soft((k - .42) / .58)));
    if (u < on) f = stand(u / on); else {
      const w = (u - on) / (1 - on), h = table(HIP, w) * lerp(.55, 1, n) * D, kn = table(KNEE, w) * lerp(.6, 1, n) * D, sh = h - kn, at = [x, hy - .43 * Math.cos(h) - .37 * Math.cos(sh), .43 * Math.sin(h) + .37 * Math.sin(sh), s * 5 * D, -sh * .8 + .25 * (1 - w)];
      const a = stand(1), b = stand(0), h0 = HIP[0][1] * lerp(.55, 1, n) * D, k0 = KNEE[0][1] * lerp(.6, 1, n) * D, h1 = HIP[6][1] * lerp(.55, 1, n) * D, k1 = KNEE[6][1] * lerp(.6, 1, n) * D, A = [hy - .43 * Math.cos(h0) - .37 * Math.cos(h0 - k0), .43 * Math.sin(h0) + .37 * Math.sin(h0 - k0), -(h0 - k0) * .8 + .25], B = [hy - .43 * Math.cos(h1) - .37 * Math.cos(h1 - k1), .43 * Math.sin(h1) + .37 * Math.sin(h1 - k1), -(h1 - k1) * .8];
      const wa = 1 - soft(w / .3), wb = soft((w - .68) / .32); [1, 2].forEach((e, i) => at[e] += (a[e] - A[i]) * wa + (b[e] - B[i]) * wb); at[4] += (a[4] - A[2]) * wa + (b[4] - B[2]) * wb; at[1] = Math.max(at[1], .1 + .03 * Math.sin(w * Math.PI)); f = at;
    }
    legs.push(f);
  }
  const a = (ph + .06) * 2 * Math.PI, sw = Math.cos(a), bob = Math.cos((ph - on * .5) * 4 * Math.PI); // sw=1：右脚刚着地，右臂在后
  const arm = (s, k, w) => [s * lerp(.235, .16, sat(k * .5 + .5)), 1.12 + .17 * k * w, .06 + .27 * k * w], amp = lerp(.5, 1, n);
  const L = arm(1, sw, amp), R = arm(-1, -sw, amp);
  const r = [0, -.085 - .022 * n - .024 * bob * lerp(.6, 1, n), .02, lerp(4, 9, n) * D, -sw * lerp(5, 9, n) * D, -Math.sin(a) * 4 * D, lerp(5, 11, n) * D, sw * lerp(9, 17, n) * D, Math.sin(a) * 3 * D, 3 * D, 0, 0, ...L, -.12, .55 + .25 * sw, 1, ...R, ...legs[0], ...legs[1]];
  for (let i = 0; i < LEN; i++) out[i] = r[i]; return out;
}

// ---- 冲：整个人被扔出去。dir 是相对身体的方向
const DASH_F = pose({ hip: [0, -.27, .05], pel: [26, -14, 0], sp: [22, -16, 0], head: [6, 0, 0], L: [.34, 1.1, -.22], k: [.3, .1, -1], R: [-.12, 1.28, .4], fR: [-.1, .42, -4, -4, .03], fL: [.1, -.62, 8, 58, .05] });
const DASH_B = pose({ hip: [0, -.24, -.06], pel: [-10, 12, 0], sp: [22, 6, 0], head: [6, 0, 0], L: [.2, 1.2, .42], k: [-.7, .3, .7], R: [-.3, 1.2, .3], fR: [-.13, -.36, -18, 34, .02], fL: [.14, .4, 10, -12, .03] });
const DASH_L = pose({ hip: [.1, -.27, 0], pel: [10, 14, -14], sp: [14, 10, -10], head: [4, 0, 6], L: [.38, 1.16, .22], k: [.2, .3, 1], R: [-.34, 1.24, .12], fR: [-.52, -.08, -24, 40, .02], fL: [.36, .12, 26, 0, .02] });
const DASH_R = pose({ hip: [-.1, -.27, 0], pel: [10, -14, 14], sp: [14, -10, 10], head: [4, 0, -6], L: [.4, 1.2, .1], k: [.4, .3, 1], R: [-.3, 1.12, .3], fR: [-.36, .12, -26, 0, .02], fL: [.52, -.08, 24, 40, .02] });

// ---- 连斩。她是左撇子。hit：刀真正经过目标的那一刻；chain：可以接下一刀；push：往前送的速度；spin：整圈转身
// 每个姿势都是压着重心做的：发力脚蹬直、前脚承重，躯干先转、手后到。
const wide = { fR: [-.24, -.34, -32, 34], fL: [.2, .36, 14] }, swap = { fR: [-.2, .38, -12], fL: [.24, -.34, 34, 36] };
export const ATTACKS = [
  { name: '横斩', dur: .3, chain: .15, hit: .072, push: 13, roll: -.1, keys: [
    [0, pose({ hip: [.03, -.17, -.08], pel: [8, 30, 0], sp: [8, 34, 4], L: [.5, 1.36, -.12], k: [.5, .5, -.8], R: [-.1, 1.22, .36], ...wide })],
    [.07, pose({ hip: [0, -.2, .1], pel: [12, -6, 0], sp: [14, -10, 0], L: [.2, 1.3, .5], k: [.35, 0, 1], R: [-.34, 1.12, .1], ...wide })],
    [.115, pose({ hip: [-.02, -.21, .12], pel: [12, -28, 0], sp: [16, -36, -4], L: [-.24, 1.18, .4], k: [-1, -.15, .25], R: [-.36, 1.08, -.14], ...wide })],
    [.17, pose({ hip: [-.03, -.2, .11], pel: [11, -32, 0], sp: [15, -40, -5], L: [-.33, 1.12, .28], k: [-1, -.25, -.45], R: [-.36, 1.08, -.18], ...wide })],
    [.3, IDLE]] },
  { name: '反手上撩', dur: .3, chain: .15, hit: .07, push: 13, roll: .12, keys: [
    [0, pose({ hip: [-.04, -.27, .02], pel: [16, -34, 4], sp: [24, -38, -6], L: [-.3, 1.0, .3], k: [-1, -.5, -.3], R: [-.36, 1.1, -.12], ...swap })],
    [.065, pose({ hip: [0, -.2, .12], pel: [10, 2, 0], sp: [10, 4, 0], L: [.12, 1.24, .52], k: [-.4, .1, 1], R: [-.34, 1.2, .08], ...swap })],
    [.11, pose({ hip: [.04, -.1, .12], pel: [2, 28, -2], sp: [-6, 36, 6], L: [.52, 1.56, .22], k: [.8, .7, .2], R: [-.3, 1.14, .24], ...swap })],
    [.17, pose({ hip: [.05, -.1, .11], pel: [1, 32, -2], sp: [-9, 40, 8], L: [.52, 1.68, .02], k: [.5, .8, -.5], R: [-.28, 1.12, .28], ...swap })],
    [.3, IDLE]] },
  { name: '劈骨', dur: .34, chain: .18, hit: .09, push: 15, roll: -.04, keys: [
    [0, pose({ hip: [.02, -.05, -.02], pel: [-8, 22, 0], sp: [-14, 26, 6], head: [8, 0, 0], L: [.32, 1.78, -.02], k: [.2, .5, -1], R: [-.14, 1.46, .4], fR: [-.16, .12, -10, 30], fL: [.2, -.3, 30, 42] })],
    [.085, pose({ hip: [0, -.26, .16], pel: [20, -4, 0], sp: [26, -8, -4], head: [14, 0, 0], L: [.1, 1.36, .54], k: [0, .4, 1], R: [-.36, 1.16, .02], fR: [-.18, .48, -8], fL: [.2, -.36, 24, 48] })],
    [.125, pose({ hip: [-.02, -.36, .16], pel: [30, -18, 0], sp: [36, -22, -8], head: [18, 0, 0], L: [-.16, .98, .42], k: [-.4, -1, .5], R: [-.4, 1.16, -.24], fR: [-.18, .48, -8], fL: [.2, -.36, 24, 52] })],
    [.2, pose({ hip: [-.02, -.37, .15], pel: [30, -20, 0], sp: [36, -24, -8], head: [16, 0, 0], L: [-.22, .96, .32], k: [-.6, -1, .1], R: [-.4, 1.16, -.26], fR: [-.18, .48, -8], fL: [.2, -.36, 24, 52] })],
    [.34, IDLE]] },
  { name: '回身斩', dur: .36, chain: .21, hit: .1, push: 11, roll: .16, spin: [.02, .17], keys: [
    [0, pose({ hip: [0, -.3, 0], pel: [16, -30, 0], sp: [20, -34, 0], L: [-.24, 1.06, .32], k: [-1, -.2, -.2], R: [-.3, 1.16, -.1], fR: [-.16, .1, -20, 24], fL: [.2, -.16, 20, 28] })],
    [.07, pose({ hip: [0, -.34, 0], pel: [16, 6, -4], sp: [18, 16, -4], L: [.42, 1.18, .32], k: [.6, 0, .9], R: [-.42, 1.3, .06], fR: [-.3, .02, -26, 30], fL: [.16, 0, 14, 20] })],
    [.16, pose({ hip: [.02, -.3, .02], pel: [14, 24, -2], sp: [14, 36, 0], L: [.56, 1.3, -.02], k: [1, .1, -.3], R: [-.36, 1.24, .24], fR: [-.28, -.3, -30, 34], fL: [.24, .3, 16] })],
    [.22, pose({ hip: [.02, -.26, .02], pel: [12, 26, -2], sp: [12, 38, 0], L: [.54, 1.34, -.12], k: [.8, .3, -.8], R: [-.34, 1.2, .26], fR: [-.28, -.3, -30, 34], fL: [.24, .3, 16] })],
    [.36, IDLE]] },
  { name: '贯穿', dur: .42, chain: .28, hit: .095, push: 26, roll: 0, heavy: true, keys: [
    [0, pose({ hip: [.04, -.26, -.14], pel: [12, 40, 0], sp: [8, 40, 0], L: [.36, 1.2, -.22], k: [-.25, .1, 1], R: [-.04, 1.32, .46], fR: [-.2, .24, -6], fL: [.24, -.4, 50, 20] })],
    [.085, pose({ hip: [-.02, -.33, .24], pel: [22, -30, 0], sp: [20, -34, 0], head: [6, 0, 0], L: [.1, 1.36, .62], k: [-.05, .02, 1], R: [-.42, 1.16, -.24], fR: [-.2, .56, -4], fL: [.18, -.46, 16, 56] })],
    [.2, pose({ hip: [-.02, -.35, .25], pel: [23, -34, 0], sp: [21, -38, 0], head: [6, 0, 0], L: [.08, 1.35, .63], k: [-.05, 0, 1], R: [-.42, 1.18, -.28], fR: [-.2, .56, -4], fL: [.18, -.46, 16, 58] })],
    [.42, IDLE]] },
];
// 经过每个关键姿势而不停顿（单调三次曲线）
function sample(keys, t, i) {
  let k = 0; while (k < keys.length - 2 && t > keys[k + 1][0]) k++; const g = q => keys[clamp(q, 0, keys.length - 1)], a = g(k), b = g(k + 1), h = b[0] - a[0], u = sat((t - a[0]) / h), s = (b[1][i] - a[1][i]) / h, sl = (p, q) => q[0] > p[0] ? (q[1][i] - p[1][i]) / (q[0] - p[0]) : 0, m = (x, y) => x * y > 0 ? 2 * x * y / (x + y) : 0, m0 = k ? m(sl(g(k - 1), a), s) : 0, m1 = k < keys.length - 2 ? m(s, sl(b, g(k + 2))) : 0, u2 = u * u, u3 = u2 * u;
  return a[1][i] * (2 * u3 - 3 * u2 + 1) + m0 * h * (u3 - 2 * u2 + u) + b[1][i] * (3 * u2 - 2 * u3) + m1 * h * (u3 - u2);
}
const LAG = i => i < 6 || i >= 21 ? 0 : i < 9 ? .008 : i < 15 ? .018 : i < 18 ? .026 : .01;
const LOWER = i => i < 3 || i >= 21;

const Q = (x = 0, y = 0, z = 0, w = 1) => new T.Quaternion(x, y, z, w), X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1);
const euler = (p, y, r) => Q().setFromEuler(new T.Euler(p, y, r, 'YXZ'));
const m4 = new T.Matrix4(), basis = (y, pole) => { const a = y.clone().normalize(), z = pole.clone().addScaledVector(a, -pole.dot(a)).normalize(), x = V().crossVectors(a, z); return Q().setFromRotationMatrix(m4.makeBasis(x, a, z)); };
const TURNK = Q().setFromRotationMatrix(new T.Matrix4().makeBasis(V(0, 0, -1), V(0, -1, 0), V(-1, 0, 0)));

export class Motion {
  constructor(her, turns) {
    this.her = her; this.v = Float64Array.from(IDLE); this.off = new Float64Array(LEN); this.run = new Float64Array(LEN); this.tmp = new Float64Array(LEN); this.phase = 0; this.move = 0; this.state = 'idle'; this.t = 0; this.tilt = V(); this.legYaw = 0; this.com = V(); this.spin = 0; this.breath = 0; this.bal = V();
    this.k0 = Q().fromArray(turns.knife).invert(); this.r0 = Q().fromArray(turns.rod).invert(); this.tip = V(); this.heel = V(); this.grip = V();
    this.rest = {}; for (const s of ['R', 'L']) {
      const sx = s === 'R' ? -1 : 1, fwd = V(Math.sin(TURN[s]), 0, Math.cos(TURN[s])), S = J['up' + s], E = J['fore' + s], W = J['hand' + s], H = J['thigh' + s], K = J['shin' + s], A = J['foot' + s], pole = E.clone().sub(S.clone().lerp(W, .5));
      this.rest[s] = { sx, up: basis(E.clone().sub(S), pole).invert(), fore: basis(W.clone().sub(E), pole).invert(), a1: E.distanceTo(S), a2: W.distanceTo(E), th: basis(K.clone().sub(H), fwd).invert(), sh: basis(A.clone().sub(K), fwd).invert(), l1: K.distanceTo(H), l2: A.distanceTo(K), foot: Q().setFromAxisAngle(Y, -TURN[s]) };
    }
  }
  // ctl: speed 水平速度, dir 移动方向相对身体的角度, acc 局部加速度(前后, 左右), attack {id,t}, dash {t,dir}, look 俯仰
  update(dt, ctl) {
    const { v, off, tmp } = this, speed = ctl.speed; this.t += dt; this.breath += dt * lerp(1.6, 3.4, sat(speed / 8));
    this.move += ((speed > .6 ? 1 : 0) - this.move) * (1 - Math.exp(-dt * 16)); this.phase = (this.phase + dt * stride(Math.max(speed, 1.2)).hz * (this.back ? -1 : 1) + 1) % 1;
    // 腿朝移动方向；往后退时腿倒着跑，骨盆最多拧 60°
    let ly = ctl.dir; this.back = Math.abs(ly) > 1.9; if (this.back) ly -= Math.sign(ly) * Math.PI; ly = clamp(ly, -1.5, 1.5); this.legYaw += (ly * this.move - this.legYaw) * (1 - Math.exp(-dt * 20));
    const r = run(this.phase, speed, this.run), ca = Math.cos(this.legYaw), sa = Math.sin(this.legYaw); for (const o of [21, 26]) { const x = r[o], z = r[o + 2]; r[o] = x * ca + z * sa; r[o + 2] = z * ca - x * sa; r[o + 3] += this.legYaw; } r[4] += this.legYaw * .55; r[7] -= this.legYaw * .5;
    for (let i = 0; i < LEN; i++) tmp[i] = lerp(IDLE[i], r[i], this.move); const b = Math.sin(this.breath) * (1 - this.move); tmp[1] += .006 * b; tmp[6] -= .02 * b; tmp[13] += .008 * b; tmp[19] += .007 * b;
    this.spin = 0; let st = this.move > .5 ? 'run' : 'idle', bent = 1;
    if (ctl.dash) { st = 'dash' + ctl.dash.n; const a = ctl.dash.dir, c = Math.cos(a), s = Math.sin(a), w = soft(ctl.dash.t / .03) * (1 - soft((ctl.dash.t - .13) / .07)), side = s > 0 ? DASH_L : DASH_R, fr = c > 0 ? DASH_F : DASH_B, k = s * s; for (let i = 0; i < LEN; i++) tmp[i] = lerp(tmp[i], lerp(fr[i], side[i], k), w); }
    if (ctl.attack) {
      const A = ATTACKS[ctl.attack.id], t = ctl.attack.t, out = soft((t - A.chain) / (A.dur - A.chain)); st = 'atk' + ctl.attack.n; const low = this.move * .85;
      for (let i = 0; i < LEN; i++) { const p = sample(A.keys, t - LAG(i), i); tmp[i] = lerp(LOWER(i) ? lerp(p, tmp[i] + (i < 3 ? p * .35 : 0), i === 0 ? 0 : low) : i < 6 ? lerp(p, tmp[i], low * .5) : p, tmp[i], out); }
      if (A.spin) this.spin = soft((t - A.spin[0]) / (A.spin[1] - A.spin[0])) * Math.PI * 2; bent = .4;
    }
    // 换状态时带着原来的惯性过去，不跳
    if (st !== this.state) { for (let i = 0; i < LEN; i++) off[i] = v[i] - tmp[i]; this.state = st; } const de = Math.exp(-dt * (st.startsWith('atk') ? 60 : st.startsWith('dash') ? 45 : 18)); for (let i = 0; i < LEN; i++) { off[i] *= de; v[i] = tmp[i] + off[i]; }
    // 身体向加速度方向倾：地面反力要穿过重心，倾角 = atan(a/g)，人能做到的约 25°
    const e = 1 - Math.exp(-dt * 13), lean = a => clamp(Math.atan(a / 9.8) * .42, -.42, .42); this.tilt.x += ((lean(ctl.acc.z) + sat(speed / 11) * .1 * Math.cos(ctl.dir)) * bent - this.tilt.x) * e; this.tilt.z += ((-lean(ctl.acc.x) - sat(speed / 11) * .06 * Math.sin(ctl.dir)) * bent - this.tilt.z) * e;
    this.solve(v, dt, ctl);
  }
  solve(v, dt, ctl) {
    const B = this.her.b, T0 = euler(this.tilt.x, 0, this.tilt.z), ground = (1 - this.move) * (ctl.dash ? 0 : 1);
    const hipQ = euler(clamp(v[3], -.5, .8), v[4], clamp(v[5], -.4, .4)), hipP = V(v[0] + this.bal.x, J.hips.y + v[1], v[2] + this.bal.z);
    // 两只脚都够得到地：够不到就把骨盆放低
    const legs = [['R', 21], ['L', 26]].map(([s, o]) => ({ s, o, r: this.rest[s], A: V(v[o], v[o + 1], v[o + 2]), off: J['thigh' + s].clone().sub(J.hips).applyQuaternion(hipQ) }));
    for (const l of legs) { const m = (l.r.l1 + l.r.l2) * .992, H = l.off.clone().add(hipP), d = Math.hypot(H.x - l.A.x, H.z - l.A.z), y = l.A.y + Math.sqrt(Math.max(.02, m * m - d * d)); if (H.y > y) hipP.y -= H.y - y; }
    const put = (n, p, q) => { B[n].p.copy(p).applyQuaternion(T0); B[n].q.copy(T0).multiply(q); }, on = (n, par, pp, pq) => J[n].clone().sub(J[par]).applyQuaternion(pq).add(pp);
    const sp = clamp(v[6], -.44, 1.2), sy = clamp(v[7], -.78, .78), sr = clamp(v[8], -.6, .6), spQ = hipQ.clone().multiply(euler(sp * .45, sy * .3, sr * .5)), spP = on('spine', 'hips', hipP, hipQ), chQ = spQ.clone().multiply(euler(sp * .55, sy * .7, sr * .5)), chP = on('chest', 'spine', spP, spQ);
    put('hips', hipP, hipQ); put('spine', spP, spQ); put('chest', chP, chQ);
    // 眼睛稳在目标上：头抵消身体的转动，颈和头各分一半
    const want = T0.clone().invert().multiply(euler(v[9] + (ctl.look || 0) * .5, v[10], v[11])), rel = chQ.clone().invert().multiply(want), E = new T.Euler().setFromQuaternion(rel, 'YXZ'), hx = clamp(E.x, -.9, .75), hy = clamp(E.y, -1.3, 1.3), hz = clamp(E.z, -.5, .5), nkQ = chQ.clone().multiply(euler(hx * .4, hy * .4, hz * .4)), nkP = on('neck', 'chest', chP, chQ), hdQ = nkQ.clone().multiply(euler(hx * .6, hy * .6, hz * .6)), hdP = on('head', 'neck', nkP, nkQ);
    put('neck', nkP, nkQ); put('head', hdP, hdQ); put('tag', on('tag', 'chest', chP, chQ), chQ.clone().multiply(euler(-clamp(sp + v[3], 0, .6) * .8, 0, 0)));
    // ---- 手臂
    const inChest = p => V(p[0], p[1], p[2]).sub(J.chest).applyQuaternion(chQ).add(chP), iq = chQ.clone().invert();
    const out = p => { const l = p.clone().sub(chP).applyQuaternion(iq).add(J.chest); if (l.y < 1.47 && l.y > .74) { const ax = .235, az = .2, d = Math.hypot(l.x / ax, l.z / az); if (d < 1) { const k = 1 / Math.max(d, .15); l.x *= k; l.z *= k; } } return l.sub(J.chest).applyQuaternion(chQ).add(chP); };
    for (const [s, o] of [['L', 12], ['R', 18]]) {
      const r = this.rest[s], g = inChest([v[o], v[o + 1], v[o + 2]]), clP = on('clav' + s, 'chest', chP, chQ), S0 = J['up' + s].clone().sub(J.chest).applyQuaternion(chQ).add(chP), dir = g.clone().sub(S0).applyQuaternion(iq).normalize();
      const el = Math.acos(clamp(-dir.y, -1, 1)), raise = Math.max(0, el - .52) / 3, prot = clamp(dir.z * .22 - (dir.x * r.sx < 0 ? dir.x * r.sx * .25 : 0), -.2, .4), clQ = chQ.clone().multiply(euler(0, -r.sx * prot, r.sx * Math.min(raise, .7) * .75)), S = on('up' + s, 'clav' + s, clP, clQ);
      const grip = V(-r.sx * .021, -.068, .02), kd = s === 'L' ? V(v[15], v[16], v[17]).normalize().applyQuaternion(chQ) : null; let W = out(g.clone()), hq, El, fd; const pole = V(r.sx * .75, -.62, -.45).applyQuaternion(chQ);
      for (let it = 0; it < 2; it++) {
        const a = W.clone().sub(S), n = clamp(a.length(), .16, (r.a1 + r.a2) * .992); a.normalize(); W.copy(S).addScaledVector(a, n); const x = (r.a1 ** 2 - r.a2 ** 2 + n * n) / (2 * n), h = Math.sqrt(Math.max(0, r.a1 ** 2 - x * x)), p = pole.clone().addScaledVector(a, -pole.dot(a)).normalize(); El = S.clone().addScaledVector(a, x).addScaledVector(p, h); fd = W.clone().sub(El).normalize();
        // 刀与前臂的夹角受腕限制（尺偏 30°、桡偏 20°，加上握刀的斜度）
        const z = kd ? kd.clone() : V(0, .75, .55).applyQuaternion(chQ), c = clamp(Math.acos(clamp(z.dot(fd), -1, 1)), .62, 2.1), side = z.addScaledVector(fd, -z.dot(fd)); if (side.lengthSq() < 1e-4) side.copy(Y).addScaledVector(fd, -fd.y); side.normalize(); const k = fd.clone().multiplyScalar(Math.cos(c)).addScaledVector(side, Math.sin(c)), f = fd.clone().addScaledVector(k, -fd.dot(k)).normalize(), yv = f.negate(); hq = Q().setFromRotationMatrix(m4.makeBasis(V().crossVectors(yv, k), yv, k));
        if (!it) W = out(g.clone().sub(grip.clone().applyQuaternion(hq)).lerp(W, .15));
      }
      const up = out(El); put('clav' + s, clP, clQ); put('up' + s, S, basis(up.clone().sub(S), pole).multiply(r.up)); put('fore' + s, up, basis(W.clone().sub(up), pole).multiply(r.fore)); put('hand' + s, W, hq);
      for (let k = 0; k < 4; k++) { const c = 1.15 + k * .06, fq = hq.clone().multiply(euler(0, 0, -r.sx * c)), fp = on('finger' + s + k, 'hand' + s, W, hq); put('finger' + s + k, fp, fq); put('tip' + s + k, on('tip' + s + k, 'finger' + s + k, fp, fq), hq.clone().multiply(euler(0, 0, -r.sx * (c + 1.35)))); }
      const at = grip.clone().applyQuaternion(hq).add(W);
      if (s === 'L') { const kq = hq.clone().multiply(TURNK), kp = at.clone().add(V(-.165, 0, 0).applyQuaternion(kq)); put('knife', kp, kq.clone().multiply(this.k0)); this.grip.copy(at).applyQuaternion(T0); this.heel.copy(kp).add(V(.09, 0, 0).applyQuaternion(kq)).applyQuaternion(T0); this.tip.copy(kp).add(V(-.2, 0, 0).applyQuaternion(kq)).applyQuaternion(T0); }
      else put('rod', at, hq.clone().multiply(this.r0));
    }
    // ---- 腿
    const ih = hipQ.clone().invert();
    for (const { s, o, r, A, off } of legs) {
      const H = off.clone().add(hipP), yaw = v[o + 3], a = A.clone().sub(H); let n = clamp(a.length(), .29, (r.l1 + r.l2) * .996); a.normalize(); const x = (r.l1 ** 2 - r.l2 ** 2 + n * n) / (2 * n), h = Math.sqrt(Math.max(0, r.l1 ** 2 - x * x)), pole = V(Math.sin(yaw) + r.sx * .12, .12, Math.cos(yaw)), p = pole.clone().addScaledVector(a, -pole.dot(a)).normalize(), th = a.clone().multiplyScalar(x).addScaledVector(p, h).normalize();
      const l = th.clone().applyQuaternion(ih), fl = Math.atan2(l.z, -l.y), lim = clamp(fl, -.52, 2.05); if (lim !== fl) { const m = Math.hypot(l.y, l.z); l.z = Math.sin(lim) * m; l.y = -Math.cos(lim) * m; th.copy(l.applyQuaternion(hipQ)); }
      const K = H.clone().addScaledVector(th, r.l1), sd = A.clone().sub(K).normalize(), Ak = K.clone().addScaledVector(sd, r.l2), fq = Q().setFromAxisAngle(Y, yaw).multiply(Q().setFromAxisAngle(X, v[o + 4])).multiply(r.foot), flat = Q().setFromAxisAngle(Y, yaw).multiply(Q().setFromAxisAngle(X, Math.max(0, v[o + 4]) * (Ak.y < .26 ? .25 : .85))).multiply(r.foot);
      put('thigh' + s, H, basis(th, pole).multiply(r.th)); put('shin' + s, K, basis(sd, pole).multiply(r.sh)); put('foot' + s, Ak, fq); put('toe' + s, on('toe' + s, 'foot' + s, Ak, fq), flat);
    }
    // ---- 重心：按节段质量求出来，站着的时候骨盆自己挪到支撑面上方
    const c = this.com.set(0, 0, 0), seg = (a, b, k, m) => c.addScaledVector(B[a].p, m * (1 - k)).addScaledVector(B[b].p, m * k); seg('head', 'head', 0, .069); seg('hips', 'neck', .5, .435); for (const s of ['R', 'L']) { seg('up' + s, 'fore' + s, .577, .027); seg('fore' + s, 'hand' + s, .457, .016); seg('hand' + s, 'hand' + s, 0, .006); seg('thigh' + s, 'shin' + s, .41, .142); seg('shin' + s, 'foot' + s, .446, .043); seg('foot' + s, 'toe' + s, .44, .014); } c.multiplyScalar(1 / .996);
    const e = 1 - Math.exp(-dt * 10), sx = (B.footR.p.x + B.footL.p.x) / 2, sz = (B.footR.p.z + B.footL.p.z) / 2 + .03; this.bal.x = clamp(this.bal.x + (sx - c.x) * .5 * e * ground, -.1, .1) * (1 - e * (1 - ground)); this.bal.z = clamp(this.bal.z + (sz - c.z) * .5 * e * ground, -.12, .12) * (1 - e * (1 - ground));
  }
}
