// 割肉换件：从怪身上割下来的部位，长在她自己身上。装在哪里由玩家选，同一块肉装在不同地方有不同的用处。
// 七个位置各装一件；同一个位置再装一块同样的就升级，最多 3 级。
import * as T from 'three';
import { surface } from './world.js';
import { GEO, tube, smooth } from './foes.js';
import { J, ID, TURN, V } from './rig.js';
import { Stump } from './stump.js';
import { tumble } from './props.js';
// bone、p：这个位置在她静止骨架上的坐标，X 光界面的红点画在这里
export const SLOTS = {
  armL: { t: 'arm', name: '左膀', bone: 'foreL', p: J.foreL.clone().lerp(J.handL, .25) }, armR: { t: 'arm', name: '右膀', bone: 'foreR', p: J.foreR.clone().lerp(J.handR, .25) },
  legL: { t: 'leg', name: '左腿骨', bone: 'shinL', p: J.shinL.clone() }, legR: { t: 'leg', name: '右腿骨', bone: 'shinR', p: J.shinR.clone() },
  eyeL: { t: 'eyes', name: '左眼', bone: 'head', p: V(.032, 1.703, .07) }, eyeR: { t: 'eyes', name: '右眼', bone: 'head', p: V(-.032, 1.703, .07) }, heart: { t: 'heart', name: '心口', bone: 'chest', p: V(.022, 1.30, .03) }, gut: { t: 'gut', name: '腹腔', bone: 'spine', p: V(0, 1.03, .04) },
};
// 刀在左手、枪在右手，所以铁桶之臂左右手用处不同。fit：装在哪个（或哪类）位置有什么好处；cost：同一个位置要付的代价，等级越高两边都越明显
export const PARTS = {
  arm: { name: '铁桶之臂', fit: { armL: '刀伤害提高，重斩震伤周围怪物', armR: '骨弹伤害与射程提高', leg: '下劈范围扩大' }, cost: { armL: '出刀速度降低', armR: '射击间隔延长', leg: '跳跃高度降低' } },
  mitt: { name: '伪人之手', fit: { arm: '手臂延长，刀的攻击距离提高', gut: '骨弹上限增加两发' }, cost: { arm: '刀刃磨损加快', gut: '筋恢复速度降低' } },
  legs: { name: '爬行者之腿', fit: { leg: '移动速度提高，冲刺割伤接触的怪物' }, cost: { leg: '转向与急停迟缓' } },
  stilt: { name: '伪人之腿', fit: { leg: '移动速度与筋恢复速度提高' }, cost: { leg: '承受伤害提高' } },
  spine: { name: '掷骨者之脊', fit: { heart: '背部骨刺自动射向怪物', arm: '骨弹伤害提高' }, cost: { heart: '每射出一根骨刺，消耗少量血量', arm: '射击后坐力增大' } },
  eye: { name: '转动的眼球', fit: { eyes: '更早察觉注视者。瞄准时，时间减缓的持续时间延长', heart: '承受注视的时限延长' }, cost: { eyes: '该侧视野发黄、充血，并不时眨动', heart: '注视者出现频率提高' } },
  heart: { name: '搏动的心脏', fit: { heart: '每次宰杀，血量回复提高', gut: '血量低于 40 时，缓慢回复' }, cost: { heart: '长时间未宰杀，血量持续流失', gut: '移动速度略微降低' } },
};
export const ROMAN = ['', 'Ⅰ', 'Ⅱ', 'Ⅲ'], MAXLV = 3;
export const good = (k, s) => PARTS[k].fit[s] || PARTS[k].fit[SLOTS[s].t], bad = (k, s) => PARTS[k].cost[s] || PARTS[k].cost[SLOTS[s].t];
const pct = v => '+' + Math.round(v * 100) + '%', num = v => '+' + +v.toFixed(1);
// 吞噬：喂给嘴巴的每一件都换永久数值，吃满三件再多一样特效或手感。速度和精力越吃涨得越少，免得快到看不清
export const EAT = {
  arm: ['刀伤害', n => .08 * n, pct, '重斩震裂地面，震伤周围怪物'], spine: ['骨弹伤害', n => .10 * n, pct, '每次射击喷出更多碎骨，击退距离提高'], heart: ['血量上限', n => 10 * n, num, '怪物死亡时爆裂，伤及周围怪物'], mitt: ['出刀速度', n => .7 * n / (n + 9), pct, '每次出刀后，自动追加一刀'],
  legs: ['移动速度', n => .5 * n / (n + 9), pct, '冲刺距离提高，并割伤接触的怪物'], stilt: ['筋上限', n => 3 * n / (n + 5), num, '可在空中进行第三次跳跃'], eye: ['骨弹上限', n => Math.min(8, n), num, '怪物中弹后陷入僵直'],
};
export const FULL = 3;
// 套组：同一只怪身上的东西凑够几件
export const SETS = {
  铁桶: [['arm'], 3, '承受伤害降低三成'], 爬行者: [['legs'], 2, '冲刺每击杀一只怪物，返还一格筋'], 伪人: [['mitt', 'stilt'], 3, '被冲刺命中的怪物陷入僵直'], 掷骨者: [['spine'], 3, '每次射击，背部额外射出三根骨矛'], 眼睛: [['eye'], 3, '骨弹散布缩小，并自动瞄准怪物'], 心: [['heart'], 2, '血量归零时免于死亡，并震退四周怪物。每九十秒一次'],
};
export const family = k => Object.keys(SETS).find(f => SETS[f][0].includes(k));
export const fits = k => Object.keys(SLOTS).filter(s => good(k, s));
const down = V(0, -1, 0), along = (a, b) => new T.Quaternion().setFromUnitVectors(down, J[b].clone().sub(J[a]).normalize()), turn = (x, y = 0, z = 0) => new T.Quaternion().setFromEuler(new T.Euler(x, y, z));
// 眼球：正面朝 +z，虹膜由材质画；心：一团会跳的肉；肠子：绕着腰
const ball = () => new T.SphereGeometry(1, 20, 14);
export const lump = () => { const g = new T.SphereGeometry(1, 26, 18), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = 1 + .13 * Math.sin(x * 5 + y * 3) + .10 * Math.sin(y * 7 + z * 4) - .22 * Math.max(0, -y) * Math.abs(x); P.setXYZ(i, x * k, y * k * 1.2, z * k); } g.computeVertexNormals(); return g; };
export const coil = () => { const p = []; for (let i = 0; i <= 60; i++) { const t = i / 60, a = t * 25; p.push(V((t - .5) * 2.0, Math.sin(a) * .42 * (1 - .4 * Math.abs(t - .5)) - .25 * Math.sin(t * 3.14), .22 * Math.cos(a) + .5 * Math.sin(t * 3.14))); } return new T.TubeGeometry(new T.CatmullRomCurve3(p), 150, .17, 9); };
// 小腿和脚掌分开：小腿可以加粗，脚掌跟着脚踝弯，不会被一起拉扁
const calf = () => tube(smooth([[.02, .036, .038, .036], [-.08, .042, .036, .054], [-.18, .036, .032, .046], [-.32, .024, .025, .027], [-.40, .027, .027, .033], [-.43, .02, .02, .024]], 11), 12);
const paw = () => { const g = tube(smooth([[-.075, .02, .022, .018], [-.045, .036, .040, .034], [.03, .040, .036, .034], [.10, .050, .026, .032], [.155, .046, .016, .028], [.185, .016, .006, .012]], 11), 12, (a, y) => y > .09 ? .10 * Math.sin(a * 5) : 0); g.rotateX(Math.PI / 2); return g; };
const G = { ...GEO, ball, lump, coil, calf, paw }, S = ['L', 'R'];
const limbs = (t, k, f) => S.map(s => [t + s, f(s, s === 'L' ? 1 : -1)]);
// [几何, 材质, 部位, [[位置, [骨骼, 姿态, 位移, 缩放]]...]]
const ATTACH = [
  ['armU', 'flesh', 'arm', limbs('arm', 0, (s, m) => ['up' + s, along('up' + s, 'fore' + s), [.01 * m, .02, 0], [2.25, .98, 2.25]])],
  ['armF', 'flesh', 'arm', limbs('arm', 0, (s) => ['fore' + s, along('fore' + s, 'hand' + s), [0, .02, 0], [3.1, .86, 3.0]])],
  ['claw', 'bone', 'arm', limbs('arm', 0, (s, m) => ['fore' + s, along('fore' + s, 'hand' + s), [.02 * m, .06, .02], [4.2, 1.0, 2.8]])],
  ['calf', 'flesh', 'arm', limbs('leg', 0, (s) => ['shin' + s, along('shin' + s, 'foot' + s), [0, .02, 0], [2.7, 1.0, 2.6]])],
  ['paw', 'flesh', 'arm', limbs('leg', 0, (s) => ['foot' + s, turn(0, TURN[s]), [0, -.058, -.01], [1.55, 1.35, 1.2]])],
  ['calf', 'flesh', 'legs', limbs('leg', 0, (s) => ['shin' + s, along('shin' + s, 'foot' + s), [0, .02, 0], [2.0, 1.0, 2.0]])],
  ['paw', 'flesh', 'legs', limbs('leg', 0, (s) => ['foot' + s, turn(0, TURN[s]), [0, -.058, -.01], [1.2, 1.2, 1.25]])],
  ['thigh', 'flesh', 'legs', limbs('leg', 0, (s, m) => ['thigh' + s, along('thigh' + s, 'shin' + s), [.01 * m, -.03, 0], [1.6, .92, 1.6]])],
  ['claw', 'bone', 'legs', limbs('leg', 0, (s) => ['shin' + s, turn(2.45), [0, .02, 0], [4, .85, 2.4]])],
  ['armF', 'doll', 'mitt', [...limbs('arm', 0, (s) => ['fore' + s, along('fore' + s, 'hand' + s), [0, .02, 0], [1.65, .80, 1.65]]), ...limbs('arm', 0, (s) => ['up' + s, along('up' + s, 'fore' + s), [0, .02, 0], [1.35, .86, 1.35]])]],
  ['hand', 'doll', 'mitt', [...limbs('arm', 0, (s) => ['fore' + s, along('fore' + s, 'hand' + s), [0, .09, 0], [1.5, .98, 1.5]]), ['gut', ['hips', turn(-1.9, 0, .5), [.05, .06, .10], [1.3, .8, 1.3]]], ['gut', ['hips', turn(-1.9, 0, -.6), [-.06, .06, .10], [1.3, .8, 1.3]]]]],
  ['calf', 'doll', 'stilt', limbs('leg', 0, (s) => ['shin' + s, along('shin' + s, 'foot' + s), [0, .02, 0], [1.75, 1.0, 1.75]])],
  ['paw', 'doll', 'stilt', limbs('leg', 0, (s) => ['foot' + s, turn(0, TURN[s]), [0, -.058, -.01], [1.1, 1.15, 1.2]])],
  ['hand', 'doll', 'stilt', limbs('leg', 0, (s) => ['shin' + s, turn(-.5), [0, .13, -.02], [1.15, .62, 1.1]])],
  ['spine', 'bone', 'spine', [['heart', ['chest', turn(0), [0, -.06, -.03], [1.75, 1.05, 1.75]]], ['heart', ['spine', turn(-.12), [0, -.12, -.035], [1.35, .8, 1.35]]], ...limbs('arm', 0, (s) => ['up' + s, along('up' + s, 'fore' + s), [0, -.24, -.02], [1.1, .5, 1.1]])]],
  ['ball', 'eyeball', 'eye', [['eyeL', ['head', turn(-.15, .75), [.082, .115, .062], [.021, .021, .021]]], ['eyeR', ['head', turn(-.1, -.8), [-.084, .10, .058], [.017, .017, .017]]], ['eyeL', ['head', turn(-.5, .15), [.030, .175, .094], [.017, .017, .017]]], ['eyeR', ['head', turn(-.5, -.2), [-.034, .168, .094], [.013, .013, .013]]], ['heart', ['chest', turn(0, .2), [.055, .06, .135], [.038, .038, .038]]], ['heart', ['chest', turn(0, -.3), [-.06, .02, .135], [.026, .026, .026]]], ['heart', ['chest', turn(.1, .05), [0, .12, .125], [.022, .022, .022]]]]],
  ['lump', 'growth', 'heart', [['heart', ['chest', turn(0, 0, .35), [.045, .03, .125], [.058, .062, .046]]], ['gut', ['hips', turn(0, 0, -.2), [.03, .10, .135], [.05, .055, .04]]]]],
  ['coil', 'growth', 'heart', [['gut', ['hips', turn(.1), [0, .12, .115], [.12, .085, .075]]]]],
];
// 换上之后，她自己哪几根骨头上的皮肉和衣服不画（数字：只去掉静止时低于这个高度的部分）。手留着，刀要有手握
const GONE = { arm: s => s.startsWith('arm') ? { fore: 9, up: 1.30 } : { shin: 9, foot: 9, toe: 9 }, mitt: s => s.startsWith('arm') ? { fore: 9, up: 1.23 } : null, legs: s => s.startsWith('leg') ? { shin: 9, foot: 9, toe: 9, thigh: .70 } : null, stilt: s => s.startsWith('leg') ? { shin: 9, foot: 9, toe: 9 } : null };
// 手脚坏了只是失效：还缝在身上、占着格子，等级和屠戮留着，修好就接着用（设计者定的：动作游戏，手脚不能真断）。器官坏了才真的掉出来，留下窟窿。
// 受伤：缝着的东西各有一条命（hp 0–1）。挨打伤到其中一件，六成机会打在已经受伤的那件上；等级越高越扛打，一下最多去掉一半
export const TOUGH = lv => 38 + 14 * lv, LIMB = { armL: '左手', armR: '右手', legL: '左脚', legR: '右脚', eyeL: '左眼', eyeR: '右眼', heart: '心口', gut: '腹腔' };
export const LOST = Object.fromEntries(Object.keys(SLOTS).map(s => [s, SLOTS[s].t === 'eyes' ? '失明' : s === 'heart' ? '缺损' : s === 'gut' ? '穿孔' : '坏死']));
export const isLimb = s => SLOTS[s]?.t === 'arm' || SLOTS[s]?.t === 'leg';
export class Grafts {
  constructor(scene, her) {
    this.her = her; this.stump = new Stump(scene, her); this.stub = {}; this.shed = []; this.world = null; this.on = {}; this.fed = {}; this.grow = Object.fromEntries(Object.keys(SLOTS).map(k => [k, 9])); const mat = {}, make = (g, m, n) => { const geo = G[g](); geo.setAttribute('wasI', new T.InstancedBufferAttribute(new Float32Array(n * 16), 16).setUsage(T.DynamicDrawUsage)); const mesh = new T.InstancedMesh(geo, mat[m] ||= surface(m), n); mesh.instanceMatrix.setUsage(T.DynamicDrawUsage); mesh.instanceMatrix.array.fill(0); mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true; mesh.visible = false; scene.add(mesh); return mesh; };
    this.items = ATTACH.map(([g, m, part, at]) => ({ mesh: make(g, m, at.length * 2), part, slots: at.map(a => a[0]), at: at.map(a => a[1]), was: at.map(() => false) }));
    this.held = Object.fromEntries([['arm', 'armF', 'flesh', [2.2, 1, 2.2]], ['legs', 'shin', 'flesh', [1.8, 1, 1.8]], ['spine', 'spine', 'bone', [1.4, 1, 1.4]], ['mitt', 'hand', 'doll', [1.5, 1, 1.5]], ['stilt', 'shin', 'doll', [1.8, 1, 1.8]], ['eye', 'ball', 'eyeball', [.05, .05, .05]], ['heart', 'lump', 'growth', [.07, .08, .06]]].map(([k, g, m, sc]) => [k, { mesh: make(g, m, 1), sc }]));
    this.bodies = [...this.items, ...Object.values(this.held)].map(i => ({ mesh: i.mesh, inst: true })).concat(this.stump.bodies); this.m = new T.Matrix4(); this.s = V(); this.o = V(); this.t = 0;
  }
  // 某个部位装在某类位置上的总等级；左右手脚各算一份
  lv(k, t) { let n = 0; for (const s in this.on) if (this.on[s].k === k && !this.on[s].dead && (!t || s === t || SLOTS[s].t === t)) n += this.on[s].lv; return n; }
  // 一块肉还能不能装：至少有一个位置没满级
  open(k) { return this.need(k) || fits(k).some(s => this.on[s]?.k !== k || this.on[s].lv < MAXLV); }
  // 正缺这块肉：能接上断处，或者能补好身上受伤的同一种
  need(k) { return this.dead().length > 0 || fits(k).some(s => this.gone(s) || this.on[s]?.k === k && this.on[s].hp < 1); }
  // 吃掉一件；ate(k) 是它现在给的加成
  // 某一套凑了几件（on 可以传假想的穿法），够不够数
  worn(f, on = this.on) { let n = 0; for (const s in on) if (SETS[f][0].includes(on[s].k) && !on[s].dead) n++; return n; }
  set(f) { return this.worn(f) >= SETS[f][1]; }
  fulfil(k) { return (this.fed[k] || 0) >= FULL; }
  eat(k) { this.fed[k] = (this.fed[k] || 0) + 1; }
  ate(k, more = 0) { return EAT[k][1]((this.fed[k] || 0) + more); }
  // 没选位置时：先空着的，再同样能升级的，最后顶掉等级最低的
  dead() { return Object.keys(this.on).filter(s => this.on[s].dead); } // 坏了、等着修的手脚：随便哪块肉都能拿来修
  best(k) { const r = s => { const o = this.on[s]; return o?.dead ? .5 : !o ? this.gone(s) ? -1 : 0 : o.k === k ? o.lv < MAXLV ? 1 : o.hp < 1 ? 1.5 : 99 : 2 + o.lv; }; const s = fits(k).sort((a, b) => r(a) - r(b))[0]; return r(s) >= 99 || r(s) >= 2 + MAXLV ? 'maw' : s; }
  add(k, s, fix) { if (fix) { const g = this.on[s]; g.dead = false; g.hp = 1; this.grow[s] = 0; return null; } const o = this.on[s], lost = o && o.k !== k ? o.k : null; this.on[s] = { k, lv: o && !lost ? Math.min(MAXLV, o.lv + 1) : 1, hp: 1 }; delete this.stub[s]; this.grow[s] = 0; return lost; }
  // 断着、也没有东西顶上
  gone(s) { return !!this.stub[s] && !this.on[s]; }
  // 挨了 n 点打：伤到哪件、还剩多少、有没有坏
  wear(n) { const L = Object.keys(this.on).filter(s => !this.on[s].dead); if (!L.length) return null; const W = L.filter(s => this.on[s].hp < 1), P = W.length && Math.random() < .6 ? W : L, s = P[Math.random() * P.length | 0], g = this.on[s], was = g.hp; g.hp -= Math.min(.5, n / TOUGH(g.lv)); const broke = g.hp <= .001; if (broke && isLimb(s)) { g.dead = true; g.hp = 0; } return { s, k: g.k, was, hp: g.hp, broke }; }
  // 处决：最伤的那件长回一截
  worst() { let b = null; for (const s in this.on) if (this.on[s].hp < 1 && !this.on[s].dead && (!b || this.on[s].hp < this.on[b].hp)) b = s; return b; }
  mend(s, v) { const g = this.on[s]; if (!g || g.dead) return false; g.hp = Math.min(1, g.hp + v); return true; }
  // 割到同一种肉：身上同种的全部补满
  heal(k) { let n = 0; for (const s in this.on) if (this.on[s].k === k && this.on[s].hp < 1 && !this.on[s].dead) { this.on[s].hp = 1; n++; } return n; }
  // 器官坏透了：整件从身上掉下来
  snap(s, v) {
    const g = this.on[s]; if (!g) return; const parts = [], c = V(), R = this.her.root.matrixWorld; for (const it of this.items) it.at.forEach((a, i) => { if (it.slots[i] !== s || it.part !== g.k && !(s.startsWith('arm') && it.part === 'mitt' && a[3][0] === 1.5 && g.k !== 'mitt')) return; const m = this.at(a, 1).premultiply(R).clone(); parts.push({ it, i: i + it.at.length, m }); }); if (!parts.length) { delete this.on[s]; this.stub[s] = true; return; }
    for (const p of parts) { p.o = V().setFromMatrixPosition(p.m); c.add(p.o); } c.divideScalar(parts.length); const inv = new T.Matrix4().makeTranslation(-c.x, -c.y, -c.z); for (const p of parts) p.m.premultiply(inv); this.shed = this.shed.filter(d => { if (d.s !== s) return true; this.wipe(d); return false; });
    this.shed.push({ s, parts, x: c, q: new T.Quaternion(), v, w: V((Math.random() - .5) * 14, (Math.random() - .5) * 9, (Math.random() - .5) * 14), n: 0, t: 0, low: SLOTS[s].t === 'arm' ? .07 : SLOTS[s].t === 'leg' ? .08 : .04, fresh: true }); delete this.on[s]; this.stub[s] = true;
  }
  wipe(d) { for (const { it, i } of d.parts) for (const a of [it.mesh.instanceMatrix, it.mesh.geometry.attributes.wasI]) { a.array.fill(0, i * 16, i * 16 + 16); a.needsUpdate = true; } }
  // 一个零件现在该在哪（她身上的坐标），k 放大多少
  at([bone, q, off, sc], k) { const B = this.her.b[bone], Q = B.q.clone().multiply(q), limb = sc[1] > .2; return this.m.compose(this.o.fromArray(off).applyQuaternion(limb ? Q : B.q).add(B.p), Q, this.s.set(sc[0] * k, sc[1] * (limb ? Math.min(1, k + .1) : k), sc[2] * k)); }
  clear() { this.on = {}; this.fed = {}; this.stub = {}; for (const d of this.shed) this.wipe(d); this.shed = []; }
  // 割下来的那块提在右手里；k 是哪一块，null 就收起来
  carry(k) { for (const n in this.held) { const { mesh, sc } = this.held[n], on = n === k, was = mesh.visible; mesh.visible = on; if (!on) continue; const W = mesh.geometry.attributes.wasI, B = this.her.b.handR; W.array.set(mesh.instanceMatrix.array); this.m.compose(this.o.set(0, -.06, .03).applyQuaternion(B.q).add(B.p), B.q, this.s.set(...sc)).premultiply(this.her.root.matrixWorld); mesh.setMatrixAt(0, this.m); if (!was) W.array.set(mesh.instanceMatrix.array); W.needsUpdate = mesh.instanceMatrix.needsUpdate = true; } }
  // 在姿势解算和角色位置更新之后调用
  update(dt) {
    { const k = Object.entries(this.on).filter(([s, g]) => this.grow[s] > .06 && GONE[g.k]?.(s)).map(([s, g]) => s + g.k).sort().join(); if (k !== this.goneK) { this.goneK = k; const m = new Map(); for (const [s, g] of Object.entries(this.on)) { const o = GONE[g.k]?.(s); if (o) for (const b in o) m.set(ID[b + s.slice(-1)], o[b]); } this.her.faces2(this.her.side, m.size ? m : null); } }
    const R = this.her.root.matrixWorld; this.t += dt; const beat = .5 + .5 * Math.max(Math.sin(this.t * 7.4), .7 * Math.sin(this.t * 7.4 - 1.1)) ** 3;
    for (const it of this.items) {
      const any = it.slots.some(s => this.on[s]?.k === it.part); it.mesh.visible = any || this.shed.some(d => d.parts.some(p => p.it === it)); if (!it.mesh.visible) { it.was.fill(false); continue; } const W = it.mesh.geometry.attributes.wasI, A = it.mesh.instanceMatrix.array; W.array.set(A);
      it.at.forEach(([bone, q, off, sc], i) => { const g = this.on[it.slots[i]]; if (g?.k !== it.part) { A.fill(0, i * 16, i * 16 + 16); W.array.fill(0, i * 16, i * 16 + 16); it.was[i] = false; return; } const t = this.grow[it.slots[i]], k = (1 - Math.exp(-t * 9) * Math.cos(t * 17)) * (g.dead ? .84 : .88 + .12 * g.lv) * (it.part === 'heart' ? .93 + .16 * beat : 1); this.at([bone, q, off, sc], k).premultiply(R); it.mesh.setMatrixAt(i, this.m); if (!it.was[i]) { W.array.set(this.m.elements, i * 16); it.was[i] = true; } }); W.needsUpdate = it.mesh.instanceMatrix.needsUpdate = true;
    }
    this.shed = this.shed.filter(d => { d.t += dt; if (d.t > 18) { this.wipe(d); return false; } tumble(d, dt, this.world, d.bump); const y = d.x.y - Math.max(0, d.t - 15) * .12; for (const p of d.parts) { this.m.compose(this.o.set(d.x.x, y, d.x.z), d.q, this.s.set(1, 1, 1)).multiply(p.m); p.it.mesh.setMatrixAt(p.i, this.m); if (d.fresh) p.it.mesh.geometry.attributes.wasI.array.set(this.m.elements, p.i * 16); p.it.mesh.geometry.attributes.wasI.needsUpdate = p.it.mesh.instanceMatrix.needsUpdate = true; } d.fresh = false; return true; });
    this.stump.update(this.stub, this.on); for (const k in this.grow) this.grow[k] += dt;
  }
}
// 屠戮：养在器官上。缝着哪件，宰的数就算到哪件头上，那件只长它自己的东西；剜掉就清零，什么都没缝就什么都不叠
// 没有顶，门槛越往后越高（第 n 层累计 6n + 1.3n²：7、17、30、45……893 只是 24 层）。同一种缝两件只算一次
export const tierAt = n => Math.ceil(6 * n + 1.3 * n * n);
export const tier = kills => { let n = 0; while (kills >= tierAt(n + 1)) n++; return n; };
export const GROW = { arm: '伤害越高', heart: '血量上限越高', legs: '筋上限越高', stilt: '筋上限越高', eye: '弹反判定时间越长', spine: '骨弹上限越高', mitt: '骨弹上限越高' };
export const stack = L => { const n = k => L[k] || 0, h = k => Math.floor(n(k) / 2); return { dmg: .05 * Math.ceil(n('arm') / 2), hp: 5 * h('heart'), dash: .25 * Math.max(Math.floor(n('legs') / 4), Math.floor(n('stilt') / 4)), parry: .05 * h('eye'), shell: Math.floor((n('spine') + 4) / 8) + Math.floor((n('mitt') + 4) / 8), ring: n('eye') >= 5, keen: n('arm') >= 10, feast: n('heart') >= 15 }; };
export const LAYER = { eye: [5, '弹反成功时，震退四周怪物'], arm: [10, '刀刃磨至最利后，首刀造成三倍伤害'], heart: [15, '每次处决，血量回复提高，并额外获得一发骨弹'] };
