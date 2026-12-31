// 屠夫五个角度拍一张长图，改身体着色器前后对照用。先载入 limbtest.js、开着 icons_save.py 8797。await herPic('名字', [x, z])
window.herPic = async (n, at) => {
  G.hold = true; G.settings.blur = 0; const c = document.createElement('canvas'); c.width = 1500; c.height = 620; const g = c.getContext('2d'); let i = 0;
  for (const [gore, soak, ang, dist, y] of [[0, 0, 3.14, 1.5, 1.35], [.6, .6, 3.14, 1.5, 1.3], [1, 1, 3.6, 2.3, 1.0], [.6, .6, .3, 2.3, 1.0], [.2, .2, 3.14, .7, 1.62]]) {
    limbSet(); if (at) { G.P.x.x = at[0]; G.P.x.z = at[1]; } limbRun(70); const set = () => { G.her.gore.value = gore; G.her.soak.value = soak; }; set(); G.draw(1 / 60); set();
    const f = G.P.face + ang + 3.14, X = G.her.root.position; G.cam.position.set(X.x + Math.sin(f) * dist, y + .05, X.z + Math.cos(f) * dist); G.cam.lookAt(X.x, y, X.z); G.cam.updateMatrixWorld(); G.post.first = true; G.draw(0);
    const s = G.gl.domElement, H = s.height, W = H * 300 / 620; g.filter = 'brightness(1.3)'; g.drawImage(s, (s.width - W) / 2, 0, W, H, i++ * 300, 0, 300, 620);
  }
  const b = await new Promise(r => c.toBlob(r, 'image/webp', .92)); return (await fetch('http://localhost:8797/' + n + '.webp', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: b })).status;
};
// 九个区域各拍三面（正、侧、背），拼成三排：主厅 冷库 焚化间 / 屠宰线 血肉林 东北弯 / 西北弯 西南弯 东南弯 / 主厅两个暗角
window.zonePic = async n => {
  G.hold = true; G.settings.blur = 0; const w = 200, h = 400, c = document.createElement('canvas'); c.width = w * 9; c.height = h * 4; const g = c.getContext('2d'), out = [];
  const Z = [[3, 5], [49, 4], [-49, 4], [3, 49], [2, -47], [42, -42], [-42, -42], [-42, 42], [42, 42], [19, -19], [-19, 19]];
  for (const [i, [x, z]] of Z.entries()) {
    limbSet(); G.run.t = 520; for (let j = 0; j < 12; j++) { G.world.gates(999); for (const q of G.world.halls) if (q.group?.visible) q.lift = 1; } limbRun(12); G.P.x.x = x; G.P.x.z = z; limbRun(110, () => { G.run.t = 520; G.P.hp = 100; }); out.push([G.world.lit, G.her.lift.value.toFixed(2), G.her.air.value.getHexString()]);
    for (const [k, a] of [0, 1.7, 3.14].entries()) {
      G.her.gore.value = .25; G.her.soak.value = .25; G.draw(1 / 60); G.her.gore.value = .25; G.her.soak.value = .25; const f = G.P.face + a, X = G.her.root.position; G.cam.position.set(X.x + Math.sin(f) * 1.9, 1.35, X.z + Math.cos(f) * 1.9); G.cam.lookAt(X.x, 1.15, X.z); G.cam.updateMatrixWorld(); G.post.first = true; G.draw(0);
      const s = G.gl.domElement, H = s.height, W = H * w / h; g.drawImage(s, (s.width - W) / 2, 0, W, H, (i % 3 * 3 + k) * w, (i / 3 | 0) * h, w, h);
    }
  }
  const b = await new Promise(r => c.toBlob(r, 'image/webp', .93)); await fetch('http://localhost:8797/' + n + '.webp', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: b }); return out;
};
