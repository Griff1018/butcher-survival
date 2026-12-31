// 处决：三套专门的动作，不借连斩的招式。怪被钉在刀上、掐在手里，跟着她的动作走，到最后一下才断。
//  hoist 挑起撕开：刺穿，整个挑离地，再往下撕成几截　behead 掐颈斩首：右手掐住脖子拽过来，横刀割头
//  stomp 踏身贯顶：给大块头和 boss，跳上去把刀插进去、拧半圈、连血带肉拔出来，蹬开
import * as T from 'three';
import { pose, IDLE } from './motion.js';
import { V } from './rig.js';
const wide = { fR: [-.24, -.34, -32, 34], fL: [.2, .36, 14] }, lunge = { fR: [-.2, .24, -6], fL: [.24, -.4, 50, 20] }, planted = { fR: [-.2, .52, -4], fL: [.2, -.40, 18, 40] }, tuck = { fR: [-.14, .20, -8, 10, .20], fL: [.14, .06, 12, 30, .16] };
// beats：[时间, 名字]；hit：真正断开的一刻；cut：这段时间里刀才拖出刀光
export const FIN = {
  hoist: { name: '挑起撕开', dur: .62, chain: .52, hit: .43, push: 0, roll: 0, heavy: true, cut: [.37, .50], beats: [[.085, 'stab'], [.20, 'hoist']], keys: [
    [0, pose({ hip: [.04, -.26, -.14], pel: [12, 40, 0], sp: [8, 40, 0], L: [.36, 1.1, -.22], k: [-.25, .1, 1], R: [-.04, 1.32, .46], ...lunge })],
    [.085, pose({ hip: [-.02, -.35, .24], pel: [22, -30, 0], sp: [20, -34, 0], head: [6, 0, 0], L: [.08, 1.18, .60], k: [-.05, .10, 1], R: [-.42, 1.16, -.24], ...planted })],
    [.17, pose({ hip: [-.01, -.40, .16], pel: [24, -20, 0], sp: [24, -22, 0], head: [4, 0, 0], L: [.10, 1.02, .50], k: [0, .55, .8], R: [-.02, 1.04, .46], ...planted })],
    [.29, pose({ hip: [0, -.07, .06], pel: [-6, 6, 0], sp: [-16, 8, 0], head: [-22, 0, 0], L: [.12, 1.72, .34], k: [0, .86, .5], R: [.02, 1.58, .34], ...planted })],
    [.365, pose({ hip: [0, -.06, .05], pel: [-8, 10, 0], sp: [-20, 14, 3], head: [-24, 0, 0], L: [.15, 1.78, .28], k: [.05, .9, .42], R: [.02, 1.64, .30], ...planted })],
    [.44, pose({ hip: [-.02, -.36, .16], pel: [30, -18, 0], sp: [36, -22, -8], head: [12, 0, 0], L: [-.16, .98, .42], k: [-.4, -1, .5], R: [-.44, 1.2, -.2], ...planted })],
    [.52, pose({ hip: [-.02, -.37, .15], pel: [30, -20, 0], sp: [34, -24, -8], head: [2, 8, 6], L: [-.24, .96, .30], k: [-.6, -1, .1], R: [-.46, 1.24, -.22], ...planted })],
    [.62, IDLE]] },
  behead: { name: '掐颈斩首', dur: .60, chain: .50, hit: .33, push: 0, roll: .14, heavy: true, cut: [.27, .42], beats: [[.075, 'grab'], [.17, 'yank']], keys: [
    [0, pose({ hip: [.02, -.18, -.04], pel: [6, -16, 0], sp: [6, -20, 0], L: [-.10, 1.12, .34], k: [-1, -.1, .1], R: [-.26, 1.36, .10], ...wide })],
    [.075, pose({ hip: [-.02, -.20, .16], pel: [12, 22, 0], sp: [12, 26, 0], head: [2, -6, 0], L: [.34, 1.12, -.02], k: [.5, -.4, -.6], R: [-.06, 1.44, .60], ...planted })],
    [.18, pose({ hip: [-.01, -.12, .02], pel: [0, -20, 0], sp: [-2, -26, 0], head: [4, 10, 8], L: [-.24, 1.40, .24], k: [-1, .10, -.35], R: [-.20, 1.42, .40], ...planted })],
    [.27, pose({ hip: [0, -.12, .04], pel: [2, -30, 0], sp: [0, -38, -4], head: [6, 16, 12], L: [-.32, 1.46, .14], k: [-1, .12, -.6], R: [-.18, 1.42, .40], ...planted })],
    [.34, pose({ hip: [.02, -.16, .12], pel: [8, 18, 0], sp: [8, 24, 0], head: [2, -4, -4], L: [.40, 1.44, .34], k: [.7, .06, .7], R: [-.24, 1.40, .36], ...planted })],
    [.42, pose({ hip: [.04, -.14, .10], pel: [4, 32, -2], sp: [-2, 40, 4], head: [-4, -10, -8], L: [.56, 1.40, .02], k: [.9, .1, -.4], R: [-.30, 1.30, .28], ...planted })],
    [.60, IDLE]] },
  stomp: { name: '踏身贯顶', dur: .74, chain: .62, hit: .53, push: 0, roll: 0, heavy: true, cut: [.10, .20], lift: [[0, 0], [.06, .05], [.16, 1], [.50, .94], [.54, 1], [.74, .9]], beats: [[.19, 'plunge'], [.34, 'twist']], keys: [
    [0, pose({ hip: [0, -.34, -.02], pel: [28, 0, 0], sp: [24, 0, 0], L: [.32, .92, -.10], k: [.2, -.2, 1], R: [-.32, .92, -.10], ...wide })],
    [.11, pose({ hip: [0, .02, -.04], pel: [-10, 0, 0], sp: [-20, 4, 0], head: [26, 0, 0], L: [.10, 1.86, .06], k: [0, .3, -1], R: [-.04, 1.84, .08], ...tuck })],
    [.19, pose({ hip: [0, -.36, .04], pel: [34, -4, 0], sp: [38, -4, 0], head: [10, 0, 0], L: [.05, 1.06, .50], k: [0, -1, .22], R: [-.05, 1.14, .48], ...planted })],
    [.28, pose({ hip: [.02, -.38, .05], pel: [36, 4, 4], sp: [40, 6, 6], head: [10, 0, 6], L: [.09, 1.0, .48], k: [.25, -1, .15], R: [-.02, 1.08, .48], ...planted })],
    [.36, pose({ hip: [-.03, -.39, .05], pel: [36, -10, -6], sp: [42, -14, -8], head: [8, 0, -8], L: [-.02, .98, .50], k: [-.45, -1, .1], R: [-.12, 1.06, .48], ...planted })],
    [.45, pose({ hip: [0, -.40, .06], pel: [36, 0, 0], sp: [42, 0, 0], head: [8, 0, 0], L: [.05, .98, .50], k: [0, -1, .2], R: [-.05, 1.06, .48], ...planted })],
    [.55, pose({ hip: [0, -.06, -.10], pel: [-10, 14, 0], sp: [-20, 20, 0], head: [8, 0, 0], L: [.42, 1.74, -.02], k: [.4, .8, -.5], R: [-.44, 1.40, .14], fR: [-.14, .34, -8, 10, .14], fL: [.16, .10, 12, 30, .06] })],
    [.74, IDLE]] },
};
// 把一套动作的时间拉开：map 是 [原来第几秒, 现在第几秒]，more 是中间多加的姿势，beats 是多加的拍子
const slow = (id, map, more = [], beats = []) => { const F = FIN[id], f = t => { let i = 0; while (i < map.length - 2 && t > map[i + 1][0]) i++; const [a, b] = [map[i], map[i + 1]]; return b[1] + (t - b[0]) * (b[1] - a[1]) / (b[0] - a[0]); }; for (const k of F.keys) k[0] = f(k[0]); F.keys.push(...more); F.keys.sort((a, b) => a[0] - b[0]); for (const b of F.beats) b[0] = f(b[0]); F.beats.push(...beats); F.beats.sort((a, b) => a[0] - b[0]); F.hit = f(F.hit); F.dur = f(F.dur); F.chain = f(F.chain); F.cut = F.cut.map(f); if (F.lift) for (const l of F.lift) l[0] = f(l[0]); };
// 挑起：刺进去停一下，举过头顶吊着，挣两下，再撕开
slow('hoist', [[0, 0], [.085, .10], [.17, .32], [.29, .52], [.365, .94], [.44, 1.06], [.52, 1.18], [.62, 1.40]], [
  [.66, pose({ hip: [.01, -.10, .07], pel: [-4, 2, 0], sp: [-13, 4, 0], head: [-20, 0, 0], L: [.10, 1.66, .36], k: [0, .86, .5], R: [.0, 1.52, .36], ...planted })],
  [.80, pose({ hip: [-.01, -.05, .05], pel: [-8, 12, 0], sp: [-20, 16, 3], head: [-26, 4, 0], L: [.15, 1.82, .29], k: [.05, .9, .42], R: [.03, 1.66, .31], ...planted })]], [[.66, 'drain'], [.82, 'drain']]);
// 斩首：掐住拽过来，刀架在脖子上停住，再一刀割开
slow('behead', [[0, 0], [.075, .10], [.18, .40], [.27, .84], [.34, .95], [.42, 1.08], [.60, 1.36]], [
  [.62, pose({ hip: [0, -.15, .05], pel: [3, -24, 0], sp: [2, -31, -2], head: [8, 13, 10], L: [-.12, 1.44, .30], k: [-1, .10, -.2], R: [-.18, 1.40, .42], ...planted })]], [[.62, 'choke']]);
// 踏身：砸倒、插进去，拧三次，最后整把拔出来
slow('stomp', [[0, 0], [.06, .07], [.11, .13], [.19, .23], [.28, .46], [.36, .74], [.45, 1.10], [.55, 1.28], [.74, 1.54]], [], [[.98, 'twist'], [.46, 'drain']]);
// 被制住时怪的姿势（下标见 foes.js 的 POSE）
const HELD = {
  hoist: [0, .10, .30, .1, -.5, -.9, .3, -.7, -.3, -.9, -.8, -.25, .10, .5, .7], // 还站着，被刀顶得往前一折
  air: [0, -.10, -.30, .15, -.55, .30, .55, .20, -.5, -.3, -.4, .35, -.20, .45, .8], // 离地：四肢往下垂，头往后仰
  grab: [-.06, -.05, -.10, 0, -.6, -1.75, -.05, -1.75, .05, -1.5, -1.5, -.35, .15, .7, .5], // 两手去掰她的手
  yank: [-.24, .25, .05, 0, -.8, -1.55, .1, -1.6, -.1, -1.6, -1.5, -.75, -.35, 1.35, 1.1], // 腿软了，跪下去，脖子拉直
  stomp: [-.30, .35, .55, 0, -.3, -.4, .55, -.3, -.55, -.7, -.7, -1.0, .15, 1.45, 1.0],
};
const CUTS = { hoist: [['chest', 'armUL'], ['chest', 'armUR', 'head'], ['chest', 'thighL', 'armUR']], behead: [['head'], ['head'], ['head', 'armUR']], stomp: [['head', 'chest'], ['head', 'armUL', 'armUR']] };
const at = V(), q = V(), up = (K, t) => { let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++; const [a, b] = [K[i], K[i + 1]], u = Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0]))); return a[1] + (b[1] - a[1]) * u * u * (3 - 2 * u); };
export class Finish {
  // o：{ P, her, motion, foes, gore, vfx, play, FX }
  constructor(o) { Object.assign(this, o); this.spurts = []; this.n = 0; }
  pick(e) { const K = e.K; if (K.boss || K.poise !== undefined || K.hull || K.lips) return 'stomp'; if (e.kind === 'hound' || e.kind === 'chain' || e.lame || e.x.y > .4) return 'hoist'; return this.n++ % 2 ? 'behead' : 'hoist'; }
  // 怪的骨架自己动不了的（boss、门、嘴）不去摆它
  holds(e) { return !(e.K.boss || e.K.hull || e.K.lips || e.K.ghost); }
  height(e) { return e.K.boss ? .35 : Math.min(1.15, Math.max(.35, 1.45 * e.s - 1.0)); }
  world(v) { return at.copy(v).applyMatrix4(this.her.root.matrixWorld); }
  // 处决期间她的位置全归这里管：重力、惯性、方向键都不算。从哪里起手都一样，先在 T 秒内落到该站的地方，之后钉住
  drive(A, dt) {
    const { P } = this, X = P.attack, e = X.exec, T = A.lift ? .23 : .10, o = X.from ||= (() => { const dx = e.x.x - P.x.x, dz = e.x.z - P.x.z, d = Math.hypot(dx, dz); return { y: P.x.y, x: d > .01 ? dx / d : Math.sin(P.aim), z: d > .01 ? dz / d : Math.cos(P.aim), gap: Math.min(d, A.lift ? .42 + e.K.r * .35 : 1.1 + e.K.r * .6), at: null }; })();
    P.air = P.slam = false; P.jumps = P.vy = P.jumpQ = 0; P.dash = P.slide = P.land = P.skid = null; if (dt <= 0) return;
    const k = Math.min(1, X.t / T); P.x.y = o.y * (1 - k * k * (3 - 2 * k)) + (A.lift ? up(A.lift, X.t) * this.height(e) : 0);
    if (k >= 1 && !A.lift) o.at ||= { x: P.x.x, z: P.x.z }; /* 挑起、斩首：怪跟着她走，她自己站定；踏身：她跟着怪走 */ const x = o.at ? o.at.x : e.x.x - o.x * o.gap, z = o.at ? o.at.z : e.x.z - o.z * o.gap, s = Math.max(dt, (T - X.t) / 1.05); P.v.set((x - P.x.x) / s, 0, (z - P.x.z) / s).clampLength(0, 90);
  }
  // 每个动作小步都来一次：到点就触发下一拍
  step(A) {
    const { P } = this, X = P.attack, e = X.exec; if (!A.beats || X.done) return; if (!this.foes.list.includes(e)) return; P.jumpQ = 0; P.inv = Math.max(P.inv, .3); this.foes.calm = Math.max(this.foes.calm, .35); /* 处决时旁边的怪都看着，不趁机打人 */ e.onheld?.();
    while ((X.b ||= 0) < A.beats.length && X.t >= A.beats[X.b][0]) this.beat(A.beats[X.b++][1], e);
  }
  beat(k, e) {
    const { P, gore, vfx, play, FX } = this, s = Math.sin(P.aim), c = Math.cos(P.aim), hold = this.holds(e), tip = this.world(this.motion.tip).clone(); P.hit = Math.max(P.hit, .6);
    if (k === 'stab') { P.v.set(0, 0, 0); P.stop = .09; P.kick = 1; if (hold) e.pin = { how: 'hoist', q: HELD.hoist, t: 0 }; play('flesh', true); play('gush', .7); const b = V(e.x.x + s * .25, e.x.y + (e.kind === 'hound' ? .6 : 1.15 * e.s), e.x.z + c * .25); gore.spray(b, V(s * 1.3, .25, c * 1.3), 70, 10, .25); gore.spray(b, V(-s * .5, .3, -c * .5), 24, 4, .6); vfx.add(FX.CUT, b, 1.5, .14, V(s, .1, c)); }
    if (k === 'hoist') { if (e.pin) e.pin.q = HELD.air; play('swing', true); play('gush', .5); gore.spray(tip, V(0, -.6, 0), 40, 3, .5); }
    if (k === 'grab') { P.v.set(0, 0, 0); P.stop = .05; if (hold) e.pin = { how: 'behead', q: HELD.grab, t: 0 }; play('thud'); play('flesh', false); }
    if (k === 'yank') { if (e.pin) e.pin.q = HELD.yank; P.kick = .6; play('split'); }
    if (k === 'drain') { P.kick = Math.max(P.kick, .5); P.shake = Math.max(P.shake, .5); if (e.pin) for (const i of [5, 7, 11, 12]) e.p[i] += (Math.random() - .5) * 1.4; e.jit = 1; play('gush', .8); play('flesh', false); gore.spray(tip, V(0, -.5, 0), 70, 3.5, .5); gore.spray(tip, V(-s * .6, .4, -c * .6), 40, 5, .5); gore.mark(e.x.x, e.x.z, 1.1); }
    if (k === 'choke') { P.kick = Math.max(P.kick, .6); if (e.pin) { e.p[5] += .5; e.p[7] -= .5; } play('pull'); play('hone', 1); gore.spray(tip, V(0, -.3, 0), 26, 3, .5); }
    if (k === 'plunge') { P.v.set(0, 0, 0); P.stop = .11; P.kick = 1.3; if (hold) e.pin = { how: 'stomp', q: HELD.stomp, t: 0, x: e.x.clone() }; play('flesh', true); play('gush', .9); gore.spray(tip, V(-s * .3, 1.1, -c * .3), 90, 8, .45); vfx.add(FX.CUT, tip, 1.8, .16, V(0, -1, 0)); vfx.add(FX.RING, V(e.x.x, .06, e.x.z), 3.4, .5); }
    if (k === 'twist') { P.stop = .04; P.kick = .7; e.jit = 1; play('flesh', false); play('lop', .7); gore.spray(tip, V(0, 1, 0), 60, 6, .7); }
  }
  // foes.update 每帧来问：被制住的怪现在该在哪。返回 false 就放开它
  carry(e, dt, foes) {
    const N = e.pin, X = this.P.attack; if (!X || X.exec !== e || X.done || this.P.dead) { e.pin = null; if (e.x.y > .05) { e.st = 'hurt'; e.t = -.2; } return false; }
    N.t += dt; const g = 1 - Math.exp(-dt * 38), s = Math.sin(this.P.aim), c = Math.cos(this.P.aim), low = e.kind === 'hound' || e.kind === 'chain' || e.lame; e.v.set(0, 0, 0); e.st = 'hurt'; e.t = -.35;
    if (N.how === 'hoist') { const h = this.motion.heel, t = this.motion.tip; q.copy(h).lerp(t, .62); this.world(q); at.y -= (low ? .55 : 1.12) * e.s; } else if (N.how === 'behead') { const B = this.her.b.handR; this.world(B.p); at.x += s * .10; at.z += c * .10; at.y -= 1.42 * e.s + e.p[0]; } else at.copy(N.x);
    at.y = Math.max(0, at.y); e.x.x += (at.x - e.x.x) * g; e.x.y += (at.y - e.x.y) * g; e.x.z += (at.z - e.x.z) * g; let d = this.P.aim + Math.PI - e.face; d = Math.atan2(Math.sin(d), Math.cos(d)); e.face += d * g;
    const w = Math.sin(N.t * 61) * .10 * Math.exp(-N.t * 2); for (let i = 0; i < 15; i++) e.p[i] += (N.q[i] + (i > 4 ? w * (i % 2 ? 1 : -1) : 0) - e.p[i]) * (1 - Math.exp(-dt * 30)); /* 抽搐 */ if ((N.drip = (N.drip || 0) - dt) <= 0) { N.drip = .035; const m = e.M[1].elements; this.gore.spray(V(m[12], m[13] + .1, m[14]), V(-s * .2, -.5, -c * .2), 5, 2, .5); }
    return true;
  }
  cuts(id) { const L = CUTS[id]; return L[Math.random() * L.length | 0]; }
  // 断开之后：断口往外喷，一下一下跟着心跳，越来越弱
  spurt(e, ids) { for (const i of ids) this.spurts.push({ e, i, t: 0, n: 0 }); if (this.spurts.length > 6) this.spurts.splice(0, this.spurts.length - 6); }
  update(dt) {
    this.spurts = this.spurts.filter(S => { S.t += dt; if (S.t > 1.1 || S.e.dead === undefined || !this.foes.slots.includes(S.e)) return false; if ((S.n -= dt) > 0) return true; S.n = .03; const f = (1 - S.t / 1.1) * (.35 + .65 * Math.max(0, Math.cos(S.t * 17))); this.foes.chop.cap(S.e, S.i, true); const o = this.foes.chop.o, d = V(0, 1, 0).applyQuaternion(o.quaternion); this.gore.spray(o.position, d.multiplyScalar(1.2), 3 + 9 * f | 0, 2 + 6 * f, .16); return true; });
  }
}
