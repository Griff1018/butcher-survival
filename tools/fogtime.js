// 场地危险的画面要花多少显卡时间：一帧露一帧藏交替着量，免得电脑忙闲不一把结果带歪。await fogTime(1 冷库 / 2 焚化间 / 3 屠宰线)
window.fogTime = async (k, n = 24) => {
  const G = window.G, P = G.P, F = G.foes, D = 1 / 60, H = G.hazard, A = H.halls[k], x = G.gl.getContext(), px = new Uint8Array(4); G.hold = true; G.reset(); G.menu.hide(); G.live = G.god = true; G.run.t = 300; G.events.next = 1e9; F.quiet = true; F.spawnT = 1e9; for (let i = 0; i < 8; i++) G.world.gates(999);
  P.x.set(A.h.c[0], 0, A.h.c[1] + 6); P.yaw = Math.PI; P.demo = { wish: null }; for (let i = 0; i < 90; i++) G.simulate(D); A.h.lift = 1; A.st = 'on'; A.t = .5; A.cells = []; for (let c = 0; c < 36; c++) { A.mask[c * 4] = 255; A.cells.push(c); } A.tex.needsUpdate = true; A.spots = A.cells.flatMap(c => H.jets(A, c)); A.m.visible = true; for (let i = 0; i < 12; i++) { A.t = .5; G.simulate(D); }
  // 用显卡自己的计时器，只算显卡画这一帧的时间，不受电脑别的程序影响；没有这个功能才退回用墙钟
  const E = x.getExtension('EXT_disjoint_timer_query_webgl2'), L = [[], []], Q = [], tick = () => new Promise(r => setTimeout(r, 4));
  for (let i = 0; i < n * 2 + 4; i++) { const on = i % 2; A.t = 1; G.simulate(D); H.fall.material.visible = A.m.material.visible = !!on; x.readPixels(0, 0, 1, 1, x.RGBA, x.UNSIGNED_BYTE, px); const a = performance.now(), q = E && x.createQuery(); if (E) x.beginQuery(E.TIME_ELAPSED_EXT, q); G.draw(D); if (E) x.endQuery(E.TIME_ELAPSED_EXT); x.readPixels(0, 0, 1, 1, x.RGBA, x.UNSIGNED_BYTE, px); if (i > 3) E ? Q.push([on, q]) : L[on].push(performance.now() - a); }
  for (const [on, q] of Q) { for (let i = 0; i < 200 && !x.getQueryParameter(q, x.QUERY_RESULT_AVAILABLE); i++) await tick(); L[on].push(x.getQueryParameter(q, x.QUERY_RESULT) / 1e6); }
  H.fall.material.visible = A.m.material.visible = true; G.draw(D); const m = L.map(l => l.sort((a, b) => a - b)[l.length >> 1]); return { 没有: +m[0].toFixed(2), 开着: +m[1].toFixed(2), 多花: +(m[1] - m[0]).toFixed(2), 画布: G.gl.domElement.width, 显卡计时: !!E };
};
