// 横斩分镜：放出后第几帧各拍一张，六张拼在一起。big 传 false 看血气的小剑气
const c = document.getElementById('c'); let s = null;
window.wv = (steps = [3, 7, 12, 18, 30, 60], mobs = 26, up = 0) => {
  const G = window.G, P = G.P; s ||= Object.assign(document.createElement('canvas'), { style: '' }); if (!s.parentNode) document.body.append(s); const one = steps.length < 2, W = one ? 1920 : 960, Hh = c.height / c.width * W; s.width = 1920; s.height = Hh * Math.ceil(steps.length / (one ? 1 : 2)); const x = s.getContext('2d'); G.hold = true; G.reset(); G.live = true; G.god = true; G.events.next = 1e9; G.run.t = 540; P.yaw = Math.PI; P.demo = { wish: null };
  const go = n => { for (let i = 0; i < n; i++) { G.simulate(1 / 60); if (i > n - 4) G.draw(1 / 60); } }; go(30); for (const e of [...G.foes.list]) G.foes.take(e); P.x.set(0, 0, 8); for (let i = 0; i < mobs; i++) { const e = G.foes.put(['runner', 'runner', 'hound', 'spit'][i % 4], (i % 7 - 3) * 1.5, 3 - (i / 7 | 0) * 3.2); if (e) e.cool = 9; } go(20);
  P.reap = G.FEEL.reap; P.ripe = true; G.press('reap'); for (let i = 0; i < 200 && !G.wave.list.length; i++) G.simulate(1 / 60);
  let n = 0, k = 0; for (const q of steps) { go(q - k); k = q; if (up) { G.cam.position.set(P.x.x + 7, up, P.x.z - 4); G.cam.lookAt(P.x.x, .5, P.x.z - 9); G.post.first = true; G.draw(1 / 60); } x.drawImage(c, n % 2 * W, (n / 2 | 0) * Hh, W, Hh); n++; }
  s.style.cssText = 'position:fixed;left:50%;top:0;max-height:100vh;max-width:100vw;transform:translateX(-50%);z-index:99999;display:block'; return [c.width, c.height, P.yaw, P.aim, G.wave.puffs.length, G.wave.bits.length];
};
