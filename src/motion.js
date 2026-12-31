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
export const pose = o => { const r = [...(o.hip || [0, -.08, 0]), ...(o.pel || [0, 0, 0]).map(v => v * D), ...(o.sp || [0, 0, 0]).map(v => v * D), ...(o.head || [0, 0, 0]).map(v => v * D), ...o.L, ...(o.k || [0, .2, 1]), ...o.R, ...foot(...o.fR), ...foot(...o.fL)]; return Float64Array.from(r); };

// ---- 站：她是个优雅的人。脊背挺直、肩膀放松、下巴微抬，重心落在右腿，左脚随意点在前面；
// 承重侧的胯高、肩低（对立式站姿），双臂自然垂着，刀尖朝下
export const IDLE = pose({ hip: [-.03, -.016, 0], pel: [0, -10, -4], sp: [-4, 7, 6], head: [-3, 5, -3], L: [.27, .85, .1], k: [.12, -.8, .55], R: [-.27, .87, .06], fR: [-.07, -.03, -10], fL: [.12, .1, 24, 6] });

// ---- 急停：朝前进方向伸出一只脚，用脚掌压住地面，胯坐低、上身后仰顶住惯性，手臂被甩向前；停住后弹回站直
const BRAKE_F = pose({ hip: [0, -.25, -.12], pel: [-6, 20, 0], sp: [10, -14, 0], head: [2, 0, 0], L: [.42, 1.12, .3], k: [.3, .2, 1], R: [-.42, 1.2, .2], fR: [-.13, -.22, -30, 34], fL: [.1, .5, 10, -8] });
const BRAKE_B = pose({ hip: [0, -.25, .12], pel: [18, -18, 0], sp: [20, 10, 0], head: [-2, 0, 0], L: [.4, 1.08, .3], k: [.2, 0, 1], R: [-.44, 1.2, -.1], fR: [-.13, -.52, -34, 30], fL: [.14, .2, 14] });
const BRAKE_L = pose({ hip: [-.12, -.27, 0], pel: [10, 8, 4], sp: [10, 4, 10], head: [0, 0, -4], L: [.46, 1.16, .2], k: [.6, .1, .8], R: [-.36, 1.02, .24], fR: [-.14, -.06, -24, 20], fL: [.52, .06, 36, -4] });
const BRAKE_R = pose({ hip: [.12, -.27, 0], pel: [10, -8, -4], sp: [10, -4, -10], head: [0, 0, 4], L: [.38, 1.0, .24], k: [.3, -.2, 1], R: [-.46, 1.2, .16], fR: [-.52, .06, -36, -4], fL: [.14, -.06, 24, 20] });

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
  // 手臂从肩膀开始摆：上臂前 50° 后 65°，肘保持弯着（前 105° 后 80°），前臂因为拿着刀和棒稍微拖后
  const amp = lerp(.55, 1, n), lag = Math.cos(a - .4), poles = out.pole ||= { L: V(), R: V() };
  const arm = (side, k, kl) => { const s = side === 'L' ? 1 : -1, u = (-8 + 57 * k * amp) * D, f = u + lerp(80, 105, kl * .5 + .5) * D, S = [s * .181, 1.4, 0], E = [S[0] + s * .045, S[1] - .27 * Math.cos(u), .27 * Math.sin(u)], W = [E[0] - s * .1 * sat(kl * .5 + .5), E[1] - .26 * Math.cos(f), E[2] + .26 * Math.sin(f)]; poles[side].set(E[0] - (S[0] + W[0]) / 2, E[1] - (S[1] + W[1]) / 2, E[2] - (S[2] + W[2]) / 2).normalize(); return W; };
  const L = arm('L', sw, lag), R = arm('R', -sw, -lag);
  const r = [0, -.085 - .022 * n - .024 * bob * lerp(.6, 1, n), .02, lerp(4, 9, n) * D, sw * lerp(4, 8, n) * D, -Math.sin(a) * 4 * D, lerp(5, 11, n) * D, -sw * lerp(13, 27, n) * D, Math.sin(a) * 3 * D, 3 * D, 0, 0, ...L, -.12, .5 + .35 * lag, 1, ...R, ...legs[0], ...legs[1]];
  for (let i = 0; i < LEN; i++) out[i] = r[i]; return out;
}

// ---- 冲：整个人压到最低，朝那个方向扑出去。倾倒的大角度由 update 里的弹簧给，这里只管蜷和伸。
// 两只脚都落在身后（或反方向），是蹬出去的，不是滑出去的。dir 是相对身体的方向
const DASH_F = pose({ hip: [0, -.36, .04], pel: [14, -16, 0], sp: [14, -20, 0], head: [2, 0, 0], L: [.42, 1.12, -.3], k: [.3, .1, -1], R: [-.2, 1.02, .42], fR: [-.1, .12, -4, 30, .1], fL: [.1, -.74, 8, 66, .04] });
const DASH_B = pose({ hip: [0, -.36, -.02], pel: [10, 14, 0], sp: [34, 8, 0], head: [2, 0, 0], L: [.22, 1.24, .44], k: [-.7, .3, .7], R: [-.4, 1.16, .26], fR: [-.13, .66, -10, -14, .05], fL: [.16, .14, 10, 20, .06] });
const DASH_L = pose({ hip: [.06, -.38, 0], pel: [16, 16, 0], sp: [18, 14, -14], head: [2, 0, 4], L: [.44, 1.1, .2], k: [.4, .2, 1], R: [-.46, 1.36, .04], fR: [-.66, -.1, -24, 52, .02], fL: [-.04, .16, 26, 16, .1] });
const DASH_R = pose({ hip: [-.06, -.38, 0], pel: [16, -16, 0], sp: [18, -14, 14], head: [2, 0, -4], L: [.5, 1.4, .02], k: [.4, .5, .8], R: [-.4, 1.08, .28], fR: [.04, .16, -26, 16, .1], fL: [.66, -.1, 24, 52, .02] });

// ---- 空中。起跳是单脚蹬、另一侧膝盖提起；顶点收腿；下落时腿往下找地、双臂张开；落地先屈再起
const UP = pose({ hip: [0, .02, .02], pel: [-4, -14, 0], sp: [-8, 16, 0], head: [-6, 0, 0], L: [.36, 1.5, .28], k: [.2, .8, .6], R: [-.4, 1.0, -.16], fR: [-.1, .3, -4, 40, .46], fL: [.1, -.2, 8, 70, -.04] });
const TOP = pose({ hip: [0, -.04, 0], pel: [16, -8, 0], sp: [18, 8, 0], head: [4, 0, 0], L: [.46, 1.38, .14], k: [.5, .4, .6], R: [-.48, 1.34, .1], fR: [-.13, .22, -10, 34, .44], fL: [.13, -.26, 12, 62, .34] });
const FALL = pose({ hip: [0, 0, 0], pel: [8, 8, 0], sp: [6, -8, 0], head: [16, 0, 0], L: [.52, 1.6, .02], k: [.4, .9, -.2], R: [-.54, 1.56, .06], fR: [-.14, .14, -10, 22, .12], fL: [.15, -.16, 14, 44, .2] });
const LAND = pose({ hip: [0, -.36, .02], pel: [26, -14, 0], sp: [26, -8, 0], head: [2, 0, 0], L: [.46, 1.14, .16], k: [.3, .1, 1], R: [-.34, .98, .4], fR: [-.2, -.14, -26, 30], fL: [.22, .18, 18] });
const SLAM = pose({ hip: [0, .02, -.04], pel: [-10, 0, 0], sp: [-18, 4, 0], head: [30, 0, 0], L: [.1, 1.86, .06], k: [-.1, .3, -1], R: [-.1, 1.84, .1], fR: [-.12, .1, -8, 50, .5], fL: [.14, -.34, 10, 66, .42] });
const DRIVE = pose({ hip: [0, -.47, .06], pel: [34, -8, 0], sp: [34, -10, 0], head: [14, 0, 0], L: [.06, .98, .46], k: [-.1, -1, .3], R: [-.42, 1.3, -.2], fR: [-.24, -.3, -26, 46], fL: [.22, .34, 14] });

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
// ---- 空中的五刀，胯和腿另写一套。脚下没有地可以借力，上身往哪边甩，腿就往反方向甩（角动量守恒），劈的时候先反弓再对折
const legs = (hip, pel, fR, fL) => pose({ hip, pel, fR, fL, L: [0, 0, 0], R: [0, 0, 0] });
[[[0, legs([.02, -.02, -.04], [4, 26, 5], [-.12, .36, -14, 14, .50], [.17, -.40, 24, 72, .30])], [.07, legs([0, .0, .04], [12, -8, 0], [-.18, -.02, -20, 40, .40], [.20, .02, 22, 40, .42])], [.115, legs([-.02, .01, .06], [14, -34, -6], [-.26, -.42, -34, 74, .32], [.20, .40, 10, 4, .46])], [.17, legs([-.03, .0, .05], [12, -40, -7], [-.28, -.46, -36, 78, .36], [.18, .44, 6, 2, .42])], [.3, legs([0, -.02, 0], [8, -12, 0], [-.15, -.10, -14, 44, .30], [.15, .10, 14, 34, .36])]],
 [[0, legs([-.03, -.06, 0], [26, -34, 4], [-.14, .16, -16, 34, .56], [.14, .26, 6, 24, .60])], [.065, legs([0, .02, .06], [8, 2, 0], [-.16, -.20, -14, 60, .30], [.16, .28, 12, 20, .58])], [.11, legs([.03, .05, .08], [-12, 32, -4], [-.18, -.46, -10, 78, .24], [.18, .24, 20, 26, .62])], [.17, legs([.04, .05, .07], [-14, 38, -5], [-.18, -.50, -10, 80, .28], [.20, .20, 22, 30, .60])], [.3, legs([0, 0, 0], [2, 10, 0], [-.14, -.12, -10, 46, .26], [.15, .12, 14, 32, .38])]],
 [[0, legs([.01, .03, .06], [-22, 20, 0], [-.13, -.42, -8, 84, .52], [.15, -.48, 10, 86, .42])], [.05, legs([0, .02, .06], [-8, 6, 0], [-.14, -.10, -8, 50, .50], [.16, -.26, 12, 64, .42])], [.09, legs([0, -.04, .02], [26, -6, 0], [-.16, .46, -8, -6, .50], [.17, .30, 12, 12, .44])], [.13, legs([-.01, -.06, -.02], [38, -16, 0], [-.17, .54, -8, -14, .46], [.18, .38, 12, 4, .38])], [.2, legs([-.01, -.06, -.02], [36, -18, 0], [-.17, .50, -8, -10, .38], [.18, .32, 12, 10, .30])], [.34, legs([0, -.02, 0], [12, -6, 0], [-.14, .18, -10, 22, .24], [.15, -.04, 14, 38, .28])]],
 [[0, legs([0, -.06, 0], [22, -28, 0], [-.10, .16, -12, 38, .62], [.10, .06, 14, 46, .58])], [.07, legs([0, -.03, 0], [16, 8, -4], [-.16, -.02, -24, 50, .52], [.16, .16, 20, 34, .54])], [.16, legs([0, .02, .02], [6, 26, -6], [-.32, -.36, -36, 74, .32], [.34, .32, 32, 8, .42])], [.22, legs([0, .02, .02], [6, 28, -6], [-.32, -.40, -36, 76, .30], [.34, .34, 32, 6, .38])], [.36, legs([0, -.02, 0], [8, 6, 0], [-.16, -.12, -14, 44, .26], [.16, .12, 14, 30, .32])]],
 [[0, legs([.02, -.04, -.10], [8, 38, 0], [-.13, .24, -8, 30, .58], [.16, .10, 26, 46, .56])], [.05, legs([0, -.02, .04], [18, 4, 0], [-.14, .40, -6, 10, .56], [.16, -.26, 20, 66, .40])], [.095, legs([-.02, .0, .16], [32, -28, 0], [-.15, .52, -4, 2, .56], [.17, -.50, 12, 86, .42])], [.2, legs([-.02, .0, .17], [34, -32, 0], [-.15, .52, -4, 4, .54], [.17, -.54, 12, 88, .44])], [.42, legs([0, -.02, 0], [10, -8, 0], [-.14, .14, -10, 26, .26], [.15, -.12, 14, 44, .28])]]].forEach((k, i) => ATTACKS[i].air = k);
// ---- 滑铲：整个人往后压平，往左侧倒，左手撑在身侧的地上顺着滑，刀贴地拖在后面；左腿往前蹬直，右腿折在身下；右手抬着，随时能举枪
const SLIDE = pose({ hip: [-.02, -.70, -.06], pel: [-28, -10, -7], sp: [-20, 8, -15], head: [6, 2, 5], L: [.50, 1.16, .10], k: [.8, .1, -.45], R: [-.34, 1.42, .34], fR: [-.22, .20, -46, 30], fL: [.10, .70, 8, -24, .02] });
// ---- 割肉：跨一步蹲下，刀扎进去，拧两下，右手连根扯起来举过头，再按到自己身上
const kneel = { fR: [-.2, -.3, -24, 52], fL: [.2, .36, 12] };
export const CARVE = { dur: .95, stab: .17, rip: .5, wear: .72, keys: [
  [0, IDLE],
  [.09, pose({ hip: [0, -.22, .04], pel: [10, 14, 0], sp: [4, 18, 0], head: [16, 0, 0], L: [.3, 1.62, .16], k: [.1, .2, -1], R: [-.22, 1.1, .4], ...kneel })],
  [.17, pose({ hip: [0, -.46, .12], pel: [32, -8, 0], sp: [40, -12, 0], head: [16, 0, 0], L: [.1, .92, .5], k: [-.05, -1, .25], R: [-.16, .94, .52], ...kneel })],
  [.27, pose({ hip: [.03, -.45, .12], pel: [32, 6, 5], sp: [40, 10, 8], head: [14, 8, 8], L: [.24, .94, .46], k: [.4, -1, .1], R: [-.2, .92, .52], ...kneel })],
  [.37, pose({ hip: [-.03, -.46, .13], pel: [34, -12, -5], sp: [42, -16, -8], head: [14, -8, -8], L: [0, .9, .5], k: [-.5, -1, .1], R: [-.12, .9, .54], ...kneel })],
  [.5, pose({ hip: [-.02, -.1, -.04], pel: [-6, 18, 0], sp: [-16, 26, -4], head: [-14, -10, 0], L: [.44, 1.0, -.06], k: [.5, -.5, -.6], R: [-.3, 1.9, .24], fR: [-.2, -.26, -24, 30], fL: [.18, .3, 12] })],
  [.6, pose({ hip: [-.02, -.09, -.05], pel: [-6, 20, 0], sp: [-18, 28, -4], head: [-18, -12, 4], L: [.46, 1.0, -.1], k: [.5, -.5, -.6], R: [-.3, 1.94, .2], fR: [-.2, -.26, -24, 30], fL: [.18, .3, 12] })],
  [.72, pose({ hip: [0, -.2, .02], pel: [12, -8, 0], sp: [22, -14, 0], head: [10, 0, 6], L: [.44, 1.06, .02], k: [.4, -.4, .4], R: [-.06, 1.2, .24], fR: [-.2, -.26, -24, 30], fL: [.18, .3, 12] })],
  [.95, IDLE]] };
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
    this.her = her; this.v = Float64Array.from(IDLE); this.off = new Float64Array(LEN); this.run = new Float64Array(LEN); this.tmp = new Float64Array(LEN); this.phase = 0; this.move = 0; this.state = 'idle'; this.t = 0; this.tilt = V(); this.legYaw = 0; this.com = V(); this.spin = 0; this.breath = 0; this.bal = V(); this.shift = 0; this.lock = null;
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
    this.spin = 0; let st = this.move > .5 ? 'run' : 'idle', bent = 1, plant = 1;
    const mixIn = (q, w) => { for (let i = 0; i < LEN; i++) tmp[i] = lerp(tmp[i], q[i], w); };
    if (ctl.slam) { st = 'slam'; tmp.set(SLAM); plant = 0; }
    else if (ctl.air) { st = 'air'; plant = 0; const y = ctl.air.vy, u = soft((y - 2) / 6), f = soft((-y - 1) / 9); for (let i = 0; i < LEN; i++) tmp[i] = TOP[i] * (1 - u - f) + UP[i] * u + FALL[i] * f; }
    else if (ctl.land && ctl.land.t < .32) { const l = ctl.land, w = l.slam ? 1 - soft((l.t - .14) / .18) : l.k * soft(l.t / .035) * (1 - soft((l.t - .05) / .15)) * (1 - this.move * .45); if (l.slam) st = 'drive'; mixIn(l.slam ? DRIVE : LAND, w); }
    let fall = null; if (ctl.dash) { // 0–.15 秒扑出去，之后身体带着惯性往回甩，再接上跑
      const { t, dir: a, n } = ctl.dash, c = Math.cos(a), s = Math.sin(a), k = s * s, w = 1 - soft((t - .13) / .12); if (t < .25) st = 'dash' + n; const side = s > 0 ? DASH_L : DASH_R, fr = c > 0 ? DASH_F : DASH_B; for (let i = 0; i < LEN; i++) tmp[i] = lerp(tmp[i], lerp(fr[i], side[i], k), w);
      if (t < .14) { const A = c > 0 ? lerp(.86, .78, k) : lerp(.5, .78, k); fall = [c * A, -s * A]; } plant = Math.min(plant, soft((t - .13) / .1)); }
    if (ctl.slide) { const a = clamp(ctl.slide.dir, -1.4, 1.4), c = Math.cos(a), s = Math.sin(a), j = .006 * Math.sin(this.t * 71); st = 'slide' + ctl.slide.n; tmp.set(SLIDE); for (const o of [21, 26]) { const x = tmp[o], z = tmp[o + 2]; tmp[o] = x * c + z * s; tmp[o + 2] = z * c - x * s; tmp[o + 3] += a; } tmp[4] += a * .75; tmp[7] -= a * .6; tmp[1] += j; tmp[27] += Math.abs(j); /* 地不平，身子跟着颠 */ bent = 0; plant = 1; }
    // 急停的权重是一根欠阻尼的弹簧：压下去、松开、弹过头一点（人被顶得更高更直）、再落定
    { const S = this.brk ||= { w: 0, v: 0, a: 0 }, on = ctl.skid ? 1 : 0, o = on ? 46 : 19, z = on ? .9 : .76; if (on) S.a = ctl.skid.dir; if (ctl.attack || ctl.air || ctl.slide || ctl.dash && ctl.dash.t < .15) S.w = S.v = 0; S.v += (o * o * (on - S.w) - 2 * z * o * S.v) * dt; S.w += S.v * dt; if (on) { st = 'skid'; bent = .6; plant = 1; }
      if (Math.abs(S.w) > .002) { const c = Math.cos(S.a), n = Math.sin(S.a), k = n * n, fr = c > 0 ? BRAKE_F : BRAKE_B, si = n > 0 ? BRAKE_L : BRAKE_R, w = S.w * (on ? 1 : 1 - this.move), wf = Math.max(0, w); for (let i = 0; i < LEN; i++) tmp[i] += (lerp(fr[i], si[i], k) - tmp[i]) * (i >= 21 ? wf : w); if (!on) tmp[c > 0 && k < .5 || n > 0 && k >= .5 ? 27 : 22] += .2 * wf * (1 - wf); } }
    // 奔跑中的小动作：隔一两秒来一个，不连着重复。优雅地转刀、抛刀、原地旋身，也会神经质地拧脖子、仰头张臂
    { const F = this.fl ||= { k: 0, t: 0, d: 1, n: 1, s: 1, wait: 1.2, last: 0 }, ok = st === 'run' && speed > 6 && !ctl.hone && !ctl.skid && !ctl.attack && !ctl.dash && !ctl.land; this.twirl ||= 0; this.toss ||= 0;
      if (!ok) { F.k = 0; F.wait = Math.max(F.wait, .45); } else if (!F.k && (F.wait -= dt) <= 0) { do F.k = 1 + Math.floor(Math.random() * 5); while (F.k === F.last); F.last = F.k; F.t = 0; F.s = Math.random() < .5 ? -1 : 1; F.n = 1 + (Math.random() * 2 | 0); F.d = [0, .32 + .2 * F.n, .72, .85, 1.05, .5][F.k] * (.9 + Math.random() * .25); this.cue = F.k; }
      if (F.k) { F.t += dt / F.d; const u = Math.min(1, F.t), e = soft(u / .22) * (1 - soft((u - .74) / .26)), to = (o, a, w = e) => a.forEach((q, i) => { tmp[o + i] = lerp(tmp[o + i], q, w); });
        if (F.k === 1) { this.twirl = 2 * Math.PI * F.n * soft(u * .5 + .5 * soft(u)); to(12, [.36, 1.16, .3, .15, .5, .85]); to(11, [.16 * F.s]); }
        else if (F.k === 2) { to(12, [.24, 1.22 + .1 * Math.sin(u * Math.PI), .36, .05, .75, .65]); const w = clamp((u - .2) / .56, 0, 1); this.toss = 1.9 * w * (1 - w); this.twirl = 4 * Math.PI * w; to(9, [-.42, .22, .12]); }
        else if (F.k === 3) { const a = u < .42 ? soft(u / .1) : u < .84 ? -1.0 * soft((u - .42) / .08) + 1 - soft((u - .42) / .08) : -(1 - soft((u - .84) / .16)), j = (u > .1 && u < .2 || u > .5 && u < .6) ? .09 * Math.sin(u * 190) : 0; tmp[11] += F.s * (.5 * a + j); tmp[10] += F.s * .3 * a; tmp[8] -= F.s * .1 * a; }
        else if (F.k === 4) { to(12, [.6, 1.3, -.08, .75, .12, .35]); to(18, [-.6, 1.34, -.08]); to(9, [-.5, .12 * F.s, .3 * F.s]); tmp[6] -= .16 * e; }
        else { this.spin = F.s * 2 * Math.PI * soft(u); to(12, [.52, 1.2, .12, .8, .1, .5]); to(18, [-.5, 1.24, .1]); to(9, [-.12, 0, .1 * F.s]); }
        this.flW = e; if (u >= 1) { F.k = 0; F.wait = .7 + Math.random() * 1.9; this.twirl = this.toss = 0; } }
      else { this.twirl = Math.atan2(Math.sin(this.twirl), Math.cos(this.twirl)) * Math.exp(-dt * 40); this.toss *= Math.exp(-dt * 45); this.flW = (this.flW || 0) * Math.exp(-dt * 20); } }
    // 磨刀：刀横在胸前，右手的棒沿着刃一下一下刮
    this.hw = (this.hw || 0) + ((ctl.hone ? 1 : 0) - (this.hw || 0)) * (1 - Math.exp(-dt * 16)); if (this.hw > .003) { this.ht = (this.ht || 0) + dt; const a = this.ht * 15, c = Math.cos(a), w = this.hw, h = [.1, 1.22 + .015 * c, .36, -1, .22, .25, -.12 - .13 * c, 1.3 + .05 * c, .4]; for (let i = 0; i < 9; i++) tmp[12 + i] = lerp(tmp[12 + i], h[i], w); tmp[6] = lerp(tmp[6], .12, w); tmp[7] = lerp(tmp[7], -.1 + .07 * c, w); tmp[9] = lerp(tmp[9], .2, w); this.stroke = Math.floor(a / Math.PI); }
    if (ctl.attack) {
      const A = ATTACKS[ctl.attack.id], t = ctl.attack.t, out = soft((t - A.chain) / (A.dur - A.chain)); st = 'atk' + ctl.attack.n; const low = ctl.attack.exec ? 0 : ctl.air ? .92 : this.move * .85; /* 处决时两脚按动作站定，不跟着跑 */ if (st !== this.state) this.sky = ctl.air ? 1 : 0; this.sky += ((ctl.air ? 1 : 0) - this.sky) * (1 - Math.exp(-dt * 24)); const sky = A.air ? this.sky : 0;
      for (let i = 0; i < LEN; i++) { const p = sample(A.keys, t - LAG(i), i); let q = LOWER(i) ? lerp(p, tmp[i] + (i < 3 ? p * .35 : 0), i === 0 ? 0 : low) : i < 6 ? lerp(p, tmp[i], low * .5) : p; if (i < 6 || i >= 21) { if (ctl.slide) q = lerp(p, tmp[i], i >= 3 && i < 6 ? .75 : 1); else if (sky > .001) q = lerp(q, sample(A.air, t, i), sky); } tmp[i] = lerp(q, tmp[i], out); }
      if (A.spin) this.spin = soft((t - A.spin[0]) / (A.spin[1] - A.spin[0])) * Math.PI * 2; bent = .4;
    }
    // 瞄准：刀引到身后，手臂绷着，脚下照跑
    this.aw = (this.aw || 0) + ((ctl.aim ? 1 : 0) - (this.aw || 0)) * (1 - Math.exp(-dt * (ctl.aim ? 42 : 24) * (ctl.quick || 1))); /* quick：瞄准时世界慢下来，抬枪的手不跟着慢 */ this.palm = (this.palm || 0) + ((ctl.slide && !ctl.attack && !ctl.guard && !ctl.hone ? 1 : 0) - (this.palm || 0)) * (1 - Math.exp(-dt * 24)); /* 滑铲时左手撑地；挥刀、架刀、磨刀要用左手，就暂时离地 */ if (this.aw > .003 && !ctl.attack) { const q = ATTACKS[0].keys[0][1], w = this.aw, b = this.kickback = (this.kickback || 0) * Math.exp(-dt * 9), up = -(ctl.look || 0) * .45; if (!ctl.slide) for (let i = 12; i < 18; i++) tmp[i] = lerp(tmp[i], q[i], w * .8); const g = [.10, -.42, 0, .04, -.55, 0]; if (ctl.slide) tmp[6] -= b * .2; else for (let i = 0; i < 3; i++) { tmp[6 + i] = lerp(tmp[6 + i], g[i] - (i ? 0 : b * .36), w); tmp[3 + i] = lerp(tmp[3 + i], g[3 + i] * .5, w); } tmp[18] = lerp(tmp[18], -.13, w); tmp[19] = lerp(tmp[19], 1.34 + up + b * .30, w); tmp[20] = lerp(tmp[20], .60 - b * .30, w); }
    // 弹反：刀横着架到脸前，另一只手抵住刀背；架住的一瞬往外弹开
    this.gw = (this.gw || 0) + ((ctl.guard ? 1 : 0) - (this.gw || 0)) * (1 - Math.exp(-dt * (ctl.guard ? 70 : 16))); this.clang = (this.clang || 0) * Math.exp(-dt * 7); if (this.gw > .003 && !ctl.attack) { const w = this.gw, c = this.clang, h = [.20 + .30 * c, 1.44 + .16 * c, .42 - .10 * c, -1, .30 + .5 * c, .10, -.16 - .22 * c, 1.36, .40]; for (let i = 0; i < 9; i++) tmp[12 + i] = lerp(tmp[12 + i], h[i], w); tmp[1] = lerp(tmp[1], -.13, w); tmp[6] = lerp(tmp[6], .10 - .3 * c, w); tmp[7] = lerp(tmp[7], -.22 + .4 * c, w); tmp[9] = lerp(tmp[9], .06, w); }
    // 疯：装了别人的心之后，头会突然一歪、肩膀一抽，然后慢慢正回来；越疯越频繁
    if (ctl.mad > .01) { const W = this.tic ||= { t: 1, x: 0, y: 0, z: 0, s: 0, a: 0, b: 0, c: 0 }; if ((W.t -= dt) <= 0) { W.t = (.5 + Math.random() * 3.2) * (1.35 - ctl.mad); const k = .25 + .75 * ctl.mad, r = () => (Math.random() - .5) * 2 * k; W.a = r() * .22; W.b = r() * .55; W.c = (Math.random() < .5 ? -1 : 1) * (.25 + .5 * k); W.s = r() * .16; } const q = 1 - Math.exp(-dt * 32), rel = Math.exp(-dt * 1.7); W.a *= rel; W.b *= rel; W.c *= rel; W.s *= Math.exp(-dt * 6); W.x += (W.a - W.x) * q; W.y += (W.b - W.y) * q; W.z += (W.c - W.z) * q; tmp[9] += W.x; tmp[10] += W.y; tmp[11] += W.z; tmp[8] += W.s; }
    if (ctl.carve) { const t = ctl.carve.t, out = soft((t - .8) / .15); st = 'atkC' + ctl.carve.n; bent = .2; for (let i = 0; i < LEN; i++) tmp[i] = lerp(sample(CARVE.keys, t - LAG(i), i), tmp[i], out); }
    this.armW = (this.armW || 0) + ((st === 'run' && !ctl.hone && !ctl.aim && !(this.fl.k && this.fl.k !== 3) ? 1 : 0) - (this.armW || 0)) * (1 - Math.exp(-dt * 18));
    // 换状态时带着原来的惯性过去，不跳
    if (st !== this.state) { for (let i = 0; i < LEN; i++) off[i] = v[i] - tmp[i]; this.state = st; } const de = Math.exp(-dt * (st.startsWith('atk') ? 60 : st.startsWith('dash') ? 55 : st.startsWith('slide') ? 24 : st === 'slam' || st === 'drive' ? 50 : st === 'air' ? 26 : 18)); for (let i = 0; i < LEN; i++) { off[i] *= de; v[i] = tmp[i] + off[i]; }
    this.step(dt, ctl, st);
    // 身体向加速度方向倾：地面反力要穿过重心，倾角 = atan(a/g)，人能做到的约 25°
    // 用弹簧跟随，所以会过头再回来；冲刺时弹簧很硬，几帧之内就扑倒
    const lean = a => clamp(Math.atan(a / 9.8) * .5, -.55, .55), sp = sat(speed / 11), air = plant < .5 && !fall ? .3 : 1, gx = fall ? fall[0] : (lean(ctl.acc.z) + sp * .17 * Math.cos(ctl.dir)) * bent * air, gz = fall ? fall[1] : (-lean(ctl.acc.x) - sp * .14 * Math.sin(ctl.dir)) * bent * air, om = fall ? 62 : 18, S = this.sway ||= { x: 0, z: 0 };
    for (const [k, g] of [['x', gx], ['z', gz]]) { S[k] += (om * om * (g - this.tilt[k]) - 2 * (fall ? .9 : k === 'z' ? 1.1 : .85) * om * S[k]) * dt; this.tilt[k] = clamp(this.tilt[k] + S[k] * dt, -1, 1); }
    this.plant = (this.plant ?? 1) + (plant - (this.plant ?? 1)) * (1 - Math.exp(-dt * 40));
    this.solve(v, dt, ctl);
  }
  // 站着的时候两只脚踩死在世界里的位置，不跟着身体滑；离该站的地方远了，就先把重心移到另一只脚，再抬脚挪过去，一次一只
  step(dt, ctl, st) {
    const { v } = this, F = ctl.face, at = ctl.at; if (!at || st !== 'idle' || ctl.land || ctl.dash || this.move > .4) { this.lock = null; this.shift = 0; return; } const c = Math.cos(F), s = Math.sin(F), W = o => [at.x + v[o] * c + v[o + 2] * s, at.z - v[o] * s + v[o + 2] * c], turn = a => Math.atan2(Math.sin(a), Math.cos(a));
    this.lock ||= [21, 26].map(o => { const [x, z] = W(o); return { o, x, z, y: v[o + 1], a: v[o + 3] + F, p: v[o + 4], t: -1 }; });
    for (const f of this.lock) { const o = f.o; f.tx = at.x + IDLE[o] * c + IDLE[o + 2] * s; f.tz = at.z - IDLE[o] * s + IDLE[o + 2] * c; f.e = Math.hypot(f.tx - f.x, f.tz - f.z) + .15 * Math.abs(turn(IDLE[o + 3] + F - f.a)) + .3 * Math.abs(f.p - IDLE[o + 4]); }
    if (this.lock.every(f => f.t < 0)) { const f = this.lock[0].e > this.lock[1].e ? this.lock[0] : this.lock[1]; if (f.e > .07) { f.t = 0; f.from = { ...f }; } } let want = 0;
    for (const f of this.lock) { const o = f.o; if (f.t >= 0) { const g = f.from; f.t = Math.min(1, f.t + dt / (.13 + .12 * Math.min(1, g.e))); const k = soft(f.t), up = Math.sin(Math.PI * k); f.x = lerp(g.x, f.tx, k); f.z = lerp(g.z, f.tz, k); f.y = lerp(g.y, IDLE[o + 1], k) + .06 * up; f.a = g.a + turn(IDLE[o + 3] + F - g.a) * k; f.p = lerp(g.p, IDLE[o + 4], k) + .22 * up; want = o === 21 ? .045 : -.035; if (f.t >= 1) { f.t = -1; this.trod = (this.trod || 0) + 1; } } const dx = f.x - at.x, dz = f.z - at.z; v[o] = dx * c - dz * s; v[o + 1] = f.y; v[o + 2] = dx * s + dz * c; v[o + 3] = f.a - F; v[o + 4] = f.p; }
    this.shift += (want - this.shift) * (1 - Math.exp(-dt * 16)); v[0] += this.shift; v[1] -= Math.abs(this.shift) * .5;
  }
  solve(v, dt, ctl) {
    const B = this.her.b, T0 = euler(this.tilt.x, 0, this.tilt.z), ground = (1 - this.move) * (ctl.dash || ctl.air || ctl.slam ? 0 : 1), plant = this.plant ?? 1, Ti = Q().slerp(T0.clone().invert(), plant); let rise = 0; for (const o of [21, 26]) rise = Math.max(rise, .1 - V(v[o], v[o + 1], v[o + 2]).applyQuaternion(T0).y); rise *= 1 - plant;
    const hipQ = euler(clamp(v[3], -.5, .8), v[4], clamp(v[5], -.4, .4)), hipP = V(v[0] + this.bal.x, J.hips.y + v[1], v[2] + this.bal.z); hipP.z -= Math.sin(this.tilt.x) * .42 * plant; hipP.x += Math.sin(this.tilt.z) * .42 * plant;
    // 两只脚都够得到地：够不到就把骨盆放低
    const legs = [['R', 21], ['L', 26]].map(([s, o]) => ({ s, o, r: this.rest[s], A: V(v[o], v[o + 1], v[o + 2]).applyQuaternion(Ti), off: J['thigh' + s].clone().sub(J.hips).applyQuaternion(hipQ) }));
    for (const l of legs) { const m = (l.r.l1 + l.r.l2) * .992, H = l.off.clone().add(hipP), d = Math.hypot(H.x - l.A.x, H.z - l.A.z), y = l.A.y + Math.sqrt(Math.max(.02, m * m - d * d)); if (H.y > y) hipP.y -= H.y - y; }
    const put = (n, p, q) => { B[n].p.copy(p).applyQuaternion(T0); B[n].p.y += rise; B[n].q.copy(T0).multiply(q); }, on = (n, par, pp, pq) => J[n].clone().sub(J[par]).applyQuaternion(pq).add(pp);
    const sp = clamp(v[6], -.44, 1.2), sy = clamp(v[7], -.78, .78), sr = clamp(v[8], -.6, .6), spQ = hipQ.clone().multiply(euler(sp * .45, sy * .3, sr * .5)), spP = on('spine', 'hips', hipP, hipQ), chQ = spQ.clone().multiply(euler(sp * .55, sy * .7, sr * .5)), chP = on('chest', 'spine', spP, spQ);
    put('hips', hipP, hipQ); put('spine', spP, spQ); put('chest', chP, chQ);
    // 眼睛稳在目标上：头抵消身体的转动，颈和头各分一半
    const want = T0.clone().invert().multiply(euler(v[9] + (ctl.look || 0) * .5, v[10], v[11])), rel = chQ.clone().invert().multiply(want), E = new T.Euler().setFromQuaternion(rel, 'YXZ'), hx = clamp(E.x, -.9, .75), hy = clamp(E.y, -1.3, 1.3), hz = clamp(E.z, -.5, .5), nkQ = chQ.clone().multiply(euler(hx * .4, hy * .4, hz * .4)), nkP = on('neck', 'chest', chP, chQ), hdQ = nkQ.clone().multiply(euler(hx * .6, hy * .6, hz * .6)), hdP = on('head', 'neck', nkP, nkQ);
    put('neck', nkP, nkQ); put('head', hdP, hdQ); put('tag', on('tag', 'chest', chP, chQ), chQ.clone().multiply(euler(-clamp(sp + v[3], 0, .6) * .8, 0, 0)));
    // ---- 手臂
    let T0i = null;
    const inChest = p => V(p[0], p[1], p[2]).sub(J.chest).applyQuaternion(chQ).add(chP), iq = chQ.clone().invert();
    const out = p => { const l = p.clone().sub(chP).applyQuaternion(iq).add(J.chest); if (l.y < 1.47 && l.y > .74) { const ax = .235, az = .2, d = Math.hypot(l.x / ax, l.z / az); if (d < 1) { const k = 1 / Math.max(d, .15); l.x *= k; l.z *= k; } } return l.sub(J.chest).applyQuaternion(chQ).add(chP); };
    for (const [s, o] of [['L', 12], ['R', 18]]) {
      const r = this.rest[s], g = inChest([v[o], v[o + 1], v[o + 2]]), clP = on('clav' + s, 'chest', chP, chQ), S0 = J['up' + s].clone().sub(J.chest).applyQuaternion(chQ).add(chP), dir = g.clone().sub(S0).applyQuaternion(iq).normalize();
      // 滑铲：左手的落点按地面算，右手按肩膀往前伸，都不跟着后仰的胸口走
      const pw = this.palm || 0; if (pw > .003) { const a = this.aw || 0; g.lerp(s === 'L' ? V(S0.x + .27, .055, S0.z + .06) : V(S0.x + lerp(-.10, .05, a), S0.y + lerp(.10, -.02 - (ctl.look || 0) * .45 + (this.kickback || 0) * .22, a), S0.z + lerp(.38, .51 - (this.kickback || 0) * .16, a)), pw); dir.copy(g).sub(S0).applyQuaternion(iq).normalize(); }
      const el = Math.acos(clamp(-dir.y, -1, 1)), raise = Math.max(0, el - .52) / 3, prot = clamp(dir.z * .22 - (dir.x * r.sx < 0 ? dir.x * r.sx * .25 : 0), -.2, .4), clQ = chQ.clone().multiply(euler(0, -r.sx * prot, r.sx * Math.min(raise, .7) * .75)), S = on('up' + s, 'clav' + s, clP, clQ);
      const grip = V(-r.sx * .021, -.068, .02), kd = s === 'L' ? V(v[15], v[16], v[17]).normalize().applyQuaternion(chQ) : null; if (kd && pw > .003) kd.lerp(V(.30, .02, -1), pw).normalize(); let W = out(g.clone()), hq, El, fd; const pole = V(r.sx * .75, -.62, -.45).lerp(this.run.pole[s], this.armW).applyQuaternion(chQ);
      for (let it = 0; it < 2; it++) {
        const a = W.clone().sub(S), n = clamp(a.length(), .16, (r.a1 + r.a2) * .992); a.normalize(); W.copy(S).addScaledVector(a, n); const x = (r.a1 ** 2 - r.a2 ** 2 + n * n) / (2 * n), h = Math.sqrt(Math.max(0, r.a1 ** 2 - x * x)), p = pole.clone().addScaledVector(a, -pole.dot(a)).normalize(); El = S.clone().addScaledVector(a, x).addScaledVector(p, h); fd = W.clone().sub(El).normalize();
        // 刀与前臂的夹角受腕限制（尺偏 30°、桡偏 20°，加上握刀的斜度）
        const z = kd ? kd.clone() : V(0, .75, .55).applyQuaternion(chQ), c = clamp(Math.acos(clamp(z.dot(fd), -1, 1)), .62, 2.1), side = z.addScaledVector(fd, -z.dot(fd)); if (side.lengthSq() < 1e-4) side.copy(Y).addScaledVector(fd, -fd.y); side.normalize(); const k = fd.clone().multiplyScalar(Math.cos(c)).addScaledVector(side, Math.sin(c)), f = fd.clone().addScaledVector(k, -fd.dot(k)).normalize(), yv = f.negate(); hq = Q().setFromRotationMatrix(m4.makeBasis(V().crossVectors(yv, k), yv, k));
        if (!it) W = out(g.clone().sub(grip.clone().applyQuaternion(hq)).lerp(W, .15));
      }
      // 举枪：枪管就是右小臂，所以小臂直接对准准心方向，手肘在肩膀前下方偏外。kickback 往上顶
      let up = out(El); if (s === 'R' && this.aw > .003 && !ctl.attack) {
        const a = this.aw * this.aw * (3 - 2 * this.aw), y = clamp(ctl.aimDir || 0, -1.2, 1.2), e = clamp(ctl.look || 0, -.35, .12) - (this.kickback || 0) * .45, D = V(Math.sin(y) * Math.cos(e), -Math.sin(e), Math.cos(y) * Math.cos(e)).applyQuaternion(T0i ||= T0.clone().invert()), back = (this.kickback || 0) * .35, e1 = V(-.42, -.52 - back * .4, .74 - back).applyQuaternion(T0i).normalize();
        up = S.clone().addScaledVector(up.clone().sub(S).normalize().lerp(e1, a).normalize(), r.a1); fd = W.clone().sub(up).normalize().lerp(D, a).normalize(); W = up.clone().addScaledVector(fd, r.a2);
      }
      put('clav' + s, clP, clQ); put('up' + s, S, basis(up.clone().sub(S), pole).multiply(r.up)); put('fore' + s, up, basis(W.clone().sub(up), pole).multiply(r.fore)); put('hand' + s, W, hq);
      for (let k = 0; k < 4; k++) { const c = 1.15 + k * .06, fq = hq.clone().multiply(euler(0, 0, -r.sx * c)), fp = on('finger' + s + k, 'hand' + s, W, hq); put('finger' + s + k, fp, fq); put('tip' + s + k, on('tip' + s + k, 'finger' + s + k, fp, fq), hq.clone().multiply(euler(0, 0, -r.sx * (c + 1.35)))); }
      const at = grip.clone().applyQuaternion(hq).add(W);
      if (s === 'L') { const tw = this.twirl || 0, kq = hq.clone().multiply(euler(tw, 0, 0)).multiply(TURNK), kp = at.clone().add(V(-r.sx * -.03 * Math.min(1, Math.abs(Math.sin(tw / 2)) * 3), 0, 0).applyQuaternion(hq)).add(V(0, this.toss || 0, 0)).add(V(-.165, 0, 0).applyQuaternion(kq)); put('knife', kp, kq.clone().multiply(this.k0)); this.grip.copy(at).applyQuaternion(T0); this.grip.y += rise; this.heel.copy(kp).add(V(.09, 0, 0).applyQuaternion(kq)).applyQuaternion(T0); this.heel.y += rise; this.tip.copy(kp).add(V(-.2 - (this.ext || 0), 0, 0).applyQuaternion(kq)).applyQuaternion(T0); this.tip.y += rise; }
      else put('rod', at, hq.clone().multiply(this.r0));
    }
    // ---- 腿
    const ih = hipQ.clone().invert();
    for (const { s, o, r, A, off } of legs) {
      const H = off.clone().add(hipP), yaw = v[o + 3], a = A.clone().sub(H); let n = clamp(a.length(), .29, (r.l1 + r.l2) * .996); a.normalize(); const x = (r.l1 ** 2 - r.l2 ** 2 + n * n) / (2 * n), h = Math.sqrt(Math.max(0, r.l1 ** 2 - x * x)), pole = V(Math.sin(yaw) + r.sx * .12, .12, Math.cos(yaw)), p = pole.clone().addScaledVector(a, -pole.dot(a)).normalize(), th = a.clone().multiplyScalar(x).addScaledVector(p, h).normalize();
      const l = th.clone().applyQuaternion(ih), fl = Math.atan2(l.z, -l.y), lim = clamp(fl, -.52, 2.05); if (lim !== fl) { const m = Math.hypot(l.y, l.z); l.z = Math.sin(lim) * m; l.y = -Math.cos(lim) * m; th.copy(l.applyQuaternion(hipQ)); }
      const K = H.clone().addScaledVector(th, r.l1), sd = A.clone().sub(K).normalize(), Ak = K.clone().addScaledVector(sd, r.l2), fq = Ti.clone().multiply(Q().setFromAxisAngle(Y, yaw)).multiply(Q().setFromAxisAngle(X, v[o + 4])).multiply(r.foot), flat = Ti.clone().multiply(Q().setFromAxisAngle(Y, yaw)).multiply(Q().setFromAxisAngle(X, Math.max(0, v[o + 4]) * (Ak.y < .26 ? .25 : .85))).multiply(r.foot);
      put('thigh' + s, H, basis(th, pole).multiply(r.th)); put('shin' + s, K, basis(sd, pole).multiply(r.sh)); put('foot' + s, Ak, fq); put('toe' + s, on('toe' + s, 'foot' + s, Ak, fq), flat);
    }
    // ---- 重心：按节段质量求出来，站着的时候骨盆自己挪到支撑面上方
    const c = this.com.set(0, 0, 0), seg = (a, b, k, m) => c.addScaledVector(B[a].p, m * (1 - k)).addScaledVector(B[b].p, m * k); seg('head', 'head', 0, .069); seg('hips', 'neck', .5, .435); for (const s of ['R', 'L']) { seg('up' + s, 'fore' + s, .577, .027); seg('fore' + s, 'hand' + s, .457, .016); seg('hand' + s, 'hand' + s, 0, .006); seg('thigh' + s, 'shin' + s, .41, .142); seg('shin' + s, 'foot' + s, .446, .043); seg('foot' + s, 'toe' + s, .44, .014); } c.multiplyScalar(1 / .996);
    const e = 1 - Math.exp(-dt * 10), kR = ctl.attack ? .5 : .74, sx = lerp(B.footL.p.x, B.footR.p.x, kR), sz = lerp(B.footL.p.z, B.footR.p.z, kR) + .03; this.bal.x = clamp(this.bal.x + (sx - c.x) * .5 * e * ground, -.1, .1) * (1 - e * (1 - ground)); this.bal.z = clamp(this.bal.z + (sz - c.z) * .5 * e * ground, -.12, .12) * (1 - e * (1 - ground));
  }
}
