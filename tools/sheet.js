// 检查用：把几个瞬间拼成一张图。在页面里 import('./tools/sheet.js') 之后调用 window.sheet(...)
const G = window.G, P = G.P, W = 426, H = 360; G.hold = true; document.getElementById('gate').hidden = true;
const s = document.createElement('canvas'), c = document.getElementById('c'); s.style = 'position:fixed;left:0;top:0;z-index:9;width:100vw;height:100vh;background:#000;object-fit:contain'; document.body.append(s);
window.sheet = (shots, cols = 4, soft = true) => {
  s.width = cols * W; s.height = Math.ceil(shots.length / cols) * H; const x = s.getContext('2d'), w = G.world, k0 = w.key.intensity, r0 = w.rim.intensity, e0 = G.scene.environmentIntensity;
  shots.forEach((f, i) => { const o = f(), a = P.face + (o.a || 0), d = o.d || 2.7, y = o.y || 1; G.cam.position.set(P.x.x + Math.sin(a) * d, y + (o.up ?? .3), P.x.z + Math.cos(a) * d); G.cam.lookAt(P.x.x, y, P.x.z); G.cam.fov = 45; G.cam.updateProjectionMatrix(); G.post.first = true; if (soft) { w.key.intensity = 330; w.key.position.set(G.cam.position.x, 4, G.cam.position.z); w.rim.intensity = 30; G.scene.environmentIntensity = 2.5; } G.draw(1 / 60); x.drawImage(c, (c.width - c.height * W / H) / 2, 0, c.height * W / H, c.height, (i % cols) * W, (i / cols | 0) * H, W, H); });
  w.key.intensity = k0; w.rim.intensity = r0; G.scene.environmentIntensity = e0; return 'ok';
};
window.go = (n, wish = null, o = {}) => { P.demo = wish ? { wish: { x: wish[0], z: wish[1] } } : null; if (!o.keep) { P.x.set(4, 0, 6); P.v.set(0, 0, 0); P.attack = null; P.dash = null; } for (let i = 0; i < n; i++) G.simulate(1 / 60); };
window.atk = (id, t) => { go(20); P.combo = id; P.comboT = 1; P.queue = .1; P.yaw = P.face; for (let k = 0; k < 40 && (!P.attack || P.attack.t < t); k++) { P.stop = 0; G.simulate(1 / 120); } };
