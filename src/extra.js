// 外接肢体：大怪掉的，直接长在身上，不占七个位置，每种一件，接了就拆不掉。增益比普通部位高，代价都落在操作上。
// 键是怪的种类。模型、动作、增益、代价都在这里；main.js 只在出刀、冲刺、受伤、跳、砸、瞄准的地方问一声。
import * as T from 'three';
import { surface } from './world.js';
import { GEO, tube } from './foes.js';
import { limb } from './gun.js';
import { J, V } from './rig.js';
import { RING, STAR, CUT, MIST } from './fx.js';
import { TOUGH } from './grafts.js';
const clamp = T.MathUtils.clamp, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), DOWN = V(0, -1, 0);
export const EXTRA = {
  brute: { name: '背部铁臂', gain: '每第三刀追加一次重砸，伤及前方怪物', cost: '出刀后，身体被惯性带向前方' },
  elite: { name: '脊背钩爪', gain: '冲刺可钩住九米内的怪物，将你拉至其身前并造成伤害', cost: '冲刺方向受最近的怪物牵引' },
  wrap: { name: '缠身筋带', gain: '承受伤害降低三成', cost: '无法二段跳' },
  maw: { name: '腹部巨口', gain: '自动咬死贴身的小型怪物，并回复血量', cost: '八秒未进食，将拖动你走向最近的怪物' },
  door: { name: '肩后长手', gain: '每五秒将远处的怪物拖至身前', cost: '四分之一的概率误抓大型怪物' },
  chain: { name: '拖尾躯干', gain: '下劈范围加倍，且不消耗筋', cost: '转身迟缓，急停时滑行' },
  watch: { name: '枕部眼球', gain: '自动弹开来自背后的攻击，间隔五秒', cost: '瞄准时，准心缓慢偏向其他怪物' },
};
const BITE = 1.1, HUNGRY = 8, GRAB = 5, WATCH = 5, HOOK = 9, TAIL = 4, GAP = .40;
// 一种零件一个网格。前一半长在身上，后一半是掉在地上还没捡的
class Part {
  constructor(scene, geo, kind, n) { this.geo = geo; this.n = n; geo.setAttribute('wasI', new T.InstancedBufferAttribute(new Float32Array(n * 32), 16).setUsage(T.DynamicDrawUsage)); const m = this.mesh = new T.InstancedMesh(geo, surface(kind), n * 2); m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.instanceMatrix.array.fill(0); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.visible = false; scene.add(m); this.used = new Set(); this.last = new Set(); }
  begin() { this.mesh.geometry.attributes.wasI.array.set(this.mesh.instanceMatrix.array); [this.used, this.last] = [this.last, this.used]; this.used.clear(); }
  put(i, m, wan = 0) { this.used.add(i); this.mesh.material.userData.wan.value = wan; this.mesh.setMatrixAt(i, m); if (!this.last.has(i)) this.geo.attributes.wasI.array.set(m.elements, i * 16); }
  end() { for (const i of this.last) if (!this.used.has(i)) this.mesh.instanceMatrix.array.fill(0, i * 16, i * 16 + 16); this.mesh.visible = this.used.size > 0; this.mesh.instanceMatrix.needsUpdate = this.geo.attributes.wasI.needsUpdate = true; }
}
const band = (w, d, seed) => limb(Array.from({ length: 13 }, (_, i) => { const a = i / 12 * 6.283; return [Math.sin(a) * w, .035 * Math.sin(a * 2 + seed) + .02 * Math.sin(a * 5 + seed * 3), Math.cos(a) * d]; }), t => .017 + .007 * Math.sin(t * 19 + seed), 44, 7, .25);
export class Extras {
  constructor(scene, her, o) {
    Object.assign(this, o); this.her = her; this.on = {}; this.t = 0; const P = (g, k, n) => new Part(scene, g, k, n);
    this.part = {
      up: P(GEO.armU(), 'flesh', 1), fore: P(GEO.armF(), 'flesh', 1), sleeve: P(tube([[-.30, .052, .052, .052], [-.27, .066, .066, .066], [-.10, .060, .060, .060], [-.02, .072, .072, .072], [.0, .058, .058, .058]], 14), 'iron', 2), drum: P(tube([[-.34, .08, .08, .08], [-.33, .135, .135, .135], [-.29, .145, .145, .145], [-.27, .132, .132, .132], [-.17, .132, .132, .132], [-.15, .143, .143, .143], [-.13, .132, .132, .132], [-.03, .132, .132, .132], [-.01, .143, .143, .143], [.02, .12, .12, .12]], 18), 'iron', 1),
      bone: P(GEO.armF(), 'bone', 4), claw: P(GEO.claw(), 'bone', 3), band0: P(band(.195, .165, 1), 'growth', 1), band1: P(band(.185, .16, 4), 'growth', 1), band2: P(band(.18, .155, 2.4), 'growth', 2), ring: P(band(.072, .072, 3), 'growth', 4),
      pale: P(GEO.armF(), 'doll', 8), palm: P(GEO.hand(), 'doll', 2), torso: P(GEO.chest(), 'flesh', TAIL), leg: P(GEO.armF(), 'flesh', TAIL * 4), nail: P(GEO.claw(), 'bone', TAIL * 2), stalk: P(GEO.armU(), 'growth', 3), ball: P(new T.SphereGeometry(1, 22, 16), 'eyeball', 3), lid: P(new T.TorusGeometry(1, .26, 8, 22), 'growth', 1),
    };
    this.jaw = this.foes.maws.free.pop(); this.jaw.lump.visible = false; this.bodies = [...Object.values(this.part).map(p => ({ mesh: p.mesh, inst: true }))]; /* 嘴的动态模糊已经由 foes.bodies 登记过，再登一次材质会错 */
    this.m = new T.Matrix4(); this.q = new T.Quaternion(); this.s = V(); this.w = V(); this.inv = new T.Matrix4(); this.I = new T.Quaternion(); this.trail = null; this.clear();
  }
  clear() { this.on = {}; this.cut = 0; this.smash = -1; this.lunge = null; this.fed = this.biteT = this.gape = 0; this.grabT = 2; this.pull = null; this.guardT = 0; this.reach = 0; this.throwT = 9; this.aimAt = null; this.trail = null; this.push = V(); this.loose = []; }
  own(k) { return !!this.on[k]; } // 接着没有
  has(k) { return !!this.on[k] && !this.on[k].dead; } // 接着，而且还能用
  get alive() { return Object.keys(this.on).filter(k => !this.on[k].dead); }
  get n() { return this.alive.length; }
  // 伤到底就坏死：还挂在身上，增益和代价都没了，修补后恢复
  wear(n) { const L = this.alive, k = L[Math.random() * L.length | 0], g = this.on[k], was = g.hp; g.hp = Math.max(0, g.hp - Math.min(.5, n / TOUGH(3))); const broke = g.hp <= .001; if (broke) { g.dead = true; g.hp = 0; if (k === 'door') this.pull = null; if (k === 'elite' && this.P.dash) this.P.dash.hook = null; if (k === 'brute') { this.lunge = null; this.smash = -1; } } return { k, was, hp: g.hp, broke }; }
  // 最该修的一件；dead 为真时连坏死的也算，而且先修坏死的
  worst(dead) { return Object.keys(this.on).filter(k => this.on[k].hp < 1 && (dead || !this.on[k].dead)).sort((a, b) => this.on[a].hp - this.on[b].hp)[0]; }
  mend(k, v) { const g = this.on[k]; if (!g || g.dead) return false; g.hp = Math.min(1, g.hp + v); return true; }
  add(k) { this.on[k] = { g: 0, hp: 1, dead: false }; if (k === 'maw') this.fed = 0; if (k === 'door') this.grabT = 2; }
  // ---- 增益和代价
  prey(m) { return m !== this.P.exec?.e /* 等着处决的留给你 */ && !m.K.boss && m.K.poise === undefined && !m.K.ghost && !m.K.skin && !m.K.lips && !m.K.stand && m.st !== 'fall' && !this.foes.shut(m); }
  big(m) { return m !== this.P.exec?.e && !m.K.boss && !m.K.hull && !m.K.lips && !m.tr && m.K.poise !== undefined; }
  nearest(far, ok = () => true) { let b = null, s = far; const x = this.P.x; for (const m of this.foes.list) { if (m.K.boss || m.K.ghost || m.lead || !ok(m)) continue; const d = Math.hypot(m.x.x - x.x, m.x.z - x.z); if (d < s) { s = d; b = m; } } return b && { m: b, d: s, a: Math.atan2(b.x.x - x.x, b.x.z - x.z) }; }
  // 出了一刀：第三刀铁臂跟着砸下去；每一刀都把人往前带一步
  slash(a) { if (!this.has('brute')) return; if (!this.P.slide) this.lunge = { t: .15, a }; if (++this.cut % 3 === 0) { this.smash = .30; this.hitAt = a; this.hit = false; this.play('swing', true); } }
  slam() {
    const P = this.P, s = Math.sin(this.hitAt), c = Math.cos(this.hitAt), at = V(P.x.x + s * 1.5, .1, P.x.z + c * 1.5); this.fx.add(RING, V(at.x, .06, at.z), 4.6, .7); this.fx.add(STAR, at.clone().setY(.4), 1.2, .13); this.play('slam'); this.gore.spray(at, V(0, .8, 0), 40, 8, .8, 1); this.gore.spray(at, V(s * .4, .7, c * .4), 40, 7, .5); this.gore.mark(at.x, at.z, 1.1); this.world.phys.blast(at, 3, 7); P.shake = Math.max(P.shake, 1); P.stop = Math.max(P.stop, .045);
    for (const m of [...this.foes.list]) { const x = m.x.x - at.x, z = m.x.z - at.z, d = Math.hypot(x, z) || 1; if (d < 2.4 + m.K.r && m.x.y < 1.6 && !m.K.ghost) this.foes.hit(m, 3 * this.might(), V(x / d, 0, z / d), true); }
  }
  // 冲刺：往最近的怪那边歪；歪得过去（差不到半圈的四分之一）就钩住它，整段把人拉过去
  dash(d) {
    if (!this.has('elite')) return null; const n = this.nearest(HOOK, m => !this.world.route(this.P.x, m.x)); if (!n) return null; const a = Math.atan2(d.x, d.z), off = wrap(n.a - a), to = a + clamp(off, -.8, .8); d.set(Math.sin(to), 0, Math.cos(to)); if (Math.abs(off) > .8 || n.d < 1.6) return null; this.throwT = 0; this.hooked = n.m; this.play('pull'); return n.m;
  }
  // 冲刺途中：对着钩住的怪，直到贴身。返回 true 表示还在拉
  reel(D) {
    const m = D.hook, P = this.P; if (!m) return false; const x = m.x.x - P.x.x, z = m.x.z - P.x.z, d = Math.hypot(x, z) || 1; if (!this.foes.list.includes(m) || (D.long = (D.long || 0) + 1) > 34) { D.hook = null; return false; }
    if (d < 1.35 + m.K.r) { D.hook = null; this.foes.hit(m, 2 * this.might(), V(x / d, 0, z / d), true, false, 'dash'); this.play('flesh', true); this.gore.spray(V(m.x.x, 1.2, m.x.z), V(x / d, .4, z / d), 50, 8, .6); P.shake = Math.max(P.shake, .8); P.stop = Math.max(P.stop, .05); if (P.dash === D) P.dash = null; P.v.multiplyScalar(.15); P.settle = .12; return false; } D.d.set(x / d, 0, z / d); return true;
  }
  // 背后挨打：眼睛看见了，替你弹开
  behind(d) { if (!this.has('watch') || this.guardT > 0 || this.P.dead) return false; const f = this.P.face, from = Math.atan2(-d.x, -d.z); if (!d.x && !d.z || Math.abs(wrap(from - f)) < 1.75) return false; this.guardT = WATCH; return true; }
  get armor() { return this.has('wrap') ? .7 : 1; }
  update(dt, real, live) {
    const P = this.P, F = this.foes; this.t += dt; this.push.set(0, 0, 0); this.guardT -= dt; for (const k in this.on) this.on[k].g += dt; live &&= !P.dead; const busy = P.carve || P.attack?.exec || P.dash || P.slam || P.hook;
    if (this.lunge) { const L = this.lunge; if ((L.t -= dt) <= 0 || busy || P.dead) this.lunge = null; else this.push.set(Math.sin(L.a) * 9, 0, Math.cos(L.a) * 9); }
    if (this.smash > -1) { this.smash -= dt; if (!this.hit && this.smash < .16) { this.hit = true; if (!P.dead) this.slam(); } }
    if (this.has('maw')) {
      this.fed += dt; this.biteT -= dt; const n = live && this.biteT <= 0 && !P.carve ? this.nearest(1.75, m => this.prey(m)) : null; let to = this.fed > HUNGRY ? .55 + .3 * Math.sin(this.t * 9) : .04 + .05 * Math.max(0, Math.sin(this.t * 2.3)); if (this.biteT > BITE - .14) to = this.biteT > BITE - .07 ? 1.1 : 0;
      if (n) { this.biteT = BITE; this.fed = 0; this.gape = 1; const by = F.by, m = n.m, x = Math.sin(n.a), z = Math.cos(n.a); F.hit(m, 5 * this.might(), V(x, 0, z), true, true, 'bite'); F.by = by; P.hp = Math.min(this.full(), P.hp + 4); this.gore.spray(V(P.x.x + x * .5, P.x.y + 1.1, P.x.z + z * .5), V(-x * .2, .5, -z * .2), 50, 6, .7); this.play('gush', .7); this.play('lop', 1); }
      this.gape += (to - this.gape) * (1 - Math.exp(-dt * 26)); if (this.fed > HUNGRY && live && !busy && !P.air) { const q = this.nearest(22); if (q && q.d > 1.5) { this.push.x += Math.sin(q.a) * 2.8; this.push.z += Math.cos(q.a) * 2.8; } if (!this.moan) { this.moan = true; this.play('gush', 1); } } else this.moan = false;
    }
    if (this.has('door')) {
      const L = this.pull; if (L) { L.t += dt; const m = L.m, x = P.x.x - m.x.x, z = P.x.z - m.x.z, d = Math.hypot(x, z) || 1; if (!F.list.includes(m) || L.t > .75 || P.dead) this.pull = null; else if (L.t > .14) { const v = Math.min(26, Math.max(0, d - L.stop) / Math.max(dt, .004)); if (d - L.stop < .1) { this.pull = null; m.st = 'hurt'; m.t = L.big ? .2 : -.55; m.v.set(0, 0, 0); if (L.big) m.cool = 0; } else { m.x.x += x / d * v * dt; m.x.z += z / d * v * dt; this.world.collide(m.x, m.K.r); if (!L.big) { m.st = 'hurt'; m.t = -.3; } m.v.set(0, 0, 0); } } }
      else if (live && !P.carve && (this.grabT -= dt) <= 0) { const see = m => Math.hypot(m.x.x - P.x.x, m.x.z - P.x.z) > 4.5 && !this.world.route(P.x, m.x), big = Math.random() < .25 && this.nearest(17, m => this.big(m) && see(m)), n = big || this.nearest(14, m => this.prey(m) && see(m)); if (n) { this.grabT = GRAB; this.pull = { m: n.m, t: 0, big: !!big, stop: big ? 2.4 : 1.5 }; this.play('swing', true); this.play('pull'); } else this.grabT = .4; }
    }
    this.reach += ((this.pull ? 1 : 0) - this.reach) * (1 - Math.exp(-dt * (this.pull ? 22 : 7)));
    if (this.has('watch') && P.aiming && live) { const A = this.aimAt; if (!A || A.t <= 0 || !F.list.includes(A.m)) { let b = null, s = 1.1; for (const m of F.list) { const x = m.x.x - P.x.x, z = m.x.z - P.x.z, o = Math.abs(wrap(Math.atan2(x, z) - P.yaw)); if (o > .1 && o < s && Math.hypot(x, z) < 20) { s = o; b = m; } } this.aimAt = b && { m: b, t: 1.2 }; } else { A.t -= real; const o = wrap(Math.atan2(A.m.x.x - P.x.x, A.m.x.z - P.x.z) - P.yaw); P.yaw += clamp(o * 6, -1, 1) * .30 * real; } } else this.aimAt = null;
    this.throwT += dt; this.draw(dt);
  }
  // ---- 模型。所有点都在她身上的坐标里（z 朝前，x 正是左边）
  seg(k, i, a, b, r, L, at = a, rz = r) { const A = this.A, g = this.g, p = V().copy(a).sub(A).multiplyScalar(g).add(A), e = V().copy(b).sub(A).multiplyScalar(g).add(A), l = p.distanceTo(e) || 1e-4; this.q.setFromUnitVectors(DOWN, e.clone().sub(p).divideScalar(l)); this.m.compose(at === b ? e : p, this.q, this.s.set(r * g, l / L, rz * g)); this.emit(k, i); }
  blob(k, i, p, q, x, y = x, z = x) { const g = this.g; this.m.compose(V().copy(p).sub(this.A).multiplyScalar(g).add(this.A), q, this.s.set(x * g, y * g, z * g)); this.emit(k, i); }
  emit(k, i) { if (this.sink) return this.sink(this.part[k].geo, this.m.clone()); this.m.premultiply(this.R); this.part[k].put(i + this.base * this.part[k].n, this.m, this.limp ? 1 : 0); }
  at(bone, x, y, z) { const b = this.B(bone); return V(x, y, z).applyQuaternion(b.q).add(b.p); }
  local(x, y, z) { return V(x, y, z).applyMatrix4(this.inv); }
  shape = {
    // 铁臂：平时举在右肩上方，桶朝前；砸的时候整条抡下来
    brute() { const u = this.live && this.smash > .02 ? this.smash > .16 ? (.30 - this.smash) / .14 : 1 : this.live ? clamp(1 + this.smash * 4, 0, 1) : 0, k = u * u, A = this.A = this.at('chest', -.11, .17, -.10), sw = .03 * Math.sin(this.t * 1.7), z = this.live ? this.P.aimW || 0 : 0 /* 瞄准时往左收，别挡准心 */, H = A.clone().add(V(-.20 + .22 * k + .16 * z * (1 - k), .56 - 1.45 * k + sw, -.06 + 1.12 * k)), _ = this.limp && H.copy(A).add(V(-.16, -.98, -.16)) /* 坏死：整条垂着 */, D = H.clone().sub(A), l = Math.min(D.length(), 1.12), E = A.clone().addScaledVector(D, .46).add(V(-.30 + .24 * z, .06 + .34 * k, -.30 + .28 * k).multiplyScalar(1.15 - .45 * l)); this.seg('up', 0, A, E, 2.0, .32); this.seg('sleeve', 0, A.clone().lerp(E, .30), A.clone().lerp(E, .86), 1.12, .30); this.seg('fore', 0, E, H, 2.1, .33); this.seg('sleeve', 1, E.clone().lerp(H, .22), E.clone().lerp(H, .84), 1.0, .30); const f = H.clone().sub(E).normalize(); this.seg('drum', 0, H.clone().addScaledVector(f, -.06), H.clone().addScaledVector(f, .30), 1.0, .36); },
    // 钩爪：蝎尾一样从背后弓过头顶；冲刺时甩直，钩在怪身上
    elite() { const A = this.A = this.at('chest', .08, .10, -.11), T0 = this.t, w = .04 * Math.sin(T0 * 1.3), rest = [A, A.clone().add(V(.15, .24, -.34)), A.clone().add(V(.24 + w, .66, -.40)), A.clone().add(V(.20 + w, .92, -.10)), A.clone().add(V(.13 + w, .86, .24))], m = this.hooked, h = this.live && m ? clamp(this.throwT / .06, 0, 1) * clamp((.34 - this.throwT) / .14, 0, 1) : 0; let P = this.limp ? [[0, 0, 0], [.07, .02, -.20], [.13, -.28, -.27], [.14, -.62, -.24], [.10, -.92, -.20]].map(p => A.clone().add(V(...p))) : rest; if (h > 0 && !this.limp) { const to = this.local(m.x.x, m.x.y + 1.2, m.x.z); P = rest.map((p, i) => p.clone().lerp(A.clone().lerp(to, i / 4).add(V(0, .25 * Math.sin(i / 4 * 3.14), 0)), i ? h : 0)); } for (let i = 0; i < 4; i++) this.seg('bone', i, P[i], P[i + 1], 2.5 - .32 * i, .34); const f = P[4].clone().sub(P[3]).normalize().add(V(0, this.limp ? 0 : -.55 * (1 - h), 0)).normalize(); for (let i = 0; i < 3; i++) { const o = V((i - 1) * .09, i === 1 ? .05 : -.02, 0), a = P[4].clone().addScaledVector(f, -.22).add(o.clone().multiplyScalar(.4)); this.seg('claw', i, a, a.clone().addScaledVector(f, .60).add(o), 2.0, .74); } },
    // 筋带：一圈圈勒在躯干、上臂和大腿上
    wrap() { this.A = this.at('spine', 0, .05, 0); const c = this.B('chest'), h = this.B('hips'), s = this.B('spine'), t = (x, z) => new T.Quaternion().setFromEuler(new T.Euler(x, 0, z)), p = 1 + .012 * Math.sin(this.t * 3.1); this.blob('band0', 0, this.at('chest', 0, .13, .012), c.q.clone().multiply(t(.12, .42)), p); this.blob('band1', 0, this.at('chest', 0, .03, .01), c.q.clone().multiply(t(-.05, -.36)), p); this.blob('band2', 0, this.at('spine', 0, .01, .01), s.q.clone().multiply(t(.06, .22)), p); this.blob('band2', 1, this.at('hips', 0, .05, .008), h.q.clone().multiply(t(0, -.25)), p * 1.06); [['upL', -.10, 1], ['upR', -.10, 1], ['thighL', -.17, 1.45], ['thighR', -.17, 1.45]].forEach(([b, y, k], i) => this.blob('ring', i, this.at(b, i % 2 ? -.012 : .012, y, 0), this.B(b).q.clone().multiply(t(.2, i % 2 ? .3 : -.3)), k)); },
    maw() { this.A = this.at('spine', 0, .02, .12); },
    // 长手：两条，折在肩后垂着；抓的时候一起甩出去
    door() { const m = this.live && this.pull?.m || this.live && this.seen, r = this.live ? this.reach : 0; if (this.live && this.pull) this.seen = this.pull.m; const to = m && r > .02 ? this.local(m.x.x, m.x.y + 1.1, m.x.z) : null; const z = this.live ? this.P.aimW || 0 : 0; [1, -1].forEach((q, n) => { const s = q < 0 ? q * (1 - .55 * z) : q, A = this.at('chest', .10 * q, .20, -.10), w = Math.sin(this.t * 1.1 + n * 2), P = [A, A.clone().add(V(.20 * s, .20, -.26)), A.clone().add(V(.42 * s, .02 + .03 * w, -.38)), A.clone().add(V(.50 * s, -.34, -.24 + .04 * w)), A.clone().add(V(.44 * s, -.66, -.10 + .07 * w))]; this.A = A; if (this.limp) [[.15, .03, -.20], [.24, -.28, -.25], [.25, -.62, -.23], [.20, -.95, -.18]].forEach(([x, y, z], i) => P[i + 1].copy(A).add(V(x * q, y, z))); else if (to) P.forEach((p, i) => { if (i) p.lerp(A.clone().lerp(to, i / 4 * .93).add(V(.12 * s * Math.sin(i * 1.9), .10 * Math.sin(i * 2.6 + n), 0)), r); }); for (let i = 0; i < 4; i++) this.seg('pale', n * 4 + i, P[i], P[i + 1], 1.75 - .14 * i, .34); const f = P[4].clone().sub(P[3]).normalize(); const a = P[4].clone().addScaledVector(f, -.42); this.seg('palm', n, a, a.clone().addScaledVector(f, 1), 1.5, .78); }); },
    // 拖尾：四节躯干从后腰拖在地上，用自己的小手跟着爬
    chain() { const A = this.A = this.at('hips', 0, .02, -.10), pts = [A]; if (this.live && this.trail) for (const p of this.trail) pts.push(this.local(p.x, p.y, p.z)); else for (let i = 1; i <= TAIL; i++) pts.push(V(.10 * Math.sin(i * 1.3), i === 1 ? .62 : .17, A.z - .18 - GAP * .85 * i + (i === 1 ? .1 : 0))); for (let i = 0; i < TAIL; i++) { const a = pts[i], b = pts[i + 1], k = 1.0 - .11 * i, d = b.clone().sub(a).normalize(), side = V(d.z, 0, -d.x).normalize(), mid = a.clone().lerp(b, .45); this.seg('torso', i, a, b, k * 1.05, .52, b, k * .95); for (const s of [1, -1]) { const w = this.limp ? .9 : Math.sin(this.t * 7 + i * 2.1 + s), n = i * 2 + (s > 0 ? 0 : 1), sh = mid.clone().addScaledVector(side, .10 * s * k), el = sh.clone().addScaledVector(side, .22 * s).add(V(0, .13, 0)).addScaledVector(d, -.08 * w), ha = el.clone().addScaledVector(side, .10 * s).addScaledVector(d, -.12 * w); ha.y = i ? .03 : el.y - .28; this.seg('leg', n * 2, sh, el, 1.35 * k, .34); this.seg('leg', n * 2 + 1, el, ha, 1.15 * k, .34); this.seg('nail', n, el, ha.clone().addScaledVector(ha.clone().sub(el), .15), 1.0, .72); } } },
    // 后脑眼：肉柄从后颈顶出头发，眼珠自己找人看
    watch() { const A = this.A = this.at('neck', 0, .03, -.04), w = .02 * Math.sin(this.t * 1.9), P = [A, this.at('head', 0, .02, -.15), this.at('head', .02 + w, .14, -.24), this.at('head', .03 + w, .235, -.255)]; if (this.limp) { P[2] = this.at('head', .03, .03, -.24); P[3] = this.at('head', .04, -.13, -.25); } for (let i = 0; i < 3; i++) this.seg('stalk', i, P[i], P[i + 1], 1.0 - .1 * i, .30); const n = this.live && !this.limp && this.nearest(18), to = n ? this.local(n.m.x.x, 1.2, n.m.x.z).sub(P[3]).normalize() : V(.2 * Math.sin(this.t * .9), -.1, -1).normalize(); this.look = (this.look || V(0, 0, -1)).lerp(to, .16).normalize(); const q = new T.Quaternion().setFromUnitVectors(V(0, 0, 1), this.live ? this.look : V(0, 0, -1)), c = P[3].clone().add(V(0, .035, 0)), r = .072 * (this.live && this.guardT > WATCH - .3 ? 1.35 : 1); this.blob('ball', 0, c, q, r); this.blob('lid', 0, c.clone().addScaledVector(V(0, 0, 1).applyQuaternion(q), r * .25), q, r * .93); this.blob('ball', 1, this.at('head', -.055, .10, -.19), q, .026); this.blob('ball', 2, this.at('head', .075, .06, -.18), q, .021); },
  };
  B(b) { return this.live ? this.her.b[b] : { p: J[b], q: this.I }; }
  draw(dt) {
    for (const k in this.part) this.part[k].begin(); this.live = true; this.base = 0; this.sink = null; this.R = this.her.root.matrixWorld; this.inv.copy(this.R).invert(); if (this.own('chain')) this.drag(dt); else this.trail = null;
    for (const k in this.on) { const t = this.on[k].g; this.g = 1 - Math.exp(-t * 8) * Math.cos(t * 15); this.limp = this.on[k].dead; this.shape[k].call(this); } this.limp = false;
    this.live = false; this.base = 1; for (const L of this.loose) { this.g = 1; this.R = this.lie(L); this.shape[L.k].call(this); } this.live = true; for (const k in this.part) this.part[k].end(); this.chew();
  }
  // 掉在地上的：整件放平，中心落在那一点
  lie(L) { const [y, z] = { brute: [1.75, 0], elite: [1.85, -.2], wrap: [1.2, 0], maw: [1.1, .1], door: [1.35, -.3], chain: [0, -1.1], watch: [1.7, -.2] }[L.k]; return new T.Matrix4().makeTranslation(L.x.x, L.k === 'chain' ? .02 : .16, L.x.z).multiply(new T.Matrix4().makeRotationY(L.a)).multiply(new T.Matrix4().makeRotationX(L.k === 'chain' ? 0 : -1.45)).multiply(new T.Matrix4().makeTranslation(0, -y, -z)); }
  // 拖尾的四个点在世界里，一个拽着一个走
  drag(dt) { const a = this.her.b.hips, A = V(0, .02, -.10).applyQuaternion(a.q).add(a.p).applyMatrix4(this.R), f = this.P.face; this.trail ||= Array.from({ length: TAIL }, (_, i) => V(A.x - Math.sin(f) * GAP * (i + 1), .17, A.z - Math.cos(f) * GAP * (i + 1))); let o = A; this.trail.forEach((p, i) => { p.y += ((i ? Math.max(.17, o.y - .75) : Math.max(.17, A.y - .36)) - p.y) * (1 - Math.exp(-dt * 14)); const x = p.x - o.x, z = p.z - o.z, l = Math.hypot(x, z) || 1, g = i ? GAP : GAP * .7; p.x = o.x + x / l * g; p.z = o.z + z / l * g; if (l > 6) p.set(o.x - Math.sin(f) * g, p.y, o.z - Math.cos(f) * g); o = p; }); }
  // 腹部的嘴：和怪用同一张照片、同一套滤镜
  chew() {
    const d = this.jaw, L = this.loose.find(l => l.k === 'maw'), on = this.own('maw'), rot = on && this.on.maw.dead; d.G.visible = on || !!L; if (!d.G.visible) return; const g = rot ? .32 : on ? this.gape : .1, o = d.G; this.live = on; const p = this.at('spine', 0, .0, .155), q = this.B('spine').q, k = on ? this.on.maw.g : 9, s = .150 * (1 - Math.exp(-k * 8) * Math.cos(k * 15)); this.live = true; this.m.compose(p, q, this.s.set(s, s * 1.05, s)).premultiply(on ? this.her.root.matrixWorld : this.lie(L)); this.m.decompose(o.position, o.quaternion, o.scale);
    d.up.position.set(0, .40 * g, -.05 * g); d.up.rotation.set(-.2 * g, 0, .02 * Math.sin(this.t * 5) * (1 - g) * (rot ? 0 : 1)); d.lo.position.set(0, -.46 * g, -.05 * g); d.lo.rotation.set(.22 * g, 0, 0); d.hole.scale.set(1, Math.max(.02, g), 1); d.hole.visible = g > .08; d.lump.visible = false; d.U.uGlow.value = rot ? .02 : .3; d.mi.emissiveIntensity = .12 + .22 * g; if (on) d.U.uHurt.value = .45;
  }
  // 给右下角剪影用：站直时每个零件的网格和位置
  still() { const out = []; this.live = false; this.g = 1; this.R = null; let dim; this.sink = (geo, m) => out.push([geo, m, dim]); for (const k in this.on) { dim = this.on[k].hp < .4; this.limp = this.on[k].dead; if (k === 'maw') { this.m.compose(V(0, 1.06, .15), this.I, this.s.set(.165, .17, .1)); out.push([this.jaw.lo.children[0].geometry, this.m.clone(), dim]); } else this.shape[k].call(this); } this.limp = false; this.sink = null; this.live = true; return out; }
}
