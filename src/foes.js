// 怪。人形的共用一副骨架；眼群没有骨架。第一种：剥皮的瘦长人形，手是骨刀。追、蓄力、扑、收招；被砍会踉跄，死的时候按刀路断开，尸块交给 Rapier。
// 每种部件一个 InstancedMesh，几十只怪也只有几次绘制；每只怪占一个固定的槽位，运动模糊才对得上前一帧。
import * as T from 'three';
import { Maws, OPEN } from './maw.js';
import { surface } from './world.js';
import { Eyes } from './eyes.js';
import { Figures, JOINTS } from './figure.js';
import { Doors } from './door.js';
import { Iron, PLATES } from './iron.js';
import { FIRE, RING, WARN, SHEET, STAR, MIST } from './fx.js';
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), clamp = T.MathUtils.clamp, lerp = T.MathUtils.lerp, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), soft = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, rnd = (a, b) => a + Math.random() * (b - a);
const SLOTS = 84, LIVE = 46, RAG = 10, CROWD = 34; // CROWD：平时同时在场的上限

// 一圈圈截面叠成的封口管子。rows: [高, 半宽, 前深, 后深, 前后偏移]；bump(角度, 高) 是肌肉和骨头的起伏
export function tube(rows, cols, bump = () => 0) {
  if (rows[0][0] > rows[rows.length - 1][0]) rows = rows.slice().reverse(); // 一律从下往上，不然里外会翻反、正对镜头的面不画
  cols = Math.max(6, Math.round(cols * .75));
  const p = [], ix = [], n = rows.length; for (const [y, w, f, b, z = 0] of rows) for (let j = 0; j < cols; j++) { const a = j / cols * Math.PI * 2, s = Math.sin(a), c = Math.cos(a), k = 1 + bump(a, y); p.push(s * w * k, y, z + c * (c > 0 ? f : b) * k); }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < cols; j++) { const a = i * cols + j, b = i * cols + (j + 1) % cols, c = a + cols, d = b + cols; ix.push(a, b, c, b, d, c); }
  for (const [r, up] of [[0, 0], [n - 1, 1]]) { const c = p.length / 3; p.push(0, rows[r][0], rows[r][4] || 0); for (let j = 0; j < cols; j++) { const a = r * cols + j, b = r * cols + (j + 1) % cols; up ? ix.push(c, a, b) : ix.push(c, b, a); } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
export const smooth = (K, m, n = Math.max(5, Math.round(m * .72))) => Array.from({ length: n }, (_, i) => { const y = lerp(K[0][0], K[K.length - 1][0], i / (n - 1)); let k = 1; while (k < K.length - 1 && (K[k][0] - y) * Math.sign(K[1][0] - K[0][0]) < 0) k++; const a = K[k - 1], b = K[k], t = soft((y - a[0]) / (b[0] - a[0])); return [y, ...[1, 2, 3, 4].map(q => lerp(a[q] || 0, b[q] || 0, t))]; });
function join(list) { const p = [], n = [], ix = []; let at = 0; for (const g of list) { p.push(...g.attributes.position.array); n.push(...g.attributes.normal.array); for (const i of g.index.array) ix.push(i + at); at += g.attributes.position.count; } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); g.setIndex(ix); return g; }

// 胸腔是蛋形：下肋最宽，往腋下收；肩由锁骨撑出去；腰细；背后有脊椎
export const GEO = {
  pelvis: () => tube(smooth([[-.13, .05, .05, .06], [-.06, .125, .075, .1], [.02, .135, .08, .09], [.1, .095, .065, .07], [.18, .08, .06, .065]], 9), 14, (a, y) => .1 * Math.exp(-(((Math.abs(Math.sin(a)) - .9) / .2) ** 2)) * (y > 0 ? 1 : 0)),
  chest: () => join([tube(smooth([[-.04, .08, .06, .06], [.08, .1, .08, .075], [.17, .138, .115, .1], [.27, .132, .118, .112], [.37, .112, .092, .105], [.43, .125, .07, .085], [.48, .06, .05, .055], [.56, .046, .045, .05]], 22), 20, (a, y) => { const c = Math.cos(a), rib = y > .07 && y < .38 ? .055 * Math.sin(y * 105 + Math.abs(Math.sin(a)) * 2.4) * (1 - Math.max(0, c) ** 8) : 0, spine = c < -.93 ? .13 + .07 * Math.sin(y * 95) : 0, dent = c > .95 ? -.1 : 0; return rib + spine + dent; }), ...[-1, 1].map(s => { const g = tube(smooth([[-.05, .02, .02, .02], [0, .06, .055, .055], [.05, .045, .045, .045], [.075, .015, .015, .015]], 6), 9); g.translate(s * .172, .4, 0); return g; })]),
  head: () => join([tube(smooth([[-.03, .04, .045, .05], [.03, .052, .06, .07, .015], [.07, .064, .075, .085, .015], [.13, .078, .08, .1], [.19, .076, .074, .1], [.235, .05, .05, .07], [.255, .012, .012, .02]], 13), 14, (a, y) => { const c = Math.cos(a), s = Math.abs(Math.sin(a)); return c > .3 && y > .11 && y < .16 && s > .25 && s < .75 ? -.26 : c > .6 && y > .02 && y < .075 ? -.4 : 0; }), ...[0, 1, 2, 3, 4].map(i => { const g = new T.ConeGeometry(.007, .034, 4); g.rotateX(i % 2 ? 0 : Math.PI); g.translate((i - 2) * .015, i % 2 ? .034 : .064, .068 - Math.abs(i - 2) * .006); return g; })]),
  armU: () => tube(smooth([[.03, .03, .03, .03], [-.03, .05, .05, .046], [-.13, .04, .047, .042], [-.24, .031, .032, .032], [-.31, .036, .034, .038], [-.335, .015, .015, .015]], 11), 10, (a, y) => .1 * Math.max(0, Math.cos(a)) * Math.exp(-(((y + .13) / .06) ** 2))),
  armF: () => join([tube(smooth([[.02, .028, .028, .032], [-.05, .038, .04, .036], [-.14, .03, .032, .029], [-.26, .019, .023, .022], [-.32, .026, .034, .03], [-.36, .012, .016, .016]], 11), 10)]),
  claw: () => tube(smooth([[-.28, .008, .02, .02], [-.36, .009, .03, .024, .01], [-.5, .007, .034, .018, .02], [-.64, .005, .02, .012, .045], [-.74, .001, .002, .002, .085]], 9), 6),
  thigh: () => tube(smooth([[.05, .04, .04, .05], [-.03, .072, .07, .08], [-.15, .06, .068, .062], [-.32, .042, .045, .045], [-.42, .046, .05, .042], [-.46, .02, .02, .02]], 12), 10),
  shin: () => join([tube(smooth([[.02, .034, .036, .034], [-.08, .042, .035, .058], [-.18, .035, .031, .048], [-.32, .022, .024, .026], [-.4, .028, .028, .04], [-.445, .026, .028, .046]], 11), 10), (() => { const g = tube(smooth([[0, .03, .02, .02], [.09, .04, .026, .012], [.17, .042, .016, .01], [.21, .02, .006, .006]], 7), 9); g.rotateX(Math.PI / 2); g.translate(0, -.435, -.02); return g; })()]),
  helm: () => { const g = tube([[-.06, .125, .13, .13], [.0, .13, .14, .135], [.1, .132, .142, .137], [.2, .128, .138, .133], [.27, .12, .128, .125], [.275, .04, .04, .04]], 16, (a, y) => y > .06 && y < .14 && Math.abs(Math.sin(a)) < .75 && Math.cos(a) > 0 ? -.3 : 0); return g; },
  spine: () => join([0, 1, 2, 3, 4].flatMap(i => [-1, 1].map(s => { const g = new T.ConeGeometry(.014, .2 + .09 * Math.sin(i * 1.1 + .6), 5); g.translate(0, .1, 0); g.rotateX(-1.25 - i * .06); g.rotateY(s * .38); g.translate(s * .035, .1 + i * .075, -.09); return g; }))),
  crown: () => join([0, 1, 2, 3, 4, 5, 6].map(i => { const a = (i - 3) * .42, g = new T.ConeGeometry(.017, .46 - Math.abs(i - 3) * .05, 5); g.translate(0, .23, 0); g.rotateZ(-a); g.translate(Math.sin(a) * .06, .2 + Math.cos(a) * .035, -.02); return g; })),
  // 伪人的手，割下来接在她身上的那只
  hand: () => join([tube(smooth([[-.33, .02, .024, .024], [-.38, .026, .04, .036], [-.43, .02, .042, .04], [-.45, .01, .03, .03]], 6), 8), ...[0, 1, 2, 3].map(i => { const g = tube(smooth([[0, .009, .009, .009], [-.09, .008, .008, .008], [-.2 + .02 * Math.abs(i - 1.5), .004, .004, .004]], 5), 6); g.rotateX((i - 1.5) * .11); g.translate(0, -.44, (i - 1.5) * .021); return g; })]),
  eyes: () => join([-1, 1].map(s => { const g = new T.IcosahedronGeometry(.011, 0), q = new T.BufferGeometry(); q.setAttribute('position', g.attributes.position); q.setAttribute('normal', g.attributes.normal); q.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i)); q.translate(s * .032, .135, .068); return q; })),
};
// 骨架：部件、父、接点、碰撞胶囊（中心高, 半长, 半径, 质量）
const PART = [['pelvis', 'pelvis', null, [0, 0, 0], [.02, .03, .1, 11]], ['chest', 'chest', 'pelvis', [0, .15, 0], [.24, .12, .115, 18]], ['head', 'head', 'chest', [0, .55, .015], [.12, .05, .08, 5]],
  ...[['L', 1], ['R', -1]].flatMap(([s, x]) => [['armU' + s, 'armU', 'chest', [x * .182, .4, 0], [-.15, .11, .042, 2.2]], ['armF' + s, 'armF', 'armU' + s, [0, -.31, 0], [-.3, .24, .03, 2]], ['thigh' + s, 'thigh', 'pelvis', [x * .082, -.04, 0], [-.2, .15, .06, 7]], ['shin' + s, 'shin', 'thigh' + s, [0, -.42, 0], [-.2, .17, .042, 4]]])];
// ---- 九种怪。w 宽度倍数（部件自己的缩放，不影响子部件），sh 肩宽倍数，poise 要累积多少伤害才会被打断
const W1 = [1, 1, 1], wide = k => [k, 1, k];
const TYPE = {
  runner: { name: '剥皮人', hp: 2, s: [.98, 1.13], sp: 6.8, dmg: 11, range: 4, wind: .4, leap: .2, tint: 0, heal: 2, r: .3 },
  hound: { name: '爬行者', hp: 1, s: [.84, .92], sp: 8.2, dmg: 7, range: 4.4, wind: .42, frail: 1, leap: .3, tint: .35, heal: 1, r: .3 },
  spit: { name: '掷骨者', hp: 2, s: [1, 1.08], sp: 5.6, dmg: 11, wind: .62, tint: .8, prop: 'spine', heal: 3, r: .3 },
  // 铁桶：全身包铁，打在铁上只吃两成。眼睛长在随机一块铁上，打爆就崩掉那块，从露肉的方位砍才吃满
  brute: { name: '铁桶', hp: 12, s: [1.3, 1.4], sp: 4.5, dmg: 28, range: 3.1, wind: .8, poise: 7, tint: .1, sh: 1.65, heal: 9, r: .6, w: { chest: wide(1.75), pelvis: wide(1.75), armU: wide(1.9), armF: wide(1.9), claw: [2.6, .9, 1.9], thigh: wide(1.5), shin: wide(1.4), head: [.9, .9, .9] } },
  elite: { name: '钩冠', hp: 24, s: [1.44, 1.48], sp: 5.2, dmg: 18, range: 0, wind: .8, leap: .22, poise: 14, tint: 2, prop: 'crown', sh: 1.1, heal: 25, r: .45, w: { claw: [1.4, 1.35, 1.4], eyes: [1.35, 1.02, 1.25] } },
  // 伪现实的三种，都不走普通怪的路子
  doll: { name: '伪人', fig: 'husk', cry: 'spit', hp: 4, s: [1.0, 1.06], sp: 10.5, dmg: 18, range: 2.9, wind: .6, leap: .22, tint: 0, heal: 4, r: .3, stand: 1 },
  shade: { name: '闪影', fig: 'wraith', cry: 'hound', hp: 2, s: [1.18, 1.32], sp: 0, dmg: 12, range: 3.9, wind: .5, leap: .16, tint: 5, heal: 3, r: .28, stand: 1, dry: 1, burst: 1 },
  // 裹尸人：整个人被皮勒紧，霰弹和冲刺都弹开，只有刀割得动；割开之后里面的东西掉出来
  wrap: { name: '裹尸人', fig: 'wrap', cry: 'brute', hp: 7, s: [1.08, 1.16], sp: 3.8, dmg: 20, range: 3.3, wind: .75, leap: .24, tint: 3, heal: 8, r: .38, stand: 1, burst: 1, skin: 1, spill: 3, poise: 5 },
  // 连体人：好几节躯干长在一起，用很多手爬。每一节都是一只，断在哪里，后面那截就自己继续爬
  chain: { name: '连体人', fig: 'seg', cry: 'hound', hp: 3, s: [1.0, 1.0], sp: 7.6, dmg: 13, range: 4.2, wind: .55, leap: .28, tint: 0, heal: 2, r: .4, stand: 1, links: 5 },
  // 门：不动，隔几秒推一只怪出来
  door: { name: '门', cry: 'spit', hp: 12, s: [1, 1], sp: 0, dmg: 0, range: 0, wind: 9, tint: 0, heal: 14, r: .6, stand: 1, burst: 1, dry: 1, hull: 1, poise: 1e9 },
  // 眼群：没有身体，刀砍过去只会闭眼。霰弹和打回去的骨矛才伤得到
  gaze: { name: '眼群', cry: 'spit', hp: 8, s: [1, 1.15], sp: 5, dmg: 15, wind: 1.15, tint: 0, heal: 8, r: .55, burst: 1, stand: 1, ghost: 1 },
  // 嘴：闭着刀枪不入，张嘴要咬的时候往喉咙里开枪。弹反会把它卡在张开的样子
  maw: { name: '嘴', cry: 'brute', hp: 15, s: [1, 1.1], sp: 4.4, dmg: 26, range: 5.6, wind: 1.05, leap: .34, tint: 0, heal: 10, r: .7, stand: 1, burst: 1, lips: 1, poise: 1e9 },
  // 祷告的人：站着举手，不还手
  mage: { name: '祷告的人', fig: 'husk', cry: 'spit', hp: 3, s: [1.02, 1.1], sp: 0, dmg: 0, range: 0, wind: 9, tint: 0, heal: 3, r: .32, stand: 1 },
  // 偷肉贼：背着一块肉跑，不打人
  thief: { name: '偷肉贼', fig: 'husk', cry: 'spit', hp: 5, s: [.94, .98], sp: 7, dmg: 0, range: 0, wind: 9, tint: 0, heal: 10, r: .3, stand: 1 },
  // 注视者：不动、不攻击，只是看着。看满 WATCH 秒人就没了
  watch: { name: '注视者', fig: 'husk', cry: 'elite', hp: 7, s: [1.4, 1.4], sp: 0, dmg: 0, range: 0, wind: 9, tint: 4, heal: 30, r: .4, stand: 1, burst: 1 },
};
export const WATCH = 24;
const ON = { helm: 'head', crown: 'head', spine: 'chest' };
const IDX = Object.fromEntries(PART.map((p, i) => [p[0], i]));
// 姿势：0 骨盆高 1 骨盆前倾 2 胸前倾 3 胸转 4 头俯仰 5-8 左上臂x z 右上臂x z 9-10 左右肘 11-12 左右髋 13-14 左右膝
const N = 15, POSE = {
  kneel: [-.41, .02, -.06, 0, -.55, -2.55, .35, -2.55, -.35, -.35, -.35, -.02, .06, 1.48, 1.42], // 双膝跪地，两手举过头
  wind: [-.2, .1, -.35, .25, -.3, -2.5, .5, -2.3, -.35, -1.5, -1.3, -.9, .25, 1.3, .75], leap: [-.12, .5, .75, -.2, -.8, -1.5, .2, -1.7, -.15, -.15, -.1, -1.25, .8, .7, .5], rest: [-.16, .45, .75, .1, -.2, -.35, .25, -.2, -.3, -.4, -.5, -.6, .1, .8, .7],
  aim: [-.05, -.1, -.3, -.6, -.1, -.9, .3, -2.7, -.5, -.3, -1.4, -.5, .4, .4, .5], smash: [-.32, .6, .95, 0, -.9, -1.0, .1, -1.0, -.1, -.1, -.1, -.95, .3, 1.2, .9],
  crouch: [-.5, .95, .1, 0, -1.0, -1.1, .5, -1.1, -.5, -1.5, -1.5, -1.5, -1.5, 2.2, 2.2], pounce: [-.2, 1.15, .1, 0, -1.2, -2.7, .25, -2.7, -.25, -.1, -.1, .5, .35, .3, .4],
  // 注视者站着；伪人扑上来时两手直伸
  stare: [0, 0, .02, 0, .10, -.02, .06, -.02, -.06, -.05, -.05, 0, 0, .02, .02], grab: [-.07, .16, .12, 0, -.2, -1.62, .10, -1.62, -.10, -.04, -.04, -.55, .35, .7, .3],
  pray: [0, -.04, -.12, 0, -.45, -2.75, .42, -2.75, -.42, -.25, -.25, 0, 0, .02, .02],
  hurt: [-.08, -.35, -.7, .5, .55, .5, 1.1, -.6, -1.0, -.6, -.9, -.3, .35, .6, .5], fall: [.02, .1, .2, 0, .4, -2.6, .5, -2.7, -.5, -.4, -.3, -.5, -.1, .9, .6],
};
// 裹尸人：手臂永远绑在身上，只能弯腰、甩头、整个人撞过来
const BOUND = { wind: [-.16, -.25, -.30, .2, .5, 0, .6, 0, -.6, 0, 0, -.5, .1, .6, .3], leap: [-.05, .65, .45, 0, -.6, 0, .6, 0, -.6, 0, 0, -.5, .5, .4, .6], rest: [-.22, .5, .35, 0, -.2, 0, .6, 0, -.6, 0, 0, -.5, -.3, .8, .7], hurt: [-.1, -.3, -.45, .5, .6, 0, .6, 0, -.6, 0, 0, -.2, .3, .5, .4] };
// 闪影每次出现换一个姿势，都是人摆不出来或不该停在那里的样子
const TWIST = [
  [0, .02, .10, 0, .35, .02, .05, .02, -.05, -.02, -.02, 0, 0, .02, .02], [-.42, .75, .55, .25, -1.25, -.55, .45, -.75, -.35, -.35, -.25, -1.35, -1.15, 2.0, 1.9], [-.03, -.45, -.95, 0, 1.0, .35, .25, .35, -.25, -.1, -.1, .12, -.18, .15, .35],
  [0, .05, .15, .9, .1, -2.95, .12, -2.95, -.12, -.05, -.05, 0, .05, .02, .05], [-.10, .15, .35, -.55, .2, -.25, 1.25, -.1, -.25, -1.9, -.1, -.25, .20, .45, .15], [-.55, 1.25, .25, 0, -1.5, -1.45, .55, -1.45, -.55, -.15, -.15, -1.0, -1.35, 1.75, 2.1],
];
// 出怪走一条快钟：头 40 秒照旧，之后每过 1 秒算 1.35 秒。种类、数量、间隔、注视者都看它；怪自己的速度、出手快慢和同时出手的只数仍看真实时间。
// eliteAt、watchAt、oddAt 和 choose 里的秒数都是快钟的秒
export const beat = t => t < 40 ? t : 40 + (t - 40) * 1.35;
export class Foes {
  constructor(scene, world, gore, play, on) {
    Object.assign(this, { world, gore, play, on }); this.list = []; this.slots = Array(SLOTS).fill(null); this.rag = []; this.spawnT = 0; this.rage = 0; this.calm = 0; this.eliteAt = 300; this.watchAt = 340; const flesh = surface('flesh'), bone = surface('bone'), iron = surface('iron'); this.mesh = {}; this.fig = { husk: new Figures(scene, 'husk', 13), wraith: new Figures(scene, 'wraith', 7), wrap: new Figures(scene, 'wrap', 4), seg: new Figures(scene, 'seg', 12) }; this.doors = new Doors(scene); this.maws = new Maws(scene); this.iron = new Iron(scene, world); this.oddAt = { wrap: 265, chain: 410, door: 450, rite: 365, maw: 490 }; this.fx = on.fx;
    const per = {}; for (const p of PART) per[p[1]] = (per[p[1]] || 0) + 1; per.claw = 2; per.eyes = per.helm = per.spine = per.crown = 1; this.per = per;
    for (const k in GEO) { if (k === 'hand') continue; const g = GEO[k](), n = SLOTS * per[k], m = new T.InstancedMesh(g, k === 'eyes' ? new T.MeshBasicMaterial() : k === 'claw' || k === 'spine' ? bone : k === 'helm' || k === 'crown' ? iron : flesh, n); m.instanceMatrix.array.fill(0); m.instanceMatrix.setUsage(T.DynamicDrawUsage); g.setAttribute('wasI', new T.InstancedBufferAttribute(new Float32Array(n * 16), 16).setUsage(T.DynamicDrawUsage)); m.frustumCulled = false; m.castShadow = k !== 'eyes'; m.receiveShadow = true; for (let i = 0; i < n; i++) m.setColorAt(i, new T.Color(0, 0, 0)); scene.add(m); this.mesh[k] = m; }
    this.root = new T.Object3D(); this.node = {}; const seen = {}; this.sub = PART.map(([n, k, par, at]) => { const o = this.node[n] = new T.Object3D(); o.position.fromArray(at); (par ? this.node[par] : this.root).add(o); return seen[k] = (seen[k] ?? -1) + 1; });
    this.o = new T.Object3D(); this.pose = new Float64Array(N); this.S = new T.Matrix4(); this.c = new T.Color();
    // 骨矛
    this.spears = []; const sg = tube([[-.55, .003, .003, .003], [-.3, .02, .02, .02], [.1, .026, .026, .026], [.4, .018, .018, .018], [.75, .002, .002, .002]], 8); sg.rotateX(Math.PI / 2); this.sm = new T.InstancedMesh(sg, bone.clone(), 32); this.sm.material.onBeforeCompile = bone.onBeforeCompile; this.sm.material.customProgramCacheKey = () => 'bone'; this.sm.count = 0; this.sm.frustumCulled = false; this.sm.castShadow = true; scene.add(this.sm);
    // 眼群的视线：蓄力时一根细线，射出时变粗
    { const g = new T.CylinderGeometry(1, 1, 1, 8, 1, true); g.rotateX(Math.PI / 2); g.translate(0, 0, .5); this.ray = new T.InstancedMesh(g, new T.MeshBasicMaterial({ transparent: true, blending: T.AdditiveBlending, depthWrite: false, fog: false }), 20); for (let i = 0; i < 20; i++) this.ray.setColorAt(i, new T.Color(0)); this.ray.count = 0; this.ray.frustumCulled = false; scene.add(this.ray); } this.eyes = new Eyes(scene);
  }
  get bodies() { return Object.entries(this.mesh).filter(([k]) => k !== 'eyes').map(([, mesh]) => ({ mesh, inst: true })).concat(Object.values(this.fig).flatMap(f => f.all), this.iron.bodies); }
  spawn(P, t, kind = this.choose(beat(t))) {
    const slot = this.slots.indexOf(null); if (slot < 0) return; const p = this.world.dropPoint(P.x); if (!p) return; const K = TYPE[kind], F = K.fig && this.fig[K.fig];
    if (F && !F.free.length) { const o = this.slots.filter(s => s && s.body3 && s.dead !== undefined && s.K.fig === K.fig).sort((a, b) => b.dead - a.dead)[0]; if (!o) return; if (o.body) { this.world.phys.drop(o.body); o.body = null; this.rag.splice(this.rag.indexOf(o), 1); } this.slots[o.slot] = null; this.blank(o); }
    const e = { slot, kind, K, x: V(p.x, 5.2, p.z), v: V(), vy: 0, face: Math.atan2(P.x.x - p.x, P.x.z - p.z), st: 'fall', t: 0, hp: K.frail ? 1 : Math.round(K.hp * (1 + Math.max(0, t - 180) / 340)), poise: K.poise || 0, ph: rnd(0, 6), s: rnd(...K.s), sp: K.sp * (.72 + .28 * this.rage) * (1 + Math.min(.4, t * .00065)) * rnd(.9, 1.1), p: Float64Array.from(POSE.fall), lean: rnd(-.2, .2), fresh: true, wind: Math.max(K.wind * .62, K.wind - t * .0004) * (1.75 - .75 * this.rage), cool: rnd(0, .4) + (1 - this.rage) * rnd(.8, 1.8), flash: 0, jit: 0, glow: 0, M: PART.map(() => new T.Matrix4()) };
    if (K.stand) { e.x.y = 0; e.st = 'run'; e.hop = .4; e.at = e.x.clone(); if (kind === 'doll') { e.lean = 0; e.tilt = rnd(.2, .5) * (Math.random() < .5 ? -1 : 1); } }
    e.hp0 = e.hp; e.age = 0; if (K.hull) { e.door = this.doors.take(e); if (!e.door) return; e.pushT = 1.6; } if (K.lips) { e.maw = this.maws.take(); if (!e.maw) return; e.gape = 0; } this.slots[slot] = e; this.blank(e); if (F) e.body3 = F.take(); this.list.push(e); if (kind === 'brute') this.iron.wear(e); if (kind === 'brute' || kind === 'elite') this.spotNew(e); if (kind === 'elite') { this.on.say('精英　' + K.name); } this.play('cry', K.cry || kind, 'come', e.x); return e;
  }
  // 她（镜头）看得到吗：镜头在她身后约两米半，左右各看 45 度左右
  seen(e, P) { const s = Math.sin(P.yaw), c = Math.cos(P.yaw), dx = e.x.x - P.x.x + s * 2.4, dz = e.x.z - P.x.z + c * 2.4; return Math.abs(wrap(Math.atan2(dx, dz) - P.yaw)) < .78; }
  // 把周围的怪震开、打懵。铁桶和精英只退半步
  shove(x, r, power, daze) { for (const e of this.list) { if (e.K.hull || e.K.boss || e.lead) continue; const dx = e.x.x - x.x, dz = e.x.z - x.z, d = Math.hypot(dx, dz) || 1; if (d > r || e.st === 'fall' || e.K.ghost || e.kind === 'watch') continue; const k = (1.15 - d / r) * power * (e.K.poise ? .3 : 1); if (!e.K.poise) { e.st = 'hurt'; e.t = -daze; e.x.y = Math.max(0, e.x.y); } e.v.set(dx / d * k, 0, dz / d * k); e.cool = Math.max(e.cool, .5); } }
  // 厅里的危险对怪也有效：火烧、冰冻、血让它们发狂
  suffer(dt, hz) { for (const e of [...this.list]) { if (e.K.hull || e.K.boss || e.st === 'fall' || e.kind === 'watch') continue; const z = hz.at(e.x), id = z?.on ? z.id : ''; e.mad = id === 'blood' ? .3 : Math.max(0, (e.mad || 0) - dt); e.ice = id === 'cold' ? Math.min(1.6, (e.ice || 0) + dt / 1.5) : Math.max(0, (e.ice || 0) - dt / 1.2); if (id !== 'fire') continue; e.burn = (e.burn || 0) + dt; if (Math.random() < dt * 14) this.gore.spray(V(e.x.x, .3 + Math.random() * 1.3 * e.s, e.x.z), V(0, 1, 0), 3, 3, .5, 1); if (e.burn > .28) { e.burn = 0; e.flash = .6; if ((e.hp -= 1) <= 0) this.hit(e, 9, V(Math.random() - .5, 0, Math.random() - .5).normalize(), false, true, 'burn'); } } }
  // 霰弹打断蓄力：不管多大块头，都僵住一秒多
  snap(e) { if (e.K.lips && !(e.gape > OPEN)) return; if (e.warn) e.warn.t = 1e9; e.st = 'hurt'; e.t = -.9; e.poise = e.K.poise || 0; e.cool = Math.max(e.cool, 1); }
  // 在指定的地方放一只；从名单里直接拿走一只（没有尸体、不算击杀）
  put(kind, x, z) { for (let i = 0; i < 8; i++) { const e = this.spawn(this.P, this.T, kind); if (!e) continue; e.x.set(x, 0, z); this.world.collide(e.x, e.K.r + .1); e.st = 'run'; e.vy = 0; e.fresh = true; return e; } return null; }
  take(e) { const i = this.list.indexOf(e); if (i < 0) return; this.list.splice(i, 1); this.slots[e.slot] = null; this.blank(e); e.dead = 0; }
  // 出手前四分之一秒：手上一闪、一声响。下砸和钩冠的每一招都有，听到就能弹
  cue(e) { if (e.told) return; e.told = true; const m = e.M[IDX.armFR].elements; this.fx.add(STAR, V(m[12] - m[4] * .55, m[13] - m[5] * .55, m[14] - m[6] * .55), 1.05, .15); this.play('tell', false); }
  // 钩冠：慢慢逼近，一次只出一招，每招前面停得清楚，打完都要喘。站远了才冲一次；隔一阵跪下来生小的。
  // 平时身上皮厚（只吃四成），眼睛被打爆、跪着、喘气的时候才吃满；处决一次掉四成血
  plot(e, d) {
    const slow = 1.3 - .3 * this.rage, go = (m, w) => { e.st = 'wind'; e.t = 0; e.move = m; e.wind = w * slow; e.left = m === 'cut' ? 2 : 1; e.told = false; this.play('cry', 'elite', 'wind', e.x); };
    if (!e.ward && (e.callT ??= 3) <= 0 && e.kids.length < 5 && this.list.length < LIVE - 3) { e.callT = 9.5; return go('call', .45); } if (e.cool > 0 || this.calm > 0) return;
    if (d < 3.5) return go(Math.random() < .5 ? 'slam' : 'cut', e.move === 'slam' ? .7 : .78); if (d > 6.5 && d < 14 && (e.rushT || 0) <= 0) { e.rushT = 7; go('rush', .8); }
  }
  move(e, P) { const p = this.world.dropPoint(P); if (!p) return; e.x.set(p.x, 0, p.z); e.fresh = true; e.gone = 0; }
  count(k) { let n = 0; for (const e of this.list) if (e.kind === k) n++; return n; }
  // 一局十分钟，大约每四十秒多认识一种：25 爬行者、60 掷骨者、100 闪影、140 铁桶、185 伪人、225 眼群、265 裹尸人、300 精英、340 注视者、365 祷告、410 连体人、450 门、490 嘴，600 是 boss
  choose(t) {
    if (t >= this.eliteAt && this.count('elite') < 1 + (t / 450 | 0)) { this.eliteAt = t + 70; return 'elite'; } const r = Math.random(), o = Math.random();
    if (t > 100 && o < .09 && this.count('shade') < 1 + t / 200) return 'shade'; if (t > 225 && o > .93 && this.count('gaze') < Math.min(4, t / 170)) return 'gaze'; if (t > 185 && o > .87 && o < .94 && this.count('doll') < Math.min(4, t / 170)) return 'doll';
    if (t > 140 && r < .11 && this.count('brute') < t / 150) return 'brute'; if (t > 60 && r < .27 && this.count('spit') < 1 + t / 130) return 'spit'; if (t > 25 && r < .3 + Math.min(.25, t / 1400) && this.count('hound') < 2 + t / 50) return 'hound'; return 'runner';
  }
  shut(e) { return !!e.K.lips && !(e.gape > OPEN); } // 嘴闭着：打上去不出血
  clear() { this.bred = false; this.iron.clear(); this.maws.clear(); this.oddAt = { wrap: 265, chain: 410, door: 450, rite: 365, maw: 490 }; for (const e of this.list) { if (e.door) this.doors.give(e.door); if (e.maw) this.maws.give(e.maw); } this.rage = 0; this.calm = 0; this.eliteAt = 300; this.watchAt = 340; this.hold = this.frenzy = 0; this.spears = []; this.sm.count = 0; for (const e of this.rag) this.world.phys.drop(e.body); for (const e of this.slots) if (e?.body3) this.blank(e); this.list = []; this.rag = []; this.slots.fill(null); for (const k in this.mesh) { this.mesh[k].instanceMatrix.array.fill(0); this.mesh[k].instanceMatrix.needsUpdate = true; } this.spawnT = 0; }
  // 人数、间隔、同时出手的人数、速度都随时间涨
  // rage：开局 0（走近、绕圈、一次只有一只出手、前摇长），约两分钟爬到 1
  director(dt, t, P) { const b = beat(t), rage = this.rage = clamp((t - 15) / 385, 0, 1), want = Math.min(CROWD, (2.4 + 29 * (Math.min(b, 660) / 600) ** 1.75) * (1 + .22 * Math.sin(t / 8))); this.calm -= dt; if (this.quiet) return void (this.tokens = this.quiet); /* boss 战时不再自己来怪 */ if (b >= this.watchAt) { this.watchAt = b + WATCH + 75; if (this.spawn(P, t, 'watch')) this.on.say('有人在看你'); } for (const [k, gap, max] of [['wrap', 48, 2], ['chain', 80, 5], ['door', 95, 1], ['maw', 62, 2]]) if (b >= this.oddAt[k] && this.count(k) < max) { this.oddAt[k] = b + gap * (.8 + Math.random() * .5) * Math.max(.6, 1.2 - b / 900); if (k === 'chain') { if (this.train(P, t)) this.on.say('它们长在一起'); } else if (this.spawn(P, t, k) && k === 'door') this.on.say('多了一扇门　砍碎它'); else if (k === 'maw' && this.count(k)) this.on.say('有张嘴饿了'); } if (b >= this.oddAt.rite && !this.list.some(e => e.ward) && !this.count('watch')) { this.oddAt.rite = b + 125; this.rite(P, t); } this.spawnT -= dt; if (this.spawnT <= 0 && this.list.length < want) { for (let i = 0, n = 1 + Math.min(4, b / 150 | 0); i < n && this.list.length < want; i++) this.spawn(P, t); this.spawnT = Math.max(.55, 2.3 - b * .0033); } this.tokens = Math.min(9, 1 + (t / 75 | 0)); }
  // 祷告：一只精英，四个人站在远处替它挡着。人没死光之前什么都伤不到它
  rite(P, t) {
    const lord = this.spawn(P, t, 'elite'); if (!lord) return; const c = this.world.halls[this.world.hallAt(P.x)].c, a0 = Math.random() * 6.28, ward = []; for (let i = 0; i < 4; i++) { const m = this.spawn(P, t, 'mage'); if (!m) break; this.seat(m, P, c, a0 + i * 1.571); m.lord = lord; ward.push(m); } if (!ward.length) return; lord.ward = ward; this.on.say('四个人在替它挡着', '先杀光他们，它才会受伤', 4);
  }
  seat(m, P, c = this.world.halls[this.world.hallAt(P.x)].c, a = Math.random() * 6.28) { const r = rnd(8.5, 11); m.x.set(clamp(P.x.x + Math.sin(a) * r, c[0] - 19, c[0] + 19), 0, clamp(P.x.z + Math.cos(a) * r, c[1] - 19, c[1] + 19)); this.world.collide(m.x, m.K.r + .2); m.fresh = true; m.gone = 0; }
  // 每帧：谁还护着谁
  wards(P, dt) {
    for (const e of [...this.list]) {
      if (e.kind === 'mage') { if (!this.list.includes(e.lord)) { this.hit(e, 999, V(Math.random() - .5, 0, Math.random() - .5).normalize(), true, true, 'gone'); continue; } e.gone = Math.hypot(e.x.x - P.x.x, e.x.z - P.x.z) > 24 ? (e.gone || 0) + dt : 0; if (e.gone > 4) this.seat(e, P); }
      if (!e.ward) continue; e.ward = e.ward.filter(m => this.list.includes(m)); if (e.ward.length) { e.hp = e.hp0; continue; }
      e.ward = null; this.snap(e); e.t = -1.8; e.flash = 1; this.play('split'); this.fx.add(RING, V(e.x.x, .06, e.x.z), 4.2, .6); this.gore.spray(V(e.x.x, 1.6, e.x.z), V(0, .8, 0), 70, 8, .8); this.on.say('没人护着它了', '', 2.5);
    }
  }
  // 一整条连体人：第一节走路，后面每节咬着前一节
  train(P, t) { let lead = null, n = 0; const L = TYPE.chain.links; for (let i = 0; i < L; i++) { const e = this.spawn(P, t, 'chain'); if (!e) break; if (lead) { e.x.set(lead.x.x - Math.sin(lead.face) * .74, 0, lead.x.z - Math.cos(lead.face) * .74); e.face = lead.face; e.lead = lead; e.fresh = true; } lead = e; n++; } return n; }
  // 门：缝里推出一只来
  gate(e, dt, P, t) { e.age += dt; e.flash = Math.max(0, e.flash - dt * 11); e.jit = Math.max(0, e.jit - dt * 5); e.kids = (e.kids || []).filter(k => this.list.includes(k)); if ((e.pushT -= dt) <= 0) { e.pushT = 3.1; if (e.kids.length < 5 && this.list.length < LIVE) { const m = this.spawn(P, t, ['runner', 'hound', 'runner', 'doll', 'shade'][Math.random() * (t > 200 ? 5 : 3) | 0]); if (m) { m.x.set(e.x.x + Math.sin(e.face) * .7, 0, e.x.z + Math.cos(e.face) * .7); m.st = 'rest'; m.t = -.25; m.face = e.face; m.v.set(Math.sin(e.face) * 5, 0, Math.cos(e.face) * 5); m.fresh = true; m.cool = 1; m.p.set(POSE.rest); e.kids.push(m); e.door.push = 1; this.play('knock'); } } } this.doors.pose(e, dt); }
  // 这一下是不是砍在铁上
  tin(e) { return !!e.iron && !this.iron.hits(e, Math.atan2(this.P.x.x - e.x.x, this.P.x.z - e.x.z) - e.face); }
  // 崩掉一块铁：火星、铁皮飞出去，气浪推开旁边的小怪。三次里有一次炸得特别狠，把它们也炸伤
  strip(e, k, dir) {
    if (!e.iron?.on.size) return; k ||= this.iron.pick(e); const big = Math.random() < .34, at = this.iron.pop(e, k, dir, big ? 1.5 : 1); if (!at) return; const a = e.face + PLATES[k][2], o = V(Math.sin(a), .5, Math.cos(a)); this.fx.add(FIRE, at, big ? 2.4 : 1.5, .13, o); this.fx.add(STAR, at, big ? 1.8 : 1.2, .14); this.fx.add(RING, V(at.x, .06, at.z), big ? 6 : 3.6, .7); this.gore.spray(at, o, big ? 130 : 70, big ? 13 : 9, .8, 1); this.gore.spray(at, o, big ? 80 : 45, 7, .6); this.play('clang'); this.play(big ? 'slam' : 'split'); this.world.phys.blast(at, big ? 4.5 : 3, big ? 8 : 5); this.on.quake(big ? 2 : 6);
    for (const m of [...this.list]) { if (m === e || m.K.boss || m.K.hull || m.K.poise || m.st === 'fall') continue; const x = m.x.x - at.x, z = m.x.z - at.z, d = Math.hypot(x, z) || 1; if (d > (big ? 4 : 2.6)) continue; if (big) this.hit(m, 3, V(x / d, 0, z / d), true, true, 'burst'); else { m.st = 'hurt'; m.t = -.3; m.v.set(x / d * 12, 0, z / d * 12); } } }
  // 砍在眼群上：只会一起闭眼，什么也没砍到
  graze(e) { if (!(e.shut > 0)) this.on.miss(e); e.shut = .45; }
  hit(e, dmg, dir, heavy, pierce = false, by = '') {
    if (!this.list.includes(e)) return false; /* 同一下里已经被别的东西打死了：不能再死一次，否则会多一具尸体、误删一只活的 */
    if (e.ward?.length && by !== 'gone') { e.jit = .6; this.by = ''; this.on.guarded(e, dir); return false; }
    this.by = by; /* 谁杀的：knife 刀 dash 冲刺 gun 霰弹 exec 处决 bleed 流血 */
    if (e.K.skin && dmg < 50 && by !== 'knife' && by !== 'exec' && by !== 'bleed' && by !== 'burn') { e.jit = 1; this.on.bounce(e, by, dir); return false; }
    if (e.K.lips && dmg < 50 && by !== 'burn' && !(by === 'gun' && e.gape > OPEN)) { e.jit = 1; this.maws.clack(e.maw, dir, by === 'gun' ? 1.6 : 1); this.play('knock'); this.gore.spray(V(e.x.x - dir.x * .5, 1.35, e.x.z - dir.z * .5), V(-dir.x * .6, .3, -dir.z * .6), 7, 4, .7, 1); this.on.bounce(e, by, dir); return false; }
    if (e.K.ghost && !pierce) { this.graze(e); return false; }
    if (e.ice >= 1 && e.kind !== 'watch') { dmg = 99; this.play('ring'); this.gore.spray(V(e.x.x, 1.1 * e.s, e.x.z), V(dir.x, .5, dir.z), 40, 7, .9, 1); } /* 冻硬的一碰就碎 */
    const tin = by !== 'exec' && by !== 'burn' && dmg < 50 && this.tin(e); if (tin) { dmg *= .2; this.play('thud'); }
    if (e.K.hull) this.play('knock'); e.hp -= e.K.frail ? 9 : dmg * (e.soak ?? 1); /* 爬行者一刀必死，刀再钝也一样 */ const y = e.K === TYPE.hound ? .55 : 1.15 * e.s, at = V(e.x.x, e.x.y + y, e.x.z), dead = e.hp <= 0; e.flash = 1; e.jit = 1; e.onhit?.(dmg, dir, by); if (e.maw) { this.maws.wound(e.maw, dir, Math.max(0, e.hp / e.hp0), by === 'gun'); if (by === 'gun') { const c = V(e.x.x, 1.35, e.x.z); this.gore.spray(c, V(-dir.x * .7, .35, -dir.z * .7), 70, 8, .55); this.play('split'); } }
    this.gore.spray(at, V(dir.x, .3, dir.z), dead ? 60 : 20, dead ? 10 : 8, .5, e.K.dry || tin ? 1 : 0); if (e.kind === 'watch') { this.on.quake(3); if (e.hp > 0 && !e.fled) { e.fled = true; this.move(e, this.at); } } if (!e.K.dry && !tin) this.fx.add(SHEET, at, dead ? 1.4 : .9, dead ? .34 : .24, V(dir.x, .12, dir.z)); this.play('cry', e.K.cry || e.kind, dead ? 'die' : 'hurt', e.x); if (dead) { if (e.kind === 'elite' && e.kids) for (const k of e.kids) this.hit(k, 999, V(Math.random() - .5, 0, Math.random() - .5).normalize(), true, true, 'gone'); this.by = by; if (!e.K.dry) this.fx.add(MIST, at, 1.1, .5, V(dir.x, .2, dir.z)); this.die(e, dir, heavy); return true; }
    // 大块头不会被轻刀打断，要累积够伤害；蓄力到后半段的普通怪，轻刀也拦不住
    if (e.spot && this.pierce(e, dmg, dir, heavy, by)) return false;
    if (e.K.poise) { e.poise -= dmg * (heavy ? 1.6 : 1); if (e.poise > 0) { e.v.x += dir.x * 1.5; e.v.z += dir.z * 1.5; return false; } e.poise = e.K.poise; } else if (e.lead) { e.flash = 1; return false; } else if (e.st === 'wind' && e.t > e.wind * .6 && !heavy) return false;
    if (e.exec) return false; e.st = 'hurt'; e.t = 0; e.v.set(dir.x, 0, dir.z).multiplyScalar(heavy ? 15 : 9.5); return false;
  }
  // 弱点：铁桶和精英身上睁着一只眼睛（正面、两侧或背后），蓄力时瞪到最大。从那个方位砍中或打中，几下就爆，爆了可以处决
  pierce(e, dmg, dir, heavy, by) {
    const S = e.spot; if (S.shut > 0 || by !== 'knife' && by !== 'gun') return false; const P = this.P.x; if (Math.abs(wrap(Math.atan2(P.x - e.x.x, P.z - e.x.z) - e.face - S.a)) > .8) return false; const at = this.spotAt(e); S.hp -= by === 'gun' || heavy ? 2 : 1; S.pop = 1; this.gore.spray(at, V(-dir.x * .6, .5, -dir.z * .6), 30, 7, .7); this.play('pull'); if (S.hp > 0) return false;
    S.shut = e.kind === 'elite' ? 4.5 : e.iron ? 3 : 7; if (S.plate) this.strip(e, S.plate, dir); if (e.warn) e.warn.t = 1e9; e.st = 'hurt'; e.t = -2.2; e.v.set(0, 0, 0); e.poise = e.K.poise; e.cool = 1.5; this.on.crack(e, at, dir); return true;
  }
  spotNew(e) { if (e.iron) { if (!e.iron.on.size) { e.spot = null; return; } const k = this.iron.pick(e); e.spot = { a: PLATES[k][2], hp: 3, shut: 0, pop: 0, plate: k }; return; } const L = [0, 1.25, -1.25, 1.25, -1.25, Math.PI], a = L[Math.random() * L.length | 0]; e.spot = { a, hp: e.kind === 'elite' ? 4 : 3, shut: 0, pop: 0, y: a === 0 || a > 3 ? .16 : .20, r: a === 0 || a > 3 ? .24 : .19 }; }
  spotAt(e) { if (e.spot.plate) return V(...PLATES[e.spot.plate][3]).applyMatrix4(e.M[PLATES[e.spot.plate][1]]); const S = e.spot, m = e.M[1].elements, q = e.face + S.a, r = S.r * e.s * (e.K.sh || 1); return V(m[12] + m[4] * S.y + Math.sin(q) * r, m[13] + m[5] * S.y, m[14] + m[6] * S.y + Math.cos(q) * r); }
  // 弹反的瞬间把飞来的骨矛打回去
  parry(P, aim) { let n = 0; for (const s of this.spears) { if (s.mine) continue; const dx = s.x.x - P.x.x, dz = s.x.z - P.x.z, d = Math.hypot(dx, dz); if (d > 3) continue; /* 和近身一样，哪个方向来的都弹得开 */ const e = this.list.includes(s.from) ? s.from : null, a = e ? Math.atan2(e.x.x - s.x.x, e.x.z - s.x.z) : aim, h = e ? (e.x.y + 1.1 - s.x.y) / Math.max(1, Math.hypot(e.x.x - s.x.x, e.x.z - s.x.z)) : 0; s.mine = true; s.t = 0; s.v.set(Math.sin(a) * 46, h * 46, Math.cos(a) * 46); this.fx.add(STAR, s.x, .8, .12); this.gore.spray(s.x, V(Math.sin(a) * .5, .6, Math.cos(a) * .5), 40, 8, .7, 1); n++; } return n; }
  die(e, dir, heavy) {
    if (e.K.onDie) return e.K.onDie(e, dir, heavy); if (e.iron) { this.pack(e); for (const k of [...e.iron.on]) this.iron.pop(e, k, dir, .8 + Math.random() * .6); this.iron.free(e); this.play('clang'); } if (e.door) { this.doors.give(e.door); e.door = null; for (let i = 0; i < 7; i++) this.gore.spray(V(e.x.x, .3 + i * .3, e.x.z), V(dir.x * .7, .4, dir.z * .7), 16, 8, .8, 1); this.play('gate'); }
    if (e.maw) { this.maws.burst(e, dir); e.maw = null; const c = V(e.x.x, 1.4, e.x.z); this.gore.spray(c, V(dir.x * .5, .5, dir.z * .5), 90, 9, .9); this.gore.spray(c, V(-dir.x * .4, .6, -dir.z * .4), 120, 9, .8); this.play('exec'); }
    if (e.K.spill) for (let i = 0; i < e.K.spill; i++) { const h = this.spawn(this.P, this.T, 'hound'); if (!h) break; const a = i / e.K.spill * 6.283 + e.face; h.x.set(e.x.x + Math.sin(a) * .5, .7, e.x.z + Math.cos(a) * .5); h.st = 'fall'; h.vy = 3.5; h.v.set(Math.sin(a) * 4, 0, Math.cos(a) * 4); h.cool = .9 + i * .3; h.fresh = true; }
    if (e.K.burst) { // 没有尸体：眼睛炸成一滩，闪影散成雪花
      this.list.splice(this.list.indexOf(e), 1); this.slots[e.slot] = null; this.blank(e); e.dead = 0; const c = V(e.x.x, 1.4, e.x.z); if (!e.K.dry) { this.gore.spray(c, V(dir.x, .3, dir.z), 90, 8, .9); this.fx.add(MIST, c, 1.6, .6); this.gore.mark(e.x.x, e.x.z, 1.1); this.play('split'); } else for (let i = 0; i < 4; i++) this.gore.spray(V(c.x, .4 + i * .45, c.z), V(0, .2, 0), 14, 5, .9, 1); this.on.kill(e); return; }
    this.list.splice(this.list.indexOf(e), 1); const cuts = new Set(), pick = [['chest'], ['head'], ['armUL', 'head'], ['armUR'], ['thighL'], ['chest', 'armUR']]; for (const c of pick[Math.random() * pick.length | 0]) cuts.add(c); if (heavy) { cuts.add('chest'); cuts.add(Math.random() < .5 ? 'head' : 'armUL'); }
    this.pack(e, true); if (e.body3) this.fig[e.K.fig].sever(e.body3, i => cuts.has(PART[i][0])); e.body = this.world.phys.ragdoll(e.M, PART.map(([n, , par, at, c]) => ({ par: par === null ? -1 : IDX[par], at: this.joint(e.K, n, at), c })), e.s, i => cuts.has(PART[i][0]), e.v, dir, heavy ? 15 : 10.5); e.dead = 0; this.rag.push(e); this.play('split'); this.on.kill(e);
    this.gore.mark(e.x.x + dir.x * .6, e.x.z + dir.z * .6, rnd(.5, .95)); if (this.rag.length > RAG) { const o = this.rag.shift(); this.settle(o); this.world.phys.drop(o.body); o.body = null; } const still = this.slots.filter(s => s && s.dead !== undefined && !s.body).sort((a, b) => b.dead - a.dead); while (still.length > SLOTS - LIVE - RAG - 2) { const o = still.shift(); this.slots[o.slot] = null; this.blank(o); }
  }
  blank(e) { if (e.body3) { this.fig[e.K.fig].give(e.body3); e.body3 = null; return; } for (const k in this.mesh) { const m = this.mesh[k], n = this.per[k]; m.instanceMatrix.array.fill(0, e.slot * n * 16, (e.slot + 1) * n * 16); m.instanceMatrix.needsUpdate = true; } }
  settle(e) { e.body.forEach((b, i) => { this.world.phys.copy(b, this.o); this.o.scale.setScalar(e.s); this.o.updateMatrix(); e.M[i].copy(this.o.matrix); }); }
  update(dt, P, t, live, real = dt) {
    this.at = P.x; this.dt = dt; this.maws.update(dt); this.P = P; this.T = t; for (const k in this.fig) this.fig[k].begin(); for (const k in this.mesh) { const m = this.mesh[k], w = m.geometry.attributes.wasI; w.array.set(m.instanceMatrix.array); w.needsUpdate = true; }
    if (live) this.director(dt, t, P); this.wards(P, dt); const W = this.world, L = this.list; let busy = L.filter(e => e.st === 'wind' || e.st === 'leap').length;
    for (const e of [...L]) {
      if (e.K.boss) continue; if (e.K.hull) { this.gate(e, dt, P, t); continue; } e.age += dt; if (e.lead && !L.includes(e.lead)) { e.lead = null; e.st = 'hurt'; e.t = -.25; e.sp *= 1.12; } /* 前面断了：这一节自己当头 */
      // 冻硬了、或者全场都停下来看你的时候：身体定住，只有头还会转
      if ((this.hold > 0 || e.ice >= 1) && e.st !== 'fall') { const to = Math.atan2(P.x.x - e.x.x, P.x.z - e.x.z), g = 1 - Math.exp(-real * 5); e.v.set(0, 0, 0); e.x.y = Math.max(0, e.x.y - real * 6); e.flash = Math.max(0, e.flash - real * 11); e.glow *= 1 - g; if (this.hold > 0) { if (e.st !== 'run' && e.st !== 'hurt') { e.st = 'run'; e.t = 0; if (e.warn) e.warn.t = 1e9; } if (!e.K.fig) e.face += wrap(to - e.face) * g; else e.look = lerp(e.look || 0, clamp(wrap(to - e.face), -1.5, 1.5), g); e.p[4] += (.05 - e.p[4]) * g; } this.pack(e); this.write(e); continue; }
      if (e.kind === 'elite') { e.kids = (e.kids || []).filter(k => L.includes(k)); e.callT = (e.callT ?? 3) - dt; e.rushT = (e.rushT || 0) - dt; e.soak = e.spot?.shut > 0 && e.st === 'hurt' || e.st === 'call' || e.st === 'rest' ? 1 : .4; }
      e.t += dt; e.cool -= dt; e.flash = Math.max(0, e.flash - real * 11); e.jit = Math.max(0, e.jit - real * 7); e.glow += ((e.kind === 'mage' ? .55 + .3 * Math.sin(e.t * 5) : e.st === 'wind' ? 1 : 0) - e.glow) * (1 - Math.exp(-dt * 16)); const K = e.K, kind = e.kind; const dx = P.x.x - e.x.x, dz = P.x.z - e.x.z, d = Math.hypot(dx, dz) || 1, to = Math.atan2(dx, dz); let turn = 9, k = 14, q;
      if (e.st === 'fall') { e.vy -= 26 * dt; e.x.y += e.vy * dt; q = POSE.fall; if (e.x.y <= 0) { e.x.y = 0; e.st = 'rest'; e.t = -.05; e.p[0] = -.3; this.play('land', .5); this.gore.spray(V(e.x.x, .05, e.x.z), V(0, .4, 0), 10, 4, .8); } }
      else if (e.lead) { const o = e.lead, x = e.x.x - o.x.x, z = e.x.z - o.x.z, l = Math.hypot(x, z) || 1, g = .74 * e.s; e.v.set(0, 0, 0); if (l > g || l < g * .8) { const nx = o.x.x + x / l * g, nz = o.x.z + z / l * g; e.v.set((nx - e.x.x) / Math.max(dt, .004), 0, (nz - e.x.z) / Math.max(dt, .004)).clampLength(0, 26); } e.x.y = o.x.y * .7; e.st = 'run'; }
      else if (e.st === 'run') {
        const go = e.goal, w = W.route(e.x, go || P.x), a = w ? Math.atan2(w.x - e.x.x, w.z - e.x.z) : go ? Math.atan2(go.x - e.x.x, go.z - e.x.z) : to; /* goal：有自己要去的地方（献祭、逃跑），不理她 */ let ax = Math.sin(a), az = Math.cos(a), near = e.kneel || !go && !w && d < 1.5 + K.r ? 0 : 1; if (!go && (kind === 'spit' || kind === 'gaze') && !w && d < 15) { const s = e.slot % 2 ? 1 : -1, b = d < 7 ? -1 : d > 11 ? 1 : 0; [ax, az] = [ax * b + az * s * .7, az * b - ax * s * .7]; } else if (!go && !w && d < 3.6 + 1.6 * (1 - this.rage) && (busy >= this.tokens || e.cool > 0 && (this.rage < 1 || kind === 'elite'))) { const s = e.slot % 2 ? 1 : -1; [ax, az] = [ax * .15 + az * s, az * .15 - ax * s]; }
        for (const o of L) if (o !== e && !(e.kind === 'chain' && o.kind === 'chain')) { const x = e.x.x - o.x.x, z = e.x.z - o.x.z, l = x * x + z * z; if (l < 1.7 && l > 1e-4) { const f = (1.3 - Math.sqrt(l)) * 1.5; ax += x * f; az += z * f; } }
        const vis = !go && this.seen(e, P), g = 1 - Math.exp(-dt * (kind === 'doll' ? 30 : 7)), sp = kind === 'doll' && vis && d < 20 ? 0 : e.sp * (e.mad > 0 ? 1.5 : 1) * (this.frenzy > 0 ? 1.6 : 1) * (go && kind !== 'thief' ? .6 : 1); /* 伪人：你看着它，它就僵在跑到一半的姿势里；转开视线才冲 */ e.v.x += (ax * sp * near - e.v.x) * g; e.v.z += (az * sp * near - e.v.z) * g; if (kind === 'watch') q = POSE.stare; if (kind === 'mage') q = POSE.pray; if (e.kneel) q = POSE.kneel;
        if (kind === 'doll') { e.held = vis && d < 20; if (e.held) { e.v.set(0, 0, 0); if ((e.step = (e.step ?? 1) - dt) <= 0) { e.step = rnd(.9, 2.1); e.ph += 1.3; e.x.x += ax * .55; e.x.z += az * .55; e.fresh = true; } } } // 但每隔一两秒，它会突然近半步
        if (kind === 'watch') { e.gone = vis ? 0 : (e.gone || 0) + dt; if (e.gone > 5) this.move(e, P.x); e.face = to; } // 背对它超过五秒，它就换个地方继续看
        if (kind === 'shade') { q = e.twist ||= TWIST[0]; k = 90; e.v.set(0, 0, 0); if (!e.kneel && (e.hop -= dt) <= 0) { // 闪影：不走路，每隔一下换个地方
          const l = Math.min(go ? 9 : Math.max(0, d - 2), rnd(2.4, 4.6)), b = a + rnd(-1, 1) * (d > 6 ? .8 : 1.5); e.x.x += Math.sin(b) * l; e.x.z += Math.cos(b) * l; W.collide(e.x, K.r); e.fresh = true; e.face = to; e.twist = TWIST[Math.random() * TWIST.length | 0]; e.p.set(e.twist); e.tilt = rnd(-.9, .9); e.hop = rnd(.28, .6) * (1.7 - .7 * this.rage); } }
        if (kind === 'elite') { if (!w && !go && !P.dead) this.plot(e, d); if (e.st === 'wind') busy++; } else if (!go && !w && !P.dead && this.calm <= 0 && e.cool <= 0 && (kind === 'spit' || kind === 'gaze' ? d < 16 && d > 3 : d < K.range && P.x.y < 2.2 && busy < this.tokens + (K.poise ? 2 : 0))) { e.st = 'wind'; if (kind === 'wrap') e.x.y = 0; e.t = vis ? 0 : -.15; /* 看不见的多给 0.15 秒，配合屏幕边缘预警 */ e.left = 1; e.told = false; busy++; this.play('cry', K.cry || kind, 'wind', e.x); if (kind === 'brute') e.warn = this.fx.add(WARN, V(e.x.x + Math.sin(to) * 1.3, .03, e.x.z + Math.cos(to) * 1.3), 3.3, e.wind + .06); }
      } else if (e.st === 'wind') {
        q = kind === 'doll' ? POSE.grab : kind === 'spit' ? POSE.aim : kind === 'hound' || kind === 'chain' ? POSE.crouch : kind === 'wrap' ? BOUND.wind : e.move === 'call' ? POSE.kneel : e.move === 'rush' ? POSE.crouch : POSE.wind; if ((kind === 'brute' || kind === 'elite' && e.move !== 'call') && e.t > e.wind + (kind === 'brute' || e.move === 'slam' ? .07 : .02) - .26) this.cue(e); e.v.multiplyScalar(Math.exp(-dt * 12)); turn = kind === 'brute' || kind === 'gaze' && e.t > e.wind * .7 || kind === 'elite' && e.t > e.wind * .75 ? 0 : kind === 'elite' ? 5 : 12; /* 眼群最后三成时间锁死方向，横着躲得开 */
        if (e.t > e.wind) { e.st = kind === 'gaze' ? 'beam' : kind === 'spit' ? 'throw' : kind === 'brute' || e.move === 'slam' ? 'smash' : e.move === 'call' ? 'call' : 'leap'; e.t = 0; e.done = false; e.born = 0; const T1 = e.move === 'rush' ? .44 : K.leap;
          if (e.st === 'leap') { const T0 = clamp(d / 20, .08, T1), px = P.x.x + P.v.x * T0 * .55 - e.x.x, pz = P.x.z + P.v.z * T0 * .55 - e.x.z, l = Math.hypot(px, pz) || 1, f = clamp((l + .5) / T1, 9, 27); e.face = Math.atan2(px, pz); e.v.set(px / l * f, 0, pz / l * f); this.play('swing'); }
          else if (e.st === 'throw') { const y = 1.55 * e.s, a = V(e.x.x + Math.sin(to) * .4, y, e.x.z + Math.cos(to) * .4), T0 = d / 25, g = V(P.x.x + P.v.x * T0 * .6, P.x.y + 1.1, P.x.z + P.v.z * T0 * .6).sub(a).normalize(); if (this.spears.length < 32) this.spears.push({ x: a, v: g.multiplyScalar(25), t: 0, from: e, mine: false }); this.play('throw'); } } }
      else if (e.st === 'beam') { turn = 0; if (!e.done) { e.done = true; this.play('ring'); this.on.quake(d + 4); } const fx = Math.sin(e.face), fz = Math.cos(e.face), al = dx * fx + dz * fz; if (e.t < .16 && al > 0 && Math.abs(dx * fz - dz * fx) < .55 && P.x.y < 1.5) this.on.hurt(K.dmg, V(fx, 0, fz), e); if (e.t > .3) { e.st = 'run'; e.t = 0; e.cool = rnd(1.6, 2.8); } }
      else if (e.st === 'throw') { q = POSE.leap; k = 40; if (e.t > .45) { e.st = 'run'; e.t = 0; e.cool = rnd(1.3, 2.4); } }
      else if (e.st === 'smash') { q = POSE.smash; k = 46; turn = 0; if (!e.done && e.t > .07) { e.done = e.smash = true; const c = V(e.x.x + Math.sin(e.face) * 1.3, .05, e.x.z + Math.cos(e.face) * 1.3), r = Math.hypot(P.x.x - c.x, P.x.z - c.z); this.fx.add(RING, c, 4.4, .85); this.play('slam'); this.gore.spray(c, V(0, .6, 0), 40, 7, .9); this.gore.spray(c, V(0, .7, 0), 16, 7, .9, 1); W.phys.blast(c, 4, 6); this.on.quake(d); if (r < 3.3 && P.x.y < .8) this.on.hurt(K.dmg * (kind === 'elite' ? 1.25 : 1), V(dx / d, 0, dz / d), e); e.smash = false; } if (e.t > .3) { e.st = 'rest'; e.t = kind === 'elite' ? -.8 : -.45; e.cool = rnd(.6, 1.2); } }
      else if (e.st === 'call') { q = POSE.kneel; turn = 0; e.v.multiplyScalar(Math.exp(-dt * 12)); if (e.born < 3 && e.t > .35 + e.born * .4) { e.born++; const b = e.face + (e.born - 2) * 1.1, m = this.put(t > 90 && Math.random() < .35 ? 'runner' : 'hound', e.x.x + Math.sin(b) * 1.5, e.x.z + Math.cos(b) * 1.5); if (m) { m.st = 'rest'; m.t = -.3; m.face = b; m.v.set(Math.sin(b) * 5, 0, Math.cos(b) * 5); m.cool = 1; m.p.set(POSE.rest); e.kids.push(m); this.gore.spray(V(m.x.x, .3, m.x.z), V(Math.sin(b), .8, Math.cos(b)), 40, 7, .7); this.play('split'); } if (!this.bred) { this.bred = true; this.on.say('它跪着在生小的', '打爆它身上那只眼睛，处决它', 4); } } if (e.t > 1.75) { e.st = 'run'; e.t = 0; e.cool = .8; } }
      else if (e.st === 'leap') { const T1 = e.move === 'rush' ? .44 : K.leap; q = kind === 'hound' || kind === 'chain' ? POSE.pounce : kind === 'doll' ? POSE.grab : kind === 'wrap' ? BOUND.leap : POSE.leap; k = 40; turn = 0; if (kind === 'hound' || kind === 'chain') e.x.y = Math.max(0, Math.sin(clamp(e.t / K.leap, 0, 1) * Math.PI) * .75);
        if (!e.done && d < 1.15 + K.r * .5 && P.x.y < 1.5 * e.s) { e.done = true; this.on.hurt(K.dmg, V(dx / d, 0, dz / d), e); } if (e.t > T1) { e.x.y = 0; if (--e.left > 0 && !P.dead) { e.st = 'wind'; e.t = e.wind * .4; e.told = false; } else { e.st = 'rest'; e.t = kind === 'elite' ? e.move === 'rush' ? -1.1 : -.6 : 0; e.cool = rnd(.3, .9) + (1 - this.rage) * rnd(1, 2.2); } } }
      else if (e.st === 'rest') { q = kind === 'wrap' ? BOUND.rest : kind === 'chain' ? POSE.crouch : POSE.rest; k = 16; turn = 3; e.v.multiplyScalar(Math.exp(-dt * 9)); if (e.t > .42) { e.st = 'run'; e.t = 0; } }
      else { q = kind === 'wrap' ? BOUND.hurt : POSE.hurt; k = 44; e.x.y = Math.max(0, e.x.y - dt * 6); turn = 0; e.v.multiplyScalar(Math.exp(-dt * 7)); if (e.t > .3) { e.st = 'run'; e.t = 0; } }
      if (kind === 'doll' || kind === 'watch') { const y = clamp(wrap(to - e.face), -1.5, 1.5); e.look = lerp(e.look || 0, y, 1 - Math.exp(-dt * (e.held ? 2.2 : 12))); if (e.held && e.st === 'run') turn = 0; } // 头一直跟着你转
      if (kind === 'mage' && e.lord) { e.face += wrap(Math.atan2(e.lord.x.x - e.x.x, e.lord.x.z - e.x.z) - e.face) * (1 - Math.exp(-dt * 5)); turn = 0; }
      if (e.lead) { const o = e.lead; e.face += wrap(Math.atan2(o.x.x - e.x.x, o.x.z - e.x.z) - e.face) * (1 - Math.exp(-dt * 16)); turn = 0; }
      if (turn) e.face += wrap((e.st === 'run' && Math.hypot(e.v.x, e.v.z) > 1.5 && (e.goal || d > 3.2) ? Math.atan2(e.v.x, e.v.z) : to) - e.face) * (1 - Math.exp(-dt * (kind === 'elite' ? Math.min(turn, 4.5) : turn)));
      e.x.x += e.v.x * dt; e.x.z += e.v.z * dt; W.collide(e.x, K.r); if (d < .45 + K.r && e.x.y === 0 && P.x.y < 1.2) { const f = (.45 + K.r - d) / d; e.x.x -= dx * f; e.x.z -= dz * f; }
      const p = this.pose; if (q) p.set(q); else { // 跑：弯着腰，骨刀拖在身侧，步频跟着速度走
        const v = Math.hypot(e.v.x, e.v.z), n = clamp(v / 7, 0, 1); if (kind === 'wrap') { const a = e.ph += dt * v * 2.6, s = Math.sin(a), c = Math.cos(a); p.set([-.02 + .03 * Math.abs(s) * n, .06 + .05 * c * n, .08 + .10 * s * n, .12 * s, -.10 + .28 * Math.sin(e.age * 2.3) * Math.sin(e.age * .9), 0, .6, 0, -.6, 0, 0, .34 * s * n, -.34 * s * n, .1 + .3 * Math.max(0, c) * n, .1 + .3 * Math.max(0, -c) * n]); } else if (kind === 'chain') { const a = e.ph += dt * v * 1.9, s = Math.sin(a), s2 = Math.sin(a + 2.6), c = Math.cos(a); p.set([-.46 + .04 * c, 1.36 + .06 * s, .06 - .05 * c, .14 * s, -1.05 + .3 * Math.sin(e.age * 1.7 + e.slot), -1.45 - .55 * s * n, .55, -1.45 - .55 * s2 * n, -.55, -.62, -.62, -1.35 + .5 * s2 * n, -1.35 + .5 * s * n, -.35 + .3 * c * n, -.35 - .3 * c * n]); } else if (kind === 'hound') { const a = e.ph += dt * v * 1.5, s = Math.sin(a), s2 = Math.sin(a + .7), c = Math.cos(a); p.set([-.36 + .06 * s, 1.2 + .16 * c * n, .18 - .2 * c * n, .1 * s, -1.25, -1.35 - .75 * s * n, .32, -1.35 - .75 * s2 * n, -.32, -.95, -.95, -.75 + .85 * s * n, -.75 + .85 * s2 * n, 1.45 + .4 * c * n, 1.45 + .4 * c * n]); } else if (kind === 'doll') { // 伪人跑步：腿在拼命跑，上身一动不动，两条手臂直直垂着
          const a = e.held ? e.ph : e.ph += dt * v * 1.55, s = Math.sin(a), c = Math.cos(a); p.set([-.05, .05, .02, 0, 0, .03, .05, .03, -.05, -.03, -.03, -.18 + 1.0 * s, -.18 - 1.0 * s, .15 + 1.35 * Math.max(0, c), .15 + 1.35 * Math.max(0, -c)]); } else { const a = e.ph += dt * v * 1.75, s = Math.sin(a), c = Math.cos(a); p.set([-.1 + .035 * Math.abs(c) * n, .22 + .16 * n, .3 + .22 * n, .22 * s * n, -.55, -.5 - .75 * s * n, .28, -.5 + .75 * s * n, -.28, -.75, -.75, -.3 + .95 * s * n, -.3 - .95 * s * n, .42 + .95 * n * Math.max(0, c), .42 + .95 * n * Math.max(0, -c)]); } }
      const g = 1 - Math.exp(-dt * k); for (let i = 0; i < N; i++) e.p[i] += (p[i] - e.p[i]) * (q ? g : 1 - Math.exp(-dt * 30)); this.pack(e); this.write(e);
    }
    this.fly(dt, P); this.iron.update(dt, L, x => { if (Math.hypot(x.x - P.x.x, x.z - P.x.z) < 14) this.play('thud'); });
    { let n = 0; const o = this.o, C = this.c; for (const e of L) { if (e.kind !== 'gaze' || e.st !== 'wind' && e.st !== 'beam' || n > 7 || e.t < 0) continue; const y = 1.55, hot = e.st === 'beam', u = e.t / e.wind, l = 26, r = hot ? .11 * Math.max(0, 1 - e.t / .3) : .005 + .007 * u; o.position.set(e.x.x, y, e.x.z); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); o.lookAt(e.x.x + Math.sin(e.face) * 10, y - (y - 1) * (10 / Math.max(3, Math.hypot(P.x.x - e.x.x, P.x.z - e.x.z))), e.x.z + Math.cos(e.face) * 10); o.scale.set(r, r, l); o.updateMatrix(); this.ray.setMatrixAt(n, o.matrix); hot ? C.setRGB(3.2, 3.1, 2.9) : C.setRGB(.5 * u + .06, .49 * u + .06, .46 * u + .06); this.ray.setColorAt(n, C); n++; } for (const e of L) if (e.ward) for (const m of e.ward) { if (n > 19) break; const h = m.M[2].elements, w = e.M[1].elements, k = .7 + .3 * Math.sin(m.age * 9 + m.slot); o.position.set(h[12], h[13] + .25, h[14]); o.scale.set(1, 1, 1); o.lookAt(w[12], w[13] + .2, w[14]); const r = (.012 + .010 * k) * (1 + m.jit * 2); o.scale.set(r, r, Math.hypot(w[12] - h[12], w[13] - h[13] - .05, w[14] - h[14])); o.updateMatrix(); this.ray.setMatrixAt(n, o.matrix); C.setRGB(1.5 * k, .05, .04); this.ray.setColorAt(n, C); n++; } o.scale.setScalar(1); this.ray.count = n; this.ray.instanceMatrix.needsUpdate = this.ray.instanceColor.needsUpdate = true; }
    for (const e of this.slots) if (e && e.dead !== undefined) { e.dead += dt; if (e.body) { this.settle(e); this.write(e); } }
    let top = 0; this.slots.forEach((e, i) => { if (e) top = i + 1; }); for (const k in this.mesh) { const m = this.mesh[k]; m.count = top * this.per[k]; m.visible = top > 0; m.instanceMatrix.needsUpdate = true; } for (const k in this.mesh) if (this.mesh[k].instanceColor) this.mesh[k].instanceColor.needsUpdate = true;
  }
  fly(dt, P) { // 骨矛：碰到她、怪、墙、柱
    const o = this.o; o.scale.setScalar(1); this.spears = this.spears.filter(s => { s.t += dt; s.x.addScaledVector(s.v, dt); if (s.t > 2.5 || s.x.y < .05) return false; const q = { x: s.x.x, z: s.x.z }; this.world.collide(q, .05); if (Math.abs(q.x - s.x.x) + Math.abs(q.z - s.x.z) > .01) { this.gore.spray(s.x, V(-s.v.x * .02, .3, -s.v.z * .02), 8, 5, .6, 1); return false; }
      if (s.mine) { for (const e of [...this.list]) if (Math.hypot(e.x.x - s.x.x, e.x.z - s.x.z) < .55 + e.K.r) { this.on.reflect(e, s); return false; } } else if (!P.dead && Math.hypot(P.x.x - s.x.x, P.x.z - s.x.z) < .5 && s.x.y > P.x.y && s.x.y < P.x.y + 1.8) { const l = Math.hypot(s.v.x, s.v.z); this.on.hurt(TYPE.spit.dmg, V(s.v.x / l, 0, s.v.z / l)); return false; } return true; });
    this.spears.forEach((s, i) => { o.position.copy(s.x); o.lookAt(s.x.x + s.v.x, s.x.y + s.v.y, s.x.z + s.v.z); o.updateMatrix(); this.sm.setMatrixAt(i, o.matrix); }); this.sm.count = this.spears.length; this.sm.instanceMatrix.needsUpdate = true;
  }
  // 眼群、注视者、闪影身上的眼睛。眼群每掉一点血就少几只；被砍到时一起闭上；要射之前瞳仁缩紧
  stares(real, erode) {
    const E = this.eyes, T0 = performance.now() * .001; E.begin();
    for (const e of this.list) {
      const lid = (j, k = 1) => { const u = (T0 * (.13 + .05 * (j % 3)) + j * .37 + e.ph) % 1; return k * (u > .965 ? Math.abs(u - .9825) / .0175 : 1); }, c = Math.cos(e.face), s = Math.sin(e.face);
      if (e.spot && !e.ward) { const S = e.spot; S.pop = Math.max(0, S.pop - real * 5); if (S.shut > 0 && (S.shut -= real) <= 0) this.spotNew(e); if (e.spot && S.shut <= 0 && e.st !== 'fall') { const p = this.spotAt(e), w = e.st === 'wind' || e.kind === 'elite' && (e.st === 'call' || e.st === 'rest') ? 1 : 0; S.w = lerp(S.w || 0, w, 1 - Math.exp(-real * 12)); E.add(p.x, p.y, p.z, (.15 + .07 * S.w + .05 * S.pop) * e.s, (.85 + .5 * S.w) * (1 - .8 * S.pop), S.w, (e.slot * .37) % 1, [0, 0], 1.5 + S.w); } }
      if (e.K.ghost && !e.K.boss) { e.shut = Math.max(0, (e.shut || 0) - real); e.lids = lerp(e.lids ?? 0, e.shut > 0 ? 0 : 1, 1 - Math.exp(-real * 22)); const n = Math.ceil(9 * clamp(e.hp / e.K.hp, .1, 1)), hot = e.st === 'beam' ? 1 : e.glow;
        for (let j = 0; j < n; j++) { const a = j * 2.4 + e.ph, r = .2 + .85 * Math.sqrt(j / 9), side = Math.cos(a) * r * 1.15 + .05 * Math.sin(T0 * .7 + j * 2), up = 1.55 + Math.sin(a) * r * .8 + .06 * Math.sin(T0 * .9 + j * 1.7), z = .25 * Math.sin(j * 5.1), q = e.jit * .12; E.add(e.x.x + side * c + z * s + (Math.random() - .5) * q, up + (Math.random() - .5) * q, e.x.z - side * s + z * c, (.17 + .10 * ((j * 7 % 5) / 4)) * e.s, lid(j, e.lids) * (1 + .25 * hot), hot, (j * .137 + e.slot * .31) % 1, [.12 * Math.sin(T0 * .5 + j), .05], 1 + hot * .9); } }
      else if (e.kind === 'watch') { const h = e.M[2].elements, k = 1 + e.jit, at = (x, y, z) => [h[12] + h[0] * x + h[4] * y + h[8] * z, h[13] + h[1] * x + h[5] * y + h[9] * z, h[14] + h[2] * x + h[6] * y + h[10] * z]; E.add(...at(0, .115, .135), .235 * k, 1.05, erode, .4, [0, 0], 1.5); // 脸上只有一只，从不眨；侵蚀越深，身上张开的越多
        for (let j = 0; j < erode * 9; j++) { const w = Math.min(1, erode * 9 - j), sd = ((j * .618) % 1 - .5) * .36, y = 1.86 - j * .15; E.add(e.x.x + sd * c + s * .24, y, e.x.z - sd * s + c * .24, .10 + .05 * (j % 3), lid(j, w), 0, (j * .173) % 1, [0, .1], 1.1); } }
      else if (e.kind === 'shade') { const h = e.M[2].elements, at = (x, y, z) => [h[12] + h[0] * x + h[4] * y + h[8] * z, h[13] + h[1] * x + h[5] * y + h[9] * z, h[14] + h[2] * x + h[6] * y + h[10] * z], g = e.glow, q = e.jit * .05; // 两只真人的眼睛，从头发缝里看出来，一高一低；要扑之前越睁越大
        E.add(...at(.030, .152, .092), .0255 + .016 * g + q, .95 + .35 * g, .35 + .6 * g, .12 + (e.slot * .37) % 1, [-.18, -.05], 1.25); E.add(...at(-.031, .146, .092), .0235 + .022 * g + q, 1.1 + .3 * g, .55 + .4 * g, .61 + (e.slot * .37) % 1, [.22, .02], 1.25); }
    } this.extra?.(E, real); E.end();
  }
  // 关节在父部件里的位置。伪人和闪影有自己的比例，铁桶肩更宽
  joint(K, n, at) { const J = K.fig && JOINTS[K.fig], x = n.endsWith('R') ? -1 : 1; if (!J) return n.startsWith('armU') ? [at[0] * (K.sh || 1), at[1], at[2]] : n.startsWith('thigh') && K.sh > 1.3 ? [at[0] * 1.5, at[1], at[2]] : at; return n === 'chest' ? J.chest : n === 'head' ? J.head : n.startsWith('armU') ? [x * J.arm[0], J.arm[1], 0] : n.startsWith('armF') ? [0, -J.fore, 0] : n.startsWith('thigh') ? [x * J.thigh[0], J.thigh[1], 0] : n.startsWith('shin') ? [0, -J.shin, 0] : at; }
  pack(e, force) { // 姿势 → 每个部件的矩阵
    if (e.K.ghost || e.K.hull || e.K.boss || e.K.lips) { for (const m of e.M) m.makeTranslation(e.x.x, 1.5, e.x.z); if (e.maw) this.maws.pose(e, this.dt || 0); return; }
    const B = this.node, p = e.p, r = this.root; r.position.copy(e.x); if (e.jit > 0) { const j = e.jit * .07; r.position.x += (Math.random() - .5) * j; r.position.z += (Math.random() - .5) * j; } for (const [n, , par, at] of PART) if (par) B[n].position.fromArray(this.joint(e.K, n, at)); r.rotation.y = e.face; r.scale.setScalar(e.s); B.pelvis.position.y = .9 + p[0]; B.pelvis.rotation.x = p[1]; B.chest.rotation.set(p[2], p[3], e.lean); B.head.rotation.set(p[4], -p[3] + (e.look || 0), -e.lean * 1.6 + (e.tilt || 0));
    B.armUL.rotation.set(p[5] - p[2] * .4, 0, p[6]); B.armUR.rotation.set(p[7] - p[2] * .4, 0, p[8]); B.armFL.rotation.x = p[9]; B.armFR.rotation.x = p[10]; B.thighL.rotation.set(p[11] - p[1], 0, .07); B.thighR.rotation.set(p[12] - p[1], 0, -.07); B.shinL.rotation.x = p[13]; B.shinR.rotation.x = p[14]; r.updateMatrixWorld(true); PART.forEach((q, i) => e.M[i].copy(B[q[0]].matrixWorld));
  }
  write(e) {
    const w = e.K.w, put = (k, j, m) => { const o = this.mesh[k], i = e.slot * this.per[k] + j, q = w && w[k]; if (q) m = this.S.makeScale(q[0], q[1], q[2]).premultiply(m); o.setMatrixAt(i, m); if (e.fresh) m.toArray(o.geometry.attributes.wasI.array, i * 16); if (o.instanceColor) { o.instanceColor.array.set(k === 'eyes' ? eye : col, i * 3); } };
    const g = e.dead !== undefined ? 0 : e.st === 'wind' ? 9 : 1.6, eye = e.kind === 'elite' ? [g * 3.2, g * 2.6, g * .35] : [g, g * .78, g * .5], col = [e.dead === undefined ? e.flash * e.flash : 0, e.dead === undefined ? e.kind === 'watch' ? 1.6 * (this.reveal || 0) : e.glow : 0, e.ice > 0 && e.K.tint < 1.5 ? e.K.tint + (1.35 - e.K.tint) * Math.min(1, e.ice) : e.K.tint];
    if (e.K.ghost || e.K.hull || e.K.boss || e.K.lips) { e.fresh = false; return; } if (e.kind === 'wrap') col[2] = 3 + Math.min(.95, 1 - e.hp / e.hp0);
    if (e.body3) { const f = e.body3; const far = this.at ? Math.hypot(e.x.x - this.at.x, e.x.z - this.at.z) : 0; f.mesh.castShadow = far < 8; this.fig[e.K.fig].lod(f, far); /* 影子只有近处看得出来 */ const still = e.dead === undefined && !e.fresh && e.jit <= 0 && e.pose3 && e.pose3.every((v, i) => Math.abs(v - e.M[i >> 4].elements[i & 15]) < 2e-4); f.c.value.fromArray(col); if (e.fresh) f.fresh = true; e.fresh = false; if (still) return; this.fig[e.K.fig].pose(f, e.M); e.pose3 ||= new Float32Array(176); e.M.forEach((m, i) => e.pose3.set(m.elements, i * 16)); return; }
    const props = e.K.props || (e.K.prop ? [e.K.prop] : []); PART.forEach(([n, k], i) => { put(k, this.sub[i], e.M[i]); if (k === 'armF') put('claw', this.sub[i], e.M[i]); if (k === 'head') { put('eyes', 0, e.M[i]); } for (const p of props) if (ON[p] === k) put(p, 0, e.M[i]); }); e.fresh = false;
  }
}
