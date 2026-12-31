// 枪里打出去的东西：一股拉长的血浆、一团团黏糊的骨髓、劈裂的碎骨。火光只是陪衬，主角是这三样。
// 伤害在 gun.js 逐颗判定，这里只管看得见的那部分：喷得快、很快慢下来，撞墙就滑落，骨髓和碎骨会在地上躺一会儿。
import * as T from 'three';
import { limb, weld } from './gun.js';
import { inst, keep } from './props.js';
import { V } from './rig.js';
const R = (a, b) => a + Math.random() * (b - a), Z = V(0, 0, 1), lump = (sx, k, w = 12) => { const g = new T.SphereGeometry(1, w, 8), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = 1 + k * Math.sin(x * 4 + z * 3) + k * .7 * Math.sin(y * 6 + z * 5); p.setXYZ(i, x * r * sx, y * r * sx, z * r); } g.computeVertexNormals(); return g; };
const KIND = { // 几个、多大、多快、散多开、阻力、躺多久
  blood: { n: 34, s: [.040, .105], v: [11, 34], spread: .15, drag: 3.2, rest: 0, max: 80 },
  marrow: { n: 14, s: [.045, .085], v: [11, 25], spread: .13, drag: 2.4, rest: 3.5, max: 60 },
  bone: { n: 16, s: [1.2, 2.3], v: [13, 29], spread: .17, drag: 1.6, rest: 3.5, max: 70 },
};
export class Shot {
  constructor(scene, world, gore) {
    this.scene = scene; this.world = world; this.gore = gore; this.o = new T.Object3D(); this.q = new T.Quaternion(); const wet = (color, glow, rough) => new T.MeshStandardMaterial({ color, emissive: glow, roughness: rough, metalness: 0 });
    const chip = weld([limb([[0, 0, -.09], [.012, .006, 0], [.004, -.004, .10]], t => .017 * (1 - .85 * t * t), 7, 5, .22), limb([[.010, .010, -.05], [.030, .016, .02]], t => .009 * (1 - .9 * t), 4, 4)]);
    this.set = { blood: inst(scene, lump(.62, .10), wet(0x8a0606, 0x5c0503, .06), KIND.blood.max), marrow: inst(scene, lump(.85, .20), wet(0xe0a07c, 0x8a4a34, .25), KIND.marrow.max), bone: inst(scene, chip, wet(0xe8dcc4, 0x8c8068, .5), KIND.bone.max) }; for (const k in this.set) { this.set[k].castShadow = false; if (k !== 'bone') this.set[k].instanceColor = null; } this.bodies = Object.values(this.set).map(mesh => ({ mesh, inst: true })); this.live = { blood: [], marrow: [], bone: [] };
  }
  // 独头弹飞过的那条线：中间一道骨白，外面拧着血，很快散掉
  bolt(a, b) {
    if (!this.ray) { this.ray = new T.Mesh(new T.PlaneGeometry(2, 1).translate(0, .5, 0), new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, uniforms: { a: { value: V() }, b: { value: V() }, t: { value: 1 } }, vertexShader: 'uniform vec3 a,b;uniform float t;varying vec2 u;varying float l;void main(){u=vec2(position.x,position.y);l=distance(a,b);vec4 p=viewMatrix*vec4(a,1.),q=viewMatrix*vec4(b,1.),m=mix(p,q,position.y);vec3 d=normalize(q.xyz-p.xyz),e=normalize(cross(d,normalize(m.xyz)));m.xyz+=e*position.x*(.10+.22*t);gl_Position=projectionMatrix*m;}', fragmentShader: `uniform float t;varying vec2 u;varying float l;float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
void main(){float s=u.y*l,q=1.-t,w=.45*sin(s*2.6-t*9.),e=n(vec2(s*2.4,u.x*2.+t*3.));float core=smoothstep(.30,.0,abs(u.x))*q*q*q,tw=smoothstep(.42,.0,abs(u.x-w)+(e-.5)*.5)+smoothstep(.42,.0,abs(u.x+w)+(e-.5)*.5),m=min(1.,tw)*smoothstep(.0,.45,e+q*.7-.25)*smoothstep(1.,.5,t)*smoothstep(0.,.03,u.y);gl_FragColor=vec4(vec3(.42,.012,.009)*(.5+e)*m+vec3(3.2,2.5,1.9)*core,m*.85);}` })); this.ray.frustumCulled = false; this.ray.renderOrder = 6; this.scene.add(this.ray); }
    const U = this.ray.material.uniforms; U.a.value.copy(a); U.b.value.copy(b); U.t.value = 0; this.ray.visible = true; for (let i = 0, n = Math.min(14, a.distanceTo(b) * 1.2 | 0); i < n; i++) this.gore.spray(V().lerpVectors(a, b, i / n), V(0, .2, 0), 5, 3, .8);
  }
  clear() { if (this.ray) this.ray.visible = false; for (const k in this.live) { this.live[k].length = 0; this.set[k].visible = false; } }
  // vel：开枪的人自己的速度，喷出去的东西带着它，跑着、滑着开枪也不会被自己追上
  fire(x, d, big = 1, vel = null) {
    for (const k in KIND) { const K = KIND[k], L = this.live[k]; for (let i = 0; i < K.n * big; i++) { if (L.length >= K.max) L.shift(); const u = i / K.n, a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * K.spread, w = V(d.z, 0, -d.x), v = V(d.x + w.x * Math.cos(a) * r, d.y + Math.sin(a) * r * .8 + .03, d.z + w.z * Math.cos(a) * r).multiplyScalar(K.v[0] + (K.v[1] - K.v[0]) * (k === 'blood' ? u : Math.random())); if (vel) { v.x += vel.x * .8; v.z += vel.z * .8; } L.push({ x: V(x.x, x.y, x.z).addScaledVector(d, R(0, .35)), v, s: R(...K.s), t: 0, q: new T.Quaternion().setFromEuler(new T.Euler(R(0, 6), R(0, 6), 0)), ax: V(R(-1, 1), R(-1, 1), R(-1, 1)).normalize(), w: R(12, 30), lie: 0, fresh: true, drip: 0 }); } }
  }
  update(dt) {
    if (this.ray?.visible && (this.ray.material.uniforms.t.value += dt / .42) >= 1) this.ray.visible = false;
    const o = this.o; for (const k in KIND) {
      const K = KIND[k], M = this.set[k]; let L = this.live[k]; if (!L.length) { M.visible = false; continue; } M.visible = true; keep(M); M.instanceMatrix.array.fill(0);
      L = this.live[k] = L.filter(p => { p.t += dt; return p.lie ? (p.lie += dt) < K.rest : p.t < 2; });
      L.forEach((p, i) => {
        if (!p.lie) { const f = Math.exp(-dt * K.drag); p.v.multiplyScalar(f); p.v.y -= 15 * dt; p.x.addScaledVector(p.v, dt); const c = { x: p.x.x, z: p.x.z }; this.world.confine(c, .06); if (Math.hypot(c.x - p.x.x, c.z - p.x.z) > .01) { p.x.x = c.x; p.x.z = c.z; p.v.x *= -.08; p.v.z *= -.08; }
          if (k !== 'bone' && (p.drip -= dt) <= 0 && p.t < .45) { p.drip = .05; this.gore.spray(p.x, V(p.v.x * .02, -.1, p.v.z * .02), 1, 3, .4); }
          if (p.x.y < .02) { p.x.y = .02; if (k !== 'bone' || Math.random() < .3) this.gore.mark(p.x.x, p.x.z, k === 'blood' ? p.s * R(3, 6) : .12, p.v.x, p.v.z); if (k === 'blood') { p.t = 9; return; } if (p.v.y < -3) { p.v.y *= -.3; p.v.x *= .5; p.v.z *= .5; p.w *= .4; } else p.lie = 1e-3; } }
        const sp = p.v.length(), l = p.lie ? 1 : 1 + Math.min(k === 'blood' ? 5 : k === 'marrow' ? 1.3 : .9, sp * (k === 'blood' ? .16 : .045)); o.position.copy(p.x); /* 越快拉得越长 */
        if (!p.lie && sp > 7) { o.quaternion.setFromUnitVectors(Z, o.scale.copy(p.v).divideScalar(sp)); p.q.copy(o.quaternion); } else { if (!p.lie) p.q.premultiply(this.q.setFromAxisAngle(p.ax, p.w * dt)); o.quaternion.copy(p.q); }
        const e = p.s * (p.lie ? Math.min(1, (K.rest - p.lie) * 2) : 1), n = 1 / Math.sqrt(l); o.scale.set(e * n, e * n, e * l); o.updateMatrix(); M.setMatrixAt(i, o.matrix); if (p.fresh || p.i !== i) M.geometry.attributes.wasI.array.set(o.matrix.elements, i * 16); p.fresh = false; p.i = i;
      });
      this.live[k] = L.filter(p => p.t < 9);
    }
  }
}
