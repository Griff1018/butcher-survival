// 涂黑条：画在玩家屏幕那一层的 2D 画布，不在场景里。只跟着她脸在屏幕上的位置走，什么东西都挡不住它。
// 形状每秒换 12 次（像逐帧手涂），偶尔整块错位、拖影、露出字样；底下永远有一块实心黑，脸不会漏出来。
import { V, J } from './rig.js';
const W = 420, H = 260, R = (a, b) => a + Math.random() * (b - a);
export class Redact {
  constructor(after) { const c = this.c = document.createElement('canvas'); c.width = W; c.height = H; c.style.cssText = `width:${W}px;height:${H}px;` + 'position:fixed;left:0;top:0;pointer-events:none;transform-origin:0 0;will-change:transform'; after.after(c); this.x = c.getContext('2d'); this.on = localStorage.getItem('redacted') !== '0'; this.t = 0; this.glitch = 0; this.px = this.py = 0; this.box = null; }
  toggle() { this.on = !this.on; localStorage.setItem('redacted', this.on ? 1 : 0); }
  update(cam, her, dt) {
    cam.updateMatrixWorld(); const h = her.headGroup, q = p => p.applyQuaternion(h.quaternion).add(h.position).applyMatrix4(her.root.matrixWorld), a = q(V(0, 1.668 - J.head.y, .05)), n = q(V(0, 1.668 - J.head.y, 1.05)).sub(a), to = cam.position.clone().sub(a), d = to.length(), face = n.dot(to) / d; a.project(cam);
    if (!this.on || a.z > 1 || her.xray.value > .3) { this.c.style.display = 'none'; this.box = null; return; } this.c.style.display = '';
    const w = innerWidth, hh = innerHeight, x = (a.x * .5 + .5) * w, y = (-a.y * .5 + .5) * hh, s = hh / 2 / Math.tan(cam.fov * Math.PI / 360) / d; // s：一米是多少像素
    this.t -= dt; if (this.t <= 0) { this.t = 1 / 12; this.paint(face, x - this.px, y - this.py); this.px = x; this.py = y; }
    const k = s * .3 / 200; this.box = [x - W / 2 * k, y - H / 2 * k, W * k, H * k]; this.c.style.transform = `translate(${this.box[0].toFixed(1)}px,${this.box[1].toFixed(1)}px) scale(${k.toFixed(4)})`;
  }
  paint(face, vx, vy) { // 画布里 200 像素 = 0.3 米；正脸盖满整张脸，转到背后收成一条横杠
    const g = this.x, f = Math.min(1, Math.max(0, face * 1.6 + .65)), hw = 70 + 12 * f, top = -34 - 40 * f, bot = 8 + 66 * f, rows = Math.round(2 + 3 * f), rh = (bot - top) / rows; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); g.translate(W / 2, H / 2);
    if (this.glitch > 0) this.glitch--; else if (Math.random() < .085) this.glitch = 2 + Math.random() * 4 | 0; const G = this.glitch > 0, m = Math.min(60, Math.hypot(vx, vy) * .8);
    if (m > 6) { const l = Math.hypot(vx, vy); g.fillStyle = 'rgba(120,6,10,.55)'; g.fillRect(-hw - vx / l * m, top + 6 - vy / l * m * .5, hw * 2, bot - top - 12); }
    g.fillStyle = '#020202'; g.fillRect(-hw + 6, top + 4, hw * 2 - 12, bot - top - 8);
    for (let i = 0; i < rows; i++) { const y = top + i * rh, o = G && Math.random() < .55 ? R(-46, 46) : R(-3, 3), l = -hw - R(0, 9) + o, r = hw + R(0, 9) + o, t = R(-1.5, 1.5); g.beginPath(); g.moveTo(l, y + t); g.lineTo(r, y - t); g.lineTo(r + R(-3, 3), y + rh + 1.5 - t); g.lineTo(l + R(-3, 3), y + rh + 1.5 + t); g.fill(); }
    if (Math.random() < .16) { const y = R(top, bot - 8), s = Math.random() < .5 ? -1 : 1; g.fillRect(s > 0 ? 0 : -R(120, 195), y, R(120, 195), R(4, 12)); }
    if (G) { for (let i = 0; i < 3; i++) { g.fillStyle = i ? 'rgba(190,14,18,.9)' : 'rgba(235,225,215,.9)'; g.fillRect(R(-hw - 40, hw - 30), R(top, bot), R(20, 90), R(1, 4)); } }
    if (G || Math.random() < .3) { g.fillStyle = G ? '#d9141a' : 'rgba(232,222,212,.72)'; g.font = '700 19px "Courier New",monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(G && Math.random() < .5 ? 'R█D█C█ED' : 'REDACTED', G ? R(-10, 10) : 0, (top + bot) / 2 + (G ? R(-9, 9) : 0)); }
  }
}
