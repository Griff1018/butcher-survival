"""做试听页 work/listen/listen.html：改动前后并排，声音全部内嵌。先用 voice_young.py 和 sndpic.js 备好素材。"""
import base64, io, json, os, numpy as np, soundfile as sf
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."); L = os.path.join(R, "work", "listen"); P = os.path.join(R, "work", "loadpic")
def pack(x, sr): b = io.BytesIO(); sf.write(b, x, sr, format="MP3", subtype="MPEG_LAYER_III"); return base64.b64encode(b.getvalue()).decode()
def wav(p): x, sr = sf.read(p); return pack(x, sr)
def raw(p):
    x = np.frombuffer(open(p, "rb").read(), "<i2") / 32768; on = np.nonzero(np.abs(x) > 1e-3)[0]; return pack(x[: min(len(x), (on[-1] if len(on) else 0) + 2400)], 48000)
V = [("g", "轻笑", 3), ("l", "大笑", 3), ("m", "狂笑", 4), ("s", "凄厉的笑", 4), ("t", "喉音", 4), ("h", "受伤", 3), ("d", "断气", 1)]
S = [("swing", "挥刀"), ("swing_h", "重挥刀"), ("cut", "砍肉"), ("cut_bone", "砍断骨头"), ("cut_dead", "砍死"), ("cut_iron", "砍到铁"), ("ring", "弹开骨矛"), ("clang", "弹反"), ("boom", "霰弹枪"), ("exec", "处决"), ("reap", "横斩"), ("slam", "砸地"), ("split", "撕裂"), ("pull", "吸附"), ("knock", "撞击"), ("stab", "惊吓"), ("dash", "冲刺"), ("slide", "滑铲"), ("skid", "急停"), ("jump", "起跳"), ("land", "落地"), ("step", "脚步"), ("hurt", "挨打"), ("thud", "打在铁甲上"), ("hone", "磨刀"), ("forge", "刀升级"), ("grow", "长肉"), ("gate", "闸门")]
now = os.path.join(R, "assets", "voice"); was = os.path.join(R, "work", "voice_old"); prev = os.path.join(L, "a_prev")
V = [v for v in V if v[0] != "t"]; f = lambda d, n: wav(os.path.join(d, n + ".wav")); g = lambda k, pre: raw(os.path.join(P, f"{pre}_{k}.png"))
data = json.dumps([{"t": "这次改的：受伤", "c": ["原版", "上次", "长尾音"], "r": [[f"受伤{i + 1}", [f(was, f"h{i}"), f(prev, f"h{i}"), f(now, f"h{i}")]] for i in range(3)]},
  {"t": "这次改的：断骨", "c": ["原版", "新版", "混合"], "r": [["砍断骨头", [g("cut_bone", "old"), g("cut_bone", "new"), g("cut_bone", "mix")]]]},
  {"t": "屠夫的声音", "c": ["原版", "现在游戏里"], "r": [[f"{n}{i + 1 if c > 1 else ''}", [f(was, f"{k}{i}"), f(now, f"{k}{i}")]] for k, n, c in V for i in range(c)]},
  {"t": "音效", "c": ["原版", "现在游戏里"], "r": [[n, [g(k, "old"), g(k, "mix")]] for k, n in S]}], ensure_ascii=False)
html = """<!DOCTYPE html><html lang="zh"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>屠场 试听</title><style>
body{margin:0;background:#0b0606;color:#e9dcd8;font:16px/1.5 "Microsoft YaHei","PingFang SC",sans-serif}main{max-width:760px;margin:auto;padding:24px 16px 32px}h1{font-size:22px;margin:0}h2{font-size:18px;margin:40px 0 8px}p{color:#a8918c;margin:4px 0}
.row{display:grid;grid-template-columns:6em repeat(var(--n),minmax(0,1fr));gap:8px;align-items:center;padding:4px 0;border-top:1px solid #2a1414}.head{border:0}.cell{display:flex}
button{font:inherit;min-height:44px;color:inherit;background:#1c0d0d;border:1px solid #4a1c1c;border-radius:4px;cursor:pointer;padding:0 8px}button:hover{background:#2c1212}button:focus-visible,textarea:focus-visible{outline:2px solid #ff6a55;outline-offset:1px}
.play{flex:1;min-width:0;border-radius:4px 0 0 4px}.play.on{background:#a01818;border-color:#e03a2c;color:#fff}.pick{width:48px;flex:none;border-left:0;border-radius:0 4px 4px 0;color:transparent;font-size:20px}.pick::before{content:"";display:block;width:18px;height:18px;margin:auto;border:2px solid #8a5a54;border-radius:50%;box-sizing:border-box}.pick[aria-checked=true]{background:#e9dcd8}.pick[aria-checked=true]::before{border:6px solid #a01818}.pick.from{outline:2px dashed #ff6a55;outline-offset:-4px}
.head .pick{width:auto;color:inherit;font-size:14px;flex:none}.head .pick::before{display:none}
#bar{position:sticky;bottom:0;background:#160a0a;border-top:1px solid #4a1c1c;padding:12px 16px}#bar>div{max-width:760px;margin:auto;display:flex;flex-wrap:wrap;gap:8px;align-items:center}#sum{flex:1 1 12em}#mode[aria-pressed=true]{background:#e9dcd8;color:#5c0f0f}#copy{background:#a01818;border-color:#e03a2c;color:#fff}#out{width:100%;box-sizing:border-box;height:9em;font:inherit;background:#0b0606;color:inherit;border:1px solid #4a1c1c}
@media(max-width:560px){.row{grid-template-columns:repeat(var(--n),minmax(0,1fr))}.row>span{grid-column:1/-1}.play{padding:0 2px;font-size:14px}.pick{width:40px;padding:0}.head .cell{flex-direction:column}.head .play,.head .pick{border:1px solid #4a1c1c;border-radius:4px}}</style>
<main><h1>屠场 试听</h1><p>点名字播放，再点一次停止。点右边的圆圈选用这一版，每一行选一个，再点一次取消。</p><p>连选：点一个圆圈，按住 Shift 再点同一列的另一个，中间的全部选上。手机上先按底部的「连选」，再点头尾两个。</p><p>选完按「复制结果」，粘贴到对话里发给我。</p><div id="o"></div></main>
<div id="bar"><div><span id="sum" role="status"></span><button id="mode" aria-pressed="false">连选</button><button id="clear">清空</button><button id="copy">复制结果</button><textarea id="out" hidden readonly aria-label="选择结果"></textarea></div></div><script>
const D=__DATA__,$=i=>document.getElementById(i),o=$('o'),KEY='butcher-listen-2';let au=null,bt=null,run=0,from=null,multi=false,S={};try{S=JSON.parse(localStorage[KEY]||'{}')}catch(e){}
const stop=()=>{run++;if(au){au.pause();au=null}bt=null;document.querySelectorAll('.play.on').forEach(b=>b.classList.remove('on'))};
const play=(b,s)=>new Promise(r=>{if(bt)bt.classList.remove('on');bt=b;b.classList.add('on');au=new Audio('data:audio/mpeg;base64,'+s);au.onended=au.onerror=()=>{b.classList.remove('on');r()};au.play().catch(r)});
const el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x)e.textContent=x;return e},picks=[];
const id=(g,r)=>D[g].t+'/'+D[g].r[r][0];
function draw(){for(const q of picks)q.b.setAttribute('aria-checked',S[id(q.g,q.r)]===q.k),q.b.classList.toggle('from',!!from&&multi&&from.g===q.g&&from.r===q.r&&from.k===q.k);$('sum').textContent=D.map((g,i)=>g.t+' '+g.r.filter((_,r)=>S[id(i,r)]!==undefined).length+'/'+g.r.length).join('，');$('mode').setAttribute('aria-pressed',multi);$('out').hidden=true;$('copy').textContent='复制结果';try{localStorage[KEY]=JSON.stringify(S)}catch(e){}}
function pick(g,r,k,shift){const near=from&&from.g===g&&from.k===k;
 if((shift||multi)&&near){for(let i=Math.min(r,from.r);i<=Math.max(r,from.r);i++)S[id(g,i)]=k;from=multi?null:{g,r,k}}
 else if(multi||shift){S[id(g,r)]=k;from={g,r,k}}
 else{if(S[id(g,r)]===k)delete S[id(g,r)];else S[id(g,r)]=k;from={g,r,k}}draw()}
function all(g,k){const full=D[g].r.every((_,r)=>S[id(g,r)]===k);D[g].r.forEach((_,r)=>{if(full)delete S[id(g,r)];else S[id(g,r)]=k});from=null;draw()}
const result=()=>D.map((g,i)=>{const L=g.c.map((c,k)=>[c,g.r.filter((_,r)=>S[id(i,r)]===k).map(x=>x[0])]);L.push(['没选',g.r.filter((_,r)=>S[id(i,r)]===undefined).map(x=>x[0])]);return '【'+g.t+'】\\n'+L.filter(x=>x[1].length).map(([c,x])=>c+'：'+(x.length===g.r.length?'全部':x.join('、'))).join('\\n')}).join('\\n');
D.forEach((g,gi)=>{o.append(el('h2','',g.t));const box=el('div');box.style.setProperty('--n',g.c.length);o.append(box);const cols=g.c.map(()=>[]),top=el('div','row head');top.append(el('span','','整列'));box.append(top);
g.c.forEach((n,k)=>{const w=el('div','cell'),b=el('button','play',n),a=el('button','pick','全选');b.setAttribute('aria-label','连着听 '+n);a.setAttribute('aria-label',g.t+' 全选 '+n);b.onclick=async()=>{const was=b.classList.contains('on');stop();if(was)return;const me=run;b.classList.add('on');for(const [q,s] of cols[k]){await play(q,s);if(me!==run)return;await new Promise(r=>setTimeout(r,250));if(me!==run)return}b.classList.remove('on')};a.onclick=()=>all(gi,k);w.append(b,a);top.append(w)});
g.r.forEach(([n,L],r)=>{const w=el('div','row');w.setAttribute('role','radiogroup');w.setAttribute('aria-label',n);w.append(el('span','',n));L.forEach((s,k)=>{const c=el('div','cell'),b=el('button','play',g.c[k]),q=el('button','pick');b.setAttribute('aria-label','播放 '+n+' '+g.c[k]);q.setAttribute('role','radio');q.setAttribute('aria-label','选用 '+n+' '+g.c[k]);cols[k].push([b,s]);b.onclick=()=>{const was=b.classList.contains('on');stop();if(!was)play(b,s)};q.onclick=e=>pick(gi,r,k,e.shiftKey);picks.push({b:q,g:gi,r,k});c.append(b,q);w.append(c)});box.append(w)})});
$('mode').onclick=()=>{multi=!multi;from=null;draw()};$('clear').onclick=()=>{S={};from=null;draw()};
$('copy').onclick=async()=>{const t=result(),a=$('out');a.value=t;a.hidden=false;a.select();let ok=false;try{await navigator.clipboard.writeText(t);ok=true}catch(e){try{ok=document.execCommand('copy')}catch(x){}}$('copy').textContent=ok?'已复制':'请手动复制下面的字'};draw();
</script></html>""".replace("__DATA__", data)
open(os.path.join(L, "listen.html"), "w", encoding="utf-8").write(html); print(len(html) // 1024, "KB")
