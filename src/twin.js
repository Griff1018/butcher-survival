// 十五分钟的隐藏 boss：另一个你。同一个身体、同一套动作、装着你换过的器官，只是没有脸。
// 她会的就是你会的：连斩、冲刺穿身、霰弹、闪避。每一下都能弹反，弹反之后处决才是主要伤害。
import * as T from 'three';
import { Motion, ATTACKS } from './motion.js';
import { Grafts, SLOTS } from './grafts.js';
import { Gun } from './gun.js';
import { puppet } from './boss.js';
import { lag } from './sound.js';
import { Corpse } from './corpse.js';
import { CUT, FIRE, STAR, RING, MIST } from './fx.js';
import { AT, HALF } from './white.js';
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), rnd = (a, b) => a + Math.random() * (b - a), clamp = T.MathUtils.clamp, lerp = T.MathUtils.lerp, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export class Twin {
  // o：{ scene, her（第二个身体）, turns, mine（玩家的身体）, grafts（玩家的器官）, white, foes, fx, gore, play, say, shake, hurt, win }
  constructor(o) {
    Object.assign(this, o); this.motion = new Motion(this.her, o.turns); this.organs = new Grafts(this.scene, this.her); this.gun = new Gun(this.scene, this.her); this.her.headGroup.visible = false; this.her.root.visible = false; this.scene.add(this.her.root); this.corpse = new Corpse(this.scene, this.her, this.world.phys, this.gore); this.bodies = [{ mesh: this.her.mesh, was: new T.Matrix4() }, ...this.corpse.bodies, ...this.organs.bodies, ...this.gun.bodies]; this.on = false; this.her.steps = 3; this.her.lazy = true; this.trail = []; this.x = V(); this.v = V(); this.e = puppet({ name: '另一个你', r: .42, onDie: (e, d) => this.die(d) }); this.e.onhit = (n, d, by) => this.struck(n, d, by); this.e.onparry = () => this.stun();
  }
  start(P, dmg, pace = 1) {
    this.clear(); this.on = true; this.P = P; this.dmg = dmg; this.white.show(true); P.x.set(AT[0], 0, AT[1] + 5); P.v.set(0, 0, 0); P.yaw = P.face = Math.PI; P.look.copy(P.x); this.x.set(AT[0], 0, AT[1] - 5); this.v.set(0, 0, 0); this.was = V(); this.acc = V(); this.face = 0; const e = this.e; e.hp = e.hp0 = (90 + 85 * pace) * dmg; /* 处决和普攻各占一半，普攻那一半跟着玩家的出刀快慢涨 */ e.poise = 1e9; this.foes.list.push(e); this.foes.quiet = 3; this.st = 'stand'; this.t = 0; this.atk = this.dash = null; this.n = 0; this.sore = 0; this.dead = 0; this.time = 0; this.cool = 1.8; this.gap = 2; /* 再过几招蓄力一次 */ this.aim = 0; this.step = 0;
    this.organs.on = JSON.parse(JSON.stringify(this.grafts.on)); for (const k in this.organs.grow) this.organs.grow[k] = 9; this.her.root.visible = true; this.gun.clear(); this.say('你', '右键点一下弹反　成功后左键处决　紫星要闪开', 4.5); this.play('breath');
  }
  clear() { this.corpse.clear(); this.set('stand'); this.gone = false; this.on = false; this.her.root.visible = false; this.organs.on = {}; this.organs.update(0); this.gun.clear(); for (const m of this.gun.meshes) m.visible = false; const L = this.foes.list, i = L.indexOf(this.e); if (i >= 0) L.splice(i, 1); this.foes.quiet = 0; this.trail = []; }
  get hard() { return this.e.hp < this.e.hp0 * .5; }
  set(s) { this.told = false; if (this.omen) { this.omen.t = this.omen.life; this.omen = null; } this.st = s; this.t = 0; }
  // 挨打：血往刀的方向甩出去，画在地上和墙上
  struck(n, d, by) {
    const at = V(this.x.x, 1.15, this.x.z), k = clamp(n / this.dmg, .5, 14); this.white.splash(at, V(d.x, .25, d.z), 12 + k * 7 | 0, 9 + k * .5, .30 + .035 * k); this.white.splash(at, V(-d.x * .3, .4, -d.z * .3), 5 + k | 0, 5, .3); this.sore += n; if (by === 'exec') { this.set('rest'); this.wait = 1; this.v.set(d.x * 14, 0, d.z * 14); this.white.splash(at, V(0, .8, 0), 60, 10, .75); this.sore = 0; return; }
    if (this.st === 'stun' || this.st === 'charge') return; if (this.sore > 15 * this.dmg) { this.sore = 0; this.dodge(Math.PI); } }
  stun() { this.boom = this.gone = false; this.atk = this.dash = null; this.aim = 0; this.set('stun'); this.gun.back = 0; }
  dodge(a = null) { const P = this.P, to = Math.atan2(P.x.x - this.x.x, P.x.z - this.x.z); let q = to + (a ?? (Math.random() < .5 ? 1 : -1) * rnd(1.2, 1.9)); /* 别往墙上撞 */ if (Math.max(Math.abs(this.x.x + Math.sin(q) * 5 - AT[0]), Math.abs(this.x.z + Math.cos(q) * 5 - AT[1])) > HALF - 1) q = Math.atan2(AT[0] - this.x.x, AT[1] - this.x.z) + rnd(-.6, .6); this.atk = null; this.boom = false; this.aim = 0; this.rush(q, .17, false); this.set('dodge'); }
  rush(a, dur, cut) { this.dash = { t: 0, n: ++this.n, a, dur, cut, hit: false }; this.play('dash'); this.gore.spray(V(this.x.x, .15, this.x.z), V(-Math.sin(a) * .8, .35, -Math.cos(a) * .8), 16, 5.5, .45); }
  swing(id) { this.atk = { id, t: 0, n: ++this.n, done: false }; this.trail = []; this.play('swing', true); this.glint(id ? .7 : 0); }
  // 出手前的小预告：刀尖一闪加一声。w 1 普攻起手、2 隔着距离冲过来（比普攻早、响一点）、开枪不给提示，看抬手、.7 连斩里的后几刀、0 不出
  glint(w = 1) { if (!w) return; this.spark = { n: 1, t: 0, w }; if (w >= 1) this.play('tell', w === 2); }
  sparkle(dt) { const s = this.spark; if (!s || (s.t -= dt) > 0) return; const b = this.motion.tip.clone().applyMatrix4(this.her.root.matrixWorld); this.fx.add(STAR, b, 1.25 * s.w ** .4, .17); s.t = .12; if (--s.n < 1) this.spark = null; }
  die(d) { const L = this.foes.list, i = L.indexOf(this.e); if (i >= 0) L.splice(i, 1); this.set('dead'); this.dead = .001; this.pop = 0; this.atk = this.dash = null; this.aim = 0; this.v.set(0, 0, 0); { const c = ['head', 'foreL', 'foreR', 'shinL', 'shinR'].sort(() => Math.random() - .5).slice(0, 2); this.corpse.start(V(), V(d.x, 0, d.z), 6, c); } this.play('split'); this.play('over'); this.shake(1.6); }
  update(dt, real) {
    if (!this.on) return; const P = this.P, e = this.e, dx = P.x.x - this.x.x, dz = P.x.z - this.x.z, d = Math.hypot(dx, dz) || 1, to = Math.atan2(dx, dz), hard = this.hard, pace = hard ? .98 : .80; this.t += dt; this.time += dt; this.cool -= dt; let want = to, speed = 0, dir = to, turn = 12;
    if (this.dead) { this.dead += dt; this.v.multiplyScalar(Math.exp(-dt * 6)); if ((this.pop -= dt) <= 0 && this.dead < 2.6) { this.pop = .11; const a = rnd(0, 6.28), X = this.corpse.at; this.white.splash(V(X.x, Math.max(.15, X.y), X.z), V(Math.sin(a), .6, Math.cos(a)), 38, 13, .85); this.gore.spray(V(X.x, Math.max(.15, X.y), X.z), V(Math.sin(a) * .6, .9, Math.cos(a) * .6), 40, 8, .7); this.play('flesh', true); this.shake(.6); } if (this.dead > 4.2) { this.on = false; this.foes.quiet = 0; this.win(); return; } }
    else if (P.dead) { this.atk = this.dash = null; this.aim = 0; speed = 0; }
    else if (this.st === 'stand') { if (this.t > 1.9) { this.set('circle'); this.cool = .3; } }
    else if (this.st === 'circle') { // 绕着你走，找空档
      this.side ||= 1; if (Math.random() < dt * .5) this.side = -this.side; dir = to + this.side * (d < 4 ? 1.9 : d > 8 ? .5 : 1.35); speed = 6.5; if (P.attack && P.attack.t < .06 && d < 3.6 && Math.random() < (hard ? .5 : .32)) return this.dodge(), this.body(dt, real, to);
      if (this.cool <= 0) { const r = Math.random(); this.gap--; if (d > 3.2 && this.gap < 0) { this.gap = Math.random() < .5 ? 2 : 3; this.set('charge'); this.play('breath'); } else if (d > 6 && r < .42) { this.set('aim'); } else if (r > (hard ? .52 : .74)) { this.set('lunge'); this.left = hard ? 3 : 2; this.play('breath'); } else this.set('close'); } }
    else if (this.st === 'close') { speed = 15; if (d < 2.6) { this.set('ready'); this.glint(1); } else if (d > 6.5 && !this.dash) { if (!this.told) { this.told = true; this.glint(2); } speed = 6; if (this.t > .34) { this.told = false; this.rush(to, .15, false); } } if (this.t > 2.5) this.set('circle'); }
    else if (this.st === 'ready') { speed = 0; if (this.t > (hard ? .24 : .34)) { this.set('combo'); this.left = hard ? 5 : 3; this.swing(0); } } // 刀尖一闪就是要出手
    else if (this.st === 'combo') { const a = this.atk, A = a && ATTACKS[a.id]; turn = 5; if (!a) { this.set('rest'); this.wait = hard ? .55 : .9; } else { if (a.t < A.hit) { speed = d > 1.5 ? 9 : 0; turn = 14; } if (a.t > A.chain && --this.left > 0) this.swing((a.id + 1) % ATTACKS.length); else if (this.left <= 0 && a.t >= A.dur) this.atk = null; } }
    else if (this.st === 'lunge') { // 冲刺穿身：停一下、刀一闪、整个人穿过去
      if (!this.dash) { turn = 20; if (this.t > (hard ? .46 : .58)) { if (this.left-- > 0) { this.rush(to, clamp((d + 3.5) / 34, .12, .4), true); this.t = 0; this.flash = false; } else { this.set('rest'); this.wait = .8; } } else if (!this.flash && this.left > 0) { this.flash = true; this.glint(2); } } else { turn = 0; this.t = 0; } }
    else if (this.st === 'charge') { // 蓄力冲刺：紫星，比普通冲刺蓄得久，弹不开，只能闪。最后一小段方向就定死了，往旁边闪一定躲得掉
      const T0 = hard ? .82 : .98, D = this.dash; if (!this.told) { this.told = true; this.play('tell', true); this.omen = this.fx.add(STAR, this.x, 2.3, T0); this.omen.v = 1; }
      if (this.omen) { const o = this.omen, b = this.motion.tip.clone().applyMatrix4(this.her.root.matrixWorld); o.x = b.x; o.y = b.y; o.z = b.z; o.t = Math.min(this.t, T0 * .999); }
      if (!this.gone) { turn = this.t > T0 - .16 ? 0 : 20; if (this.t >= T0) { this.omen.t = this.omen.life; this.omen = null; this.gone = true; this.rush(this.face, clamp((d + 4.5) / 40, .14, .42), true); this.dash.big = true; } }
      else { turn = 0; if (D && !this.atk && d < 4.2) { this.atk = { id: 2, t: 0, n: ++this.n, done: true }; this.play('swing', true); } if (!D && (!this.atk || this.atk.t >= ATTACKS[this.atk.id].dur)) { this.atk = null; this.gone = false; this.set('rest'); this.wait = hard ? .7 : 1; } } }
    else if (this.st === 'aim') { this.aim = 1; turn = this.t > .55 ? 2.2 : 14; speed = 2; dir = to + 1.5; if (!this.boom && this.t > (hard ? .62 : .82) - lag()) { this.boom = true; this.play('boom'); } if (this.t > (hard ? .62 : .82)) { this.shoot(d, to); if (this.st !== 'aim') return this.body(dt, real, to); if (hard && !this.twice) { this.twice = true; this.t = .2; } else { this.twice = false; this.aim = 0; this.set('rest'); this.wait = .55; } } }
    else if (this.st === 'stun') { this.v.multiplyScalar(Math.exp(-dt * 8)); turn = 0; if (this.t > 2.8) this.set('circle'); }
    else if (this.st === 'rest') { speed = this.t > .25 ? 4 : 0; dir = to + Math.PI * .8; if (this.t > this.wait) { this.set('circle'); this.cool = rnd(.25, hard ? .6 : 1.1); } }
    else if (this.st === 'dodge' && !this.dash) { this.set('circle'); this.cool = rnd(.05, .5); }
    // 走、冲
    if (this.dash) { const D = this.dash; D.t += dt; const s = D.big ? 40 : D.cut ? 34 : 30; this.v.set(Math.sin(D.a) * s, 0, Math.cos(D.a) * s); want = D.a; turn = 40; if (D.cut && !D.hit && d < 1.35 && P.x.y < 1.5) { D.hit = true; this.fx.add(CUT, V(P.x.x, 1.1, P.x.z), 1.6, .15, V(Math.cos(D.a), .2, -Math.sin(D.a))); this.hurt(D.big ? 24 : 18, V(Math.sin(D.a), 0, Math.cos(D.a)), D.big ? null : e); /* 不报是谁打的，就弹不开 */ } if (this.dash && D.t > D.dur) { this.dash = null; this.v.multiplyScalar(.35); } }
    else if (this.st !== 'stun' && !this.dead) { const g = 1 - Math.exp(-dt * 11); this.v.x += (Math.sin(dir) * speed - this.v.x) * g; this.v.z += (Math.cos(dir) * speed - this.v.z) * g; }
    const a = this.atk; if (a && dt > 0) { const A = ATTACKS[a.id]; a.was = a.t; a.t += dt * pace; if (!a.done && a.t >= A.hit) { a.done = true; const f = V(Math.sin(this.face), 0, Math.cos(this.face)); this.shake(.25); if (d < 2.55 && P.x.y < 1.7 && Math.abs(wrap(to - this.face)) < 1.25) this.hurt(A.heavy ? 20 : 13, V(dx / d, 0, dz / d), e); if (this.st === 'combo') { this.v.x += f.x * 4; this.v.z += f.z * 4; } } }
    if (dt > 0) { this.x.addScaledVector(this.v, dt); const m = HALF - .45; this.x.x = clamp(this.x.x, AT[0] - m, AT[0] + m); this.x.z = clamp(this.x.z, AT[1] - m, AT[1] + m); if (d < .8 && !this.dash && !this.dead) { this.x.x -= dx / d * (.8 - d); this.x.z -= dz / d * (.8 - d); } } this.face += wrap(want - this.face) * (1 - Math.exp(-dt * turn)); this.body(dt, real, to);
  }
  shoot(d, to) { const a = this.face, x = this.gun.tip, f = V(Math.sin(a), 0, Math.cos(a)); this.gun.fire(a, 0, [], this.world, 1); this.boom = false; this.shake(clamp(1.5 - d * .07, .5, 1.4)); this.motion.kickback = 1; this.fx.add(FIRE, x, 2.3, .11, f); this.fx.add(MIST, x.clone().addScaledVector(f, .5), 1.7, .5, f); this.gore.spray(x, V(f.x * 1.3, .1, f.z * 1.3), 70, 15, .28); this.white.splash(x.clone(), V(f.x, .05, f.z), 26, 15, .28); this.v.addScaledVector(f, -7); if (d < 16 && Math.abs(wrap(to - a)) < .10 + .5 / d) this.hurt(clamp(30 - d * 1.5, 9, 26), V(f.x, 0, f.z), this.e); }
  // 身体：和玩家同一套动作解算
  body(dt, real) {
    if (this.corpse.on) { this.corpse.update(dt); if (dt > 1e-5) this.her.update(dt, { wind: V(), accel: V(), spin: 0, ground: 0 }); this.organs.update(dt); this.gun.update(dt, real, false); this.e.x.copy(this.x); return; }
    this.sparkle(dt);
    const e = this.e, M = this.motion, R = this.her.root, sp = Math.hypot(this.v.x, this.v.z), mv = Math.atan2(this.v.x, this.v.z), c = Math.cos(this.face), s = Math.sin(this.face), loc = v => V(v.x * c - v.z * s, 0, v.x * s + v.z * c); if (dt > 1e-5) { const a = this.v.clone().sub(this.was).divideScalar(dt); this.acc.lerp(loc(a), 1 - Math.exp(-dt * 22)); } this.was.copy(this.v); const down = this.dead || this.st === 'stun';
    const sub = this.atk || this.dash ? 5 : 2; for (let k = 0; k < sub; k++) { const h = dt / sub; M.update(h, { at: this.x, face: this.face, speed: down ? 0 : sp, dir: wrap(mv - this.face) * (sp > .6 ? 1 : 0), acc: this.acc, attack: this.atk ? { ...this.atk, t: lerp(this.atk.was ?? this.atk.t, this.atk.t, (k + 1) / sub) } : (this.st === 'lunge' && this.left > 0 || this.st === 'charge' && !this.gone) && !this.dash && this.t > .06 ? { id: 1, t: 0, n: 1e6 } : null, air: null, slam: false, land: down ? { t: this.dead ? .1 : .16, k: 1, slam: true } : null, skid: null, dash: this.dash && { t: this.dash.t, n: this.dash.n, dir: wrap(this.dash.a - this.face) }, hone: false, aim: !!this.aim, guard: null, carve: null, mad: this.dead ? 0 : .5 + .5 * this.hard, look: 0 }); R.position.copy(this.x); R.rotation.y = this.face + M.spin; R.updateMatrixWorld(true); if (this.atk && this.atk.t < ATTACKS[this.atk.id].hit + .12 || this.dash?.cut) { const a = M.heel.clone().applyMatrix4(R.matrixWorld), b = M.tip.clone().applyMatrix4(R.matrixWorld); this.trail.push({ t: this.time - dt + h * (k + 1), a, b: a.clone().lerp(b, 2.9) }); } }
    const yaw = R.rotation.y, spin = wrap(yaw - (this.yaw0 ?? yaw)); this.yaw0 = yaw; const H = this.her, m = this.mine; H.gore.value = clamp(.55 + .45 * (1 - e.hp / e.hp0), 0, 1); H.soak.value = .7; H.rimC.value.set(0, 0, 0); H.inf.value.forEach((v, i) => v.copy(m.inf.value[i])); if (dt > 1e-5) H.update(dt, { wind: loc(this.v).multiplyScalar(-1), accel: V(), spin, ground: 0 }); this.organs.update(dt); this.gun.update(dt, real, !!this.aim); e.x.copy(this.x); e.v.set(0, 0, 0); e.face = this.face; e.flash = 0; e.soak = this.st === 'stun' ? 1.3 : this.st === 'rest' ? 1 : .5; /* 她在动的时候只吃一半伤害，被弹开、收招时才是破绽 */ e.st = this.dash && !this.dash.cut || this.dead ? 'fall' : 'run'; for (const q of e.M) q.makeTranslation(this.x.x, 1, this.x.z);
  }
}
