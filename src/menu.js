// 主界面、暂停、断气、通关：同一套东西。左边一列字，点一个词旁边才展开那一项，同一层只开一项。
import { EXTRA } from './extra.js';
import { panel } from './settings.js';
import { hand, write } from './touch.js';
const KEYS = {
  走动: [['W A S D', '移动'], ['鼠标', '控制视角'], ['空格', '跳跃。空中可再次跳跃'], ['Shift', '点按：冲刺，消耗一格筋。按住：冲刺后贴地滑铲'], ['空中下滚滚轮', '下劈砸地，消耗一格筋。亦可按 C'], ['Esc', '暂停']],
  刀: [['左键', '挥砍，按住则连斩'], ['E', '磨刀。可在移动中进行，出刀时中断'], ['1 2 3', '刀升级时，选择一项新能力']],
  枪: [['按住右键', '右手化为枪械，进入瞄准'], ['左键', '射击，消耗一发骨弹'], ['贯穿弹', '持续瞄准，枪管分三段锁定，第三段完成后射击，可贯穿铁甲与成排怪物'], ['眼球爆裂', '以枪械击破弱点，造成两成血量的伤害，返还两发骨弹，并伤及周围怪物'], ['骨弹', '宰杀怪物后再生']],
  横斩: [['蓄血', '用刀宰杀怪物，左下角血槽随之充盈'], ['F', '血槽充满后可用。释放剑气，斩断前方成排怪物']],
  处决: [['弹反', '在攻击命中前按下右键。攻击前，怪物手部闪光，并伴有刀鸣'], ['左键', '弹反成功后，按左键处决'], ['紫色星光', '此攻击无法弹反，须闪避']],
  强敌: [['注视者', '静立凝视，侵蚀你的视野，24 秒后致死。受击后一秒内未被击杀，即转移至别处。贴近后以霰弹枪全部命中，可一次击杀'], ['铁桶', '全身覆铁，刀伤害大幅降低。击破其身上的眼球，该处铁甲脱落，随后攻击裸露部位'], ['钩冠', '平时承受伤害较低。待其跪地或喘息，击破眼球并处决。钩冠死亡时，其幼体一并死亡'], ['异常之门', '闭合时无法伤及。门开启后，其中的手会抓住你并拖入门内。以弹反击退，门将卡住 3 秒，可趁此攻击。被抓住时，冲刺或弹反可挣脱'], ['连体人', '环绕你并逐渐收紧，首尾相连时无法斩断。腾空下砸可将其震翻，随后逐节宰杀。亦可跃出包围'], ['嘴', '刀对其无效。待其张开，射击喉部。弹反可使其短暂无法闭合'], ['缝合巨物', '击破其身上泛红光的巨眼，再按左键处决。每次处决造成三成血量的伤害'], ['注视者', '静止不动，亦不主动攻击。长时间受其注视将致死。找到它，一刀即可击杀']],
  事件: [['肉芽增生', '在同一场地滞留过久，血肉侵占地面。移动减缓，怪物受到的伤害降低。离开后逐渐消退'], ['封门', '闸门封锁。宰杀区域内全部怪物后开启'], ['偷肉贼', '携带血肉逃离。追上并宰杀，即可夺取'], ['脐带', '你受到束缚，脐带持续收短。斩断地面的肉桩即可脱离'], ['血肉祭坛', '怪物向祭坛献祭自身。祭品越多，诞生的缝合巨物越强。应尽快摧毁祭坛']],
  割肉: [['按住 E', '怪物尸体出现标记时，割取其血肉'], ['移动鼠标', '选择移植部位，松开 E 完成缝合'], ['移至嘴部', '吞食血肉，获得永久加成'], ['恶病质', '吞食八块血肉后，长时间未进食将引发衰竭，持续八秒，移动与出刀速度降低。再次吞食即可解除'], ['嵌合', '移植四种不同怪物的组织后触发。每宰杀十二只，骨刺向四周迸发。排异反应随之加重'], ['排异反应', '异体组织越多，视野边缘增生的血肉越多'], ['屠戮', '移植后持续宰杀，该部位不断强化'], ['T', '显示或隐藏面部遮条']],
  外接肢体: [['来源', '首次宰杀某种大型怪物时掉落。靠近后按 E 接上，不占用原有部位，接上后无法移除'], ['坏死', '损伤过重时丧失功能，仍留在身上。吞食任意血肉，或再次宰杀来源怪物并取其肢体，即可修补'], ...Object.entries(EXTRA).map(([, x]) => [x.name, x.gain + '。代价：' + x.cost])],
  受伤: [['肾上腺素', '血量低于三成时触发，六秒内移动与出刀速度提高。间隔四十五秒'], ['败血', '肢体坏死后长时间未清创，血量持续流失。清创后终止'], ['坏死', '移植的肢体丧失功能，但不会脱落。割取血肉，可清创或替换'], ['清创', '恢复坏死肢体的功能。可使用任意血肉，等级保留'], ['失明', '该侧视野丧失'], ['心口缺损', '宰杀回复的血量降低'], ['腹腔穿孔', '筋恢复速度降低'], ['治疗', '处决可治疗损伤最重的部位，割取同类血肉可治愈全部同类部位。器官损毁后须重新移植']],
};
// 触屏时换掉这几页，其余几页只换按键名
const TOUCH = {
  走动: [['左侧屏幕', '按住并拖动，控制移动'], ['右侧屏幕', '拖动，控制视角。按住动作键时拖动亦可'], ['「跳」', '跳跃。空中可再次跳跃'], ['「冲」', '点按：冲刺，消耗一格筋。按住：冲刺后贴地滑铲'], ['「砸」', '腾空时出现。下劈砸地，消耗一格筋']],
  刀: [['「斩」', '挥砍，按住则连斩。攻击方向以移动方向为准'], ['「磨」', '刀刃变钝时出现。可在移动中进行，出刀时中断'], ['刀升级', '点按左侧列出的能力，选择其一']],
  枪: [['按住「挡」', '右手化为枪械，进入瞄准。拖动以调整准心'], ['松手', '射击，消耗一发骨弹'], ['贯穿弹', '持续瞄准，枪管分三段锁定，第三段完成后射击，可贯穿铁甲与成排怪物'], ...KEYS.枪.slice(3)],
  横斩: [KEYS.横斩[0], ['「横斩」', '血槽充满后出现。释放剑气，斩断前方成排怪物']],
  处决: [['弹反', '在攻击命中前点按「挡」。攻击前，怪物手部闪光，并伴有刀鸣'], ['「斩」', '弹反成功后，按「斩」处决'], KEYS.处决[2]],
  割肉: [['按住「割」', '怪物尸体出现标记时，割取其血肉'], ['拖动手指', '选择移植部位，松手完成缝合'], ...KEYS.割肉.slice(2).filter(r => r[0] !== 'T')],
};
const page = k => hand.on && TOUCH[k] || KEYS[k];
const el = (t, c, s) => { const e = document.createElement(t); if (c) e.className = c; if (s !== undefined) e.textContent = s; return e; };
export class Menu {
  // go：start 开始或继续、again 重来、home 回主界面、trial(k) 试打、change 设定改了、facts 这一局的明细
  constructor(root, go) { this.root = root; this.go = go; this.mode = 'home'; }
  get shown() { return !this.root.hidden; }
  hide() { this.root.hidden = true; document.body.classList.remove('menu'); }
  note(s) { this.show(this.mode, this.title, this.line); this.root.querySelector('.note').textContent = s; }
  show(mode, title = '屠场', line = '') {
    this.mode = mode; this.title = title; this.line = line; const R = this.root, go = this.go; R.dataset.mode = mode; R.hidden = false; document.body.classList.add('menu'); R.replaceChildren();
    const h = el('h1', '', title), p = el('p', 'line', line), nav = el('div', 'nav'), list = el('ul'), side = el('div', 'side'); p.hidden = !line; nav.append(list, side); R.append(h, p, nav, el('p', 'note', mode === 'home' && hand.on && !document.documentElement.requestFullscreen && !document.documentElement.webkitRequestFullscreen && !navigator.standalone && !matchMedia('(display-mode:fullscreen),(display-mode:standalone)').matches ? '此浏览器不支持网页全屏。由「分享」添加至主屏幕后打开，即可全屏' : ''));
    const keys = d => this.fold(d, Object.keys(KEYS), (k, b) => { const t = el('dl'); for (const [a, c] of page(k)) t.append(write(el('dt'), a), write(el('dd'), c)); b.append(t); });
    const set = d => this.fold(d, ['画面', '声音', '手感'], (k, b) => panel(b, go.change, k));
    const boss = d => { const u = el('ul', 'sub'); for (const [k, n, t] of [['sea', '横斩', '第九分钟'], ['limb', '坏死', '第五分半'], ['hole', '失明与缺损', '第五分半'], ['iron', '铁桶', '第五分半'], ['lord', '钩冠', '第五分半'], ['altar', '血肉祭坛', '第五分半'], ['maw', '嘴', '第六分钟'], ['fuse', '吞噬融合', '第六分二十秒'], ['door', '异常之门', '第五分半'], ['chain', '连体人', '第五分半'], ['extra', '外接肢体', '七件任选'], ['flesh', '血肉', '第十分钟'], ['twin', '另一个你', '第十五分钟'], ['thirst', '另一个你　吸血', '由第二阶段开始'], ['over', '限制解除', '十五分钟之后']]) { const l = el('li'), b = el('button', '', n); b.type = 'button'; b.append(el('small', '', t)); b.onclick = () => go.trial(k); l.append(b); u.append(l); } d.append(u); };
    const facts = d => { const t = el('dl'); for (const [a, c] of go.facts()) t.append(el('dt', '', a), el('dd', '', c)); d.append(t); };
    const rows = { home: [['开始', go.start], ['操作', keys, 1], ['设定', set, 1], ['试打', boss, 1]], pause: [['继续', go.start], ['操作', keys, 1], ['设定', set, 1], ['重来', go.again], ['主界面', go.home]], dead: [['再来', go.again], ['本局记录', facts, 1], ['设定', set, 1], ['主界面', go.home]], won: [['继续宰杀', go.start], ['本局记录', facts, 1], ['主界面', go.home]] }[mode], all = [];
    for (const [name, act, opens] of rows) {
      const l = el('li'), b = el('button', '', name); b.type = 'button'; if (opens) b.setAttribute('aria-expanded', 'false'); all.push(b);
      b.onclick = () => { if (!opens) return act(); const open = b.getAttribute('aria-expanded') === 'true'; for (const o of all) if (o.hasAttribute('aria-expanded')) o.setAttribute('aria-expanded', 'false'); side.replaceChildren(); nav.classList.toggle('open', !open); if (open) return; b.setAttribute('aria-expanded', 'true'); act(side); side.scrollTop = 0; }; l.append(b); list.append(l);
    }
  }
  // 第二层：一排小标题，点一个才出它的内容；一进来先开第一个
  fold(d, names, fill) { const r = el('div', 'tabs'), body = el('div', 'body'), bs = names.map(n => { const b = el('button', '', n); b.type = 'button'; b.onclick = () => { bs.forEach(o => o.setAttribute('aria-pressed', o === b)); body.replaceChildren(); fill(n, body); }; r.append(b); return b; }); d.append(r, body); bs[0].click(); }
}
