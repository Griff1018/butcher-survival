// 主界面、暂停、断气、通关：同一套东西。左边一列字，点一个词旁边才展开那一项，同一层只开一项。
import { panel } from './settings.js';
const KEYS = {
  走动: [['W A S D', '跑'], ['鼠标', '转视角'], ['空格', '跳，空中可以再跳一次'], ['Shift', '冲刺，耗一截筋'], ['空中按 C', '下劈砸地，耗两截筋'], ['Esc', '停下']],
  刀: [['左键', '连斩'], ['点一下 E', '磨刀，能边跑边磨，出刀会停'], ['1 2 3', '刀长一截时，挑刀性']],
  枪: [['按住右键', '右臂变成枪'], ['左键', '开火'], ['杀怪', '长出新的骨弹；缝着器官去宰，那件器官会越长越狠']],
  钩: [['F', '甩出血肉钩，耗一截筋'], ['小的', '拽到跟前，拽懵'], ['拽不动的', '把自己拉过去，途中不会受伤']],
  处决: [['铁桶', '全身是铁，砍不动。打爆眼睛就崩掉那块铁，再从露肉的那一边砍；处决一次掉三成血，也崩一块'],  ['钩冠', '平时皮厚；它跪下生小的、打完喘气时，眼睛瞪得最大。处决一次掉四成血，它一死，小的跟着死'], ['右键点一下', '弹反，下砸也弹得开：手上一闪、一声响就按。弹开后左键处决'], ['紫星', '弹不开，闪掉'], ['嘴', '刀砍不动，等它张开往喉咙里开枪；弹反能卡住它的下巴']],
  出事: [['封门', '门锁死，宰光里面的才开'], ['偷肉贼', '背着肉逃，追上宰了就是你的；血肉钩拽得回来'], ['脐带', '被拴住，越收越短，砍断那根桩'], ['血肉祭坛', '怪去喂它，喂得越多，长出来的缝合巨物越大。拦住怪，砍碎祭坛']],
  断肢: [['挨打', '缝在身上的会裂开，伤透了整件掉下来'], ['处决', '最伤的那件长回一截'], ['割同样的肉', '身上同一种的全部补满'], ['断了左手', '挥刀变慢'], ['断了右手', '开不了枪，弹反照样能用'], ['断了脚', '跑得慢，少跳一段。割块新的肉，接上就好'], ['瞎了眼', '那半边看不见'], ['心口空了', '宰了只回一点血'], ['肚子漏了', '筋回得慢']],
  割肉: [['按住 E', '从尸体上割肉'], ['鼠标', '指着身上，挑缝在哪'], ['指着嘴', '生吞，好处一直留着'], ['T', '脸上的涂黑条']],
};
const el = (t, c, s) => { const e = document.createElement(t); if (c) e.className = c; if (s !== undefined) e.textContent = s; return e; };
export class Menu {
  // go：start 开始或继续、again 重来、home 回主界面、trial(k) 试打、change 设定改了、facts 这一局的明细
  constructor(root, go) { this.root = root; this.go = go; this.mode = 'home'; }
  get shown() { return !this.root.hidden; }
  hide() { this.root.hidden = true; document.body.classList.remove('menu'); }
  note(s) { this.show(this.mode, this.title, this.line); this.root.querySelector('.note').textContent = s; }
  show(mode, title = '屠场', line = '') {
    this.mode = mode; this.title = title; this.line = line; const R = this.root, go = this.go; R.dataset.mode = mode; R.hidden = false; document.body.classList.add('menu'); R.replaceChildren();
    const h = el('h1', '', title), p = el('p', 'line', line), nav = el('div', 'nav'), list = el('ul'), side = el('div', 'side'); p.hidden = !line; nav.append(list, side); R.append(h, p, nav, el('p', 'note'));
    const keys = d => this.fold(d, Object.keys(KEYS), (k, b) => { const t = el('dl'); for (const [a, c] of KEYS[k]) t.append(el('dt', '', a), el('dd', '', c)); b.append(t); });
    const set = d => this.fold(d, ['画面', '声音', '手感'], (k, b) => panel(b, go.change, k));
    const boss = d => { const u = el('ul', 'sub'); for (const [k, n, t] of [['limb', '断手断脚', '第五分半'], ['hole', '瞎眼和窟窿', '第五分半'], ['iron', '铁桶', '第五分半'], ['lord', '钩冠', '第五分半'], ['altar', '血肉祭坛', '第五分半'], ['maw', '嘴', '第六分钟'], ['flesh', '血肉', '第十分钟'], ['twin', '另一个你', '第十五分钟']]) { const l = el('li'), b = el('button', '', n); b.type = 'button'; b.append(el('small', '', t)); b.onclick = () => go.trial(k); l.append(b); u.append(l); } d.append(u); };
    const facts = d => { const t = el('dl'); for (const [a, c] of go.facts()) t.append(el('dt', '', a), el('dd', '', c)); d.append(t); };
    const rows = { home: [['开始', go.start], ['操作', keys, 1], ['设定', set, 1], ['试打', boss, 1]], pause: [['继续', go.start], ['操作', keys, 1], ['设定', set, 1], ['重来', go.again], ['主界面', go.home]], dead: [['再来', go.again], ['这一局', facts, 1], ['设定', set, 1], ['主界面', go.home]], won: [['杀下去', go.start], ['这一局', facts, 1], ['主界面', go.home]] }[mode], all = [];
    for (const [name, act, opens] of rows) {
      const l = el('li'), b = el('button', '', name); b.type = 'button'; if (opens) b.setAttribute('aria-expanded', 'false'); all.push(b);
      b.onclick = () => { if (!opens) return act(); const open = b.getAttribute('aria-expanded') === 'true'; for (const o of all) if (o.hasAttribute('aria-expanded')) o.setAttribute('aria-expanded', 'false'); side.replaceChildren(); nav.classList.toggle('open', !open); if (open) return; b.setAttribute('aria-expanded', 'true'); act(side); side.scrollTop = 0; }; l.append(b); list.append(l);
    }
  }
  // 第二层：一排小标题，点一个才出它的内容；一进来先开第一个
  fold(d, names, fill) { const r = el('div', 'tabs'), body = el('div', 'body'), bs = names.map(n => { const b = el('button', '', n); b.type = 'button'; b.onclick = () => { bs.forEach(o => o.setAttribute('aria-pressed', o === b)); body.replaceChildren(); fill(n, body); }; r.append(b); return b; }); d.append(r, body); bs[0].click(); }
}
