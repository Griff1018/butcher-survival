// 触屏：左半边按下去就是摇杆，右半边拖动是转视角，右下一圈是动作键。按着键拖动也能转视角，所以一根拇指能边砍边看。
// 只负责把手指翻译成「往哪走、转多少、按了什么」，动作本身都在 main.js。
export const hand = { on: matchMedia('(pointer:coarse)').matches && navigator.maxTouchPoints > 0, x: 0, y: 0 };
// 提示文字里的按键名，在触屏上换成屏幕上那个键的字
const SAY = [[/按住 E/g, '按住「割」'], [/松开 E/g, '松手'], [/按 E 磨刀/g, '按「磨」'], [/按 E/g, '按「割」'], [/按 F /g, '按「横斩」'], [/按?左键：?/g, m => '按「斩」' + (m.endsWith('：') ? '：' : '')], [/按?右键/g, '按「挡」'], [/将鼠标移至/g, '将手指移至'], [/鼠标下移/g, '手指下移']];
export const kw = s => hand.on && s ? SAY.reduce((t, [a, b]) => t.replace(a, b), s) : s;
// 屏幕上的键不写字，只有图案（tools/icons.js 拍的）。提示文字里提到哪个键，就在字里插同一张小图
const ICON = { 横斩: 'reap', 斩: 'slash', 挡: 'guard', 冲: 'dash', 跳: 'jump', 砸: 'slam', 割: 'cut', 磨: 'hone' }, pic = k => `assets/pad/${k}.webp`; for (const k of [...Object.values(ICON), 'gun']) new Image().src = pic(k);
export const write = (el, t, own = {}) => { t = kw(t); if (!hand.on) { el.textContent = t; return el; } el.textContent = ''; for (const s of t.split(/(「(?:横斩|[斩挡冲跳砸割磨])」)/)) { const k = s[0] === '「' && ICON[s.slice(1, -1)]; if (!k) { if (s) el.append(s); continue; } const i = new Image(); i.src = own[k] || pic(k); i.alt = s.slice(1, -1); i.className = 'key'; el.append(i); } return el; };
export const upright = () => hand.on && innerHeight > innerWidth;
// 键：id、名字（只给读屏软件）、离右边、离下边、大小
const PADS = [['slash', '斩', 26, 26, 84], ['guard', '挡', 120, 22, 66], ['dash', '冲', 108, 98, 62], ['jump', '跳', 24, 122, 62], ['cut', '磨', 196, 40, 52], ['slam', '砸', 92, 172, 52], ['reap', '横斩', 20, 196, 60]];
const R = 46, DEAD = 9;
export class Touch {
  // go：look(dx,dy) 转视角、down(id) up(id) 按下松开、pick(i) 选刀的能力、pause()
  constructor(go) {
    this.go = go; this.at = new Map(); const L = this.el = document.createElement('div'); L.id = 'touch'; const S = this.stick = document.createElement('div'); S.className = 'stick'; S.append(document.createElement('i')); L.append(S); this.b = {};
    for (const [id, t, r, b, s] of PADS) { const e = this.b[id] = document.createElement('div'); e.className = 'pad ' + id; e.dataset.id = id; e.setAttribute('aria-label', t); e.style.cssText = `right:calc(${r}px + env(safe-area-inset-right));bottom:calc(${b}px + env(safe-area-inset-bottom));width:${s}px;height:${s}px`; this.face(id, id === 'cut' ? 'hone' : id); L.append(e); }
    const p = this.b.pause = document.createElement('div'); p.className = 'pad pause'; p.dataset.id = 'pause'; p.append(document.createElement('i'), document.createElement('i')); L.append(p); document.body.append(L);
    L.addEventListener('touchstart', e => e.preventDefault(), { passive: false }); L.addEventListener('pointerdown', e => this.down(e)); L.addEventListener('pointermove', e => this.move(e)); for (const k of ['pointerup', 'pointercancel']) L.addEventListener(k, e => this.up(e));
    document.getElementById('forge').addEventListener('pointerdown', e => { const d = e.target.closest('#forge>div'); if (hand.on && d) { e.preventDefault(); go.pick([...d.parentNode.children].indexOf(d)); } });
    addEventListener('pointerdown', e => { const on = e.pointerType !== 'mouse'; if (on !== hand.on && !go.busy()) { hand.on = on; this.dress(); } }, true); this.dress(); // 带触屏的笔记本：这一下用什么点的「开始」，就用什么玩
  }
  face(id, k, url) { const e = this.b[id]; if (e.pic === k) return; e.pic = k; e.style.backgroundImage = `url(${url || pic(k)})`; }
  dress() { document.body.classList.toggle('touch', hand.on); this.go.dress?.(); }
  down(e) {
    e.preventDefault(); const id = e.target.dataset?.id; if (id === 'pause') return this.go.pause(); try { this.el.setPointerCapture(e.pointerId); } catch { }
    const t = { id, x: e.clientX, y: e.clientY, kind: id ? 'pad' : e.clientX < innerWidth * .42 && ![...this.at.values()].some(o => o.kind === 'stick') ? 'stick' : 'look' }; this.at.set(e.pointerId, t);
    if (t.kind === 'stick') { t.x0 = t.x; t.y0 = t.y; this.stick.style.cssText = `left:${t.x}px;top:${t.y}px;opacity:1`; } if (id) { this.b[id].classList.add('on'); this.go.down(id); }
  }
  move(e) {
    const t = this.at.get(e.pointerId); if (!t) return; const dx = e.clientX - t.x, dy = e.clientY - t.y; t.x = e.clientX; t.y = e.clientY; if (t.kind !== 'stick') return this.go.look(dx, dy);
    let x = t.x - t.x0, y = t.y - t.y0, l = Math.hypot(x, y); if (l > R * 1.5) { const k = 1 - R * 1.5 / l; t.x0 += x * k; t.y0 += y * k; x = t.x - t.x0; y = t.y - t.y0; l = R * 1.5; this.stick.style.left = t.x0 + 'px'; this.stick.style.top = t.y0 + 'px'; } /* 手指拖太远，底座跟着走，回拉马上有反应 */
    [hand.x, hand.y] = l > DEAD ? [x / l, -y / l] : [0, 0]; const q = Math.min(1, R / Math.max(l, 1)); this.stick.firstChild.style.transform = `translate(${x * q}px,${y * q}px)`;
  }
  up(e) { const t = this.at.get(e.pointerId); if (!t) return; this.at.delete(e.pointerId); if (t.kind === 'stick') this.rest(); if (t.id) { this.b[t.id].classList.remove('on'); this.go.up(t.id); } }
  rest() { hand.x = hand.y = 0; this.stick.style.opacity = 0; this.stick.firstChild.style.transform = ''; }
  clear() { for (const t of this.at.values()) if (t.id) { this.b[t.id].classList.remove('on'); this.go.up(t.id); } this.at.clear(); this.rest(); }
  // 键只在用得上时出现；图案跟着情况换
  show(s) { const set = (id, on) => this.b[id].classList.toggle('off', !on); this.el.classList.toggle('fitting', s.fit); document.body.classList.toggle('fitting', s.fit); set('slam', s.air); set('reap', s.ripe); set('cut', s.can || s.dull); this.face('guard', s.aim ? 'gun' : 'guard'); this.face('slash', s.aim ? 'gun' : 'slash'); if (s.can) this.face('cut', '@' + s.can, s.flesh(s.can)); else this.face('cut', 'hone'); /* 「割」键上就是你要割的那块肉 */ this.b.slash.classList.toggle('hot', s.exec); this.b.cut.classList.toggle('hot', s.can); }
}
