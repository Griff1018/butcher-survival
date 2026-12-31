// 吞噬融合。先载入 limbtest.js、开着 icons_save.py 8797。fusePic('名字')：十三种来源各吃一具，再拍六只吃满五具的；fuseTest()：逐种增益、打断、上限、时间门槛、清场；fuseRun(秒)：真打一段看有没有报错、多快
{
  const G = window.G, P = G.P, F = G.foes, U = F.fuse, D = 1 / 60, V = (x, y, z) => P.v.clone().set(x, y, z), r2 = x => typeof x === 'number' ? +x.toFixed(2) : x;
  const KINDS = ['runner', 'hound', 'spit', 'brute', 'elite', 'wrap', 'chain', 'door', 'gaze', 'maw', 'shade', 'doll', 'watch'];
  const set = (t = 400) => { limbSet(); G.run.t = t; G.god = true; U.next = 1e9; };
  // 直接喂：造一堆残骸让它吃完，不等走路
  const feed = (e, kind) => { U.scrap(kind, e.x); const c = U.scraps[U.scraps.length - 1]; c.eaten = e; e.meal = { c, t: 9, on: true }; U.done(e, 400); }, calm = e => { e.cool = 99; e.shootT = 99; e.hopT = 99; e.st = 'run'; };
  window.fuseTest = () => {
    const o = {}, pick = e => ({ hp: r2(e.hp), 伤: r2(e.K.dmg), 距: r2(e.K.range), 速: r2(e.sp), 韧: e.K.poise, 件: e.parts?.length, 另: ['shoot', 'plate', 'spill', 'sup', 'hop', 'sly', 'skip'].filter(k => e.K[k]).join() });
    set(); { const e = limbFoe('runner', 3, 0, 4); e.sp = 6; o.原本 = pick(e); } for (const k of KINDS) { set(); const e = limbFoe('runner', 3, 0, 4); e.sp = 6; feed(e, k); o[k] = pick(e); }
    set(); { const a = limbFoe('runner', 1, 0, 50), b = limbFoe('runner', 5, 0, 50); feed(b, 'brute'); const h = b.hp; F.hit(a, 4, V(0, 0, -1), false, false, 'knife'); F.hit(b, 4, V(0, 0, -1), false, false, 'knife'); o.铁甲挨4点 = [50 - a.hp, r2(h - b.hp)]; }
    for (const [k, st] of [['spit', 'throw'], ['gaze', 'beam']]) { set(); const e = limbFoe('runner', 3, 0, 50); feed(e, k); e.shootT = 0; let seen = false, sp = 0; limbRun(200, () => { P.x.set(3, 0, 9); e.x.set(3, 0, 0); if (e.st === st) seen = true; sp = Math.max(sp, F.spears.length); }); o[k + '会出手'] = [seen, sp, e.wind < 1.1]; }
    set(); { const e = limbFoe('runner', 3, -4, 50); feed(e, 'watch'); F.hit(e, 1, V(0, 0, -1), false, false, 'knife'); const a = e.x.clone(); limbRun(90); o.挨打换位 = r2(e.x.distanceTo(a)); }
    o.跪着打断八次 = []; for (let n = 0; n < 8; n++) { set(); const e = limbFoe('runner', 3, -4, 9); U.scrap('maw', V(4.2, 0, -4)); U.scraps[0].t = 2; const st = e.st; U.next = 0; let k = 0; while (!e.kneel && k++ < 260) limbRun(1, () => { e.cool = 99; }); const on = !!e.kneel; limbRun(25); F.hit(e, 1, V(0, 0, 1), false, false, 'knife'); limbRun(3); o.跪着打断八次.push(on && !e.fuse && !e.goal && !e.kneel && U.scraps.length === 1 ? 1 : [on, k, st, e.st, r2(e.x.distanceTo(P.x)), !!e.meal]); }
    set(300); { const e = limbFoe('runner', 3, 0, 9); U.scrap('maw', V(4.2, 0, 0)); U.next = 0; limbRun(120, () => { e.cool = 99; }); o.五分钟不触发 = !e.fuse && !U.jobs.length; }
    set(); { const e = limbFoe('hound', 3, 0, 9); for (const k of ['maw', 'brute', 'gaze', 'door', 'elite']) feed(e, k); e.fuse = 5; U.scrap('maw', V(4, 0, 0)); limbRun(60, () => calm(e)); U.next = 0; limbRun(30, () => calm(e)); o.吃满不再吃 = !U.jobs.length; const n = F.list.length; F.hit(e, 999, V(0, 0, 1), true, true, 'knife'); o.钩冠遗腹 = F.list.length - n + 1; limbRun(60); }
    set(); G.draw(D); o.清场干净 = Object.values(U.m).every(m => m.instanceMatrix.array.every(v => v === 0)) && Object.entries(U.free).every(([k, L]) => new Set(L).size === L.length); return o;
  };
  window.fusePic = async n => {
    G.settings.blur = 0; const w = 270, h = 360, c = document.createElement('canvas'); c.width = w * 7; c.height = h * 3; const g = c.getContext('2d'); let i = 0;
    const jobs = [...KINDS.map((k, j) => [['runner', 'hound', 'runner'][j % 3 === 1 && j > 1 ? 1 : 0], [k]]), ...[0, 1, 2, 3, 4, 5, 6, 7].map(j => [['runner', 'hound'][j % 3 === 2 ? 1 : 0], Array.from({ length: 5 }, () => KINDS[Math.random() * KINDS.length | 0])])];
    for (const [kind, L] of jobs) { set(); P.x.set(3, 0, 9); const e = limbFoe(kind, 3, 3, 99); e.K = { ...e.K, sp: 0 }; for (const k of L) feed(e, k); limbRun(45, () => { calm(e); e.x.set(3, 0, 4.5); e.face = 0; }); G.draw(D); const a = i % 2 ? -.5 : .55, r = 2.9; G.cam.position.set(3 + Math.sin(a) * r, 1.6, 4.5 + Math.cos(a) * r); G.cam.lookAt(3, kind === 'hound' ? .8 : 1.15, 4.5); G.cam.updateMatrixWorld(); G.her.root.visible = false; G.post.first = true; G.draw(0); G.her.root.visible = true; const s = G.gl.domElement, H = s.height, W = H * w / h; g.filter = 'brightness(1.6)'; g.drawImage(s, (s.width - W) / 2, 0, W, H, i % 7 * w, (i / 7 | 0) * h, w, h); i++; }
    const b = await new Promise(r => c.toBlob(r, 'image/webp', .92)); return (await fetch('http://localhost:8797/' + n + '.webp', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: b })).status;
  };
}
// 机器人从第 400 秒起真打：分段跑，不占死页面；结果在 window.fr
window.fuseRun = async (secs = 60, t = 400) => {
  const G = window.G, F = G.foes, U = F.fuse, P = G.P, w = []; window.fr = '跑着'; G.hold = true; G.reset(); G.menu.hide(); G.live = true; G.god = true; G.run.t = t; P.demo = { wish: null }; let J = 0, most = 0, ate = {}, err = ''; const seen = new Set();
  try { for (let i = 0; i < secs * 60; i++) {
    const m = F.list.filter(e => !e.K.hull).sort((a, b) => a.x.distanceTo(P.x) - b.x.distanceTo(P.x))[0]; if (m) { const d = m.x.clone().sub(P.x); d.y = 0; const l = d.length(); P.yaw = Math.atan2(d.x, d.z); P.demo.wish = l > 2 ? d.normalize() : null; if (i % 14 === 0 && l < 3.5) G.press('slash'); if (i % 95 === 0) G.press('dash'); }
    const a = performance.now(); G.simulate(1 / 60); const b = performance.now() - a; if (i % 4 === 0) G.draw(1 / 60); if (i > 60) w.push(b); J = Math.max(J, U.jobs.length); most = Math.max(most, U.hosts.filter(e => e.dead === undefined).length); for (const e of U.hosts) for (const k of e.ate) if (!seen.has(e.slot + k + e.ph)) { seen.add(e.slot + k + e.ph); ate[k] = (ate[k] || 0) + 1; }
    if (i % 60 === 59) await new Promise(r => setTimeout(r, 0));
  } } catch (x) { err = x.stack.slice(0, 600); }
  w.sort((a, b) => a - b); const alive = U.hosts.filter(e => e.dead === undefined); return window.fr = { err, 逻辑平均毫秒: +(w.reduce((a, b) => a + b, 0) / w.length).toFixed(2), 百分之99: +w[w.length * .99 | 0]?.toFixed(1), 最大: +w[w.length - 1]?.toFixed(1), 在场: F.list.length, 同时在吸: J, 活着的融合怪最多: most, 现在各吃几具: alive.map(e => e.fuse).join(), 吃过: ate, 宰杀: G.run.kills, 剩余零件最少: Math.min(...Object.values(U.free).map(L => L.length)) };
};
