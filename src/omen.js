// 受击方向预警：镜头外有东西要打过来，就在那个方向的屏幕边上亮一团光，越快打到越亮。
// 看得见的不提示（身上自己有起手动作）；方向相近的并成一处；最多三处。设计者要求不能太明显，所以只贴着边、不碰画面中间。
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
export class Omen {
  constructor(el) { this.el = Array.from({ length: MOST }, () => { const d = document.createElement('i'); el.append(d); return d; }); this.on = []; }
  update(S, live) {
    const P = S.P, L = live ? threats(S).filter(([x]) => !S.foes.seen({ x }, P)).map(([x, u]) => ({ a: wrap(Math.atan2(x.x - P.x.x, x.z - P.x.z) - P.yaw), u })).sort((a, b) => b.u - a.u) : [], on = this.on = [];
    for (const o of L) if (on.length < MOST && !on.some(q => Math.abs(wrap(q.a - o.a)) < NEAR)) on.push(o);
    this.el.forEach((d, i) => { const o = on[i]; if (!o) { d.style.opacity = 0; return; } const w = innerWidth / 2, h = innerHeight / 2, x = -Math.sin(o.a), y = -Math.cos(o.a), kx = w / Math.max(1e-4, Math.abs(x)), ky = h / Math.max(1e-4, Math.abs(y)), k = Math.min(kx, ky), r = kx < ky ? (x < 0 ? 90 : -90) : y < 0 ? 180 : 0; /* 刃口贴着哪条边，就朝哪边转 */ d.style.opacity = (.35 + .6 * o.u * o.u).toFixed(2); d.style.transform = `translate(${(w + x * k).toFixed(0)}px,${(h + y * k).toFixed(0)}px) translate(-50%,-50%) rotate(${r}deg) translateY(-50%) scale(${(.75 + .35 * o.u).toFixed(2)})`; });
  }
}
