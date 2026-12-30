// 门：空地上凭空立着的一扇旧门，开着一条缝，里面什么都没有，只有手。它自己不会动，隔几秒从缝里推一只怪出来；砍碎才停。
import * as T from 'three';
import { surface } from './world.js';
import { GEO } from './foes.js';
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), POOL = 3, HANDS = 7;
const box = (x, y, z, w, h, d) => { const g = new T.BoxGeometry(w, h, d); g.translate(x, y, z); return g; };
const merge = L => { const p = [], n = [], u = [], ix = []; let at = 0; for (const g of L) { p.push(...g.attributes.position.array); n.push(...g.attributes.normal.array); u.push(...g.attributes.uv.array); for (const i of g.index.array) ix.push(i + at); at += g.attributes.position.count; } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(u, 2)); g.setIndex(ix); return g; };
export class Doors {
  constructor(scene) {
    const wood = surface('wood', { env: 1.3 }), iron = surface('iron'), W = 1.1, H = 2.35, frame = merge([box(-W / 2 - .07, H / 2, 0, .14, H + .1, .2), box(W / 2 + .07, H / 2, 0, .14, H + .1, .2), box(0, H + .1, 0, W + .34, .16, .24), box(0, .02, 0, W + .28, .05, .26)]);
    const planks = []; for (let i = 0; i < 5; i++) planks.push(box(.11 + i * .22, H / 2, (i % 2) * .008, .205, H - .06, .05)); for (const y of [.45, 1.25, 2.0]) planks.push(box(W / 2, y, .04, W - .06, .13, .035)); const leaf = merge(planks), knob = merge([box(W - .12, 1.08, .075, .05, .16, .02), box(W - .12, 1.08, .11, .035, .035, .07), box(.02, .45, .05, .1, .05, .03), box(.02, 2.0, .05, .1, .05, .03)]);
    this.black = new T.MeshBasicMaterial({ color: 0x000000, fog: false, side: T.DoubleSide }); this.free = []; this.all = []; const mesh = (g, m, par, sh = true) => { const o = new T.Mesh(g, m); o.castShadow = sh; o.receiveShadow = true; par.add(o); return o; };
    const arm = (() => { const a = GEO.armF(), b = GEO.hand(), p = [], n = [], ix = []; let at = 0; for (const g of [a, b]) { p.push(...g.attributes.position.array); n.push(...g.attributes.normal.array); for (const i of g.index.array) ix.push(i + at); at += g.attributes.position.count; } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); g.setIndex(ix); g.scale(1.25, 1.25, 1.25); return g; })();
    for (let i = 0; i < POOL; i++) { const G = new T.Group(); G.visible = false; scene.add(G); mesh(frame, wood, G); mesh(new T.PlaneGeometry(W, H).translate(0, H / 2, -.03), this.black, G, false); const L = new T.Group(); L.position.set(-W / 2, 0, .02); G.add(L); mesh(leaf, wood, L); mesh(knob, iron, L); const h = new T.InstancedMesh(arm, surface('doll'), HANDS); h.castShadow = true; h.frustumCulled = false; h.instanceMatrix.setUsage(T.DynamicDrawUsage); G.add(h); const d = { G, L, h, open: 0 }; this.all.push(d); this.free.push(d); }
    this.o = new T.Object3D();
  }
  take(e) { const d = this.free.pop(); if (!d) return null; d.G.visible = true; d.G.position.set(e.x.x, 0, e.x.z); d.G.rotation.y = e.face; d.open = 0; d.push = 0; d.rise = 0; return d; }
  give(d) { d.G.visible = false; if (!this.free.includes(d)) this.free.push(d); }
  pose(e, dt) {
    const d = e.door; d.rise = Math.min(1, d.rise + dt * 1.6); d.push = Math.max(0, d.push - dt * 1.3); const t = e.age, k = 1 - e.hp / e.hp0, j = e.jit * .06; d.open += (.30 + .9 * d.push + .12 * Math.sin(t * 1.3) * Math.sin(t * .47) - d.open) * (1 - Math.exp(-dt * 7)); d.G.position.set(e.x.x + (Math.random() - .5) * j, -2.4 * (1 - d.rise) ** 3, e.x.z + (Math.random() - .5) * j); d.G.rotation.z = .09 * k * Math.sin(e.slot * 2.1 + 1); d.L.rotation.y = -d.open; d.L.rotation.z = -.10 * k;
    // 手从缝里和门框边上探出来，摸、抓、扣住门板
    for (let i = 0; i < HANDS; i++) { const o = this.o, y = .35 + i * .27, w = t * (1.1 + .23 * i) + i * 2.4, out = .5 + .5 * Math.sin(w) * Math.sin(w * .37 + i); o.position.set(.42 - .10 * (i % 3) + .05 * Math.sin(w * .7), y + .07 * Math.sin(w * 1.3), -.34 + .42 * out + .25 * d.push); o.rotation.set(-1.5 + .35 * Math.sin(w * 1.7), .25 * Math.sin(w * .8), .5 * Math.sin(w * .6 + i)); o.updateMatrix(); d.h.setMatrixAt(i, o.matrix); } d.h.instanceMatrix.needsUpdate = true;
  }
}
