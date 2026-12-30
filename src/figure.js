// 伪人和闪影的身体：整张连续的皮，不是一节节拼起来的。用距离场捏出骨头和肉，再抽成网格，跟着骨架弯。
import * as T from 'three';
import { surface, SKIN } from './world.js';
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), ARM = .6; // 捏的时候手臂往外张开 0.6 弧度，免得和身体粘住
export const mix = (a, b, k) => { const h = Math.max(0, Math.min(1, .5 + .5 * (b - a) / k)); return b + (a - b) * h - k * h * (1 - h); }, cut = (a, b, k) => -mix(-a, b, k);
export const ball = (x, y, z, a, b, c, rx, ry = rx, rz = rx) => { const u = (x - a) / rx, v = (y - b) / ry, w = (z - c) / rz, k = Math.sqrt(u * u + v * v + w * w); return (k - 1) * Math.min(rx, ry, rz) * (k > 1 ? 1 : .9); };
export const bone = (x, y, z, A, B, r0, r1) => { const bx = B[0] - A[0], by = B[1] - A[1], bz = B[2] - A[2], px = x - A[0], py = y - A[1], pz = z - A[2], t = Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz))), dx = px - bx * t, dy = py - by * t, dz = pz - bz * t; return Math.sqrt(dx * dx + dy * dy + dz * dz) - r0 - (r1 - r0) * t; };
// 抽网格：每个跨过表面的格子放一个点，相邻四格连成一片
export function nets(f, lo, hi, h) {
  const n = [0, 1, 2].map(i => Math.ceil((hi[i] - lo[i]) / h) + 1), [X, Y, Z] = n, F = new Float32Array(X * Y * Z), id = new Int32Array(X * Y * Z).fill(-1), at = (i, j, k) => i + X * (j + Y * k), P = [], N = [], I = [];
  for (let k = 0; k < Z; k++) for (let j = 0; j < Y; j++) for (let i = 0; i < X; i++) F[at(i, j, k)] = f(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h);
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], c = new Float32Array(8);
  for (let k = 0; k < Z - 1; k++) for (let j = 0; j < Y - 1; j++) for (let i = 0; i < X - 1; i++) {
    let m = 0; for (let q = 0; q < 8; q++) { c[q] = F[at(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))]; if (c[q] < 0) m |= 1 << q; } if (!m || m === 255) continue;
    let x = 0, y = 0, z = 0, s = 0; for (const [a, b] of E) if (c[a] < 0 !== c[b] < 0) { const t = c[a] / (c[a] - c[b]); x += (a & 1) + ((b & 1) - (a & 1)) * t; y += (a >> 1 & 1) + ((b >> 1 & 1) - (a >> 1 & 1)) * t; z += (a >> 2) + ((b >> 2) - (a >> 2)) * t; s++; }
    x = lo[0] + (i + x / s) * h; y = lo[1] + (j + y / s) * h; z = lo[2] + (k + z / s) * h; id[at(i, j, k)] = P.length / 3; P.push(x, y, z); const e = h * .4, g = V(f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)).normalize(); N.push(g.x, g.y, g.z);
  }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; flip ? I.push(a, c, b, a, d, c) : I.push(a, b, c, a, c, d); };
  for (let k = 1; k < Z - 1; k++) for (let j = 1; j < Y - 1; j++) for (let i = 1; i < X - 1; i++) { const s = F[at(i, j, k)] < 0; if (s !== F[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !s); if (s !== F[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !s); if (s !== F[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !s); }
  return { P, N, I };
}
// ---- 关节。部件顺序同 foes.js 的 PART：0 骨盆 1 胸 2 头 3 左上臂 4 左前臂 5 左大腿 6 左小腿 7-10 右边
export const JOINTS = {
  husk: { chest: [0, .15, 0], head: [0, .53, .01], arm: [.17, .39], fore: .335, wrist: .29, thigh: [.085, -.04], shin: .42 },
  wrap: { chest: [0, .15, 0], head: [0, .53, .01], arm: [.17, .39], fore: .335, wrist: .29, thigh: [.06, -.04], shin: .42 },
  seg: { chest: [0, .15, 0], head: [0, .53, .01], arm: [.17, .37], fore: .31, wrist: .27, thigh: [.15, .02], shin: .31, wrist2: .27 },
  wraith: { chest: [0, .15, 0], head: [0, .60, .05], arm: [.150, .40], fore: .40, wrist: .40, thigh: [.080, -.04], shin: .43 },
};
const frames = J => { const m = (x, y, z, a = 0) => new T.Matrix4().makeRotationZ(a).setPosition(x, y, z), L = [m(0, .9, 0), m(0, 1.05, 0), m(0, 1.05 + J.head[1], J.head[2])]; for (const s of [1, -1]) { const x = s * J.arm[0], y = 1.05 + J.arm[1]; L.push(m(x, y, 0, s * ARM), m(x + s * Math.sin(ARM) * J.fore, y - Math.cos(ARM) * J.fore, 0, s * ARM), m(s * J.thigh[0], .9 + J.thigh[1], 0), m(s * J.thigh[0], .9 + J.thigh[1] - J.shin, 0)); } return L; };
// 一只手，指尖朝 -y，掌心朝 -x，拇指在 +z。k 手指长度
const hand = (k, r, b = 1) => { const F = [0, 1, 2, 3].map(i => { const z = (1.5 - i) * .019, l = [.92, 1.05, 1, .8][i] * k, a = [-.004, -.085, z], b = [-.010, -.085 - .5 * l, z * 1.25], c = [-.030, -.085 - .82 * l, z * 1.35], d = [-.050, -.085 - l, z * 1.35]; return [a, b, c, d]; });
  return nets((x, y, z) => { let d = ball(x, y, z, -.002, -.05, 0, .017, .052, .040); d = mix(d, bone(x, y, z, [0, .05, 0], [0, -.02, 0], .021 * r / .0085, .019), .02); for (const [a, b, c, e] of F) { let q = bone(x, y, z, a, b, r * 1.15, r); q = Math.min(q, bone(x, y, z, b, c, r * 1.12, r * .85), bone(x, y, z, c, e, r * .9, r * .45)); q = mix(q, ball(x, y, z, b[0] + .003, b[1], b[2], r * 1.35), .006); d = mix(d, q, .009); } let t = bone(x, y, z, [-.004, -.03, .034], [-.018, -.075 - k * .12, .062], r * 1.4, r * 1.1); t = Math.min(t, bone(x, y, z, [-.018, -.075 - k * .12, .062], [-.034, -.08 - k * .42, .066], r * 1.1, r * .6)); return mix(d, t, .014); }, [-.075, -.10 - k * 1.1, -.055], [.04, .06, .09], .0095 * b); };
const wrinkle = (x, y, z, f) => Math.sin(y * f + Math.sin(x * 31 + z * 23) * 1.7) * .5 + Math.sin(y * f * 1.7 + x * 47 - z * 39) * .3;

// 下巴脱开、嘴张到底的头，伪人和连体人共用
function gape(b) {
  const head = nets((X, y, z) => {
    const x = Math.abs(X), ox = X + .0; let d = ball(x, y, z, 0, 1.752, -.014, .073, .094, .094); d = mix(d, ball(x, y, z, 0, 1.70, .026, .054, .075, .060), .03); d = mix(d, bone(x, y, z, [.03, 1.728, .062], [.066, 1.735, .012], .013, .010), .018); d = mix(d, bone(x, y, z, [0, 1.776, .078], [.045, 1.779, .058], .011, .010), .016);
    d = mix(d, bone(x, y, z, [0, 1.545, .040], [.030, 1.552, .024], .021, .017), .03); d = mix(d, bone(x, y, z, [.034, 1.552, .020], [.056, 1.70, -.006], .015, .017), .035); // 下巴，比正常低了五厘米
    d = mix(d, bone(x, y, z, [0, 1.44, -.025], [0, 1.66, -.018], .050, .046), .03); d = mix(d, bone(x, y, z, [.018, 1.46, .028], [.046, 1.67, -.012], .010, .009), .014);
    d = cut(d, ball(x, y, z, .034, 1.746, .098, .021, .017, .024), .013); d = mix(d, ball(x, y, z, .034, 1.746, .060, .0195), .004); // 眼窝和眼球
    d = mix(d, bone(ox, y, z, [0, 1.760, .080], [.002, 1.712, .103], .0075, .0125), .010); d = mix(d, ball(x, y, z, .011, 1.708, .090, .008), .006); d = cut(d, ball(x, y, z, .0065, 1.700, .102, .0042, .005, .007), .003);
    d = mix(d, ball(ox, y, z, 0, 1.624, .070, .036, .064, .022), .012); d = cut(d, ball(ox * (1 + .5 * (y - 1.62)), y, z, 0, 1.622, .084, .025, .052, .052), .006); // 张到底的嘴
    const tz = z - (.082 - x * x * 14); d = Math.min(d, Math.max(Math.sqrt(tz * tz * 3 + (y - 1.672) ** 2) - .0085, x - .024), Math.max(Math.sqrt(tz * tz * 3 + (y - 1.577) ** 2) - .0065, x - .020));
    d = mix(d, ball(x, y, z, .076, 1.735, -.012, .008, .030, .017), .008); return d;
  }, [-.10, 1.43, -.125], [.10, 1.86, .125], .0085 * b);
  return head;
}
// ---- 伪人：借来的西装，里面是一具泡过水的人。头骨、眼窝、鼻子都对，只有下巴脱开垂到了喉咙
// a 身体、b 头和手的网格放大几倍：远处的怪用粗一档的
function husk(a = 1, b = 1) {
  const J = JOINTS.husk, S = 1.05 + J.arm[1], s = Math.sin(ARM), c = Math.cos(ARM), sh = [J.arm[0], S, 0], el = [sh[0] + s * J.fore, S - c * J.fore, 0], wr = [el[0] + s * (J.wrist - .035), el[1] - c * (J.wrist - .035), 0], hip = [.085, .86, 0], kn = [.085, .44, .012], an = [.088, .085, -.005];
  const body = nets((X, y, z) => {
    const x = Math.abs(X); let d = ball(x, y, z, 0, 1.29, -.005, .158, .235, .112); d = mix(d, ball(x, y, z, .06, 1.33, .045, .085, .10, .06), .06); d = mix(d, bone(x, y, z, [0, 1.455, -.018], [.15, 1.432, -.008], .052, .050), .05); d = mix(d, bone(x, y, z, [0, 1.12, 0], [0, .90, 0], .125, .135) + .02 * Math.abs(z) / .1, .07); d = mix(d, ball(x, y, z, 0, .86, -.012, .165, .12, .125), .06);
    d = Math.max(d, .775 + .02 * Math.sin(X * 40) - y); // 外套下摆
    let a = bone(x, y, z, sh, el, .060, .049); a = mix(a, bone(x, y, z, el, wr, .049, .041), .02); const near = Math.exp(-(((x - el[0]) ** 2 + (y - el[1]) ** 2) / .006)); a += .006 * near * wrinkle(x, y, z, 110); d = mix(d, a, .035);
    let l = bone(x, y, z, hip, kn, .088, .063); l = mix(l, bone(x, y, z, kn, an, .063, .055), .03); const kq = Math.exp(-((y - .44) ** 2) / .008) + Math.exp(-((y - .12) ** 2) / .003); l += .007 * kq * wrinkle(x, y, z, 90); l = Math.max(l, .075 - y); d = Math.min(d, l);
    d += .0025 * wrinkle(X, y, z, 38); const v = Math.max(0, y - 1.16) * .26; if (z > 0 && y < 1.47) d += .014 * Math.max(0, 1 - Math.max(0, x - v) / .008) * (y > 1.16 ? 1 : 0); // 翻领里面陷下去
    let b = ball(x, y, z, .090, .042, .045, .045, .042, .120); b = Math.max(b, .004 - y); return Math.min(d, b);
  }, [-.52, -.01, -.19], [.52, 1.52, .20], .0235 * a);
  const head = gape(b);
  return finish(J, [[body, 0], [head, 2], ...hands(J, hand(.105, .0082, Math.min(b, 1.5)))], 'husk');
}

// ---- 闪影：饿死的人被拉长。肋骨、髋骨全顶在皮上，手垂过膝盖，湿头发盖住脸
function wraith(a = 1, b = 1) {
  const J = JOINTS.wraith, S = 1.05 + J.arm[1], s = Math.sin(ARM), c = Math.cos(ARM), sh = [J.arm[0], S, -.01], el = [sh[0] + s * J.fore, S - c * J.fore, 0], wr = [el[0] + s * (J.wrist - .03), el[1] - c * (J.wrist - .03), 0], hip = [.08, .86, 0], kn = [.080, .43, .014], an = [.080, .07, -.012];
  const body = nets((X, y, z) => {
    const x = Math.abs(X); let d = ball(x, y, z, 0, 1.325, -.012, .118, .185, .092); const w = y + (z + .08) * .42, rib = y > 1.13 && y < 1.44 ? Math.sin(w * 178) * Math.min(1, (y - 1.13) * 18) * Math.min(1, (1.44 - y) * 14) * Math.min(1, x * 26) : 0; d -= .0052 * rib; d = cut(d, ball(x, y, z, 0, 1.115, .085, .075, .085, .065), .03); // 肚子塌进去
    d = mix(d, bone(x, y, z, [0, 1.16, -.028], [0, .92, -.025], .040, .048), .05); d = mix(d, bone(x, y, z, [.012, .945, .012], [.098, .985, -.030], .013, .019), .03); d = mix(d, ball(x, y, z, .055, .885, -.018, .052, .055, .052), .03); // 髋骨
    d = mix(d, bone(x, y, z, [.012, 1.435, .052], [.140, 1.462, -.004], .009, .012), .012); d = mix(d, ball(x, y, z, .062, 1.36, -.088, .040, .070, .014), .02); for (let i = 0; i < 9; i++) d = mix(d, ball(x, y, z, 0, .96 + i * .062, -.068 - .034 * Math.sin(i / 8 * 3.1), .012, .015, .013), .012); // 锁骨、肩胛、脊椎
    d = mix(d, bone(x, y, z, [0, 1.44, -.03], [0, 1.70, .035], .034, .030), .03); d = mix(d, bone(x, y, z, [.014, 1.45, .02], [.034, 1.69, .040], .007, .007), .010);
    let a = bone(x, y, z, sh, el, .030, .021); a = mix(a, ball(x, y, z, sh[0], sh[1], sh[2], .036), .02); a = mix(a, ball(x, y, z, el[0], el[1], el[2] - .006, .029), .018); a = mix(a, bone(x, y, z, el, wr, .025, .016), .014); a = mix(a, ball(x, y, z, wr[0], wr[1], -.004, .021), .012); d = mix(d, a, .025);
    let l = bone(x, y, z, hip, kn, .046, .028); l = mix(l, ball(x, y, z, kn[0], kn[1], kn[2] + .008, .039), .022); l = mix(l, bone(x, y, z, [.08, .40, -.012], [.08, .22, -.018], .030, .022), .02); l = mix(l, bone(x, y, z, kn, an, .026, .019), .02); l = mix(l, bone(x, y, z, [.080, .035, -.035], [.086, .018, .135], .026, .014), .022); d = mix(d, Math.max(l, .002 - y), .028); return d;
  }, [-.58, -.01, -.17], [.58, 1.60, .17], .0195 * a);
  const hy = 1.70, head = nets((X, y, z) => {
    const x = Math.abs(X); let d = ball(x, y, z, 0, hy + .115, .035, .068, .098, .088); d = mix(d, ball(x, y, z, 0, hy + .020, .066, .044, .085, .050), .035); d = mix(d, bone(x, y, z, [.026, hy + .075, .098], [.060, hy + .085, .046], .010, .009), .014); d = cut(d, ball(x, y, z, .030, hy + .100, .132, .023, .021, .030), .012); d = cut(d, ball(x, y, z, .046, hy + .025, .090, .020, .040, .028), .02); // 眼窝、塌下去的脸颊
    d = mix(d, bone(x, y, z, [0, hy + .105, .112], [0, hy + .060, .126], .006, .009), .010); d = cut(d, ball(x, y, z, 0, hy - .008, .118, .017, .040, .036), .006); d = mix(d, bone(x, y, z, [0, hy - .18, -.012], [0, hy + .05, .030], .031, .034), .025); return d;
  }, [-.095, 1.52, -.075], [.095, 1.94, .150], .0092 * b);
  // 头发：一缕缕湿的，从头顶分两边垂下来，中间留一道缝，眼睛从缝里看
  const H = { P: [], N: [], I: [] }; let q = 11; const R = (a, b) => { q = (q * 16807) % 2147483647; return a + (b - a) * q / 2147483647; };
  for (let i = 0; i < 84; i++) {
    const a = R(-3.1, 3.1), front = Math.cos(a), t = R(.15, 1), rx = .073 * Math.sin(t * 1.5), L = R(.28, .62) * (front > .6 ? .8 : 1), side = Math.abs(a) < .38 ? Math.sign(a || 1) * .38 : a, base = H.P.length / 3, n = 11, w = R(.0045, .011), b1 = R(0, 6), pts = [];
    for (let j = 0; j <= n; j++) { const u = j / n, fall = Math.min(1, u * 3.2), ang = a + (side - a) * fall, r = rx + (.079 + .010 * Math.sin(b1)) * fall * (1 - rx / .09), y = hy + .215 - (1 - Math.cos(t * 1.5)) * .10 - u * u * .02 - Math.max(0, u - .10) * L, tight = 1 - .30 * Math.max(0, u - .45); pts.push(V(Math.sin(ang) * r * tight * 1.02 + .006 * Math.sin(u * 9 + b1), y, .035 + Math.cos(ang) * r * 1.18 * tight + .02 * u)); }
    pts.forEach((p, j) => { const d = pts[Math.min(n, j + 1)].clone().sub(pts[Math.max(0, j - 1)]).normalize(), out = V(p.x, 0, p.z - .035).normalize(), e = V().crossVectors(d, out).normalize(), k = w * (1 - .75 * (j / n) ** 2); for (const [m, o] of [[-1, 0], [0, .45], [1, 0], [0, -.3]]) { const g = e.clone().multiplyScalar(m).addScaledVector(out, o); H.P.push(p.x + g.x * k, p.y + g.y * k, p.z + g.z * k); g.normalize(); H.N.push(g.x, g.y, g.z); } if (j) for (let m = 0; m < 4; m++) { const A = base + (j - 1) * 4 + m, B = base + (j - 1) * 4 + (m + 1) % 4; H.I.push(A, A + 4, B, B, A + 4, B + 4); } });
  }
  return finish(J, [[body, 0], [head, 2], [H, 3], ...hands(J, hand(.155, .0066, Math.min(b, 1.35)))], 'wraith');
}
// ---- 裹尸人：一个活人被整张皮勒住。手臂交叉绑在胸前，只看得见形状；脸上没有五官，嘴的位置被吸进去；肚子上有手指从里面往外顶
function wrap(a = 1, b = 1) {
  const J = JOINTS.wrap, body = nets((X, y, z) => {
    const x = Math.abs(X); let d = ball(x, y, z, 0, 1.28, -.01, .165, .25, .118); d = mix(d, bone(x, y, z, [0, 1.455, -.018], [.145, 1.425, -.008], .054, .056), .06); d = mix(d, ball(x, y, z, 0, .92, -.008, .150, .17, .125), .09); d = mix(d, bone(x, y, z, [0, 1.18, 0], [0, .9, 0], .118, .13), .05);
    let l = bone(x, y, z, [.065, .86, 0], [.050, .45, .012], .086, .062); l = mix(l, bone(x, y, z, [.050, .45, .012], [.052, .09, 0], .062, .046), .03); d = mix(d, l, .06); d = mix(d, bone(x, y, z, [0, .8, -.01], [0, .36, -.004], .05, .022), .06); d = mix(d, Math.max(ball(x, y, z, .052, .042, .045, .046, .044, .118), .004 - y), .02); // 两腿之间也绷着一层
    let r = bone(x, y, z, [.165, 1.41, 0], [.180, 1.16, .045], .054, .046); r = mix(r, bone(X, y, z, [.18, 1.16, .05], [-.10, 1.30, .125], .037, .027), .02); r = mix(r, bone(X, y, z, [-.18, 1.16, .05], [.10, 1.235, .128], .037, .027), .012); d = mix(d, r, .028);
    for (let i = 0; i < 5; i++) { d = mix(d, bone(X, y, z, [-.055 + i * .024, .985 - .01 * Math.abs(i - 2), .100], [-.062 + i * .028, 1.035 + .012 * (2 - Math.abs(i - 2)), .128], .009, .007), .012); d = mix(d, bone(X, y, z, [.035 + i * .017, .865, .098], [.03 + i * .021, .912, .122], .008, .006), .012); } // 里面的手指
    d += .0034 * Math.sin(y * 74 + X * 9 * Math.sin(y * 7)) * Math.min(1, x * 14 + .25); return d;
  }, [-.27, -.01, -.19], [.27, 1.53, .20], .0205 * a);
  const head = nets((X, y, z) => { const x = Math.abs(X); let d = ball(x, y, z, 0, 1.745, -.012, .076, .098, .092); d = mix(d, ball(x, y, z, 0, 1.675, .022, .056, .070, .062), .03); d = mix(d, bone(x, y, z, [0, 1.43, -.02], [0, 1.66, -.012], .066, .052), .05); d = mix(d, ball(X, y, z, 0, 1.715, .092, .010, .022, .012), .022); d = cut(d, ball(x, y, z, .031, 1.745, .108, .022, .016, .022), .028); d = cut(d, ball(X, y, z, 0, 1.652, .100, .026, .034, .034), .020); d += .0022 * Math.sin((y - Math.abs(X) * .9) * 130) * Math.exp(-(((y - 1.655) / .07) ** 2)) * (z > 0 ? 1 : .2); return d; }, [-.10, 1.43, -.125], [.10, 1.87, .125], .0098 * b);
  return finish(J, [[body, 0], [head, 2]], 'wrap');
}
// ---- 连体人的一节：一副躯干、一颗头、四只手。前后两头是没长好的肉，好几节就这样长在一起
function seg(a = 1, b = 1) {
  const J = JOINTS.seg, S = 1.05 + J.arm[1], s = Math.sin(ARM), c = Math.cos(ARM), sh = [J.arm[0], S, 0], el = [sh[0] + s * J.fore, S - c * J.fore, 0], wr = [el[0] + s * (J.wrist - .03), el[1] - c * (J.wrist - .03), 0], h2 = [.15, .92, 0], e2 = [.15, .61, .004], w2 = [.15, .365, 0];
  const body = nets((X, y, z) => {
    const x = Math.abs(X); let d = ball(x, y, z, 0, 1.30, -.005, .155, .215, .112); const rib = y > 1.12 && y < 1.44 ? Math.sin((y + (z + .08) * .4) * 150) * Math.min(1, (y - 1.12) * 16) * Math.min(1, (1.44 - y) * 14) * Math.min(1, x * 20) : 0; d -= .0055 * rib; d = mix(d, bone(x, y, z, [0, 1.45, -.012], [.150, 1.42, -.005], .048, .046), .05); d = mix(d, bone(x, y, z, [0, 1.14, -.01], [0, .84, -.008], .092, .112), .06); d = mix(d, ball(X, y, z, .02, .755, .006, .128, .125, .108), .07); d = mix(d, bone(x, y, z, [.05, .93, 0], h2, .075, .052), .05);
    for (let i = 0; i < 11; i++) d = mix(d, ball(x, y, z, 0, .74 + i * .066, -.100 - .012 * Math.sin(i * .7), .015, .019, .020), .016); d += .008 * Math.sin(X * 31 + y * 24) * Math.sin(z * 36 + y * 17) * Math.min(1, Math.max(0, .92 - y) * 6);
    let r = bone(x, y, z, sh, el, .046, .036); r = mix(r, ball(x, y, z, el[0], el[1], el[2] - .006, .040), .02); r = mix(r, bone(x, y, z, el, wr, .036, .023), .02); d = mix(d, r, .035); let q = bone(x, y, z, h2, e2, .046, .034); q = mix(q, ball(x, y, z, e2[0], e2[1], e2[2] + .006, .039), .02); q = mix(q, bone(x, y, z, e2, w2, .035, .022), .02); d = mix(d, q, .035); return d;
  }, [-.50, .33, -.18], [.50, 1.52, .17], .0205 * a), h = hand(.125, .0085, Math.min(b, 1.5));
  return finish(J, [[body, 0], [gape(b), 2], ...hands(J, h, true)], 'seg');
}
const MAKE = { husk, wraith, wrap, seg };
// 把手掰到前臂末端，右手是左手的镜像
function hands(J, h, two = false) { const F = frames(J), out = []; (two ? [4, 8, 6, 10] : [4, 8]).forEach((b, i) => { i %= 2; const s = i ? -1 : 1, m = F[b].clone().multiply(new T.Matrix4().makeTranslation(0, b === 6 || b === 10 ? -J.wrist2 : -J.wrist, 0)), P = [], N = [], p = V(); for (let k = 0; k < h.P.length; k += 3) { p.set(s * h.P[k], h.P[k + 1], h.P[k + 2]).applyMatrix4(m); P.push(p.x, p.y, p.z); p.set(s * h.N[k], h.N[k + 1], h.N[k + 2]).transformDirection(m); N.push(p.x, p.y, p.z); } const I = [...h.I]; if (i) for (let k = 0; k < I.length; k += 3) [I[k + 1], I[k + 2]] = [I[k + 2], I[k + 1]]; out.push([{ P, N, I }, 1, b]); }); return out; }
// 合成一份，算每个点跟哪两根骨头走。zone 写进静止坐标的 y（每区 +10），着色器靠它分辨布、手、头、头发
function finish(J, parts, kind) {
  const F = frames(J), inv = F.map(m => m.clone().invert()), at = (i, y) => V(0, y, 0).applyMatrix4(F[i]), seg = [[at(0, -.06), at(0, .10)], [at(1, .05), at(1, .36)], [at(2, .02), at(2, .25)], ...[3, 7].flatMap(i => [[at(i, -.03), at(i + 1, 0)], [at(i + 1, -.02), at(i + 1, -J.wrist - .15)], [at(i + 2, -.05), at(i + 3, 0)], [at(i + 3, -.03), at(i + 3, -.42)]])];
  const kin = [[1, 5, 9], [0, 2, 3, 7], [1], [1, 4], [3], [0, 6], [5], [1, 8], [7], [0, 10], [9]], n = parts.reduce((a, [g]) => a + g.P.length / 3, 0), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), rest = new Float32Array(n * 3), bi = new Uint8Array(n * 2), bw = new Float32Array(n), I = [], l = new T.Line3(), p = V(), q = V(); let o = 0;
  for (const [g, zone, only] of parts) { for (const i of g.I) I.push(i + o); for (let k = 0; k < g.P.length / 3; k++) { p.fromArray(g.P, k * 3); p.toArray(pos, (o + k) * 3); nor.set(g.N.slice(k * 3, k * 3 + 3), (o + k) * 3); p.toArray(rest, (o + k) * 3); rest[(o + k) * 3 + 1] += zone * 10; let a = only ?? 0, b = a, w = 1; if (only === undefined) { const D = seg.map(([A, B]) => { l.set(A, B).closestPointToPoint(p, true, q); return q.distanceTo(p) + .004; }); if (zone >= 2 && p.y > 1.05 + J.head[1] - .01) { a = b = 2; } else { a = D.indexOf(Math.min(...D)); b = kin[a].reduce((m, i) => D[i] < D[m] ? i : m, kin[a][0]); const wa = D[a] ** -5, wb = D[b] ** -5; w = wa / (wa + wb); } } bi[(o + k) * 2] = a; bi[(o + k) * 2 + 1] = b; bw[o + k] = w; } o += g.P.length / 3; }
  return { J, inv, n, pos, nor, rest, bi, bw, I: new Uint32Array(I), kind };
}
const PAR = [-1, 0, 1, 1, 3, 0, 5, 1, 7, 0, 9];
// 一群同类的身体，用完放回去
export class Figures {
  constructor(scene, kind, count) {
    const S = this.S = MAKE[kind](), { n, bi, bw } = S; this.free = []; this.all = []; this.m = new T.Matrix4(); const at = (a, k) => new T.BufferAttribute(a, k); this.pos = at(S.pos, 3); this.nor = at(S.nor, 3); this.rest = at(S.rest, 3); this.index = at(S.I, 1); const w = this.w = new Float32Array(n * 4); for (let i = 0; i < n; i++) w.set([bi[i * 2], bi[i * 2 + 1], bw[i], 0], i * 4); this.skin = at(w, 4);
    { const L = MAKE[kind](1.4, 2), g = this.far = new T.BufferGeometry(), v = new Float32Array(L.n * 4); for (let i = 0; i < L.n; i++) v.set([L.bi[i * 2], L.bi[i * 2 + 1], L.bw[i], 0], i * 4); g.setAttribute('position', at(L.pos, 3)); g.setAttribute('normal', at(L.nor, 3)); g.setAttribute('rest', at(L.rest, 3)); g.setAttribute('skinB', at(v, 4)); g.setIndex(at(L.I, 1)); }
    for (let i = 0; i < count; i++) {
      const g = new T.BufferGeometry(); g.setAttribute('position', this.pos); g.setAttribute('normal', this.nor); g.setAttribute('rest', this.rest); g.setAttribute('skinB', this.skin); g.setIndex(this.index); const mat = surface(kind, { side: T.DoubleSide, fig: true }), mesh = new T.Mesh(g, mat), bones = mat.userData.bones; mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true; mesh.visible = false; scene.add(mesh);
      const d = mesh.customDepthMaterial = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking }); d.onBeforeCompile = s => { s.uniforms.bones = bones; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + SKIN).replace('#include <begin_vertex>', 'vec3 transformed=posed(position);'); }; d.customProgramCacheKey = () => 'figD';
      const f = { mesh, near: g, cut: false, was: new T.Matrix4(), c: mat.userData.fig, B: bones.value, W: new Float32Array(132), fig: true, moving: false }; this.all.push(f); this.free.push(f);
    }
  }
  take() { const f = this.free.pop(); if (!f) return null; const g = f.mesh.geometry = f.near; f.cut = false; g.setIndex(this.index); g.setAttribute('skinB', this.skin); f.mesh.visible = true; f.fresh = true; return f; }
  give(f) { f.mesh.visible = false; if (!this.free.includes(f)) this.free.push(f); }
  // 离得远换粗一档的网格；断过的一直用细的，因为断口是在细网格上切的
  lod(f, d) { if (!f.cut) f.mesh.geometry = d > (f.mesh.geometry === f.near ? 7.5 : 6.5) ? this.far : f.near; }
  // 断开几处关节：跨着断口的皮不画了，露出里面的肉；断口两边的顶点只跟自己那一侧的骨头
  sever(f, cuts) { f.cut = true; f.mesh.geometry = f.near; const own = PAR.map((p, i) => { let j = i; while (PAR[j] >= 0 && !cuts(j)) j = PAR[j]; return j; }), { I, bi, bw, n } = this.S, top = i => bi[i * 2 + (bw[i] < .5 ? 1 : 0)], w = this.w.slice(); for (let i = 0; i < n; i++) if (own[bi[i * 2]] !== own[bi[i * 2 + 1]]) w[i * 4 + 2] = bw[i] < .5 ? 0 : 1; const keep = []; for (let k = 0; k < I.length; k += 3) { const a = own[top(I[k])]; if (a === own[top(I[k + 1])] && a === own[top(I[k + 2])]) keep.push(I[k], I[k + 1], I[k + 2]); } f.mesh.geometry.setIndex(keep); f.mesh.geometry.setAttribute('skinB', new T.BufferAttribute(w, 4)); }
  // 每帧开始：上一帧的骨骼留给动态模糊
  begin() { for (const f of this.all) if (f.mesh.visible && f.moving) { f.W.set(f.B); f.moving = false; } }
  pose(f, M) { const B = f.B; for (let i = 0; i < 11; i++) { const e = this.m.multiplyMatrices(M[i], this.S.inv[i]).elements, o = i * 12; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) B[o + r * 4 + c] = e[c * 4 + r]; } if (f.fresh) { f.W.set(B); f.fresh = false; } f.moving = true; }
}
