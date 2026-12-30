// 屠宰场：湿的红砖地、发黄的瓷砖墙、吊轨、铁链、挂着的肉。材质全部在着色器里按世界坐标生成，没有贴图文件。
import * as T from 'three';
import { Physics } from './physics.js';
export const HALF = 24;
let seed = 5; const R = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (b - a) * seed / 2147483647; };
const V = (x, y, z) => new T.Vector3(x, y, z);

function noiseTexture() { // 可平铺的噪声，四个通道是四种粗细
  const n = 256, d = new Uint8Array(n * n * 4), lat = [8, 16, 32, 64].map(k => Float32Array.from({ length: k * k }, () => R())), s = t => t * t * (3 - 2 * t);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let c = 0; c < 4; c++) { const k = [8, 16, 32, 64][c], u = x / n * k, v = y / n * k, i = Math.floor(u), j = Math.floor(v), a = s(u - i), b = s(v - j), L = (p, q) => lat[c][(q % k) * k + p % k]; d[(y * n + x) * 4 + c] = 255 * ((L(i, j) * (1 - a) + L(i + 1, j) * a) * (1 - b) + (L(i, j + 1) * (1 - a) + L(i + 1, j + 1) * a) * b); }
  const t = new T.DataTexture(d, n, n); t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
const noise = { value: null };
const GL = `uniform sampler2D nz;varying vec3 wP;varying vec3 wN;varying vec3 oP;
float fb(vec2 p){vec4 a=texture2D(nz,p);vec4 b=texture2D(nz,p*4.7+.3);return a.r*.42+a.g*.24+a.b*.14+b.g*.12+b.a*.08;}`;
const LOOK = {
  floor: `vec2 q=wP.xz/.42;vec2 c=floor(q),f=abs(fract(q)-.5);float id=texture2D(nz,(c+.5)/64.).a,ck=mod(c.x+c.y,2.);float g=smoothstep(.47,.492,max(f.x,f.y));
 float gr=fb(wP.xz*.045),fi=fb(wP.xz*.31),wet=smoothstep(.47,.60,fb(wP.xz*.028+.4)+.10*(gr-.5));
 col=mix(vec3(.115,.028,.026),vec3(.072,.02,.021),ck)*(.65+.6*id)*mix(.35,1.15,gr);col=mix(col,vec3(.018,.012,.011),g*.85);
 rough=mix(.62,.3,fi);rough=mix(rough,.9,g*(1.-wet));rough=mix(rough,.05,wet);col*=mix(1.,.42,wet);
 h=(1.-g)*.0018*(1.-wet)+.0016*fi*(1.-wet)+id*.0012*(1.-wet);
 float bl=smoothstep(.6,.66,fb(wP.xz*.075+.71));col=mix(col,vec3(.035,.002,.003),bl*.85);rough=mix(rough,.12,bl*.7);`,
  wall: `vec2 p=abs(wN.x)>.5?wP.zy:wP.xy;float gr=fb(p*vec2(.09,.03)),fi=fb(p*.4);if(wP.y<2.7){vec2 q=p/vec2(.3,.15);q.x+=mod(floor(q.y),2.)*.5;vec2 f=abs(fract(q)-.5);float g=smoothstep(.45,.485,max(f.x,f.y*.98)),id=texture2D(nz,(floor(q)+.5)/64.).a;
 col=vec3(.30,.27,.20)*(.55+.5*id)*mix(.3,1.,gr);if(id>.8)col*=.35;col=mix(col,vec3(.03,.024,.02),g*.8);rough=mix(.2,.55,fi)+g*.4;h=(1.-g)*.004;float dr=smoothstep(.56,.75,fb(vec2(p.x*.42,p.y*.03)))*smoothstep(2.7,.2,wP.y);col=mix(col,vec3(.06,.008,.006),dr*.9);}
 else{col=vec3(.075,.07,.066)*mix(.35,1.3,gr);rough=.93;h=fi*.012;float st=smoothstep(.5,.72,fb(vec2(p.x*.3,p.y*.02)));col*=1.-.6*st;}`,
  iron: `float a=fb(oP.xy*.6+oP.z*.37),b=fb(oP.zy*1.9+oP.x);float ru=smoothstep(.42,.6,a*.7+b*.3);col=mix(vec3(.12,.12,.125),vec3(.13,.045,.018)*(.5+b),ru);rough=mix(.38,.92,ru);met=1.-ru*.85;h=ru*b*.006;`,
  wood: `float a=fb(oP.xz*vec2(.25,2.4)),b=fb(oP.xz*1.1+3.);col=mix(vec3(.13,.07,.035),vec3(.05,.022,.012),a)*(.6+.7*b);float s=smoothstep(.45,.6,fb(oP.xz*.8+.2));col=mix(col,vec3(.04,.004,.004),s*.85);rough=mix(.75,.3,s);h=a*.006;`,
  meat: `float a=fb(vec2(atan(oP.x,oP.z)*.35,oP.y*.32)),b=fb(vec2(atan(oP.x,oP.z)*1.3,oP.y*.55)+.4),ri=smoothstep(.25,.9,sin(oP.y*46.+a*7.))*smoothstep(-.35,.1,oP.y)*smoothstep(.75,.4,oP.y);
 float ft=smoothstep(.44,.6,a*.6+b*.4+ri*.12);col=mix(vec3(.24,.018,.016)*(.5+b),vec3(.52,.36,.25)*(.55+.6*b),ft);col=mix(col,vec3(.07,.004,.004),smoothstep(.55,.7,fb(oP.xy*.9)));rough=mix(.2,.42,ft);h=ri*.01+b*.007+ft*.003;`,
};
export function surface(kind, o = {}) {
  const m = new T.MeshStandardMaterial({ color: 0xffffff, side: o.side || T.FrontSide, envMapIntensity: o.env ?? 1 });
  m.onBeforeCompile = s => {
    s.uniforms.nz = noise; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wP;varying vec3 wN;varying vec3 oP;').replace('#include <begin_vertex>', `#include <begin_vertex>
 oP=position;vec4 wq=vec4(position,1.);vec3 wn=normal;\n#ifdef USE_INSTANCING\nwq=instanceMatrix*wq;wn=mat3(instanceMatrix)*wn;oP+=instanceMatrix[3].xyz*.7;\n#endif\nwP=(modelMatrix*wq).xyz;wN=normalize(mat3(modelMatrix)*wn);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + GL).replace('#include <color_fragment>', `vec3 col=vec3(.1);float rough=.8,met=0.,h=0.;{${LOOK[kind]}}diffuseColor.rgb=col;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=rough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=met;')
      .replace('#include <normal_fragment_maps>', `{vec3 px=dFdx(-vViewPosition),py=dFdy(-vViewPosition),r1=cross(py,normal),r2=cross(normal,px);float det=dot(px,r1);vec3 gd=sign(det)*(dFdx(h)*r1+dFdy(h)*r2);normal=normalize(abs(det)*normal-gd*2.*exp(-length(vViewPosition)*.09));}`);
  }; m.customProgramCacheKey = () => kind; return m;
}
const boxAt = (x, y, z, w, h, d) => { const g = new T.BoxGeometry(w, h, d); g.translate(x, y, z); return g; };
function merge(list) { const p = [], n = [], u = [], ix = []; let at = 0; for (const g of list) { p.push(...g.attributes.position.array); n.push(...g.attributes.normal.array); u.push(...g.attributes.uv.array); for (const i of g.index.array) ix.push(i + at); at += g.attributes.position.count; } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(u, 2)); g.setIndex(ix); return g; }

// 半边牲体：上窄（腿）中宽（肋）下收（颈），一侧剖开凹进去。y 从 1（挂点）到 -1
function carcass(y0, y1) {
  const rows = 26, cols = 26, p = [], ix = []; const wide = y => { const K = [[1, .05], [.82, .09], [.6, .2], [.35, .27], [0, .3], [-.35, .31], [-.62, .24], [-.8, .15], [-1, .09]]; for (let i = 1; i < K.length; i++) if (y >= K[i][0]) { const t = (y - K[i][0]) / (K[i - 1][0] - K[i][0]), s = t * t * (3 - 2 * t); return K[i][1] + (K[i - 1][1] - K[i][1]) * s; } return .09; };
  for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) { const y = y1 + (y0 - y1) * i / rows, a = j / cols * Math.PI * 2, w = wide(y), open = Math.max(0, Math.cos(a)) ** 3, r = w * (1 + .1 * Math.sin(a * 3 + y * 5) + .05 * Math.sin(y * 21 + a)) * (1 - .62 * open * (y < .5 && y > -.7 ? 1 : .2)); p.push(Math.sin(a) * r, y, Math.cos(a) * r * .72); }
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const a = i * (cols + 1) + j, b = a + cols + 1; ix.push(a, b, a + 1, b, b + 1, a + 1); }
  for (const [r, f] of [[0, 1], [rows, 0]]) { const c = p.length / 3; p.push(0, r ? y0 : y1, 0); for (let j = 0; j < cols; j++) { const a = r * (cols + 1) + j; f ? ix.push(c, a, a + 1) : ix.push(c, a + 1, a); } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(p.length / 3 * 2), 2)); g.setIndex(ix); g.computeVertexNormals(); return g;
}

export class World {
  constructor(scene) {
    noise.value = noiseTexture(); this.scene = scene; this.solid = []; this.time = 0;
    scene.background = new T.Color(0x030203); scene.fog = new T.FogExp2(0x070304, .038);
    const iron = surface('iron'), wood = surface('wood'), wall = surface('wall'), meat = surface('meat'), H = HALF, add = (g, m, sh = true) => { const o = new T.Mesh(g, m); o.castShadow = sh; o.receiveShadow = true; scene.add(o); return o; };
    const fl = add(new T.PlaneGeometry(H * 2, H * 2).rotateX(-Math.PI / 2), surface('floor', { env: 1.5 }), false);
    add(merge([boxAt(0, 4, -H - .5, H * 2, 8, 1), boxAt(0, 4, H + .5, H * 2, 8, 1), boxAt(-H - .5, 4, 0, 1, 8, H * 2), boxAt(H + .5, 4, 0, 1, 8, H * 2)]), wall, false);
    const cols = []; for (const x of [-14, 0, 14]) for (const z of [-14, 0, 14]) if (x || z) { cols.push(boxAt(x, 4, z, 1.1, 8, 1.1)); this.solid.push({ x, z, r: .85 }); } add(merge(cols), wall);
    // 吊轨、横梁、管子
    const st = []; for (const x of [-18, -9, 0, 9, 18]) st.push(boxAt(x, 5.2, 0, .16, .05, H * 2), boxAt(x, 5.05, 0, .04, .28, H * 2), boxAt(x, 4.9, 0, .16, .05, H * 2)); for (let z = -21; z <= 21; z += 7) st.push(boxAt(0, 5.6, z, H * 2, .34, .2), boxAt(0, 6.9, z, H * 2, .2, .2)); for (const s of [-1, 1]) for (const y of [3.3, 3.62]) { const g = new T.CylinderGeometry(.09, .09, H * 2, 10); g.rotateX(Math.PI / 2); g.translate(s * (H - .22), y, 0); st.push(g); } add(merge(st), iron);
    // 砧板台
    const tb = [], tl = []; for (const [x, z, a] of [[-6.5, -10, .1], [7, 9.5, -.2], [-19, 7, 1.5], [19, -7, 1.6], [6, -19, 0]]) { const q = new T.Matrix4().makeRotationY(a).setPosition(x, 0, z); tb.push(boxAt(0, .86, 0, 1.9, .16, .9).applyMatrix4(q)); for (const i of [-.8, .8]) for (const j of [-.34, .34]) tl.push(boxAt(i, .4, j, .1, .8, .1).applyMatrix4(q)); this.solid.push({ x, z, r: 1.05 }); } add(merge(tb), wood); add(merge(tl), iron);
    // 肉：能砍的 18 具，每具分上下两截
    this.phys = new Physics(H, this.solid); this.meat = []; const top = carcass(.02, 1), low = carcass(-1, .02), spots = []; for (const x of [-18, -9, 9, 18]) for (const z of [-17.5, -10.5, -4, 4, 10.5, 17.5]) spots.push([x + R(-.2, .2), z + R(-.8, .8)]); spots.push([0, -7], [0, 7]);
    const link = new T.CylinderGeometry(.016, .016, 1, 6);
    for (const [x, z] of spots) { const s = R(.82, 1.12), len = 4.9 - 1.95 * s - R(.1, .35), a = new T.Mesh(top, meat), b = new T.Mesh(low, meat); a.scale.setScalar(s); b.scale.setScalar(s); const m = this.phys.hang(x, 4.9, z, len, s, R(0, 6.3)); m.links = m.chain.map(() => { const c = new T.Mesh(link, iron); c.scale.y = len / m.chain.length; return c; }); for (const o of [a, b, ...m.links]) { o.castShadow = o.receiveShadow = true; scene.add(o); } this.meat.push(Object.assign(m, { a, b, hp: 5 })); }
    // 空的铁钩和链子
    { const c = [], n = 60; for (let i = 0; i < n; i++) { const x = [-18, -9, 0, 9, 18][i % 5] + R(-.05, .05), z = R(-22, 22), l = R(1.2, 2.5), g = new T.CylinderGeometry(.012, .012, l, 4); g.translate(x, 4.9 - l / 2, z); const h = new T.TorusGeometry(.1, .014, 5, 12, 4.2); h.rotateY(R(0, 6)); h.translate(x, 4.9 - l - .1, z); c.push(g, h); } add(merge(c), iron); }
    // 光。只有几处，其余都让它黑
    scene.add(new T.HemisphereLight(0x33303c, 0x1a0606, .32));
    const lamp = (x, y, z, c, i, d) => { const l = new T.PointLight(c, i, d, 1.9); l.position.set(x, y, z); scene.add(l); return l; };
    this.red = [lamp(-20, 3.2, -20, 0xff1a0c, 120, 26), lamp(20, 3.2, 20, 0xff1a0c, 120, 26)]; this.sick = lamp(20, 4.2, -18, 0xb8d6a0, 50, 20); this.flick = lamp(-19, 4.2, 14, 0xa8c4d8, 60, 20);
    const glow = (x, y, z, w, h, c, i, ry = 0) => { const o = new T.Mesh(new T.BoxGeometry(w, h, .06), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(i) })); o.position.set(x, y, z); o.rotation.y = ry; scene.add(o); return o; };
    glow(-23.9, 3.2, -20, .5, .22, 0xff1a0c, 14, 1.57); glow(23.9, 3.2, 20, .5, .22, 0xff1a0c, 14, 1.57); glow(23.9, 4.2, -18, 1.6, .1, 0xd8f0c0, 7, 1.57); this.tube = glow(-23.9, 4.2, 14, 1.6, .1, 0xc8e0f8, 7, 1.57);
    // 北墙的大排风扇：后面有光，叶片转着切光
    { const b = new T.Mesh(new T.CircleGeometry(2.2, 40), new T.MeshBasicMaterial({ color: new T.Color(.85, .42, .3).multiplyScalar(2.6) })); b.position.set(0, 4.6, -H + .03); scene.add(b); const f = this.fan = new T.Group(); f.position.set(0, 4.6, -H + .2); for (let i = 0; i < 6; i++) { const o = new T.Mesh(new T.BoxGeometry(.95, 2.1, .04), iron); o.position.y = 1.1; o.rotation.y = .5; const g = new T.Group(); g.rotation.z = i / 6 * Math.PI * 2; g.add(o); f.add(g); } f.add(new T.Mesh(new T.CylinderGeometry(.3, .3, .3, 16).rotateX(Math.PI / 2), iron)); scene.add(f); const rim = new T.Mesh(new T.TorusGeometry(2.3, .16, 8, 40), iron); rim.position.set(0, 4.6, -H + .15); scene.add(rim);
      const s = this.back = new T.SpotLight(0xff8a62, 900, 46, .5, .7, 1.7); s.position.set(0, 5.4, -H + .6); s.target.position.set(0, 0, -4); s.castShadow = true; s.shadow.mapSize.set(1024, 1024); s.shadow.camera.near = 1; s.shadow.bias = -.0004; s.shadow.normalBias = .03; s.shadow.autoUpdate = false; scene.add(s, s.target); }
    // 看得见的光柱
    this.shaft = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { t: { value: 0 }, nz: noise, c: { value: new T.Color(1, .4, .24) } }, vertexShader: 'varying vec3 p,n,v;void main(){p=(modelMatrix*vec4(position,1.)).xyz;vec4 m=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;v=-m.xyz;gl_Position=projectionMatrix*m;gl_Position.z=min(gl_Position.z,gl_Position.w*.9999);}', fragmentShader: 'uniform float t;uniform sampler2D nz;uniform vec3 c;varying vec3 p,n,v;void main(){float e=pow(abs(dot(normalize(n),normalize(v))),2.5),d=clamp((p.z+24.)/22.,0.,1.);float a=atan(p.y-4.6,p.x)*3.+t*1.1;float b=.55+.45*smoothstep(-.2,.5,sin(a*2.));float k=texture2D(nz,p.xz*.05+vec2(t*.01,t*.007)).r;gl_FragColor=vec4(c*e*b*k*.16*(1.-d)*(1.-d)*smoothstep(.3,3.,length(v)),1.);}' });
    { const g = new T.CylinderGeometry(6.5, 2.1, 22, 40, 1, true); g.rotateX(Math.PI / 2); const o = new T.Mesh(g, this.shaft); o.position.set(0, 3.4, -13); o.rotation.x = .13; scene.add(o); }
    // 跟着她的两盏：头顶的冷光投影子，背后的勾边光让她从黑里出来
    const k = this.key = new T.SpotLight(0xcfd8ee, 330, 22, .62, .85, 1.8); k.castShadow = true; k.shadow.mapSize.set(1024, 1024); k.shadow.camera.near = 2; k.shadow.camera.far = 14; k.shadow.bias = -.0003; k.shadow.normalBias = .018; scene.add(k, k.target);
    const r = this.rim = new T.SpotLight(0xff4a30, 190, 14, .7, 1, 1.6); scene.add(r, r.target);
    // 空气里的灰
    { const n = 700, p = new Float32Array(n * 3); for (let i = 0; i < n; i++) { p[i * 3] = R(-H, H); p[i * 3 + 1] = R(.1, 6); p[i * 3 + 2] = R(-H, H); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); this.dust = new T.Points(g, new T.PointsMaterial({ color: 0x9a6a58, size: .022, transparent: true, opacity: .5, depthWrite: false })); this.dust.frustumCulled = false; scene.add(this.dust); }
  }
  // 用场景自己做环境反射，湿地面才会映出灯
  reflect(gl) { const p = new T.PMREMGenerator(gl), hide = [this.dust]; hide.forEach(o => o.visible = false); const s = new T.Scene(); this.scene.environment = p.fromScene(this.scene, .02, .1, 60, { position: V(0, 1.6, 0) }).texture; this.scene.environmentIntensity = .9; hide.forEach(o => o.visible = true); p.dispose(); }
  // 刀经过一具肉：在刀口的位置给一个冲量；砍够了就断开，下半截自己掉下去
  cut(m, at, dir, power) { this.phys.hit(m, at, dir, power); if (m.cut) return false; m.hp -= 1; if (m.hp > 0) return false; this.phys.sever(m, dir); return true; }
  update(dt, at, camPos) {
    this.time += dt; const t = this.time; if ((this.tick = (this.tick || 0) + 1) % 3 === 0) this.back.shadow.needsUpdate = true; this.shaft.uniforms.t.value = t; this.fan.rotation.z = t * 1.1;
    this.flick.intensity = (this.tube.visible = Math.sin(t * 13) * Math.sin(t * 3.7) + Math.sin(t * 41) * .3 > -.45) ? 60 : 4; this.back.intensity = 900 * (.86 + .14 * Math.sin(t * 6.6));
    const d = V(at.x - camPos.x, 0, at.z - camPos.z).normalize(); this.key.position.set(at.x - d.x * 2.6 + d.z * 1.5, 6.6, at.z - d.z * 2.6 - d.x * 1.5); this.key.target.position.set(at.x + d.x * .6, .9, at.z + d.z * .6); this.rim.position.set(at.x + d.x * 3.6 - d.z * 1.6, 3.2, at.z + d.z * 3.6 + d.x * 1.6); this.rim.target.position.set(at.x, 1.2, at.z);
    this.phys.step(dt, at); for (const m of this.meat) { this.phys.copy(m.top, m.a); this.phys.copy(m.low, m.b); m.chain.forEach((c, i) => this.phys.copy(c, m.links[i])); m.x = m.a.position.x; m.z = m.a.position.z; }
  }
}

// 血与火星：同一个池子；血落地变成地上的血迹
export class Gore {
  constructor(scene, n = 900, marks = 420) {
    this.n = n; this.i = 0; this.p = Array.from({ length: n }, () => ({ on: 0, x: V(0, 0, 0), v: V(0, 0, 0), s: 0, k: 0 })); const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4); this.b = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4); g.setAttribute('a', this.a); g.setAttribute('b', this.b); g.instanceCount = 0;
    this.m = new T.Mesh(g, new T.ShaderMaterial({ side: T.DoubleSide, transparent: true, depthWrite: false, vertexShader: `attribute vec4 a,b;varying vec2 u;varying float k,z;void main(){u=position.xy;k=b.w;vec4 c=viewMatrix*vec4(a.xyz,1.);vec3 v=mat3(viewMatrix)*b.xyz;float l=length(v.xy);vec2 d=l>.01?v.xy/l:vec2(0,1),e=vec2(-d.y,d.x);float r=a.w;c.xy+=e*position.x*r+d*position.y*r*(1.+min(l*(k>.5?.22:.13)/max(r*22.,.3),k>.5?16.:7.));z=-c.z;gl_Position=projectionMatrix*c;}`,
      fragmentShader: `varying vec2 u;varying float k,z;void main(){float d=length(u);if(d>1.)discard;if(k>.5)gl_FragColor=vec4(vec3(9.,3.6,.9)*(1.-d),1.-d);else{float s=smoothstep(.5,.0,length(u-vec2(-.3,.35)));gl_FragColor=vec4(vec3(.10,.004,.004)*(.5+.5*u.y)+vec3(.5,.25,.22)*s*.22,smoothstep(1.,.75,d)*exp(-z*.03));}}` })); this.m.frustumCulled = false; scene.add(this.m);
    this.mn = marks; this.mi = 0; const q = new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2); this.marks = new T.InstancedMesh(q, new T.MeshStandardMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), marks); this.marks.count = 0; this.marks.frustumCulled = false; this.marks.receiveShadow = true;
    this.marks.material.onBeforeCompile = s => { s.uniforms.nz = noise; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 mu;varying vec2 ms;').replace('#include <begin_vertex>', '#include <begin_vertex>\nmu=position.xz;ms=instanceMatrix[3].xz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D nz;varying vec2 mu;varying vec2 ms;').replace('#include <color_fragment>', 'float r=length(mu),e=texture2D(nz,normalize(mu+1e-4)*.11+ms*.37).b*.6+texture2D(nz,mu*.16+ms).g*.5;float k=smoothstep(.0,.07,e*1.25-r+.08);if(k<.02)discard;diffuseColor=vec4(.05,.0015,.002,k*.94);').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=.1;'); };
    scene.add(this.marks); this.o = new T.Object3D();
  }
  spray(at, dir, n, speed, spread, spark = 0) { for (let i = 0; i < n; i++) { const p = this.p[this.i = (this.i + 1) % this.n], a = Math.random() * 6.28, c = Math.random() * 2 - 1, s = Math.sqrt(1 - c * c); p.on = spark ? .25 + Math.random() * .3 : 2.5; p.k = spark; p.x.copy(at); p.v.set(dir.x + s * Math.cos(a) * spread, dir.y + c * spread, dir.z + s * Math.sin(a) * spread).multiplyScalar(speed * (.25 + Math.random() ** 1.5)); p.s = spark ? .006 + Math.random() * .007 : .008 + Math.random() ** 3 * .05; } }
  mark(x, z, s, dx = 0, dz = 0) { const o = this.o, i = this.mi = (this.mi + 1) % this.mn, l = Math.hypot(dx, dz); o.position.set(x, .004 + i * 6e-6, z); o.rotation.set(0, l > .1 ? Math.atan2(dx, dz) : Math.random() * 6.28, 0); o.scale.set(s, 1, s * (1 + Math.min(l * .16, 2.6))); o.updateMatrix(); this.marks.setMatrixAt(i, o.matrix); this.marks.count = Math.min(this.mn, Math.max(this.marks.count, i + 1)); this.marks.instanceMatrix.needsUpdate = true; }
  update(dt) { let n = 0; for (const p of this.p) { if (p.on <= 0) continue; p.on -= dt; p.v.y -= (p.k ? 9 : 13) * dt; p.v.multiplyScalar(1 - .5 * dt); p.x.addScaledVector(p.v, dt); if (p.x.y < .01) { if (p.k) { p.v.y = Math.abs(p.v.y) * .4; p.x.y = .012; } else { if (p.s > .016) this.mark(p.x.x, p.x.z, p.s * (3 + Math.random() * 6), p.v.x, p.v.z); p.on = 0; continue; } } this.a.array.set([p.x.x, p.x.y, p.x.z, p.s], n * 4); this.b.array.set([p.v.x, p.v.y, p.v.z, p.k], n * 4); n++; } this.m.geometry.instanceCount = n; this.a.needsUpdate = this.b.needsUpdate = true; }
}
