// 限时事件：停电、别动、围、封门、偷肉贼、脐带、血肉祭坛。时间到之前要做对一件事；同一时间只有一个，注视者在场时不来。
import * as T from 'three';
import { beat } from './foes.js';
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), rnd = (a, b) => a + Math.random() * (b - a);
export class Events {
  constructor(o) { Object.assign(this, o); this.clear(); }
  clear() { this.now?.quit?.(); this.now = null; this.next = 60; this.count = {}; this.force = null; this.dim = 0; this.eyes = []; this.foes.hold = this.foes.frenzy = 0; this.hulk?.clear(); }
  get left() { return this.now && this.now.limit ? Math.max(0, this.now.limit - this.now.t) : null; }
  start(id) { const E = this.now = { id, t: 0 }; this.count[id] = (this.count[id] || 0) + 1; if (this[id](E) === false) { this.now = null; this.next += 6; } }
  // 能来的里面挑来得最少的，一样少就随机；每种有自己的最早时间
  pick(t) { if (this.force) { const k = this.force; this.force = null; return k; } const L = Object.entries({ thief: 0, blackout: 75, still: 75, ring: 90, cage: 130, cord: 105, altar: 170 }).filter(([k, at]) => t >= at && !(k === 'altar' && !(this.foes.over > 0) && (this.foes.solo() || this.foes.due))).map(([k]) => [k, (this.count[k] || 0) + Math.random() * .9]); return L.sort((a, b) => a[1] - b[1])[0][0]; }
  // boss 要来了：手上的事和还活着的巨物都收掉
  halt(t) { this.end(t); this.hulk.clear(); this.dim = this.world.dim = 0; }
  update(dt, real, t, live) {
    const { P, foes } = this, E = this.now; foes.frenzy = Math.max(0, (foes.frenzy || 0) - dt); foes.altar = E?.id === 'altar'; /* 祭坛会长出巨物，门和连体人先等着 */
    if (live && !E && t > this.next && P.hp > 25 && !this.hazard.at(P.x) && !foes.count('watch') && !this.hulk.on) { this.start(this.pick(t)); } if (this.now && live) foes.watchAt = Math.max(foes.watchAt, beat(t) + 10); /* 有事的时候注视者不来 */
    if (E && live) { E.t += E.id === 'still' ? real : dt; if (E.step(E, dt)) this.end(t); } else if (E && !live) this.end(t);
    const to = this.now?.dim || 0; this.dim += (to - this.dim) * (1 - Math.exp(-real * (to > this.dim ? 14 : 3))); this.world.dim = this.dim;
  }
  end(t) { this.now?.quit?.(); this.now = null; this.next = t + rnd(30, 44); this.foes.hold = 0; this.hush(0); }
  // 停电：什么都看不见，只剩眼睛。远处多出来的那些不是怪，走近就闭上
  blackout(E) {
    E.limit = 15; E.dim = 1; this.play('cut'); this.say('照明中断'); this.eyes = Array.from({ length: 16 }, (_, i) => this.stare({ s: Math.random(), size: rnd(.05, .11) }, i));
    E.step = () => { if (E.t > E.limit - .5) E.dim = 0; return E.t > E.limit && (this.eyes = [], true); };
  }
  stare(e, i = Math.random() * 16) { const a = i / 16 * 6.283 + rnd(-.2, .2), r = rnd(6, 15), q = V(this.P.x.x + Math.sin(a) * r, 0, this.P.x.z + Math.cos(a) * r); this.world.collide(q, .4); return Object.assign(e, { x: q.x, z: q.z, y: rnd(.5, 2.7), open: 0, wait: rnd(0, 2.5) }); }
  // seen：装了眼睛之后，平时也会在黑处看见几双不存在的眼睛
  draw(E, real, seen = 0) { this.vis ||= []; while (this.vis.length < seen) this.vis.push(this.stare({ s: Math.random(), size: .05 + Math.random() * .05 })); this.vis.length = Math.min(this.vis.length, seen); for (const e of this.eyes.concat(this.vis)) { const dx = this.P.x.x - e.x, dz = this.P.x.z - e.z, d = Math.hypot(dx, dz) || 1; if ((e.wait -= real) > 0) continue; e.open += ((d < 4.5 ? 0 : 1) - e.open) * Math.min(1, real * (d < 4.5 ? 14 : 3)); if (d < 4.5 && e.open < .05) { this.stare(e); continue; } const rx = dz / d * e.size * 1.7, rz = -dx / d * e.size * 1.7; E.add(e.x + rx, e.y, e.z + rz, e.size, e.open, .5, e.s, [0, 0], .8); E.add(e.x - rx, e.y + e.size * .3 * (e.s - .5), e.z - rz, e.size, e.open, .5, (e.s + .37) % 1, [0, 0], .8); } }
  // 别动：所有怪同时停下，转头看着你。站着不动就过去了，靠近你的会自己断气；动一下它们就全冲过来
  still(E) {
    E.limit = 5.5; E.dim = .62; this.foes.hold = 99; this.play('hush'); this.hush(1); this.say('保持静止，移动会使怪物狂暴');
    E.step = () => { const P = this.P; if (E.t > 1.1 && (Math.hypot(P.v.x, P.v.z) > 1.6 || P.attack || P.air || P.dash || P.shot > 0)) { this.foes.frenzy = 8; this.foes.calm = 0; this.play('stab'); this.say('你已移动，怪物进入狂暴'); return true; } if (E.t < E.limit) return false; this.foes.hold = 0; let n = 0; for (const e of [...this.foes.list]) { const d = Math.hypot(e.x.x - P.x.x, e.x.z - P.x.z); if (d < 15 && e.st !== 'fall' && e.kind !== 'watch') { this.foes.hit(e, 99, V(rnd(-1, 1), 0, rnd(-1, 1)).normalize(), false, true); n++; } } if (n) this.play('split'); return true; };
  }
  // 围：敲三下门，回头时伪人已经围成一圈。时间到还剩几个，就被抓几下
  ring(E) {
    E.dim = .35; E.knock = 0; E.set = [];
    E.step = () => { const P = this.P, foes = this.foes; if (E.knock < 3) { if (E.t > E.knock * .55) { E.knock++; this.play('knock'); this.shake(.35); } return false; }
      if (!E.limit) { if (E.t < 2.1) return false; const a0 = P.yaw + Math.PI; for (let i = 0; i < 5; i++) { const e = foes.spawn(P, 60, 'doll'); if (!e) continue; const a = a0 + (i - 2) * 1.256; e.x.set(P.x.x + Math.sin(a) * 7.5, 0, P.x.z + Math.cos(a) * 7.5); this.world.collide(e.x, .4); e.face = a + Math.PI; e.cool = 1.6; e.fresh = true; E.set.push(e); } E.limit = E.t + 15; this.say('你已被包围，宰杀全部怪物'); this.play('stab'); return !E.set.length; }
      const left = E.set.filter(e => foes.list.includes(e)); if (!left.length) { P.hp = Math.min(P.top || 100, P.hp + 30); this.say('包围解除，血量部分回复'); return true; } if (E.t < E.limit) return false; for (const e of left) foes.move(e, P.x); P.inv = 0; this.grab(11 * left.length); this.say('时限已到，包围未能解除'); return true; };
  }
  // 在她附近找一块空地：同一个区、看得见、离墙和柱子都有余地
  room(r0, r1, r) { const P = this.P, W = this.world, z = W.zoneAt(P.x); for (let i = 0; i < 90; i++) { const a = P.yaw + (Math.random() - .5) * (i < 45 ? 1.6 : 6.28), d = rnd(r0, r1), x = P.x.x + Math.sin(a) * d, y = P.x.z + Math.cos(a) * d, q = { x, z: y }; if (W.zoneAt(q) !== z) continue; W.collide(q, r); if (Math.hypot(q.x - x, q.z - y) > .01 || W.route(P.x, q) || this.hazard.at(V(x, 0, y)) || W.meat.some(m => Math.hypot(m.x - x, m.z - y) < r + .75)) continue; return V(x, 0, y); } return null; }
  drop(e) { const L = this.foes.list, i = L.indexOf(e); if (i >= 0) L.splice(i, 1); }
  // 封门：这一区的门全砸下来，里面涌出一大群，宰光才开
  cage(E) {
    const { P, foes, world } = this, t = this.now0 = this.foes.T || 0, z = world.zoneAt(P.x), D = world.doors.filter(d => d.k > .45 && (d.a === z || d.b === z)); if (!D.length || D.some(d => (d.n[0] ? Math.abs(P.x.x - d.x) : Math.abs(P.x.z - d.z)) < 3 && Math.hypot(P.x.x - d.x, P.x.z - d.z) < d.hw + 3)) return false;
    world.seal(z); E.quit = () => { world.seal(null); foes.quiet = 0; }; E.left = Math.min(24, 9 + t / 36 | 0); E.cap = Math.min(16, 6 + t / 55 | 0); E.wait = 1; E.set = []; foes.quiet = Math.min(8, 2 + t / 90 | 0); this.play('gate'); this.play('slam'); this.shake(1.2); this.say('闸门封锁', `宰杀剩余 ${E.left} 只怪物，闸门方可开启`, 4);
    for (const e of foes.list) if (world.zoneAt(e.x) === z && !e.K.hull && !e.K.boss) E.set.push(e);
    E.step = (E, dt) => { E.set = E.set.filter(e => foes.list.includes(e)); if ((E.wait -= dt) <= 0 && E.left > 0 && E.set.length < E.cap) { E.wait = .28; let k = foes.choose(beat(foes.T)); if (k === 'elite' || k === 'gaze') k = 'runner'; const e = foes.spawn(P, foes.T, k); if (e) { E.left--; E.set.push(e); } }
      if (!E.left && !E.set.length || E.t > 75) { const won = E.t <= 75; this.play('gate'); if (won) { P.hp = Math.min(P.top || 100, P.hp + 35); this.load(9); this.say('怪物已清除，闸门开启', '血量部分回复，骨弹补满'); } else this.say('闸门开启'); return true; } return false; };
  }
  // 偷肉贼：背着一块肉跑，隔几秒停下来回头看你一眼。跑掉就没了
  thief(E) {
    const { P, foes, world } = this, at = this.room(12, 18, .6), e = at && foes.put('thief', at.x, at.z); if (!e) return false; e.loot = this.want(); e.age = 0; E.limit = 22; E.look = 2.5; E.turn = 0; E.e = e; this.play('stab'); this.say('偷肉贼', `它携带${this.nameOf(e.loot)}逃离。追上并宰杀，即可夺取`, 4); const mark = this.fx.add(this.beacon, V(e.x.x, 0, e.x.z), 2.6, 1e5); E.quit = () => { mark.t = 1e9; this.loot.clear(); if (foes.list.includes(e)) foes.take(e); };
    const flee = () => { const to = Math.atan2(P.x.x - e.x.x, P.x.z - e.x.z); let b = null, bs = -1e9; for (let i = 0; i < 16; i++) { const Z = world.zones, q = world.spot(Z[Math.random() * Z.length | 0]), w = world.route(e.x, q) || q, a = Math.atan2(w.x - e.x.x, w.z - e.x.z), near = Math.hypot(P.x.x - e.x.x, P.x.z - e.x.z), k = Math.min(40, Math.hypot(q.x - P.x.x, q.z - P.x.z)) - (Math.cos(a - to) > .3 ? 40 * Math.max(0, 1 - near / 14) : 0) - (Math.hypot(q.x - e.x.x, q.z - e.x.z) < 9 ? 15 : 0); if (k > bs) { bs = k; b = q; } } e.goal = V(b.x, 0, b.z); };
    E.step = (E, dt) => { if (!foes.list.includes(e)) { E.quit = () => { mark.t = 1e9; this.loot.clear(); }; if (e.dead !== undefined && e.body) this.say('已夺取被盗的血肉'); return true; } if ((E.turn -= dt) <= 0 || Math.hypot(e.goal.x - e.x.x, e.goal.z - e.x.z) < 2.5) { flee(); E.turn = 1.4; } if ((E.look -= dt) < -.5) E.look = rnd(2.2, 3.4); e.sp = E.look < 0 ? 0 : Math.max(6.6, this.pace() * .98); mark.x = e.x.x; mark.z = e.x.z; this.loot.show(e.loot, e.M[1]); if (E.t > E.limit) { this.gore.spray(V(e.x.x, 1, e.x.z), V(0, .6, 0), 30, 6, .7); this.play('swing', false); this.say('偷肉贼已逃脱'); return true; } return false; };
  }
  // 脐带：一根肉桩把她拴住，绳子越收越短。砍断桩就松开，收到头就被咬一口
  cord(E) {
    const { P, foes } = this, at = this.room(4.5, 7, .7); if (!at) return false; E.limit = 17; E.k = 0; const e = this.puppet({ r: .35, name: '脐带', onDie: () => { E.cut = true; this.drop(e); } }); e.hp = e.hp0 = 13 * this.might(); e.poise = 1e9; e.x.copy(at); foes.list.push(e); E.quit = () => { this.drop(e); this.altarMesh.clear(); }; this.play('split'); this.play('pull'); this.shake(.7); this.gore.spray(V(at.x, .3, at.z), V(0, 1, 0), 70, 8, .7); this.say('脐带', '你已被脐带束缚。斩断地面的肉桩，方可脱离', 4);
    E.step = (E, dt) => { E.k = Math.min(1, E.k + dt * 3); e.flash = Math.max(0, e.flash - dt * 9); for (const m of e.M) m.makeTranslation(at.x, 1, at.z); const dx = P.x.x - at.x, dz = P.x.z - at.z, d = Math.hypot(dx, dz) || 1, r = E.r = 9 - 6.2 * Math.max(0, E.t / E.limit) ** 1.3; if (d > r) { P.x.x = at.x + dx / d * r; P.x.z = at.z + dz / d * r; const v = (P.v.x * dx + P.v.z * dz) / d; if (v > 0) { P.v.x -= dx / d * v; P.v.z -= dz / d * v; } this.world.collide(P.x, .4); }
      this.altarMesh.stake(dt, at, E.k, V(P.x.x, P.x.y + .98, P.x.z), Math.min(1, d / r) ** 3, e.flash); if (E.cut) { this.gore.spray(V(at.x, 1.2, at.z), V(dx / d, .6, dz / d), 130, 10, .8); this.gore.mark(at.x, at.z, 1.3); this.play('split'); this.play('exec'); P.hp = Math.min(P.top || 100, P.hp + 15); this.load(1.5); this.say('脐带断裂'); return true; }
      if (E.t > E.limit) { this.play('stab'); this.grab(24); this.gore.spray(V(P.x.x, 1, P.x.z), V(0, .5, 0), 60, 7, .7); this.say('脐带收紧，血量受损'); return true; } return false; };
  }
  // 血肉祭坛：怪都不理你了，排着队去喂它。时间到之前砍碎；喂进去几只，出来的巨物就有多大
  altar(E) {
    const { P, foes, world } = this, at = this.room(9, 14, 1.7), LAMB = { runner: 1, hound: 1, spit: 1, doll: 1, wrap: 2, shade: 1, brute: 3 }; if (!at) return false; E.limit = 27; E.fed = E.k = E.beat = 0; E.feed = 1.6; E.eat = 1.2; const e = this.puppet({ r: 1.0, name: '血肉祭坛', onDie: () => { E.cut = true; this.drop(e); } }), wall = { x: at.x, z: at.z, r: .95 }; e.hp = e.hp0 = 24 * this.might(); e.x.copy(at); foes.list.push(e); world.solid.push(wall);
    const mark = this.fx.add(this.beacon, at.clone(), 3.4, 1e5); E.quit = () => { this.drop(e); mark.t = 1e9; const i = world.solid.indexOf(wall); if (i >= 0) world.solid.splice(i, 1); for (const m of foes.list) if (m.goal === at) { m.goal = null; m.kneel = false; m.cool = Math.max(m.cool, .6); } this.altarMesh.clear(); };
    this.play('split'); this.play('slam'); this.roar(.8); this.shake(1); this.gore.spray(V(at.x, .4, at.z), V(0, 1, 0), 140, 10, .8); this.say('血肉祭坛', '怪物正向祭坛献祭自身。阻止它们，并摧毁祭坛', 4.5);
    E.step = (E, dt) => { E.k = Math.min(1, E.k + dt * 1.6); E.beat *= Math.exp(-dt * 5); e.flash = Math.max(0, e.flash - dt * 9); for (const m of e.M) m.makeTranslation(at.x, .9, at.z);
      if ((E.feed -= dt) <= 0 && E.t < E.limit - 3) { E.feed = 1.5; const q = world.dropPoint(at), m = q && foes.list.length < 34 && foes.spawn(P, foes.T, Math.random() < .6 ? 'runner' : foes.T > 185 && Math.random() < .4 ? 'doll' : 'hound'); if (m) { m.x.x = q.x; m.x.z = q.z; m.fresh = true; } }
      E.eat -= dt; for (const m of [...foes.list]) { if (!LAMB[m.kind] || m.st === 'fall') continue; if (!m.goal) { m.goal = at; if (m.st === 'wind') m.st = 'run'; } const l = Math.hypot(m.x.x - at.x, m.x.z - at.z); m.kneel = l < 1.75 + m.K.r + .5 * (m.slot % 3) && E.eat > 0; /* 跪着排队，一次只吃一只 */ if (m.st !== 'hurt' && E.eat <= 0 && l < 2.9 + m.K.r) { E.eat = 1.55; const c = V(m.x.x, 1, m.x.z); foes.take(m); E.fed += LAMB[m.kind]; E.beat = 1; this.gore.spray(c, V(at.x - c.x, .6, at.z - c.z).normalize(), 90, 7, .6); this.gore.mark(c.x, c.z, .8); this.play('flesh', true); this.play('pull'); if (E.fed >= 5 && !E.warn) { E.warn = true; this.say('献祭即将完成'); } } }
      this.altarMesh.altar(dt, at, E.k, Math.min(13, E.fed * 1.5), E.beat, e.flash);
      if (E.cut) { this.gore.spray(V(at.x, .8, at.z), V(0, 1, 0), 220, 12, .9); this.gore.mark(at.x, at.z, 2.2); this.play('split'); this.play('exec'); this.shake(1.4); foes.shove(at, 10, 17, 1.4); P.hp = Math.min(P.top || 100, P.hp + 25); this.load(4); this.say('祭坛已摧毁'); return true; }
      if (E.t < E.limit && E.fed < 8) return false; if (!E.fed) { this.gore.spray(V(at.x, .6, at.z), V(0, .6, 0), 60, 5, .8); this.say('祭品不足，祭坛枯死'); P.hp = Math.min(P.top || 100, P.hp + 25); return true; } const n = Math.min(8, E.fed); E.quit(); E.quit = null; this.hulk.start(at.x, at.z, n, P); return true; };
  }
}
