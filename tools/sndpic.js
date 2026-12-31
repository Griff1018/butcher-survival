// 把 sound.js 的每个音效离线渲染成 wav 存到 work 目录（不出声），给 tools/sndstat.py 量。await sndDump([['名字','音效',参数]...], '前缀')，要开着 icons_save.py 8797
window.sndDump = async (list, pre, from = '/src/sound.js') => {
  const Real = window.AudioContext, sleep = ms => new Promise(r => setTimeout(r, ms)); let ok = 0;
  const text = (await (await fetch(from)).text()).replace(/from '\.\//g, `from '${location.origin}/src/`).replace(/fetch\(`assets/g, 'fetch(`/assets');
  for (const [name, n, ...a] of list) {
    let ctx; window.AudioContext = function () { ctx = new OfflineAudioContext(2, 48000 * 1.8, 48000); Object.defineProperty(ctx, 'state', { get: () => 'running' }); ctx.resume = async () => { }; return ctx; };
    const url = URL.createObjectURL(new Blob([text + '\n//' + Math.random()], { type: 'text/javascript' })), m = await import(url); try { m.wake(); await sleep(m.ready ? 250 : 40); m.play(n, ...a); await sleep(20); } finally { window.AudioContext = Real; }
    const z = await ctx.startRendering(), d = z.getChannelData(0), b = new Int16Array(d.length); for (let i = 0; i < d.length; i++) b[i] = Math.max(-1, Math.min(1, d[i])) * 32767; let s = ''; const u = new Uint8Array(b.buffer); for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192));
    ok += (await fetch('http://localhost:8797/' + pre + name + '.png', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: new Blob([u]) })).ok ? 1 : 0;
  } return ok;
};
window.sndList = [['swing', 'swing', false], ['swing_h', 'swing', true], ['cut', 'slash', { dead: 0, bone: 0, iron: 0, heavy: false }], ['cut_bone', 'slash', { dead: 0, bone: 1, iron: 0, heavy: true }], ['cut_dead', 'slash', { dead: 1, bone: 1, iron: 0, heavy: true }], ['cut_iron', 'slash', { dead: 0, bone: 0, iron: 1, heavy: false }], ...['ring', 'clang', 'thud', 'boom', 'split', 'pull', 'slam', 'dash', 'jump', 'hurt', 'exec', 'forge', 'gate', 'throw', 'stab', 'knock', 'grow'].map(n => [n, n]), ['tell', 'tell', false], ['land', 'land', 1], ['step', 'step', 1], ['reap', 'reap', true], ['kill', 'kill', 1, false], ['hone', 'hone', true], ['stuck', 'stuck', .6], ['slide', 'slide', 1], ['skid', 'skid', 1]];
