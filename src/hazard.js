// 三座厅各自的定时危险：焚化间从顶上喷火，冷库灌寒气，屠宰线放血。每次只盖住一部分地面，一定留着路和门口。
import * as T from 'three';
import { HALLS, HALF } from './world.js';
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), N = 6, S = HALF * 2 / N, MAX = 60;
const KIND = [null,
  { id: 'cold', warn: 2.6, on: 8, rest: 12, say: '寒气蔓延。你在其中移动减缓，怪物则被冻结，受击即碎' },
  { id: 'fire', warn: 2.6, on: 5.5, rest: 11, say: '焚化口点燃，避开火口下方' },
  { id: 'blood', warn: 2.2, on: 9, rest: 12, say: '血池显现。池中怪物陷入狂暴，宰杀后血量回复加倍' },
  { id: 'grow', warn: 2.4, on: 9, rest: 9, say: '地面血肉增生，踏入后移动减缓' }];
// 盖哪些格：横条、竖条、半边、外圈、中间、大棋盘
const SHAPE = [(i, j, p) => (i >> 1) % 2 === p || i >> 1 === 2 && p === 0, (i, j, p) => (j >> 1) % 2 === p || j >> 1 === 2 && p === 0, (i, j, p) => (i < 3) === !!p, (i, j, p) => (j < 3) === !!p, (i, j) => i === 0 || j === 0 || i === 5 || j === 5, (i, j) => i > 0 && j > 0 && i < 5 && j < 5, (i, j, p) => ((i >> 1) + (j >> 1)) % 2 === p];
// 噪声在载入时算好存成一张会无缝重复的图，画的时候只查表。以前每个像素现算，寒气几十层叠着糊满画面时要多花约三成时间
const NOISE = 'uniform sampler2D fbm;float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}float fb(vec2 p){return texture2D(fbm,p/16.).r;}';
const FBM = { get value() { return this.t ||= bake(); } };
function bake() {
  const S = 512, P = 16, out = new Float32Array(S * S); for (const [f, a] of [[1, .5], [2, .27], [5, .15], [10, .08]]) { const n = P * f, r = Float32Array.from({ length: n * n }, Math.random), u = new Float32Array(S), c = new Int32Array(S); for (let i = 0; i < S; i++) { const x = i / S * n; c[i] = x | 0; const t = x - c[i]; u[i] = t * t * (3 - 2 * t); }
    for (let y = 0; y < S; y++) { const j = c[y] * n, k = (c[y] + 1) % n * n; for (let x = 0; x < S; x++) { const i = c[x], q = (i + 1) % n, A = r[j + i] + (r[j + q] - r[j + i]) * u[x], B = r[k + i] + (r[k + q] - r[k + i]) * u[x]; out[y * S + x] += a * (A + (B - A) * u[y]); } } }
  const t = new T.DataTexture(Uint8Array.from(out, v => v * 255 + .5), S, S, T.RedFormat); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
const BLEND = { transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor };
export class Hazard {
  constructor(scene, world) {
    this.world = world; this.time = { value: 0 }; this.told = {};
    this.halls = HALLS.map((h, k) => { if (!k) return null; const mask = new Uint8Array(N * N * 4), tex = new T.DataTexture(mask, N, N); tex.minFilter = tex.magFilter = T.NearestFilter; const u = { mask: { value: tex }, warn: { value: 0 }, on: { value: 0 }, time: this.time, fbm: { value: FBM.value }, kind: { value: k } };
      const m = new T.Mesh(new T.PlaneGeometry(HALF * 2, HALF * 2).rotateX(-Math.PI / 2), new T.ShaderMaterial({ ...BLEND, uniforms: u, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, vertexShader: 'varying vec2 q;varying float z;void main(){q=position.xz;vec4 p=modelViewMatrix*vec4(position,1.);z=-p.z;gl_Position=projectionMatrix*p;}', fragmentShader: `varying vec2 q;varying float z;uniform sampler2D mask;uniform float warn,on,time;uniform int kind;${NOISE}
void main(){float e=fb(q*.9),f=fb(q*2.3+time*.12);vec2 w=(q+(vec2(e,fb(q*.9+7.))-.5)*1.5+${HALF.toFixed(1)})/${(HALF * 2).toFixed(1)};float m=texture2D(mask,w).r*step(max(abs(w.x-.5),abs(w.y-.5)),.5);if(m<.5)discard;float fog=exp(-z*.032);vec4 o=vec4(0);
 /*火：先是砖缝里透出暗红，烧起来整片发亮，烧完慢慢暗下去*/
 if(kind==2){vec2 c=abs(fract(q/.42)-.5);float gr=smoothstep(.40,.5,max(c.x,c.y)),heat=warn*(.35+.3*sin(time*9.))*(gr*1.6+.25*f)+on*(.35+gr*1.1+.9*smoothstep(.45,.65,f));o=vec4(vec3(1.7,.32,.05)*heat+vec3(1.2,.7,.2)*max(0.,heat-1.),on*.35*(1.-gr));}
 /*霜：从格子中心往外长的冰花*/
 else if(kind==1){float cr=pow(1.-abs(2.*fract(fb(q*3.1)*4.)-1.),6.),a=warn*(.20+.10*sin(time*7.))+on*.62;o=vec4(vec3(.23,.30,.37)*(.35+f+cr*1.3)*a,a*(.35+.5*f));}
 /*长肉：地砖鼓成一片会动的肉*/
 else if(kind==4){float a=smoothstep(.30,.55,fb(q*.7)+warn*.10+on*.42),g=fb(q*2.1+vec2(sin(time*1.7),cos(time*1.3))*.02),ve=1.-smoothstep(0.,.05,abs(fb(q*1.2+4.)-.5)),sp=smoothstep(.02,.05,abs(g-fb(q*2.1+vec2(.06,.05))));float k=max(warn*.7,on)*a;o=vec4((mix(vec3(.05,.002,.004),vec3(.20,.012,.010),g)+vec3(.5,.16,.12)*sp*.22-vec3(.03,.0,.0)*ve)*k+vec3(.3,.02,.01)*warn*(1.-on)*(.3+.2*sin(time*7.))*a,k*.94);}
 /*血：一层会流动的薄血，亮面反光*/
 else{float a=warn*.35+on*.92,g=fb(q*3.+vec2(time*.25,-time*.18)),gg=fb(q*3.+vec2(time*.25+.05,-time*.18)),sp=smoothstep(.02,.055,abs(g-gg));o=vec4((vec3(.075,.002,.003)*(.6+g)+vec3(.62,.13,.10)*sp*.35)*a+vec3(.5,.01,.01)*warn*(1.-on)*(.15+.1*sin(time*8.)),a*.9);}
 gl_FragColor=o*fog;}` })); m.position.set(h.c[0], .013, h.c[1]); m.visible = false; m.renderOrder = 2; scene.add(m); return { k, K: KIND[k], h, mask, tex, u, m, st: 'rest', t: 0, cells: [], age: 0, spots: [] }; });
    // 从天花板落下来的东西：火、寒气、血。竖直的面，只绕着竖轴朝向镜头
    const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const A = n => { const a = new T.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(T.DynamicDrawUsage); g.setAttribute(n, a); return a; }; this.a = A('a'); this.b = A('b'); g.instanceCount = 0; this.g = g;
    this.fall = new T.Mesh(g, new T.ShaderMaterial({ ...BLEND, uniforms: { time: this.time, fbm: { value: FBM.value } }, side: T.DoubleSide, vertexShader: 'attribute vec4 a,b;varying vec2 u;varying vec4 k;varying float z;void main(){u=position.xy;k=b;vec3 r=normalize(vec3(viewMatrix[0][0],0.,viewMatrix[2][0]));vec3 p=vec3(a.x,0.,a.y)+r*u.x*a.z+vec3(0.,u.y*a.w,0.);vec4 v=viewMatrix*vec4(p,1.);z=-v.z;gl_Position=projectionMatrix*v;}', fragmentShader: `varying vec2 u;varying vec4 k;varying float z;uniform float time;${NOISE}
void main(){float s=k.z*31.,y=u.y,st=k.y,near=smoothstep(.8,3.2,z),fog=exp(-z*.026);vec4 o=vec4(0);
 if(k.x>1.5&&k.x<2.5){ /*火柱：顶上细而急，砸到地面往两边翻*/ float v=1.-y,wd=mix(.13,.62,pow(v,1.5))+.36*smoothstep(.80,1.,v);vec2 q=vec2(u.x/wd,y);float tb=fb(vec2(q.x*1.7+s,y*3.2+time*4.6)),t2=fb(vec2(u.x*3.6+s,y*6.+time*7.5));float d=1.-abs(q.x)-.95*(tb-.34)-.30*(t2-.4),reach=smoothstep(v-.12,v+.02,st*1.2);float f=smoothstep(.0,.75,d)*reach*smoothstep(0.,.05,u.y+.02);float hot=clamp(f*1.35-(t2-.4)*.6,0.,1.);vec3 c=mix(vec3(.55,.035,.004),vec3(2.3,.62,.07),smoothstep(.08,.5,hot));c=mix(c,vec3(3.6,2.2,.85),smoothstep(.55,1.,hot));float sm=smoothstep(.0,.4,d+.35)*(1.-f)*v*.35*reach;o=vec4(c*f+vec3(.012,.008,.007)*sm,f*.55+sm);}
 else if(k.x<1.5){ /*寒气：沉在地上翻，越高越薄*/ float e=fb(vec2(u.x*1.5+s+time*.10,y*1.7-time*.16)),e2=fb(vec2(u.x*3.6-time*.17+s,y*4.));float m=smoothstep(1.,.25,abs(u.x)+.5*(e-.5))*smoothstep(1.,.05,y+.65*(.5-e))*(.30+.95*e*e2*1.9);m*=st;o=vec4(vec3(.17,.22,.27)*(.5+e)*m,m*.42);}
 else{ /*血雨：一道道拉长的血线，底下溅起来*/ float ln=0.;for(int i=0;i<3;i++){float f=float(i),c=16.+f*13.,id=floor(u.x*c+s*7.),r=h(vec2(id,f+s)),yy=fract(y*(.8+.5*r)+time*(1.5+.9*r)+r*9.);float w=abs(fract(u.x*c+s*7.)-.5);ln+=smoothstep(.36,.05,w)*smoothstep(.0,.04,yy)*smoothstep(.42+.3*r,.05,yy)*step(.35,r);}float sp=smoothstep(.10,.0,y)*fb(vec2(u.x*9.+s,time*6.+y*20.));float m=(min(ln,1.)*.75+sp*.7)*st*smoothstep(1.,.75,abs(u.x));o=vec4(vec3(.17,.006,.007)*m+vec3(.45,.10,.08)*m*m*.25,m*.85);}
 if(k.x<1.5||k.x>2.5)o*=smoothstep(0.,.10,y);/*贴地那条边淡掉，不然地上会横着一道道硬边*/o*=near*fog;if(max(o.a,o.r)<.004)discard;gl_FragColor=o;}` })); this.fall.frustumCulled = false; this.fall.renderOrder = 5; scene.add(this.fall);
    // 喷口：看得见火从哪来
    this.heads = new T.InstancedMesh(new T.CylinderGeometry(.16, .34, .5, 12, 1, true), new T.MeshStandardMaterial({ color: 0x15100e, roughness: .7, metalness: .6, side: T.DoubleSide }), 3 * N * N * 2); this.heads.frustumCulled = false; const o = new T.Object3D(); let q = 0; for (const H of this.halls) if (H) { H.first = q; for (let i = 0; i < N * N; i++) for (const p of this.jets(H, i)) { o.position.set(p[0], 5.0, p[1]); o.scale.setScalar(0); o.updateMatrix(); this.heads.setMatrixAt(q++, o.matrix); } } scene.add(this.heads); this.o = o;
  }
  jets(H, c) { const i = c % N, j = c / N | 0, x = H.h.c[0] - HALF + (i + .5) * S, z = H.h.c[1] - HALF + (j + .5) * S, s = (i + j) % 2 ? 1 : -1; return [[x - 1.9, z - 1.9 * s], [x + 1.9, z + 1.9 * s]]; }
  // 脚下是什么：warn 还没开始，on 已经在喷
  at(p) { for (const H of this.halls) { if (!H || H.st === 'rest') continue; const x = p.x - H.h.c[0] + HALF, z = p.z - H.h.c[1] + HALF; if (x < 0 || z < 0 || x >= HALF * 2 || z >= HALF * 2) continue; const c = (z / S | 0) * N + (x / S | 0); if (H.mask[c * 4]) return { id: H.K.id, on: H.st === 'on', H, c }; } return null; }
  // 最近的安全格中心，给自动玩家用
  safe(p, H) { let b = null, d = 1e9; for (let c = 0; c < N * N; c++) { if (H.mask[c * 4]) continue; const x = H.h.c[0] - HALF + (c % N + .5) * S, z = H.h.c[1] - HALF + ((c / N | 0) + .5) * S, q = (x - p.x) ** 2 + (z - p.z) ** 2; if (q < d) { d = q; b = { x, z }; } } return b; }
  clear() { for (const H of this.halls) if (H) { H.st = 'rest'; H.t = H.age = 0; H.mask.fill(0); H.m.visible = false; H.u.warn.value = H.u.on.value = 0; } this.g.instanceCount = 0; this.told = {}; }
  // hush：限时事件里要求站住不动时，全部先停
  update(dt, at, live, on, hush) {
    this.time.value += dt; let n = 0; const loud = { cold: 0, fire: 0, blood: 0, grow: 0 };
    for (const H of this.halls) {
      if (!H) continue; const h = H.h, K = H.K; if (!h.group.visible || h.lift < 1) continue; if (live && !hush) { H.t += dt; H.age += dt; } const inside = Math.max(Math.abs(at.x - h.c[0]), Math.abs(at.z - h.c[1])) < HALF;
      if (H.st === 'rest' && H.t > (H.age < 14 ? 7 : K.rest)) { H.st = 'warn'; H.t = 0; const f = SHAPE[Math.random() * SHAPE.length | 0], p = Math.random() * 2 | 0; H.cells = []; for (let c = 0; c < N * N; c++) { const i = c % N, j = c / N | 0, door = h.g[0] ? i === (h.g[0] > 0 ? 0 : 5) && (j === 2 || j === 3) : j === (h.g[1] > 0 ? 0 : 5) && (i === 2 || i === 3), side = h.g[0] ? (j === 0 || j === 5) && (i === 2 || i === 3) : (i === 0 || i === 5) && (j === 2 || j === 3), y = f(i, j, p) && !side && !door; H.mask[c * 4] = y ? 255 : 0; if (y) H.cells.push(c); } H.tex.needsUpdate = true; H.m.visible = true; H.spots = H.cells.flatMap(c => this.jets(H, c)); if (inside) { on.play('vent', K.id); if (!this.told[K.id]) { this.told[K.id] = true; on.say(K.say); } } }
      else if (H.st === 'warn' && H.t > K.warn) { H.st = 'on'; H.t = 0; if (inside) { on.play('gush', K.id); on.shake(K.id === 'fire' ? 1 : .4); } }
      else if (H.st === 'on' && H.t > K.on) { H.st = 'rest'; H.t = 0; H.mask.fill(0); }
      const u = H.u, w = H.st === 'warn' ? Math.min(1, H.t / .6) : 0, o = H.st === 'on' ? Math.min(1, H.t / .35) * Math.min(1, (K.on - H.t) / .5 + .15) : 0; u.warn.value += (w - u.warn.value) * Math.min(1, dt * 12); u.on.value += (o - u.on.value) * Math.min(1, dt * (H.st === 'on' ? 14 : 1.6)); if (H.st === 'rest' && u.on.value < .02 && u.warn.value < .02) H.m.visible = false;
      // 地上的贴图要等暗下去才清，mask 归零只影响判定
      if (H.st !== 'rest') H.tex.needsUpdate = false; const near = Math.hypot(at.x - h.c[0], at.z - h.c[1]) < 46; if (!near) continue; loud[K.id] = Math.max(loud[K.id], inside ? u.on.value : u.on.value * .3);
      if (H.st === 'rest' || h.wild) continue; const pil = H.st === 'warn', far = H.spots.map(p => [p, (p[0] - at.x) ** 2 + (p[1] - at.z) ** 2]).sort((a, b) => a[1] - b[1]);
      for (const [p] of far) { if (n >= MAX || pil && H.k !== 2) break; const s = (p[0] * 7.3 + p[1] * 3.1) % 1, z = H.k === 2 ? [3.1, 5.0] : H.k === 1 ? [4.6, 2.1] : [2.7, 5.0]; this.a.array.set([p[0], p[1], ...z], n * 4); this.b.array.set([H.k, pil ? .10 + .04 * Math.sin(this.time.value * 30 + s * 9) : u.on.value, Math.abs(s), 0], n * 4); n++; }
    }
    this.g.instanceCount = n; this.a.needsUpdate = this.b.needsUpdate = true; on.danger(loud);
    const H = this.halls[this.world.lit]; if (H && H.k === 2) { const f = H.u.on.value * (1.7 + .5 * Math.sin(this.time.value * 23) + .4 * Math.sin(this.time.value * 37)); for (const l of this.world.lamps) l.intensity *= 1 + f; }
    this.head();
  }
  head() { const k = this.halls.map(H => H && H.h.group.visible ? 1 : 0).join(''); if (k === this.was) return; this.was = k; for (const H of this.halls) if (H) { let q = H.first; for (let i = 0; i < N * N; i++) for (const p of this.jets(H, i)) { this.o.position.set(p[0], 5.0, p[1]); this.o.scale.setScalar(H.h.group.visible && !H.h.wild ? 1 : 0); this.o.updateMatrix(); this.heads.setMatrixAt(q++, this.o.matrix); } } this.heads.instanceMatrix.needsUpdate = true; }
}
