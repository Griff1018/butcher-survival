// 受击方向预警：镜头外有东西要打过来，画面中心周围就在那个方向浮出一抹没有边线的淡红柔光，边逼近边往里收、越来越白，收到最紧就是打到的时候。
// 原本贴在屏幕边上，玩家盯着中间时察觉不到，只能靠听，所以移到中心。看得见的怪不提示（身上自己有起手动作）；方向相近的并成一处；最多三处。
const MOST = 3, NEAR = .6, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), sat = v => Math.max(0, Math.min(1, v));
const HULK = { slam: .9, sweep: .69, rush: .75, toss: .75 }; // 缝合巨物每招多久打到
// 所有快打到她的东西：[位置, 离打到还有多近 0–1]
export function threats({ foes, hulk, boss, twin, P }) {
  const L = [];
  for (const e of foes.list) { if (e.kind === 'watch') { if (foes.reveal > .05) L.push([e.x, foes.reveal]); } else if (e.st === 'wind') L.push([e.x, sat(e.t / e.wind)]); else if (e.st === 'leap' && !e.done || e.st === 'beam' && e.t < .16 || e.st === 'smash' && !e.done) L.push([e.x, 1]); }
  for (const s of foes.spears) { if (s.mine) continue; const x = P.x.x - s.x.x, z = P.x.z - s.x.z, l = Math.hypot(x, z) || 1, v = Math.hypot(s.v.x, s.v.z); if (v > 5 && l < 18 && (x * s.v.x + z * s.v.z) / (l * v) > .94) L.push([s.x, 1]); }
  if (hulk.on && !hulk.dead && HULK[hulk.st] && (!hulk.hit)) L.push([hulk.x, sat(hulk.t / HULK[hulk.st])]);
  if (boss.on && !boss.dead && boss.act) { const A = boss.act; if (A.k === 'smash' && !A.hit) L.push([A.a.p, sat(A.t / (.95 * A.s + .1))]); else if (A.k === 'sweep' && !A.hit && A.t < .8 * A.s + .62) L.push([A.a.p, sat(A.t / (.8 * A.s))]); else if (A.k === 'spit' && A.t < .75 * A.s) L.push([boss.x, sat(A.t / (.75 * A.s))]); }
  if (twin.on && !twin.dead) { const h = twin.hard, t = twin.t, u = twin.dash?.cut ? 1 : twin.st === 'ready' ? t / (h ? .24 : .34) : twin.st === 'combo' && twin.atk && !twin.atk.done ? 1 : twin.st === 'lunge' && twin.left > 0 ? t / (h ? .46 : .58) : twin.st === 'charge' && !twin.gone ? t / (h ? .82 : .98) : twin.st === 'rip' && twin.left > 0 ? t / .55 : twin.st === 'aim' ? t / (h ? .62 : .82) : -1; for (const c of twin.brood?.live || []) if (c.st === 'ready') L.push([c.x, sat(c.t / .38)]); else if (c.st === 'cut' && !c.atk.done) L.push([c.x, 1]); if (u >= 0) L.push([twin.x, sat(u)]); }
  return L;
}
const WIDE = 1.5; // 刚起手时离中心多远（打到那一刻算 1）
export class Omen {
  constructor(el) { el.innerHTML = '<i></i>'.repeat(MOST); this.box = el; this.el = [...el.children]; this.on = []; }
  update(S, live) {
    this.box.classList.toggle('pale', !!S.white); /* 全白的场地：白光看不见，改成越来越深的红 */ const P = S.P, L = live ? threats(S).filter(([x]) => !S.foes.seen({ x }, P)).map(([x, u]) => ({ a: wrap(Math.atan2(x.x - P.x.x, x.z - P.x.z) - P.yaw), u })).sort((a, b) => b.u - a.u) : [], on = this.on = [];
    for (const o of L) if (on.length < MOST && !on.some(q => Math.abs(wrap(q.a - o.a)) < NEAR)) on.push(o);
    // 正上方是前、正下方是身后；越快打到收得越紧、越亮，贴到最里圈就是打到的那一刻
    this.el.forEach((d, i) => { const o = on[i]; if (!o) { d.style.opacity = 0; return; } d.style.opacity = (.78 + .07 * o.u).toFixed(2); d.style.setProperty('--u', (o.u ** 1.6).toFixed(2)); d.style.transform = `translate(-50%,-50%) rotate(${(-o.a * 180 / Math.PI).toFixed(1)}deg) scale(${(WIDE + (1 - WIDE) * o.u).toFixed(3)})`; });
  }
}
