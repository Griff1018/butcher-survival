// 血身：「另一个你」从地上的血里叫起来的人。和她同一个身体、同一套动作，整个是湿的血，一刀就散回血里。
// 身体的网格只有一份，骨骼在显卡上算，所以六个一起上也不会拖慢。衣服和头发不做布料模拟，跟着骨头走、按速度往后拖。
// 还有吸血时从地上抽进她身体的血索（Cords）。
import { hand } from './touch.js';
import * as T from 'three';
import { Motion, ATTACKS } from './motion.js';
import { NAMES } from './rig.js';
import { CUT, STAR } from './fx.js';
import { AT, HALF } from './white.js';
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), rnd = (a, b) => a + Math.random() * (b - a), clamp = T.MathUtils.clamp, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), soft = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
export const MOST = 6; const RISE = .5, MELT = .26, READY = .38, ROWS = NAMES.length * 3;
const NOISE = 'float h3(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}';
// 湿的血：薄的边缘透出鲜红，厚的地方近黑；整个白房间都映在上面，所以有一道道白的反光，跟着往下淌的血纹走
const BLOOD = `${NOISE}vec3 blood(vec3 q,vec3 n,vec3 v,float clk){if(dot(n,v)<0.)n=-n;vec3 s=vec3(q.x*21.,q.y*6.+clk*1.5,q.z*21.);float a=n3(s)*.65+n3(s*2.3)*.35;vec3 g=vec3(n3(s+vec3(.35,0.,0.)),n3(s+vec3(0.,.35,0.)),n3(s+vec3(0.,0.,.35)))-n3(s);n=normalize(n-g*1.25);
 float f=1.-max(0.,dot(n,v)),up=n.y*.5+.5;vec3 c=mix(vec3(.17,.0016,.003),vec3(.74,.011,.013),clamp(.18+.62*a*up+.55*f*f,0.,1.));vec3 r=reflect(-v,n);float sp=smoothstep(.90,.985,dot(r,normalize(vec3(.35,.86,.3))))+.55*smoothstep(.93,.99,dot(r,normalize(vec3(-.7,.45,-.5))));return c+vec3(1.9)*(.26*pow(f,5.)+.34*sp*smoothstep(.42,.72,a));}`;
const BODY = `attribute vec4 bi,bw;attribute float loose;uniform vec4 bones[${ROWS}],old[${ROWS}];uniform vec3 lag;uniform float up,clk,z;${NOISE}
#define POSE(B,q) (row(B,bi.x,q)*bw.x+row(B,bi.y,q)*bw.y+row(B,bi.z,q)*bw.z+row(B,bi.w,q)*bw.w)
#define row(B,i,q) vec3(dot(B[int(i+.5)*3],q),dot(B[int(i+.5)*3+1],q),dot(B[int(i+.5)*3+2],q))
/*没站起来的时候是一滩：矮、摊开、鼓着包；站起来以后表面还一直在淌*/
vec3 melt(vec3 p){p+=lag*loose;float k=1.-up,e=n3(vec3(p.x*7.+z,p.y*4.+clk*1.7,p.z*7.));p.xz*=1.+k*(.5+2.2*e)*(1.-.35*p.y);p.y=p.y*up*(1.-k*.5*e)+k*.05*e;p.y-=.05*loose*e*(1.+3.*k);return p;}`;
export class Brood {
  // o：{ scene, her, turns, foes, fx, gore, white, puppet, play, hurt, feast }
  constructor(o) {
    Object.assign(this, o); const g = this.her.still(); this.bodies = []; this.clk = 0;
    this.all = Array.from({ length: MOST }, (_, i) => {
      const her = this.her.ghost(), W = new Float32Array(ROWS * 4), U = { bones: { value: her.M }, old: { value: W }, lag: { value: V() }, up: { value: 0 }, clk: { value: 0 }, z: { value: i * 7.3 } }, was = new T.Matrix4();
      const mesh = new T.Mesh(g, new T.ShaderMaterial({ side: T.DoubleSide, uniforms: U, vertexShader: BODY + 'varying vec3 q,w,n;void main(){vec3 p=melt(POSE(bones,vec4(position,1.)));q=position;n=mat3(modelMatrix)*POSE(bones,vec4(normal,0.));vec4 a=modelMatrix*vec4(p,1.);w=a.xyz;gl_Position=projectionMatrix*viewMatrix*a;}', fragmentShader: `uniform float clk;varying vec3 q,w,n;${BLOOD}void main(){gl_FragColor=vec4(blood(q,normalize(n),normalize(cameraPosition-w),clk),1.);}` })); mesh.frustumCulled = false; mesh.visible = false; this.scene.add(mesh);
      // 动态模糊要的那一遍：这一帧和上一帧的骨头各一套
      const vel = new T.ShaderMaterial({ side: T.DoubleSide, uniforms: { ...U, vp: { value: null }, was: { value: null }, wasM: { value: was }, d: { value: null }, k: { value: 1 } }, vertexShader: BODY + 'uniform mat4 vp,was,wasM;varying vec4 a,b;void main(){vec4 q=vec4(position,1.);a=vp*modelMatrix*vec4(melt(POSE(bones,q)),1.);b=was*wasM*vec4(melt(POSE(' + (hand.on ? 'bones' : 'old') /* 两套骨骼要 261 组顶点参数，不少安卓机只给 256 */ + ',q)),1.);gl_Position=a;}', fragmentShader: 'varying vec4 a,b;uniform sampler2D d;uniform float k;void main(){vec2 u=a.xy/a.w*.5+.5;float z=a.z/a.w*.5+.5;if(z>texture2D(d,u).r+.0006)discard;gl_FragColor=vec4((u-(b.xy/b.w*.5+.5))*k,z,1.);}' });
      this.bodies.push({ mesh, was, vel }); const c = { i, her, W, U, mesh, was, motion: new Motion(her, this.turns), x: V(), v: V(), pv: V(), acc: V(), face: 0, st: 'off', t: 0, n: 0 };
      c.e = this.puppet({ name: '血身', r: .4, onDie: (e, d) => this.burst(c, d) }); c.e.onparry = () => this.burst(c, V(-Math.sin(c.face), 0, -Math.cos(c.face))); c.e.glint = c; return c;
    });
    this.cords = new Cords(this.scene);
  }
  get live() { return this.all.filter(c => c.st !== 'off' && c.st !== 'melt'); }
  drop(c) { const L = this.foes.list, i = L.indexOf(c.e); if (i >= 0) L.splice(i, 1); }
  clear() { for (const c of this.all) { this.drop(c); c.st = 'off'; c.mesh.visible = false; } this.cords.reset(); }
  // guard：挡在她和玩家中间，不主动追
  call(x, z, guard = false) {
    const c = this.all.find(c => c.st === 'off'); if (!c) return null; const m = HALF - 1; c.x.set(clamp(x, AT[0] - m, AT[0] + m), 0, clamp(z, AT[1] - m, AT[1] + m)); c.v.set(0, 0, 0); c.pv.set(0, 0, 0); c.acc.set(0, 0, 0); c.st = 'rise'; c.t = 0; c.cool = rnd(0, .5); c.guard = guard; c.side = rnd(-1, 1); c.atk = null; c.fresh = true; c.U.z.value = rnd(0, 40); Object.assign(c.e, { hp: .01, hp0: .01, soak: 1, st: 'run', poise: 1e9 }); c.e.x.copy(c.x); this.foes.list.push(c.e); this.white.splash(V(c.x.x, .1, c.x.z), V(0, .5, 0), 8, 4, .25); this.play('gush', .5); return c;
  }
  // 散掉：整个泼回地上
  burst(c, d) { if (c.st === 'off' || c.st === 'melt') return; this.drop(c); c.st = 'melt'; c.t = 0; c.v.set(d.x * 7, 0, d.z * 7); c.atk = null; const at = V(c.x.x, 1.1, c.x.z); this.white.splash(at, V(d.x, .25, d.z), 26, 11, .5); this.gore.spray(at, V(d.x * .8, .5, d.z * .8), 46, 9, .7); this.play('gush', .9); this.feast(c.e); }
  // 替她挨刀：整个人扑到她和玩家中间，迎着刀炸开
  block(c, boss, P, d) { const x = P.x - boss.x, z = P.z - boss.z, l = Math.hypot(x, z) || 1, r = Math.min(.95, l * .5); c.x.set(boss.x + x / l * r, 0, boss.z + z / l * r); c.face = Math.atan2(x, z); const at = V(c.x.x, 1.2, c.x.z); this.fx.add(CUT, at, 2.2, .16, V(z / l, .35, -x / l)); this.fx.add(STAR, at, 1.2, .12); for (const s of [1, -1]) this.white.splash(at, V(z / l * s, .35, -x / l * s), 34, 11, .6); this.play('lop', 1); this.burst(c, V(x / l * .25, 0, z / l * .25)); }
  // 离她最近、已经站起来的那个
  shield(x) { return this.live.filter(c => c.st !== 'rise' && c.x.distanceTo(x) < 3.4).sort((a, b) => a.x.distanceTo(x) - b.x.distanceTo(x))[0]; }
  scatter() { for (const c of this.live) this.burst(c, V(rnd(-1, 1), 0, rnd(-1, 1)).normalize()); }
  update(dt, P, boss) {
    this.clk += dt; this.cords.update(dt, this.clk); const L = this.live; let busy = L.filter(c => c.st === 'ready' || c.st === 'cut').length;
    for (const c of this.all) {
      if (c.st === 'off') continue; c.t += dt; const dx = P.x.x - c.x.x, dz = P.x.z - c.x.z, d = Math.hypot(dx, dz) || 1, to = Math.atan2(dx, dz); let speed = 0, dir = to, turn = 11, up = 1;
      if (c.st === 'rise') { up = soft(c.t / RISE); if (c.t > RISE) { c.st = 'run'; c.t = 0; } }
      else if (c.st === 'melt') { up = 1 - soft(c.t / MELT); turn = 0; if (c.t > MELT) { c.st = 'off'; c.mesh.visible = false; continue; } }
      else if (P.dead) speed = 0;
      else if (c.st === 'run') {
        c.cool -= dt; let gx = dx, gz = dz; if (c.guard && d > 2.4) { const a = Math.atan2(P.x.x - boss.x, P.x.z - boss.z) + c.side * .75; gx = boss.x + Math.sin(a) * 2.5 - c.x.x; gz = boss.z + Math.cos(a) * 2.5 - c.x.z; }
        const g = Math.hypot(gx, gz); dir = Math.atan2(gx, gz); speed = c.guard && d > 2.4 ? Math.min(9, g * 5) : d > 1.7 ? 9.5 : 0;
        if (d < 2.5 && c.cool <= 0 && busy < 2) { busy++; c.st = 'ready'; c.t = 0; this.play('tell'); this.fx.add(STAR, c.motion.tip.clone().applyMatrix4(c.mesh.matrixWorld), 1.0, .17); }
      } else if (c.st === 'ready') { if (c.t > READY) { c.st = 'cut'; c.t = 0; c.atk = { id: Math.random() * 3 | 0, t: 0, n: ++c.n, done: false }; this.play('swing'); } }
      else if (c.st === 'cut') { const a = c.atk, A = ATTACKS[a.id]; turn = 4; speed = a.done ? 0 : d > 1.4 ? 7 : 0; a.t += dt * .75; if (!a.done && a.t >= A.hit) { a.done = true; const f = V(Math.cos(c.face), .1, -Math.sin(c.face)); this.fx.add(CUT, V(c.x.x + Math.sin(c.face) * 1.2, 1.15, c.x.z + Math.cos(c.face) * 1.2), 1.2, .13, f); if (d < 2.35 && P.x.y < 1.7 && Math.abs(wrap(to - c.face)) < 1.1) this.hurt(9, V(dx / d, 0, dz / d), c.e); if (c.st !== 'cut') continue; } if (a.t >= A.dur) { c.atk = null; c.st = 'run'; c.t = 0; c.cool = rnd(.7, 1.5); } }
      if (dt > 0) {
        const g = 1 - Math.exp(-dt * (c.st === 'melt' ? 4 : 10)); c.v.x += (Math.sin(dir) * speed - c.v.x) * g; c.v.z += (Math.cos(dir) * speed - c.v.z) * g; c.x.addScaledVector(c.v, dt); c.face += wrap(to - c.face) * (1 - Math.exp(-dt * turn));
        if (c.st !== 'melt') for (const [q, r] of [[P.x, .8], [boss, .95], ...L.filter(o => o !== c).map(o => [o.x, .95])]) { const x = c.x.x - q.x, z = c.x.z - q.z, l = Math.hypot(x, z) || 1; if (l < r) { c.x.x += x / l * (r - l) * .6; c.x.z += z / l * (r - l) * .6; } } const m = HALF - .45; c.x.x = clamp(c.x.x, AT[0] - m, AT[0] + m); c.x.z = clamp(c.x.z, AT[1] - m, AT[1] + m);
      }
      this.body(c, dt, up);
    }
  }
  body(c, dt, up) {
    const s = Math.sin(c.face), k = Math.cos(c.face), loc = v => V(v.x * k - v.z * s, 0, v.x * s + v.z * k), sp = Math.hypot(c.v.x, c.v.z); if (dt > 1e-5) c.acc.lerp(loc(c.v.clone().sub(c.pv).divideScalar(dt)), 1 - Math.exp(-dt * 20)); c.pv.copy(c.v); c.W.set(c.her.M);
    c.motion.update(dt, { at: c.x, face: c.face, speed: sp, dir: sp > .6 ? wrap(Math.atan2(c.v.x, c.v.z) - c.face) : 0, acc: c.acc, attack: c.atk || (c.st === 'ready' ? { id: 1, t: 0, n: 1e6 + c.n } : null), air: null, slam: false, land: null, skid: null, dash: null, hone: false, aim: false, guard: null, carve: null, mad: 1, look: 0 });
    c.her.matrices(); c.mesh.position.copy(c.x); c.mesh.rotation.y = c.face + c.motion.spin; c.mesh.updateMatrixWorld(true); c.mesh.visible = true; if (c.fresh) { c.fresh = false; c.W.set(c.her.M); c.was.copy(c.mesh.matrixWorld); }
    c.U.up.value = Math.max(.001, up); c.U.clk.value = this.clk; const l = loc(c.v).multiplyScalar(-.035); c.U.lag.value.set(clamp(l.x, -.3, .3), Math.min(.12, sp * .012), clamp(l.z, -.3, .3)); c.e.x.copy(c.x); c.e.face = c.face; c.e.flash = 0; for (const q of c.e.M) q.makeTranslation(c.x.x, 1, c.x.z);
  }
}
// 血索：从地上的血里抽起来，一鼓一鼓地往她身体里送。她被砍中时全部断掉、落回去
const N = 9, SIDE = 9, LONG = 34;
class Cords {
  constructor(scene) {
    const g = new T.InstancedBufferGeometry(), p = [], id = []; for (let j = 0; j <= LONG; j++) for (let i = 0; i < SIDE; i++) p.push(i / SIDE * Math.PI * 2, j / LONG, 0); for (let j = 0; j < LONG; j++) for (let i = 0; i < SIDE; i++) { const a = j * SIDE + i, b = j * SIDE + (i + 1) % SIDE; id.push(a, b, a + SIDE, b, b + SIDE, a + SIDE); } g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(id); this.a = new T.InstancedBufferAttribute(new Float32Array(N * 4), 4); g.setAttribute('a', this.a); g.instanceCount = N; this.U = { top: { value: V() }, go: { value: 0 }, clk: { value: 0 }, fat: { value: .7 } };
    this.m = new T.Mesh(g, new T.ShaderMaterial({ side: T.DoubleSide, uniforms: this.U, vertexShader: `attribute vec4 a;uniform vec3 top;uniform float go,clk,fat;varying vec3 q,w,n;
vec3 at(float t){vec2 o=a.xy-top.xz;vec3 A=vec3(a.x,0.,a.y),B=A+vec3(-o.x*.10,.5+a.w*.9,-o.y*.10),D=top+vec3(sin(a.w*50.)*.05,-.12+a.w*.3,cos(a.w*50.)*.05),C=D+vec3(o.x*.42,.35-a.w*.8,o.y*.42);float s=1.-t;vec3 p=A*s*s*s+B*3.*s*s*t+C*3.*s*t*t+D*t*t*t;p+=vec3(sin(t*9.-clk*3.+a.w*40.),sin(t*7.+clk*2.3+a.w*20.)*.6,cos(t*8.-clk*2.6+a.w*30.))*.07*sin(t*3.1416);return p;}
void main(){float g=smoothstep(a.w*.35,.65+a.w*.35,go),t=position.y*g;vec3 c=at(t),d=normalize(at(t+.01)-c),e=normalize(cross(d,vec3(.13,.2,1.))),f=cross(d,e);n=e*cos(position.x)+f*sin(position.x);
 /*鼓包一直往上走，像在吞；根部摊开，断头收尖*/float r=a.z*fat*(.55+.75*pow(.5+.5*sin(t*17.-clk*10.+a.w*30.),3.))+.16*exp(-t*24.);r*=smoothstep(1.,.9,position.y)*.75+.25;r*=smoothstep(0.,.08,g);vec3 p=c+n*r;p.y=max(p.y,.004);w=p;q=vec3(position.x*.05,-t*1.6,a.w*9.);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`, fragmentShader: `uniform float clk;varying vec3 q,w,n;${BLOOD}void main(){gl_FragColor=vec4(blood(q,normalize(n),normalize(cameraPosition-w),clk*2.),1.);}` })); this.m.frustumCulled = false; this.m.visible = false; scene.add(this.m); this.on = false; this.go = 0;
  }
  reset() { this.on = false; this.go = 0; this.m.visible = false; }
  plant(x, z) { for (let i = 0; i < N; i++) { const a = (i + rnd(-.3, .3)) / N * 6.283, r = rnd(1.6, 3.6); this.a.array.set([x + Math.sin(a) * r, z + Math.cos(a) * r, rnd(.045, .085), Math.random()], i * 4); } this.a.needsUpdate = true; }
  update(dt, clk) { this.go = clamp(this.go + dt * (this.on ? 1.9 : -5), 0, 1); this.m.visible = this.go > .01; this.U.go.value = this.go; this.U.clk.value = clk; }
}
