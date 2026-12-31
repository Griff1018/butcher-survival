// 横斩劈出去的剑气。不是一张贴图：一片有厚度的黑刃（十层撕裂的壳叠成，前缘合拢成一线红，破洞里透出底下的红），
// 贴地犁开一片沟，掀起碎砖和血，带飞地上的尸体，红光跟着扫过去；飞到头撕成丝散掉。颜色是设计者定的：黑刀光配红雾，不要紫色。
// 这里只管飞到哪、扫过谁、长什么样；伤害多少由 main.js 的 reap 决定。
import * as T from 'three';
import { V } from './rig.js';
import { noise, pool, surface } from './world.js';
import { inst, keep } from './props.js';
const POOL = 5, FOG = 130, CHIPS = 110, SHELLS = 10, BEND = .42, GONE = .28, R = (a, b) => a + Math.random() * (b - a);
const NOISE = 'float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}float fb(vec2 p){return n(p)*.5+n(p*2.1+3.7)*.28+n(p*4.6+9.1)*.15+n(p*9.7)*.07;}';
const premul = { transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor };
// 刃：position 是 (横向 -1..1, 尾到刃口 0..1)，l 是第几层壳。前缘正中最高、最靠前，两头压低往后收；身子往后下方拖到地面
const BLADE_V = `attribute float l;uniform float now,H,len,tilt,clk,z;uniform sampler2D nz;varying vec4 k;varying float mx;
void main(){float x=position.x,v=position.y,c=1.-x*x;vec3 F=vec3(x*now,.20+H*pow(c,.6),-${BEND}*now*x*x),B=F+vec3(-x*now*.10*c,0.,-len*(.35+.65*c));B.y=.08+.10*H*c;vec3 p=mix(B,F,v);p.y=mix(B.y,F.y,pow(v,1.5));
 float th=(.08+.40*pow(c,.7))*sin(3.1416*pow(v,.62))+(1.-v)*.42*c;p.y+=(l-.35)*th*min(1.,H);p.z-=l*.35*(1.-v)*c;
 float w=texture2D(nz,vec2(p.x*.05+z,v*.25-clk*.8)).r-.5;p.y+=w*(1.-v)*1.1*c*min(1.,H);p.y=max(p.y+tilt*p.x,.05);
 k=vec4(x,v,l,c);mx=p.x;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`;
const BLADE_F = `uniform float clk,z,die,born,ink;uniform sampler2D nz;varying vec4 k;varying float mx;
void main(){float v=k.y,l=k.z,c=k.w;float a=texture2D(nz,vec2(mx*.10+z+l*.07,v*.20-clk*.7)).r,b=texture2D(nz,vec2(mx*.20+l*.23,v*.11-clk*1.5+z)).b,f=texture2D(nz,vec2(mx*.47-l*.31,v*.09-clk*2.3)).a;
 float d=.42*a+.36*b+.22*f,need=mix(.70,.20,smoothstep(.0,.72,v))+abs(l-.4)*.13+die*.75+(1.-smoothstep(0.,.3,c))*.22;
 float m=smoothstep(need-.04,need+.07,d);m=max(m,smoothstep(.74,.88,v)*(1.-smoothstep(.0,.5,die)));m*=smoothstep(0.,.10,v)*smoothstep(0.,.05,c)*born;if(m<.01)discard;
 /*底下几层是烧红的，上面几层是黑壳：从破洞里看得到深处*/vec3 hot=vec3(.80,.022,.012)*b*b*1.6,o=mix(hot,vec3(.004,.001,.0015),smoothstep(.0,.26,l));
 o+=vec3(.070,.030,.034)*smoothstep(.56,.80,b)*l*(.3+v);/*黑壳上一丝丝的反光*/
 o+=vec3(.95,.030,.016)*m*(1.-m)*1.5*v;/*撕口发红*/
 float rim=smoothstep(.945,.985,v)*(1.-die)*smoothstep(.12,.85,c)*smoothstep(.30,.62,f+.35*c);/*正中最亮，往两头断开，不然像一根激光*/o+=vec3(2.7,.11,.06)*rim;
 if(ink>.5)o=mix(vec3(.55,.006,.010),vec3(.02,.001,.002),max(smoothstep(.0,.4,l),smoothstep(.8,.9,v)))+vec3(.5,.0,.01)*rim;
 gl_FragColor=vec4(o*m,m*.97);}`;
// 地上犁开的沟：一整片贴地，刃口过去的地方才显出来；先烧红，再冷成黑
const RIP_F = `uniform float go,half_,grow,sp,z,fade,ink;uniform sampler2D nz;varying vec2 m;
void main(){float now=half_*min(1.,.45+max(m.y,0.)/grow),u=m.x/now,c=1.-u*u;if(c<=0.)discard;float since=(go-${BEND}*now*u*u-m.y)/sp;if(since<0.)discard;
 vec2 q=vec2(m.x*.17+z,m.y*.016);float a=texture2D(nz,q).b,a2=texture2D(nz,q+vec2(.0045,0.)).b,b=texture2D(nz,vec2(m.x*.41+z,m.y*.030)).a,g=texture2D(nz,vec2(m.x*.09+z,m.y*.07)).g,s=texture2D(nz,m*.055+z).b;
 float ends=smoothstep(0.,.45,c)*smoothstep(.2,1.6,m.y),deep=smoothstep(.60,.72,a+(g-.5)*.34)*ends,thin=smoothstep(.66,.74,b+(g-.5)*.22)*ends*.75,cut=max(deep,thin),lip=clamp((a2-a)*9.,0.,1.)*smoothstep(.45,.62,a+(g-.5)*.34)*ends;
 float core=smoothstep(.70,.86,a+(g-.5)*.34+(b-.5)*.22)*ends,wet=smoothstep(.50,.66,s*.6+g*.4)*ends*.62,heat=exp(-since*2.6),al=max(cut*.94,wet)*fade;
 vec3 o=mix(vec3(.050,.002,.002)*wet,vec3(.004,.001,.001),cut)+vec3(.13,.050,.042)*lip*(1.-cut)+vec3(2.4,.10,.035)*heat*heat*core+vec3(.40,.014,.007)*heat*lip;
 if(ink>.5)o=mix(vec3(.45,.004,.008),vec3(.02,.001,.002),cut);if(al<.004)discard;gl_FragColor=vec4(o*fade,al);}`;
export class Wave {
  constructor(scene, world, gore) {
    this.world = world; this.gore = gore; this.list = []; this.ink = { value: 0 }; const grid = (W, H) => { const p = [], id = []; for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) p.push(i / W * 2 - 1, j / H, 0); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const a = j * (W + 1) + i; id.push(a, a + 1, a + W + 1, a + 1, a + W + 2, a + W + 1); } return [new T.Float32BufferAttribute(p, 3), id]; };
    const g = new T.InstancedBufferGeometry(), [gp, gi] = grid(56, 14); g.setAttribute('position', gp); g.setIndex(gi); g.setAttribute('l', new T.InstancedBufferAttribute(Float32Array.from({ length: SHELLS }, (_, i) => i / (SHELLS - 1)), 1)); g.instanceCount = SHELLS;
    const U = o => Object.fromEntries(Object.entries(o).map(([k, value]) => [k, { value }])), add = (geo, m, order) => { const o = new T.Mesh(geo, m); o.visible = false; o.frustumCulled = false; o.renderOrder = order; scene.add(o); return o; };
    this.arcs = Array.from({ length: POOL }, () => add(g, new T.ShaderMaterial({ ...premul, uniforms: { ...U({ now: 1, H: 1, len: 1, tilt: 0, clk: 0, z: 0, die: 0, born: 0 }), nz: noise, ink: this.ink }, vertexShader: BLADE_V, fragmentShader: BLADE_F }), 7));
    this.rips = Array.from({ length: POOL }, (_, i) => { const o = add(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, .5), new T.ShaderMaterial({ ...premul, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, uniforms: { ...U({ go: 0, half_: 1, grow: 7, sp: 40, z: 0, fade: 1 }), nz: noise, ink: this.ink }, vertexShader: 'varying vec2 m;void main(){m=vec2(position.x*length(modelMatrix[0].xyz),position.z*length(modelMatrix[2].xyz));gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: RIP_F }), 3); o.position.y = .010 + i * .0006; return o; }); this.scars = []; this.next = 0;
    // 碎砖
    { const c = new T.IcosahedronGeometry(1, 0), p = c.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + .35 * Math.sin(x * 5 + z * 7 + y * 3); p.setXYZ(i, x * k, y * k * .42, z * k * .8); } c.computeVertexNormals(); this.chips = inst(scene, c, surface('wall'), CHIPS); this.bits = []; this.bodies = [{ mesh: this.chips, inst: true }]; this.o = new T.Object3D(); }
    // 血雾：一团团朝着镜头的雾，刚被劈开时透着红光，带着剑气的惯性往前滚，越散越大、越淡
    const f = new T.InstancedBufferGeometry(); f.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); f.setIndex([0, 1, 2, 0, 2, 3]); this.a = new T.InstancedBufferAttribute(new Float32Array(FOG * 4), 4).setUsage(T.DynamicDrawUsage); this.b = new T.InstancedBufferAttribute(new Float32Array(FOG * 2), 2).setUsage(T.DynamicDrawUsage); f.setAttribute('a', this.a); f.setAttribute('b', this.b); f.instanceCount = 0;
    this.fog = add(f, new T.ShaderMaterial({ ...premul, uniforms: { ink: this.ink }, vertexShader: 'attribute vec4 a;attribute vec2 b;varying vec2 u;varying float t,z,nf,gy;void main(){u=position.xy;t=b.x;z=b.y*41.;vec4 p=viewMatrix*vec4(a.xyz,1.);vec2 e=u*a.w*vec2(1.35,.8)*(.5+1.*sqrt(t));p.xy+=e;gy=a.y+e.y;nf=smoothstep(1.6,4.2,-p.z);/*贴着镜头的淡掉，不挡路*/gl_Position=projectionMatrix*p;}',
      fragmentShader: `varying vec2 u;varying float t,z,nf,gy;uniform float ink;${NOISE}void main(){float r=length(u),e=fb(u*1.9+z+vec2(0.,t*.9)),d=fb(u*5.5+z*1.7-vec2(0.,t*1.4)),m=smoothstep(1.,.05,r+(.5-e)*1.2)*smoothstep(0.,.05,t)*(1.-t)*(1.-t)*nf*smoothstep(-.05,.45,gy);m=min(m*(.45+1.9*d*e),1.);float hot=exp(-t*7.);vec3 c=mix(vec3(.34,.012,.009),vec3(.055,.002,.003),smoothstep(.28,.70,e))+vec3(.55,.02,.01)*hot*smoothstep(.45,.80,d+e*.4);if(ink>.5)c=vec3(.33,.004,.006);if(m<.004)discard;gl_FragColor=vec4(c*m*.70,m*.58);}` }), 6); this.fog.visible = true; this.puffs = [];
  }
  clear() { this.list.length = this.puffs.length = this.scars.length = this.bits.length = 0; for (const m of [...this.arcs, ...this.rips]) m.visible = false; this.fog.geometry.instanceCount = 0; this.chips.visible = false; pool.glow.value.w = 0; }
  // o：{ x 起点, a 朝向, far 飞多远, half 半宽, big, tilt 刀光歪多少 }
  add(o) {
    if (this.list.length >= POOL) this.list.shift(); const w = { go: 0, v: o.big ? 38 : 34, grow: o.big ? 7 : 4, hit: new Set(), meat: new Set(), z: Math.random(), last: 0, shoved: 0, end: 0, H: o.big ? 1.45 : .8, len: o.big ? 3.6 : 1.7, ...o, x: o.x.clone(), d: V(Math.sin(o.a), 0, Math.cos(o.a)) }; this.list.push(w);
    if (o.big && o.x.y < .6) { const i = this.next = (this.next + 1) % POOL, m = this.rips[i]; this.scars = this.scars.filter(s => s.m !== m); this.scars.push({ m, w, t: 0 }); m.position.x = o.x.x; m.position.z = o.x.z; m.rotation.y = o.a; m.scale.set(o.half * 2, 1, o.far + 1); m.visible = true; const u = m.material.uniforms; u.half_.value = o.half; u.grow.value = w.grow; u.sp.value = w.v; u.z.value = w.z; u.go.value = 0; u.fade.value = 1; }
  }
  puff(x, y, z, s, life, vx, vy, vz) { if (this.puffs.length >= FOG) this.puffs.shift(); this.puffs.push({ x, y, z, s, t: 0, life, r: Math.random(), vx, vy, vz }); }
  chip(x, y, z, vx, vy, vz, s) { if (this.bits.length >= CHIPS) this.bits.shift(); this.bits.push({ x, y, z, vx, vy, vz, s, t: 0, life: R(1.6, 2.6), ax: V(R(-1, 1), R(-1, 1), R(-1, 1)).normalize(), a: R(0, 6), w: R(8, 22), fresh: true }); }
  // 扫中一只：雾从它身上炸开，顺着剑气往前拖
  burst(w, at) { for (let i = 0; i < 2; i++) this.puff(at.x, at.y + R(-.3, .4), at.z, R(.7, 1.1), R(.5, .8), w.d.x * R(9, 15), R(0, 1.5), w.d.z * R(9, 15)); }
  // sweep(w, 前沿, 上一帧的前沿)：由外面判断扫到谁
  update(dt, sweep) {
    let lit = null;
    for (const w of [...this.list]) {
      if (w.end > 0) { w.end += dt; w.go += w.v * .35 * Math.exp(-w.end * 9) * dt; if (w.end > GONE) this.list.splice(this.list.indexOf(w), 1); continue; } /* 到头了：继续滑一点，撕成丝散掉 */
      const was = w.go; w.go += w.v * dt; const c = { x: w.x.x + w.d.x * w.go, z: w.x.z + w.d.z * w.go }, k = { ...c }; this.world.confine(k, .3); const wall = Math.hypot(k.x - c.x, k.z - c.z) > .6; if (wall) w.far = Math.min(w.far, w.go); // 撞墙就停在墙上
      w.now = w.half * Math.min(1, .45 + w.go / w.grow); if (w.big) lit = w; sweep(w, w.go, was); const at = (u, s) => [w.x.x + w.d.x * s + w.d.z * u * w.now, w.x.z + w.d.z * s - w.d.x * u * w.now], front = (u, s) => s - BEND * w.now * u * u;
      for (; w.last < w.go; w.last += 1.1) { const n = w.big ? 5 : 1; for (let i = 0; i < n; i++) {
        const u = (i + Math.random()) / n * 2 - 1, s = front(u, w.last) - R(.2, 1.1); if (s < .6) continue; const [x, z] = at(u, s), out = u * 2.5, sx = w.d.z * out, sz = -w.d.x * out, f = R(5, 11); this.puff(x, w.x.y + R(.15, .8), z, (w.big ? 1.35 : .75) * R(.7, 1.3), R(.7, 1.35), w.d.x * f + sx, R(.2, 1.4), w.d.z * f + sz);
        if (!w.big || w.x.y > .6) continue; // 腾空放的够不着地
        this.gore.spray(V(x, .06, z), V(w.d.x * .7, 1, w.d.z * .7), 4, 8, .35); if (Math.random() < .55) this.chip(x, .05, z, w.d.x * R(4, 12) + sx, R(2.5, 7), w.d.z * R(4, 12) + sz, R(.025, .085)); } }
      if (w.big && w.go - w.shoved > 2.2) { w.shoved = w.go; for (const u of [-.6, 0, .6]) { const [x, z] = at(u, front(u, w.go) - 1.3); this.world.phys.blast({ x, z }, 2.8, 3); } } // 地上的尸体和挂着的肉被带起来
      if (w.go >= w.far) w.end = 1e-4;
    }
    this.arcs.forEach((m, i) => { const w = this.list[i]; m.visible = !!w; if (!w) return; m.position.set(w.x.x + w.d.x * w.go, w.x.y, w.x.z + w.d.z * w.go); m.rotation.y = w.a; const u = m.material.uniforms, up = Math.min(1, .45 + w.go / 3); u.now.value = w.now; u.H.value = w.H * up; u.len.value = Math.min(w.len, .5 + w.go * .8); u.tilt.value = w.tilt || 0; u.clk.value += dt; if (u.z.value !== w.z) { u.z.value = w.z; u.clk.value = 0; } u.die.value = w.end / GONE; u.born.value = Math.min(1, w.go / 1.2); });
    this.scars = this.scars.filter(s => { s.t += dt; const u = s.m.material.uniforms; u.go.value += dt * s.w.v; if (!s.stop && s.w.end > 0) s.stop = s.w.go; if (s.stop) s.m.scale.z = Math.min(s.m.scale.z, s.stop + .4); u.fade.value = Math.min(1, (9 - s.t) / 3); return (s.m.visible = s.t < 9); });
    const L = pool.glow.value; if (lit) L.set(lit.x.x + lit.d.x * (lit.go - .8), 1.4, lit.x.z + lit.d.z * (lit.go - .8), 2.6 * Math.min(1, lit.go / 2)); else L.w *= Math.exp(-dt * 9);
    this.puffs = this.puffs.filter(p => (p.t += dt) < p.life); this.puffs.forEach((p, i) => { const k = Math.exp(-p.t * 3.4); p.x += p.vx * k * dt; p.y += p.vy * k * dt; p.z += p.vz * k * dt; this.a.array.set([p.x, p.y, p.z, p.s], i * 4); this.b.array.set([p.t / p.life, p.r], i * 2); }); this.fog.geometry.instanceCount = this.puffs.length; this.a.needsUpdate = this.b.needsUpdate = true;
    const C = this.chips, o = this.o; C.visible = this.bits.length > 0; if (!C.visible) return; keep(C); C.instanceMatrix.array.fill(0); this.bits = this.bits.filter(b => (b.t += dt) < b.life); this.bits.forEach((b, i) => { b.vy -= 17 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.a += b.w * dt; if (b.y < b.s * .4 && b.vy < 0) { b.y = b.s * .4; b.vy *= -.32; b.vx *= .55; b.vz *= .55; b.w *= .45; } o.position.set(b.x, b.y, b.z); o.quaternion.setFromAxisAngle(b.ax, b.a); o.scale.setScalar(b.s * Math.min(1, (b.life - b.t) * 3)); o.updateMatrix(); C.setMatrixAt(i, o.matrix); if (b.fresh || b.i !== i) C.geometry.attributes.wasI.array.set(o.matrix.elements, i * 16); b.fresh = false; b.i = i; });
  }
}
