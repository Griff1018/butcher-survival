// 抗锯齿：前三档用 FXAA（并在动态模糊那一道里，几乎不花时间）；MSAA 2x 在核显上每帧约多 2 毫秒，只留给极致档。
// 画质设定：存在浏览器里，菜单和暂停时都能改，改了立刻生效。
// scale 是内部画面占屏幕原生分辨率的比例（最后一步按原生分辨率输出并锐化；流畅档的输出也缩到 out，所以内部是 .75×.67＝一半）
export const TIERS = [
  { name: '流畅', scale: .67, msaa: 0, shadow: 1024, out: .75 },
  { name: '平衡', scale: .67, msaa: 0, shadow: 1024 },
  { name: '清晰', scale: .85, msaa: 0, shadow: 2048 },
  { name: '极致', scale: 1, msaa: 4, shadow: 2048 },
];
export const BLURS = [['关', 0], ['弱', .009], ['强', .021]];
export const SENS = [['很慢', .45], ['慢', .7], ['中', 1], ['快', 1.45], ['很快', 2.1]];
export const VOLS = [['关', 0], ['小', .5], ['中', 1], ['大', 1.7]];
const S = { sens: 2, music: 2, amb: 2, voice: 2, full: 1, tier: matchMedia('(pointer:coarse)').matches ? 0 : 1 /* 手机默认流畅档 */, auto: 1, blur: 2, fps: 0 };
try { const o = JSON.parse(localStorage.getItem('settings') || '{}'); for (const k in S) if (Number.isInteger(o[k])) S[k] = o[k]; } catch { }
S.tier = Math.min(TIERS.length - 1, Math.max(0, S.tier)); S.blur = Math.min(2, Math.max(0, S.blur)); S.sens = Math.min(4, Math.max(0, S.sens)); S.full = S.full ? 1 : 0; for (const k of ['music', 'amb', 'voice']) S[k] = Math.min(3, Math.max(0, S[k]));
export const settings = S;
// group：画面、声音、手感，一次只摆一组
export function panel(el, change, group) {
  const rows = { 手感: [['视角灵敏度', 'sens', SENS.map(m => m[0])]], 声音: [['音乐', 'music', VOLS.map(m => m[0])], ['环境声', 'amb', VOLS.map(m => m[0])], ['屠夫的声音', 'voice', VOLS.map(m => m[0])]], 画面: [['画质', 'tier', TIERS.map(t => t.name)], ['动态模糊', 'blur', BLURS.map(b => b[0])], ['开始时全屏', 'full', ['关', '开']], ['自动降低分辨率', 'auto', ['关', '开']], ['显示帧率', 'fps', ['关', '开']]] }[group];
  for (const [label, key, names] of rows) {
    const r = document.createElement('div'); r.className = 'opt'; r.setAttribute('role', 'group'); r.setAttribute('aria-label', label); const l = document.createElement('span'); l.textContent = label; r.append(l);
    const bs = names.map((n, i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = n; b.onclick = () => { S[key] = i; localStorage.setItem('settings', JSON.stringify(S)); show(); change(); b.blur(); }; r.append(b); return b; }), show = () => bs.forEach((b, i) => b.setAttribute('aria-pressed', i === S[key])); show(); el.append(r);
  }
}
