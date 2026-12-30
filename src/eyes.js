// 黑暗里浮出来的真人眼睛：黑白、带颗粒，像翻拍的老照片。眼群、注视者、画面侵蚀三处共用同一个画法。
import * as T from 'three';
// p：横向 -1..1 是眼角到眼角；open 张开多少；look 看向哪里；wide 1 时瞳仁缩紧；返回预乘颜色和不透明度
export const EYE = `float eh(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453);}float en(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(eh(i),eh(i+vec2(1,0)),f.x),mix(eh(i+vec2(0,1)),eh(i+1.),f.x),f.y);}
vec4 eye(vec2 p,float open,vec2 look,float wide,float sd){
 p.y+=.07*p.x;float x=clamp(p.x,-1.,1.),k=1.-x*x,up=open*(.50*pow(k,.62)+.03*sin(sd*40.+x*3.)*k),lo=-open*.33*pow(k,.9);lo-=.05*smoothstep(.72,1.,x)*open;
 float g=.86+.28*eh(p*190.+sd+floor(sd*7.)),in_=smoothstep(-.012,.02,up-p.y)*smoothstep(-.012,.02,p.y-lo)*step(abs(p.x),1.);
 vec2 c=look*vec2(.30,.12)+vec2(0.,.04);float R=mix(.41,.27,wide),r=length(p-c)/R;
 float w=.46*(1.-.55*x*x)*mix(.35,1.,smoothstep(0.,.24,up-p.y))*mix(.65,1.,smoothstep(0.,.10,p.y-lo));w*=1.-.35*smoothstep(.60,.74,en(vec2(atan(p.y-c.y,p.x-c.x)*5.+sd*9.,r*1.6)))*smoothstep(1.,1.5,r);
 float iris=.035+.05*smoothstep(.5,.95,r)*en(vec2(atan(p.y-c.y,p.x-c.x)*14.,sd))-.03*smoothstep(.9,1.,r);w=mix(iris,w,smoothstep(.96,1.07,r));
 w+=.95*smoothstep(.10,.05,length(p-c-vec2(-.10,.17)*R/.41))+.5*smoothstep(.07,.03,length(p-c-vec2(.13,.13)*R/.41));w+=.12*smoothstep(.05,.0,abs(p.y-lo-.02))*k*in_;
 float lid=.10*smoothstep(.20,.0,abs(p.y-up-.10))*pow(k,.5)*(.5+.5*en(p*14.+sd))+.05*smoothstep(.22,0.,lo-p.y)*step(p.y,lo)*k;
 float v=mix(lid,w,in_)*g,h=smoothstep(1.5,.55,length(p*vec2(1.,1.65)));return vec4(vec3(v)*vec3(1.,.985,.95)*h,max(in_,h*.93));}`;
const N = 96;
export class Eyes {
  constructor(scene) {
    const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const A = n => { const a = new T.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(T.DynamicDrawUsage); g.setAttribute(n, a); return a; }; this.a = A('a'); this.b = A('b'); this.c = A('c'); g.instanceCount = 0; this.g = g; this.n = 0;
    const m = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, vertexShader: 'attribute vec4 a,b,c;varying vec2 u;varying vec4 k,l;void main(){u=position.xy*vec2(1.5,1.);k=b;l=c;vec4 p=viewMatrix*vec4(a.xyz,1.);p.xy+=u*a.w;gl_Position=projectionMatrix*p;}', fragmentShader: 'varying vec2 u;varying vec4 k,l;' + EYE + 'void main(){vec4 o=eye(u,k.x,l.xy,k.y,k.z);o*=k.w;o.rgb*=l.z;if(o.a<.01)discard;gl_FragColor=o;}' })); m.frustumCulled = false; m.renderOrder = 4; scene.add(m);
  }
  begin() { this.n = 0; }
  add(x, y, z, size, open, wide, seed, look, light = 1) { if (this.n >= N) return; const i = this.n++ * 4; this.a.array.set([x, y, z, size], i); this.b.array.set([open, wide, seed, 1], i); this.c.array.set([look[0], look[1], light, 0], i); }
  end() { this.g.instanceCount = this.n; this.a.needsUpdate = this.b.needsUpdate = this.c.needsUpdate = true; }
}
