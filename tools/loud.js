// 离线渲染量响度：换一个假的声卡，把声音渲染出来量峰值和响度（前 0.35 秒的均方根）。用独立的一份 sound.js，不影响游戏正在用的
window.loud = async (list) => {
  const out = {}, Real = window.AudioContext, sleep = ms => new Promise(r => setTimeout(r, ms));
  for (const [name, n, ...a] of list) {
    let ctx; window.AudioContext = function () { ctx = new OfflineAudioContext(1, 48000 * 1.6, 48000); Object.defineProperty(ctx, 'state', { get: () => 'running' }); ctx.resume = async () => { }; return ctx; };
    const src = (await (await fetch('/src/sound.js')).text()).replace(/from '\.\//g, `from '${location.origin}/src/`).replace(/fetch\(`assets/g, 'fetch(`/assets'), url = URL.createObjectURL(new Blob([src + '\n//' + Math.random()], { type: 'text/javascript' })), m = await import(url); try { m.wake(); await sleep(60); m.play(n, ...a); } finally { window.AudioContext = Real; }
    const d = (await ctx.startRendering()).getChannelData(0); let pk = 0, e = 0, lo = 0, k = 0; const N = 48000 * .35 | 0; for (let i = 0; i < d.length; i++) pk = Math.max(pk, Math.abs(d[i])); for (let i = 0; i < N; i++) { e += d[i] * d[i]; } let tail = 0; for (let i = 48000 * .15 | 0; i < 48000 * .45; i++) tail += d[i] * d[i]; out[name] = [+pk.toFixed(2), +Math.sqrt(e / N).toFixed(3), +Math.sqrt(tail / (48000 * .3)).toFixed(3)];
  }
  return out;
};
