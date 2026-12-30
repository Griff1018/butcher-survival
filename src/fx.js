// 命中特效：刀口、爆闪、血幕、冲击环、地面预警。全部在一个实例化网格里，一次绘制。
import * as T from 'three';
export const CUT = 0, STAR = 1, RING = 2, WARN = 3, SHEET = 4, BEACON = 5, MIST = 6, FIRE = 7, N = 96;
export class Fx {
  constructor(scene) {
    const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const A = n => { const a = new T.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(T.DynamicDrawUsage); g.setAttribute(n, a); return a; }; this.a = A('a'); this.b = A('b'); this.c = A('c'); g.instanceCount = 0; this.list = []; this.g = g;
    const m = new T.ShaderMaterial({ uniforms: { ink: this.ink = { value: 0 } }, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, vertexShader: `attribute vec4 a,b,c;varying vec2 u;varying vec3 k;varying float nf,vi;void main(){nf=1.;vi=c.w;u=position.xy;k=c.xyz;float s=a.w,t=c.x;vec4 p;
 if(c.y>6.5){p=viewMatrix*vec4(a.xyz,1.);vec2 d=(mat3(viewMatrix)*b.xyz).xy;float l=length(d);d=l>.05?d/l:vec2(0,1);vec2 e=vec2(-d.y,d.x);nf=2.+smoothstep(.45,.9,l);p.xy+=nf>2.5?d*(u.x*.5+.36)*s+e*u.y*s*.42:u*s*.46*(.75+.5*sqrt(t));p.z+=.12;}
 else if(c.y>4.5&&c.y<5.5){p=viewMatrix*vec4(a.xyz+vec3(0.,(u.y*.5+.5)*s,0.),1.);p.x+=u.x*.22;}
 else if(c.y>1.5&&c.y<3.5){p=viewMatrix*vec4(a.xyz+vec3(u.x,0.,u.y)*s,1.);}
 else{p=viewMatrix*vec4(a.xyz,1.);vec2 d=(mat3(viewMatrix)*b.xyz).xy;d=length(d)>.05?normalize(d):vec2(1,0);vec2 e=vec2(-d.y,d.x);if(c.y<.5)p.xy+=d*u.x*s*(.55+.6*t)+e*(u.y*.075*(1.-t)+.10*(1.-u.x*u.x))*s;else if(c.y<1.5)p.xy+=u*s*(.7+.5*t);else if(c.y>5.5)p.xy+=(u*(.45+.75*sqrt(t))+d*t*.5)*s;else p.xy+=d*(u.x+.75)*s*(.35+.75*sqrt(t))+e*u.y*s*(.3+.45*t);p.z+=.35;if(c.y>3.5)nf=smoothstep(1.4,3.8,-p.z);/*贴着镜头的血淡掉，不挡路*/}
 gl_Position=projectionMatrix*p;}`, fragmentShader: `uniform float ink;varying vec2 u;varying vec3 k;varying float nf,vi;float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
float fb(vec2 p){return n(p)*.5+n(p*2.1+3.7)*.28+n(p*4.6+9.1)*.15+n(p*9.7)*.07;}
void main(){float t=k.x,r=length(u),q=1.-t,z=k.z*37.;vec4 o=vec4(0);
 if(k.y<.5){ /*刀口：一道湿的裂口，钢面只反一下光*/ float w=1.-u.x*u.x,d=abs(u.y)/max(w,.001),e=fb(vec2(u.x*5.+z,u.y*1.5));float m=smoothstep(1.,.25,d+e*.7)*smoothstep(1.,.3,t+e*.3);float g=smoothstep(.16,.0,d)*w*smoothstep(.35,0.,t);o=vec4(mix(vec3(.09,.002,.003),vec3(.34,.012,.01),e)*m+vec3(1.5,1.3,1.15)*g,m*.92);}
 else if(k.y<1.5){ /*金属相击：一小团热光，火星另外由粒子出*/ float e=exp(-r*r*9.);o=vec4(vec3(2.6,1.25,.42)*e*q*q*q,0.);}
 else if(k.y<2.5){ /*砸地：贴地翻开的尘土*/ float a=atan(u.y,u.x),e=fb(vec2(a*2.6+z,r*3.-t*1.6)),c=.12+.8*sqrt(t);float m=smoothstep(.30,.0,abs(r-c)-.10*e)*smoothstep(.25,.75,e+.25*q)*q*smoothstep(1.,.85,r);o=vec4(vec3(.105,.062,.052)*(.5+e)*m,m*.62);}
 else if(k.y<3.5){if(r>1.)discard;float e=smoothstep(.05,0.,abs(r-.97)),f=step(r,t)*.35+smoothstep(.04,0.,abs(r-t)),g=.55+.9*fb(u*6.+z);o=vec4(vec3(1.7,.07,.03)*(e+f*.6)*g,0.);}
 else if(k.y<4.5){ /*血幕：甩出去的一片，边走边撕成丝和珠，湿的地方有反光*/ vec2 p=vec2(u.x*.5+.5,u.y);float w=.10+.75*p.x,y=p.y/w;vec2 f=vec2(p.x*2.2-t*1.4+z,y*2.6);float a=fb(f),b=n(vec2(p.x*2.4-t*1.8+z,y*11.)),c=n(vec2(p.x*17.-t*7.,y*15.+z));float m=a*.5+b*.34+c*.16-.22-t*.42-.26*y*y-.20*p.x;float al=smoothstep(.0,.05,m)*step(abs(y),1.);float th=smoothstep(.0,.28,m),nx=fb(f+vec2(.03,0.))-a,ny=fb(f+vec2(0.,.05))-a,sp=pow(clamp(1.-length(vec2(nx,ny)-vec2(.015,.02))*22.,0.,1.),8.);o=vec4(mix(vec3(.21,.010,.008),vec3(.035,.001,.002),th)+vec3(.55,.33,.30)*sp*th*.5,1.)*al*mix(.7,.97,th)*smoothstep(1.,.7,t);}
 else if(k.y<5.5){float h=u.y*.5+.5,e=fb(vec2(u.x*2.+z,h*3.-t*9000.));o=vec4(vec3(1.5,.16,.08)*exp(-u.x*u.x*7.)*(1.-h)*(1.-h)*(.35+e),0.);}
 else if(k.y>6.5){ /*枪口焰：中间白热，外面撕开的橙红火舌，边上卷着黑烟*/ if(nf<2.5){/*枪口朝里：正对着看见的是炸开的一朵，几道长短不一的火舌*/ float an=atan(u.y,u.x),ray=pow(abs(cos(an*2.5+z)),5.)*.55+n(vec2(cos(an),sin(an))*3.+z)*.42,m=1.-r/(.26+ray*(.75+.35*q))-(fb(u*4.+z-t*2.)-.5)*.7,fl=smoothstep(.0,.25,m),hot=smoothstep(.2,.7,m+.35*q-.2);vec3 c=mix(vec3(1.6,.16,.02),vec3(6.,3.,.95),hot);c=mix(c,vec3(.03,.012,.01),smoothstep(.5,1.,t));o=vec4(c*fl*q+vec3(1.,.42,.14)*exp(-r*r*5.)*q*1.6,fl*.8*q);o*=smoothstep(1.,.8,r);}else{float x=u.x*.5+.5,w=.16+.62*pow(x,.65)*(1.-.35*x),e=fb(vec2(x*4.-t*5.+z,u.y*4.+z)),y=abs(u.y)/w;float m=1.-y-e*(.35+1.1*x)-x*x*.55-t*.45+.42,hot=smoothstep(.25,.75,m)*q,fl=smoothstep(.0,.22,m);float b=exp(-dot(vec2(x*2.6-.35,u.y*1.7),vec2(x*2.6-.35,u.y*1.7))*7.)*q;vec3 c=mix(vec3(1.5,.12,.015),vec3(5.,2.3,.62),hot)+vec3(1.,.5,.2)*b*4.;c=mix(c,vec3(.03,.012,.01),smoothstep(.45,1.,t));o=vec4(c*fl*q+vec3(1.,.5,.2)*b*2.,fl*.85*q);}}
 else{ /*血雾*/ float e=fb(u*2.1+z+vec2(0.,t*.5)),m=smoothstep(1.,.1,r+(.5-e)*.9)*smoothstep(.0,.08,t)*q*q;o=vec4(vec3(.16,.007,.007)*(.45+e)*m,m*.6)*.6;}
 if(ink>.5&&k.y>.5&&k.y<3.5){ /*白底上加亮等于看不见，改成泼上去的墨*/ float l=k.y<1.5?q*smoothstep(.05,.22,exp(-abs(u.x*u.y)*70.)*(1.-r)+exp(-r*r*40.)):min(1.,max(o.r,o.a)*1.4);o=vec4(mix(vec3(.02,.0,.002),vec3(.42,.004,.008),smoothstep(.25,.0,l*(1.-r)))*l,l);
  if(vi>.5){/*紫星：蓄力冲刺，弹不开。一直亮着跟着刀尖，快出手时收紧*/ float s=smoothstep(0.,.10,t)*smoothstep(1.,.93,t),g=.86+.14*sin(t*46.),m=s*clamp(smoothstep(.05,.20,exp(-abs(u.x*u.y)*mix(46.,90.,t))*(1.-r)*g+exp(-r*r*34.)),0.,1.);o=vec4(mix(vec3(.30,.02,.95),vec3(1.5,.95,2.6),exp(-r*r*70.))*m,m);}}
 o*=nf>1.5?1.:nf;if(max(o.a,max(o.r,o.g))<.004)discard;gl_FragColor=o;}` });
    this.m = new T.Mesh(g, m); this.m.frustumCulled = false; this.m.renderOrder = 6; scene.add(this.m);
  }
  add(type, at, size, life, dir = null) {
    // 血幕和血雾有预算：一秒大约八团，人越多每团越小，砍进怪堆也看得见路
    if (type === SHEET || type === MIST) { const n = performance.now(); this.wet = Math.max(0, (this.wet || 0) - (n - (this.wt || 0)) * .008); this.wt = n; if (this.wet > 4) return {}; size *= 1 - .13 * this.wet; this.wet++; }
    if (this.list.length >= N) this.list.shift(); const e = { type, x: at.x, y: at.y, z: at.z, size, life, t: 0, v: 0, s: Math.random(), d: dir ? [dir.x, dir.y, dir.z] : [1, 0, 0] }; this.list.push(e); return e; }
  update(dt) { this.list = this.list.filter(e => (e.t += dt) < e.life); this.list.forEach((e, i) => { this.a.array.set([e.x, e.y, e.z, e.size], i * 4); this.b.array.set([...e.d, 0], i * 4); this.c.array.set([e.t / e.life, e.type, e.s, e.v], i * 4); }); this.g.instanceCount = this.list.length; this.a.needsUpdate = this.b.needsUpdate = this.c.needsUpdate = true; }
}
