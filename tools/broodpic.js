// 「另一个你」三个阶段的截图和自动对打。控制台：await import('/tools/broodpic.js')
const G = window.G, P = G.P, B = G.twin, c3 = G.gl.domElement;
const sheet = () => { let c = document.getElementById('bp'); if (!c) { c = document.createElement('canvas'); c.id = 'bp'; c.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;z-index:99'; document.body.append(c); } c.width = 1920; c.height = 720; return c; };
const look = o => { P.yaw = Math.atan2(o.x - P.x.x, o.z - P.x.z); }, tick = (n = 1) => { for (let i = 0; i < n; i++) { G.simulate(1 / 60); G.white.paint(); } };
const enter = k => { G.hold = true; G.trialBoss(k); G.live = true; G.god = true; G.run.words = null; P.demo = { wish: null }; };
window.shots = plan => { const c = sheet(), x = c.getContext('2d'), out = []; plan.forEach((f, i) => { const n = f() || ''; look(B.x); P.look.copy(P.x); tick(1); G.draw(1 / 60); tick(1); G.draw(1 / 60); x.drawImage(c3, (i % 3) * 640, (i / 3 | 0) * 360, 640, 360); out.push(n); }); return out; };
// 第二阶段：刚开始、吸 3 秒、8 秒、砍中、震开、吸满
window.drinkPic = () => { enter('thirst'); for (let i = 0; i < 90 && !B.sunk; i++) { look(B.x); tick(); } const far = () => { P.x.set(B.x.x + 1.5, 0, B.x.z + 6.5); P.v.set(0, 0, 0); }; return shots([() => { far(); tick(14); }, () => { tick(170); far(); return B.drunk; }, () => { tick(300); far(); return B.drunk; }, () => { P.x.set(B.x.x, 0, B.x.z + 2); G.foes.hit(B.e, B.dmg * 2, new P.x.constructor(0, 0, -1), true, true, 'knife'); tick(3); return B.drunk; }, () => { B.nova = .02; tick(5); }, () => { let n = 0; while (B.phase === 2 && n++ < 900) tick(); far(); tick(10); return [B.drunk, B.phase]; }]); };
// 第三阶段：drunk 给定
window.lastPic = k => { enter('thirst'); while (!B.sunk) tick(); tick(40); B.drunk = k; B.third(); const far = d => { P.x.set(B.x.x, 0, B.x.z + d); P.v.set(0, 0, 0); }; return shots([() => { far(4); tick(20); }, () => { tick(70); far(5); }, () => { far(7); look(B.x); B.set('rip'); B.left = k > .67 ? 2 : 1; B.atk = B.dash = null; tick(24); return B.st; }, () => { let n = 0; while (!B.ripped && n++ < 60) tick(); tick(5); return n; }, () => { tick(5); }, () => { tick(16); return G.wave.list.length; }]); };
// 自动玩家：skill 是看见出手能弹开或躲掉的比例；focus 第二阶段会不会去砍她
window.duel3 = async (skill = .55, focus = true, limit = 200) => {
  enter('twin'); G.god = false; const r = { 吸: null, 阶段秒: {}, 挨打: {}, 杀血身: 0, 最多血身: 0, 毫秒: {} }, V3 = P.x.constructor; let was = P.hp, seen = new WeakMap(), n = 0, cost = {}, cnt = {}; const know = a => { if (!seen.has(a)) seen.set(a, Math.random() < skill); return seen.get(a); };
  const od = B.brood.feast; B.brood.feast = e => { r.杀血身++; od(e); };
  for (; n < 60 * limit && !P.dead && !G.run.words; n++) {
    const ph = B.dead ? '死' : B.phase, L = G.foes.list; let e = L.slice().sort((a, b) => a.x.distanceTo(P.x) - b.x.distanceTo(P.x))[0]; if (B.phase === 2 && focus && B.sunk && L.includes(B.e)) { const near = L.filter(o => o !== B.e && o.x.distanceTo(P.x) < 2.2)[0]; e = near || B.e; }
    if (B.phase === 2 && !focus) e = L.filter(o => o !== B.e).sort((a, b) => a.x.distanceTo(P.x) - b.x.distanceTo(P.x))[0];
    if (e) { look(e.x); const d = e.x.distanceTo(P.x); P.demo = { wish: d > 1.7 ? { x: Math.sin(P.yaw), z: Math.cos(P.yaw) } : null }; if (d < 2.6 && n % 3 === 0 && !P.guard) P.queue = .1; }
    const T = B, a = T.atk || (T.dash?.cut && T.dash); if (T.phase !== 2 && T.st !== 'charge' && a && !a.done && know(a) && P.x.distanceTo(T.x) < 3.2 && !P.guard) G.press('guard');
    if (T.st === 'charge' && T.dash && know(T.dash) && P.x.distanceTo(T.x) < 5) { P.demo.wish = { x: Math.cos(P.yaw), z: -Math.sin(P.yaw) }; G.press('dash'); }
    for (const w of G.wave.list) if (w.foe && !w.got && know(w) && Math.hypot(P.x.x - w.x.x, P.x.z - w.x.z) - w.go < 4) G.press('guard');
    for (const c of B.brood.live) if (c.atk && !c.atk.done && know(c.atk) && c.x.distanceTo(P.x) < 2.6 && !P.guard) G.press('guard');
    if (P.exec && P.exec.t > .25 && !P.attack) P.queue = .16; r.最多血身 = Math.max(r.最多血身, B.brood.live.length);
    const s = performance.now(); G.simulate(1 / 60); cost[ph] = (cost[ph] || 0) + performance.now() - s; cnt[ph] = (cnt[ph] || 0) + 1; G.white.paint(); if (P.hp < was - 3) r.挨打[ph] = (r.挨打[ph] || 0) + 1; was = P.hp; if (B.phase === 3 && r.吸 === null) { r.吸 = +B.drunk.toFixed(2); r.三阶段血 = +(B.e.hp / B.e.hp0).toFixed(2); }
    if (n % 60 === 0) await new Promise(f => { const m = new MessageChannel(); m.port1.onmessage = f; m.port2.postMessage(0); });
  }
  B.brood.feast = od; for (const k in cnt) { r.阶段秒[k] = +(cnt[k] / 60).toFixed(1); r.毫秒[k] = +(cost[k] / cnt[k]).toFixed(1); } return { ...r, 总秒: +(n / 60).toFixed(1), 你死了: !!P.dead, 你的血: Math.round(P.hp), 她的血: +(B.e.hp / B.e.hp0).toFixed(2) };
};
// 一张大图：第二阶段第 n 帧，镜头离她 d 米、偏 s 米
window.one = (k = 'thirst', n = 150, d = 4.2, s = 1) => { enter(k); let i = 0; while (!B.sunk && i++ < 200) { look(B.x); tick(); } for (i = 0; i < n; i++) { look(B.x); tick(); } P.x.set(B.x.x + s, 0, B.x.z + d); P.v.set(0, 0, 0); look(B.x); P.look.copy(P.x); tick(2); G.post.first = true; G.draw(1 / 60); tick(1); G.draw(1 / 60); const c = sheet(); c.width = 1280; c.height = 720; c.getContext('2d').drawImage(c3, 0, 0, 1280, 720); return [B.drunk, B.brood.cords.go]; };
