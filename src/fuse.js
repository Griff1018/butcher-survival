// 吞噬融合：六分二十秒以后，普通怪会走向附近的尸体，跪下来把尸块吸到自己身上。跪着的时候挨一下就断，尸块掉回地上。
// 吃的是哪种怪，就长出哪种怪的部位、得到它的本事（TRAIT）；另外再随机长几样杂的，位置、角度、大小都随机，所以没有两只是一样的。一只最多吃五具。
// 门、眼群、嘴、闪影、注视者死后没有尸体，会留下一堆残骸（scrap），一样能吃。
import * as T from 'three';
import { surface } from './world.js';
import { GEO, TYPE } from './foes.js';
import { weld } from './gun.js';
import { V, rnd, ease, inst, keep, hide } from './props.js';
export const FUSE = { at: 380, eat: 1.15, max: 5, far: 14, scraps: 8 };
const CAN = new Set(['runner', 'hound', 'spit']), PI = Math.PI, one = L => L[Math.random() * L.length | 0], S2 = [1, -1];
// ---- 零件：形状、材质、同场最多几个
const bent = () => new T.Matrix4().makeRotationX(-.85).setPosition(0, -.31, 0), at = (g, ...m) => { for (const x of m) g.applyMatrix4(x); return g; };
const move = (x, y, z, rx = 0, ry = 0, rz = 0, s = 1, sy = s, sz = s) => new T.Matrix4().compose(V(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), V(s, sy, sz));
const cones = (n, r, y, l, w, tilt = 0) => weld(Array.from({ length: n }, (_, i) => at(new T.ConeGeometry(w, l, 5), move(0, l * -.4, 0, PI), move(0, 0, 0, tilt), move(0, y, r), move(0, 0, 0, 0, i / n * PI * 2))));
const knob = () => { const g = new T.SphereGeometry(1, 14, 10), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + .13 * Math.sin(x * 5 + y * 3) + .10 * Math.sin(z * 7 - y * 4) + .06 * Math.sin(x * 13 + z * 11); p.setXYZ(i, x * k, y * k, z * k); } g.computeVertexNormals(); return g; };
const ring = (r, t, sq = 1) => { const g = new T.TorusGeometry(r, t, 9, 22), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getY(i), p.getX(i)), k = 1 + .10 * Math.sin(a * 5) + .06 * Math.sin(a * 9 + 1); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * sq, p.getZ(i) * (1 + .3 * Math.sin(a * 4))); } g.computeVertexNormals(); return g; };
const plate = (a, r, h) => { const g = new T.CylinderGeometry(r, r * .92, h, 18, 5, true, -a / 2, a), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + .05 * Math.sin(x * 40 + y * 23) + .10 * Math.cos(y / h * PI); p.setXYZ(i, x * k, y, z * k); } const b = g.clone(); b.scale(.93, 1, .93); const I = b.index.array; for (let i = 0; i < I.length; i += 3) [I[i], I[i + 1]] = [I[i + 1], I[i]]; const L = [g, b]; for (let i = 0; i < 6; i++) { const q = -a / 2 + a * (i + .5) / 6; for (const y of [-.42, .42]) { const s = new T.SphereGeometry(.013, 6, 5); s.translate(Math.sin(q) * r * 1.02, y * h, Math.cos(q) * r * 1.02); L.push(s); } } return weld(L); };
const SHAPE = {
  lump: [knob, 'growth', 96], armU: [() => GEO.armU(), 'flesh', 44], fore: [() => at(GEO.armF(), bent()), 'flesh', 44], claw: [() => at(GEO.claw(), bent()), 'bone', 44],
  leg: [() => weld([GEO.thigh(), at(GEO.shin(), move(0, -.42, 0, 1.15))]), 'flesh', 32], head: [() => GEO.head(), 'flesh', 30], torso: [() => GEO.chest(), 'flesh', 24], spine: [() => GEO.spine(), 'bone', 20],
  plate: [() => plate(2.5, .185, .34), 'iron', 24], pad: [() => plate(PI * 2, .098, .17), 'iron', 24], helm: [() => GEO.helm(), 'iron', 10], crown: [() => GEO.crown(), 'iron', 10],
  pale: [() => weld([GEO.armU(), at(GEO.armF(), move(0, -.31, 0, -.35)), at(GEO.hand(), move(0, -.31, 0, -.35))]), 'doll', 24], face: [() => GEO.head(), 'doll', 14], dark: [() => weld([GEO.armU(), at(GEO.armF(), bent()), at(GEO.claw(), bent())]), 'wraith', 48],
  ball: [() => new T.SphereGeometry(1, 18, 13), 'eyeball', 44], lips: [() => ring(1, .30, 1.25), 'growth', 12], teeth: [() => at(cones(15, .80, .12, .52, .085, .25), move(0, 0, 0, PI / 2)), 'bone', 12], band: [() => ring(1, .085, .82), 'growth', 24],
};
// ---- 长法。每一样：[零件, 骨头（0 骨盆 1 胸 2 头）, 位置矩阵, 会不会动]。会动的蓄力时举起、出手时往前插
const limb = (kinds, b, m, sway = 1) => kinds.map(k => [k, b, m, sway]), eye = (b, x, y, z, s, yaw, pitch = 0) => ['ball', b, move(x, y, z, pitch, yaw, 0, s), 0], bulb = (b, x, y, z, s) => ['lump', b, move(x, y, z, rnd(0, 6), rnd(0, 6), 0, s * rnd(.85, 1.2), s * rnd(.85, 1.3), s), 0];
const arms = (kinds, s0 = 1) => S2.flatMap(x => { const y = rnd(.22, .42), z = rnd(-.12, -.05), s = s0 * rnd(.9, 1.25); return [bulb(1, x * .10, y, z, .085), ...limb(kinds, 1, move(x * .115, y, z, rnd(-2.2, -1.5), rnd(-.3, .3), x * rnd(.5, 1.25), s))]; });
// 杂的：随便哪里冒出来一样
const junk = () => { const x = one(S2), y = rnd(.08, .44), z = rnd(-.14, .06), s = rnd(.7, 1.3); return one([
  () => [bulb(1, x * .13, y, z, rnd(.07, .13))], () => [bulb(1, x * .13, y, z, .08), ...limb(['armU', 'fore', 'claw'], 1, move(x * .13, y, z, rnd(-3, 0), 0, x * rnd(.3, 1.7), s))], () => [bulb(1, x * .15, y, z, .085), ['head', 1, move(x * .17, y, z, rnd(-.6, .6), rnd(-1, 1), -x * rnd(.4, 1.5), s), 0]],
  () => [bulb(0, x * .11, .02, -.04, .09), ['leg', 0, move(x * .12, .02, -.05, rnd(-.6, 1.6), 0, x * rnd(.5, 1.3), s * .9), .5]], () => [bulb(1, 0, y, -.12, .12), ['torso', 1, move(x * .05, y + .1, -.13, rnd(1.6, 2.8), rnd(-.6, .6), rnd(-.5, .5), s), 0]], () => [bulb(1, x * .1, y, .07, .06), eye(1, x * .10, y, .115, rnd(.03, .055), x * .4)],
])(); };
// ---- 吃了谁得到什么。grow 长什么，give 改什么本事；hp 是额外多的血
const TRAIT = {
  runner: { grow: () => arms(['armU', 'fore', 'claw']), give: (e, K) => { K.dmg *= 1.25; if (K.range) K.range += .5; } }, // 多一双骨刀：打得更远更重
  hound: { grow: () => S2.flatMap(x => [bulb(0, x * .11, .0, -.05, .10), ['leg', 0, move(x * .13, .0, -.05, rnd(-.9, -.2), 0, x * rnd(.5, .9), 1.05), 1], ['leg', 0, move(x * .10, .06, -.09, rnd(.5, 1.2), 0, x * rnd(.6, 1.1), .95), -1]]), give: e => { e.sp *= 1.2; } }, // 多四条腿：跑得快
  spit: { grow: () => [['spine', 1, move(0, .02, -.02, .1, 0, 0, 1.5), 0], ['spine', 1, move(rnd(-.08, .08), .12, .0, -.3, rnd(-.6, .6), 0, 1.2), 0], bulb(1, 0, .3, -.10, .11)], give: (e, K) => { K.shoot ||= 'spit'; } }, // 骨刺：隔着远会掷骨矛
  brute: { hp: 5, grow: () => [['plate', 1, move(0, .22, 0, 0, rnd(-.2, .2), rnd(-.12, .12), 1), 0], ['plate', 1, move(0, .24, -.02, 0, PI + rnd(-.2, .2), rnd(-.12, .12), 1), 0], ['helm', 2, move(0, 0, 0, 0, 0, 0, .86), 0], ...S2.map(x => ['pad', 1, move(x * .19, .36, 0, 0, 0, x * .5, 1), 0]), ['pad', 0, move(0, .02, 0, 0, 0, 0, 1.45, 1), 0]], give: (e, K) => { K.plate = 1; K.dmg *= 1.15; } }, // 铁甲：刀和散弹只吃一半，独头弹照穿
  elite: { hp: 4, grow: () => [['crown', 2, move(0, 0, 0, 0, 0, 0, 1.15), 0], bulb(0, 0, .04, .07, .15), bulb(1, 0, .06, .09, .12), eye(1, rnd(-.03, .03), .26, .125, .05, 0)], give: (e, K) => { K.spill = (K.spill || 0) + 2; K.poise = Math.max(K.poise || 0, 5); } }, // 钩冠：肚子里怀着爬行者，死了会掉出来
  wrap: { hp: 5, grow: () => [.04, .13, .22, .31, .39].map(y => ['band', 1, move(0, y + rnd(-.02, .02), 0, PI / 2 + rnd(-.25, .25), rnd(-.2, .2), 0, .182 + .02 * Math.sin(y * 9), .165, .30), 0]), give: (e, K) => { K.poise = Math.max(K.poise || 0, 8); } }, // 筋带：很难打断它的动作
  chain: { hp: 6, grow: () => [['torso', 1, move(0, .46, -.10, -.45, 0, 0, 1.15), .3], bulb(1, 0, .45, -.09, .13), ['torso', 0, move(0, -.02, -.10, 2.0, 0, 0, 1.1), -.3], bulb(0, 0, 0, -.09, .13), ...arms(['armU', 'fore'], .9)], give: (e, K) => { K.poise = Math.max(K.poise || 0, 4); e.s *= 1.08; } }, // 多两节躯干
  door: { hp: 3, grow: () => arms(['pale'], 1.55), give: (e, K) => { if (K.range) K.range += 1.7; } }, // 门里的长手：够得很远
  gaze: { grow: () => [...Array.from({ length: 7 }, (_, i) => { const a = i / 7 * 6.28 + rnd(-.3, .3), y = rnd(.10, .42), s = rnd(.045, .085); return eye(1, Math.sin(a) * .165, y, Math.cos(a) * .145, s, a); }), bulb(1, 0, .3, -.06, .12)], give: (e, K) => { K.shoot = 'gaze'; } }, // 眼睛：会射那道光
  maw: { hp: 4, grow: () => { const m = move(0, .21, .145, -.05, 0, rnd(-.4, .4), .165, .175, .14); return [['lips', 1, m, 0], ['teeth', 1, m, 0], bulb(1, 0, .20, .03, .125)]; }, give: (e, K) => { K.dmg *= 1.35; K.sup = 1; } }, // 嘴：咬得更重，咬中了自己回血
  shade: { grow: () => arms(['dark'], 1.25), give: (e, K) => { K.hop = 1; } }, // 闪影：走着走着会往前闪一段
  doll: { grow: () => [['face', 1, move(one(S2) * .19, .45, .02, .1, rnd(-.5, .5), rnd(-.8, .8), 1.2), 0], bulb(1, 0, .42, -.04, .10), ...arms(['pale'], 1)], give: (e, K) => { K.sly = 1; } }, // 伪人：你没看着它时跑得更快
  watch: { hp: 5, grow: () => { const s = rnd(.10, .13); return [bulb(1, 0, .50, -.10, .13), eye(1, 0, .60, -.03, s, 0), ['lips', 1, move(0, .60, -.03, 0, 0, 0, s * 1.02, s * .82, s), 0]]; }, give: (e, K) => { K.skip = 1; } }, // 注视者：挨打没死，会换一次地方
};
TRAIT.mage = TRAIT.thief = TRAIT.doll; const RARE = k => !['runner', 'hound', 'spit', 'shade'].includes(k);
export class Fuse {
  constructor(scene, foes, kept) {
    this.F = foes; this.kept = kept; this.m = {}; this.free = {}; for (const k in SHAPE) { const [g, mat, n] = SHAPE[k]; this.m[k] = inst(scene, g(), surface(mat), n); this.free[k] = []; } this.bodies = Object.values(this.m).map(mesh => ({ mesh, inst: true }));
    this.a = new T.Matrix4(); this.b = new T.Matrix4(); this.r = new T.Matrix4(); this.p = V(); this.fresh = new Set(); this.clear();
  }
  clear() { for (const e of this.jobs || []) e.goal = null; this.jobs = []; this.hosts = []; this.scraps = []; this.next = 0; this.told = false; for (const k in SHAPE) this.free[k] = Array.from({ length: SHAPE[k][2] }, (_, i) => SHAPE[k][2] - 1 - i); hide(...Object.values(this.m)); }
  // 借一个零件；没有空位就不长
  take([k, b, m, sway]) { const i = this.free[k].pop(); return i === undefined ? null : { k, b, m, sway, i, g: 0, ph: rnd(0, 6), fresh: true }; }
  give(L) { for (const a of L) { this.free[a.k].push(a.i); this.m[a.k].instanceMatrix.array.fill(0, a.i * 16, a.i * 16 + 16); } }
  // 没有尸体的怪死在这里：留一堆残骸
  scrap(kind, x) {
    const K = TRAIT[kind]; if (!K) return; while (this.scraps.length >= FUSE.scraps) this.sweep(this.scraps[0]); const flat = (k, dx, dz, s) => [k, 0, move(x.x + dx, .06, x.z + dz, rnd(1.2, 1.9), rnd(0, 6), rnd(-.4, .4), s), 0], L = [['lump', 0, move(x.x, .04, x.z, 0, rnd(0, 6), 0, .24, .13, .20), 0], ['lump', 0, move(x.x + .2, .03, x.z - .1, 0, 1, 0, .13, .08, .15), 0]];
    if (kind === 'gaze' || kind === 'watch') for (let i = 0; i < (kind === 'gaze' ? 5 : 1); i++) { const s = kind === 'gaze' ? rnd(.05, .09) : .17; L.push(['ball', 0, move(x.x + rnd(-.3, .3), s + .08, x.z + rnd(-.3, .3), rnd(-1.4, 0), rnd(0, 6), 0, s), 0]); } else if (kind === 'maw') L.push(flat('teeth', 0, 0, .30), flat('lips', 0, 0, .30)); else for (let i = 0; i < 3; i++) L.push(flat(kind === 'door' ? 'pale' : 'dark', rnd(-.3, .3), rnd(-.3, .3), 1.1));
    this.scraps.push({ kind, x: V(x.x, 0, x.z), t: 0, A: L.map(a => this.take(a)).filter(Boolean) });
  }
  sweep(c) { const i = this.scraps.indexOf(c); if (i < 0) return; this.scraps.splice(i, 1); this.give(c.A); }
  has(c) { return c.A ? this.scraps.includes(c) : this.F.slots[c.slot] === c; }
  spot(c) { if (c.A) return c.x.clone(); const m = c.M[1].elements; return V(m[12], 0, m[14]); }
  // 躺稳了、没别人要、上面没有可以割的部位。特殊怪的尸体和自己还没吃过的种类优先
  food(e) {
    let b = null, s = 99; for (const c of [...this.F.slots, ...this.scraps]) { if (!c || c.eaten || !TRAIT[c.kind]) continue; if (c.A ? c.t < .8 : !(c.dead > 1.2) || this.kept(c)) continue; const x = this.spot(c), d = Math.hypot(x.x - e.x.x, x.z - e.x.z), k = d - (RARE(c.kind) ? 7 : 0) + (e.ate?.has(c.kind) ? 5 : 0) + rnd(0, 3); if (d < FUSE.far && k < s && !this.F.world.route(e.x, x)) { s = k; b = c; } } return b;
  }
  start(P) {
    const L = this.F.list.filter(e => CAN.has(e.kind) && !e.shoot && e.st === 'run' && !e.goal && !e.kneel && !e.lame && !e.off && (e.fuse || 0) < FUSE.max && Math.hypot(e.x.x - P.x.x, e.x.z - P.x.z) > 3.5).sort(() => Math.random() - .5);
    for (const e of L) { const c = this.food(e); if (!c) continue; c.eaten = e; e.meal = { c, t: 0, on: false }; e.goal = this.spot(c); this.jobs.push(e); return true; } return false;
  }
  // 断了：吸到一半的尸块掉回地上
  drop(e) {
    const J = e.meal, c = J.c; e.meal = null; e.goal = null; e.kneel = false; if (!this.has(c)) return; c.eaten = null; if (!J.on) return; if (c.A) { c.t = 0; return; } c.cuts = c.cuts || []; c.dead = 0;
    c.loose = c.M.map((_, i) => this.F.chop.piece(c, [i], V(rnd(-2.4, 2.4), rnd(1, 3.4), rnd(-2.4, 2.4)), V(rnd(-1, 1), 0, rnd(-1, 1)), rnd(4, 9)));
  }
  done(e, t) {
    const F = this.F, J = e.meal, c = J.c, R = TRAIT[c.kind]; e.meal = null; e.goal = null; e.kneel = false; if (c.A) this.sweep(c); else if (F.slots[c.slot] === c) { F.slots[c.slot] = null; F.blank(c); }
    if (!e.fuse) { e.fuse = 0; e.parts = []; e.ate = new Set(); this.hosts.push(e); } e.fuse++; e.ate.add(c.kind); const L = [...R.grow(), ...(Math.random() < .75 ? junk() : []), ...(Math.random() < .35 ? junk() : [])]; for (const a of L) { const q = this.take(a); if (q) e.parts.push(q); }
    const K = e.K = { ...e.K, frail: 0, dmg: e.K.dmg * 1.06, heal: e.K.heal + 3 }; R.give(e, K); if (e.fuse > 2) K.poise = Math.max(K.poise || 0, 4); if (K.poise) e.poise = K.poise; if (K.shoot) e.shootT = 2.5; if (K.hop) e.hopT = 2;
    e.hp += (1.6 + (R.hp || 0) * .8) * (1 + Math.max(0, t - 180) / 340); e.hp0 = Math.max(e.hp0, e.hp); e.s *= 1.07; e.cool = .5; e.st = 'rest'; e.t = -.15; e.flash = .6;
    const x = V(e.x.x, 1.1 * e.s, e.x.z); F.gore.spray(x, V(0, .7, 0), 60, 8, .7); F.play('split'); F.play('cry', RARE(c.kind) ? TYPE[c.kind].cry || c.kind : 'runner', 'wind', e.x);
  }
  // 学来的本事里要自己找时机的：掷骨矛、射光、往前闪
  skill(e, dt, P) {
    const F = this.F, K = e.K; if (e.shoot && e.st !== 'wind' && e.st !== 'throw' && e.st !== 'beam') { e.shoot = null; e.wind = e.wind0; e.shootT = rnd(4, 7); } if (e.st !== 'run' || e.goal || e.kneel || F.hold > 0 || P.dead) return; const dx = P.x.x - e.x.x, dz = P.x.z - e.x.z, d = Math.hypot(dx, dz);
    if (K.hop && (e.hopT -= dt) <= 0 && d > 4) { e.hopT = rnd(2, 3.6); const w = F.world.route(e.x, P.x) || P.x, a = Math.atan2(w.x - e.x.x, w.z - e.x.z) + rnd(-.5, .5), l = Math.min(3, d - 2.5); F.gore.spray(V(e.x.x, 1, e.x.z), V(0, .3, 0), 18, 4, .8, 1); e.x.x += Math.sin(a) * l; e.x.z += Math.cos(a) * l; F.world.collide(e.x, K.r); e.fresh = true; }
    if (K.shoot && (e.shootT -= dt) <= 0 && d > 5 && d < 15 && F.turnT <= 0 && !(F.calm > 0) && !F.world.route(e.x, P.x)) { e.shoot = K.shoot; e.wind0 = e.wind; e.wind = K.shoot === 'gaze' ? 1.15 : .7; e.st = 'wind'; e.t = F.seen(e, P) ? 0 : -.15; e.told = false; F.turnT = .4; F.play('cry', 'spit', 'wind', e.x); }
  }
  update(dt, P, t, live) {
    const F = this.F; if (live && !F.quiet && !F.altar && t >= FUSE.at && !(F.hold > 0) && !P.dead && (this.next -= dt) <= 0) { const k = 2 + Math.min(2, (t - FUSE.at) / 200 | 0) + (F.over > 0 ? 1 : 0); this.next = this.jobs.length < k && this.start(P) ? rnd(2.6, 4.6) / (1 + .3 * (F.over || 0)) : .7; }
    for (const c of [...this.scraps]) if ((c.t += dt) > 70 && !c.eaten) this.sweep(c);
    for (const e of [...this.jobs]) {
      const J = e.meal, c = J?.c, off = () => { this.jobs.splice(this.jobs.indexOf(e), 1); if (J) this.drop(e); }; if (!J || !F.list.includes(e) || !this.has(c) || !c.A && this.kept(c) || e.st !== 'run' && e.st !== 'fall') { off(); continue; } J.t += dt;
      if (!J.on) {
        e.goal.copy(this.spot(c)); const d = Math.hypot(e.goal.x - e.x.x, e.goal.z - e.x.z); if (J.t > 6) { off(); continue; } if (d > 1.05) continue;
        J.on = true; J.t = 0; e.v.set(0, 0, 0); if (c.body) { F.world.phys.drop(c.body); F.rag.splice(F.rag.indexOf(c), 1); c.body = null; } c.loose = null; J.M = (c.A ? c.A.map(a => a.m) : c.M).map(m => m.clone()); F.play('pull'); F.play('cry', e.K.cry || e.kind, 'come', e.x);
        if (!this.told && Math.hypot(e.x.x - P.x.x, e.x.z - P.x.z) < 16) { this.told = true; F.on.say('怪物开始吞噬尸体', '吞噬后长出对应部位，并获得死者的能力。跪地时将其击中，即可中断', 5.5); }
      }
      e.kneel = true; // 尸块一段一段飞上去：贴到身上时缩进肉里
      const to = V().setFromMatrixPosition(e.M[1]); to.y += .28 * e.s; (c.A ? c.A.map(a => a.m) : c.M).forEach((m, i) => { const u = ease(T.MathUtils.clamp((J.t / FUSE.eat - i * .045) / .5, 0, 1)), a = J.M[i].elements, s = 1 - .7 * u ** 3; m.copy(J.M[i]).multiply(this.a.makeScale(s, s, s)); m.elements[12] = a[12] + (to.x - a[12]) * u; m.elements[13] = a[13] + (to.y - a[13]) * u + Math.sin(u * PI) * .35; m.elements[14] = a[14] + (to.z - a[14]) * u; }); if (!c.A) F.write(c);
      e.jit = Math.max(e.jit, .45); if ((J.d = (J.d || 0) - dt) <= 0) { J.d = .08; F.gore.spray(to, V(rnd(-1, 1), .6, rnd(-1, 1)), 7, 4, .6); }
      if (J.t >= FUSE.eat) { this.jobs.splice(this.jobs.indexOf(e), 1); this.done(e, t); }
    }
    for (const e of this.hosts) if (e.dead === undefined) this.skill(e, dt, P); this.pose(dt);
  }
  pose(dt) {
    const F = this.F; for (const k in this.m) keep(this.m[k]); const put = (a, m, r, g, tint) => { const o = this.m[a.k]; o.setMatrixAt(a.i, m); if (a.fresh) { m.toArray(o.geometry.attributes.wasI.array, a.i * 16); a.fresh = false; } o.instanceColor.array[a.i * 3] = r; o.instanceColor.array[a.i * 3 + 1] = g; o.instanceColor.array[a.i * 3 + 2] = tint; };
    for (const c of this.scraps) for (const a of c.A) put(a, a.m, 0, 0, 0);
    for (const e of [...this.hosts]) {
      if (F.slots[e.slot] !== e) { this.give(e.parts); this.hosts.splice(this.hosts.indexOf(e), 1); continue; } const alive = e.dead === undefined, C = e.M[1].elements, jump = e.last && Math.hypot(C[12] - e.last.x, C[14] - e.last.z) > 1.2; (e.last ||= V()).set(C[12], 0, C[14]);
      const want = !alive ? 0 : e.st === 'wind' ? -.8 : e.st === 'leap' || e.st === 'throw' ? .7 : 0; e.arm3 = (e.arm3 || 0) + (want - (e.arm3 || 0)) * (1 - Math.exp(-dt * (want > 0 ? 26 : 9)));
      for (const a of e.parts) { a.g = Math.min(1, a.g + dt / .45); const s = Math.max(1e-3, a.g < 1 ? ease(a.g) * (1 + .35 * Math.sin(a.g * PI)) : 1); this.a.copy(e.M[a.b]).multiply(a.m); if (a.sway) this.a.multiply(this.r.makeRotationX((e.arm3 + (alive ? .2 * Math.sin(e.age * 2.6 + a.ph) : 0)) * a.sway)); if (s !== 1) this.a.multiply(this.b.makeScale(s, s, s)); if (a.g < .15 || jump) a.fresh = true; put(a, this.a, alive ? e.flash * e.flash : 0, 0, a.k === 'plate' || a.k === 'pad' || a.k === 'helm' || a.k === 'crown' ? .1 : e.K.tint); }
    }
    for (const k in this.m) this.m[k].visible = this.free[k].length < SHAPE[k][2];
  }
}
