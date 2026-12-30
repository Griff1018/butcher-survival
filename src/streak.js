// 右上角的连击：她自己的 3D 头（和场里是同一个模型、同一帧的头发和表情），加一个称号。
// 越杀越疯：半垂眼浅笑 → 睁大 → 咧嘴 → 满口尖牙；挨打会闭眼咬牙。没有倒计时条：字上的血从鲜红干到发黑，干透就断。
import * as T from 'three';
import { V, J } from './rig.js';
export const RANKS = [[3, '见血'], [8, '连斩'], [16, '杀红了眼'], [28, '大开杀戒'], [45, '血流成河'], [70, '屠场']];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), R = (a, b) => a + Math.random() * (b - a);
export class Streak {
  constructor(gl, scene, her, el) {
    this.gl = gl; this.scene = scene; this.her = her; this.n = 0; this.t = 0; this.rank = -1; this.show = 0; this.hurt = 0; this.pop = 0; this.odd = 0; this.q = new T.Quaternion(); this.fresh = true;
    this.cam = new T.PerspectiveCamera(27, 1, .05, 5); this.cam.layers.set(1); her.mesh.layers.enable(1); her.headGroup.traverse(o => o.layers.enable(1)); scene.traverse(o => { if (o.isLight) o.layers.enable(1); }); // 只画她和灯，灯的数量不变就不会重新编译着色器
    this.rt = new T.WebGLRenderTarget(320, 320, { type: T.HalfFloatType, samples: 4 });
    const m = this.mat = new T.ShaderMaterial({ depthTest: false, depthWrite: false, transparent: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, uniforms: { t: { value: this.rt.texture }, rect: { value: new T.Vector4() }, time: { value: 0 }, heat: { value: 0 }, hurt: { value: 0 }, show: { value: 0 }, dry: { value: 0 } }, vertexShader: 'uniform vec4 rect;varying vec2 u;void main(){u=uv;gl_Position=vec4(rect.xy+uv*rect.zw,0.,1.);}',
      fragmentShader: `varying vec2 u;uniform sampler2D t;uniform float time,heat,hurt,show,dry;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}float fb(vec2 p){return n(p)*.5+n(p*2.1+3.)*.28+n(p*4.5+7.)*.15+n(p*9.3)*.07;}
vec3 tone(vec3 x){x*=1.75;x=clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);return mix(x*12.92,1.055*pow(max(x,vec3(.0031308)),vec3(1./2.4))-.055,step(.0031308,x));}
void main(){vec2 c=u-.5;float a=atan(c.y,c.x),r=length(c*vec2(1.,1.08)),e=fb(vec2(a*2.2+4.,r*5.)),sp=fb(vec2(a*9.,1.7));
 float back=smoothstep(.0,.05,.33+.10*e+.16*pow(sp,3.)*2.-r)*smoothstep(.02,.16,u.y+.10*(e-.5)); /*头后面一滩泼开的血*/
 vec2 j=vec2(0);if(hurt>.02)j=vec2(h(vec2(floor(time*30.),1.))-.5,h(vec2(floor(time*30.),2.))-.5)*.07*hurt;float ca=.004*heat+.022*hurt;vec4 g=texture2D(t,u+j),k1=texture2D(t,u+j+vec2(ca,0.)),k2=texture2D(t,u+j-vec2(ca,0.));vec3 f=vec3(k1.r,g.g,k2.b);float al=g.a*smoothstep(.0,.12,u.y-.03-.10*e)*smoothstep(.5,.47,abs(c.x));
 f=tone(f/max(g.a,.001));f=mix(f,vec3(dot(f,vec3(.3,.55,.15)))*vec3(1.25,.16,.13),.15*heat+.24*hurt);
 vec3 b=mix(vec3(.30,.012,.014),vec3(.075,.006,.006),clamp(dry*.8+e*.5,0.,1.))*(.6+.8*fb(u*9.));float A=max(back*.93,al);vec3 o=mix(b*back*.93,f,al);gl_FragColor=vec4(o,A)*show;}` });
    this.quad = new T.Mesh(new T.PlaneGeometry(1, 1), m); this.quad.frustumCulled = false; this.s2 = new T.Scene().add(this.quad); this.c2 = new T.Camera();
    this.el = el; [this.num, this.word] = el.children;
  }
  window() { return 4.6 - .3 * Math.max(0, this.rank); }
  kill() { this.n++; const r = RANKS.findLastIndex(([k]) => this.n >= k), up = r > this.rank; this.rank = r; this.t = this.window(); this.pop = up ? 1 : .45; if (this.n >= RANKS[0][0]) { this.num.textContent = this.n; this.word.textContent = RANKS[Math.max(0, r)][1]; } return up && r > 0; }
  touch() { if (this.n) this.t = Math.max(this.t, 1.8); }
  reset() { this.n = this.t = this.hurt = this.show = 0; this.rank = -1; }
  get heat() { return this.n < 3 ? 0 : clamp((this.rank + 1) / 6, 0, 1); }
  update(dt) {
    this.t -= dt; if (this.t <= 0 && this.n) { this.n = 0; this.rank = -1; } this.hurt *= Math.exp(-dt * 2.4); this.pop *= Math.exp(-dt * 9); const on = this.n >= RANKS[0][0] || this.hurt > .08 || (this.look = Math.max(0, (this.look || 0) - dt)) > 0 ? 1 : 0; this.show += (on - this.show) * (1 - Math.exp(-dt * (on ? 16 : 4))); if (this.show < .01) this.fresh = true;
  }
  draw(dt) {
    const v = this.show > .01, k = clamp(Math.min(innerWidth / 1536, innerHeight / 860), .6, 1.2), size = 196 * k, some = this.n >= RANKS[0][0]; if (some) this.last = true; if (!v) this.last = false; const st = this.el.style; st.display = v && this.last ? '' : 'none'; if (!v) return;
    const dry = this.dry = this.n ? 1 - clamp(this.t / this.window(), 0, 1) : 1; if (this.last) { st.setProperty('--dry', (dry * 100).toFixed(0) + '%'); st.fontSize = (16 * k).toFixed(1) + 'px'; st.opacity = (this.show * (1 - .4 * dry * dry)).toFixed(2); st.transform = `translate(${(R(-1, 1) * this.hurt * 6).toFixed(1)}px,${(R(-1, 1) * this.hurt * 6).toFixed(1)}px)`; this.num.style.transform = `scale(${(1 + this.pop * .3).toFixed(3)})`; }
    const gl = this.gl, h = this.her.headGroup, U = this.mat.uniforms;
    if (this.odd++ % 2 === 0) { // 头像隔一帧画一次
      const q = h.getWorldQuaternion(new T.Quaternion()), a = V(0, 1.70 - J.head.y, .01).applyMatrix4(h.matrixWorld); if (this.fresh) { this.q.copy(q); this.fresh = false; } this.q.slerp(q, 1 - Math.exp(-dt * 2 * (7 - 3 * this.hurt))); const d = 1.12 - .16 * this.heat - .08 * this.pop; this.cam.position.copy(V(.34 * d, .05 - .1 * this.heat, .94 * d).applyQuaternion(this.q)).add(a); this.cam.up.copy(V(.10, 1, 0).applyQuaternion(this.q)); this.cam.lookAt(a);
      const s = this.scene, bg = s.background, fog = s.matrixWorldAutoUpdate, sa = gl.shadowMap.autoUpdate, ca = gl.getClearAlpha(); s.background = null; s.matrixWorldAutoUpdate = false; gl.shadowMap.autoUpdate = false; gl.setClearAlpha(0); this.cam.updateMatrixWorld(); gl.setRenderTarget(this.rt); gl.clear(); gl.render(s, this.cam); gl.setClearAlpha(ca); gl.shadowMap.autoUpdate = sa; s.matrixWorldAutoUpdate = fog; s.background = bg;
    }
    const pw = size / innerWidth * 2 * (1 + this.pop * .08), ph = size / innerHeight * 2 * (1 + this.pop * .08); U.rect.value.set(1 - pw - 24 * k / innerWidth * 2, 1 - ph - 4 * k / innerHeight * 2, pw, ph); U.time.value = performance.now() / 1000 % 100; U.heat.value = this.heat; U.hurt.value = Math.max(this.hurt, (this.erode || 0) * .5 * Math.random()); U.show.value = this.show; U.dry.value = this.dry || 0;
    const ac = gl.autoClear; gl.autoClear = false; gl.setRenderTarget(null); gl.render(this.s2, this.c2); gl.autoClear = ac;
  }
}
