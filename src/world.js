// 屠宰场：湿的红砖地、发黄的瓷砖墙、吊轨、铁链、挂着的肉。材质全部在着色器里按世界坐标生成，没有贴图文件。
import * as T from 'three';
import { EYE } from './eyes.js';
import { Physics } from './physics.js';
import { Growth, outdoor, indoor } from './wild.js';
export const HALF = 24;
let seed = 5; const R = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (b - a) * seed / 2147483647; };
const V = (x, y, z) => new T.Vector3(x, y, z), clamp = T.MathUtils.clamp;

function noiseTexture() { // 可平铺的噪声，四个通道是四种粗细
  const n = 256, d = new Uint8Array(n * n * 4), lat = [8, 16, 32, 64].map(k => Float32Array.from({ length: k * k }, () => R())), s = t => t * t * (3 - 2 * t);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let c = 0; c < 4; c++) { const k = [8, 16, 32, 64][c], u = x / n * k, v = y / n * k, i = Math.floor(u), j = Math.floor(v), a = s(u - i), b = s(v - j), L = (p, q) => lat[c][(q % k) * k + p % k]; d[(y * n + x) * 4 + c] = 255 * ((L(i, j) * (1 - a) + L(i + 1, j) * a) * (1 - b) + (L(i, j + 1) * (1 - a) + L(i + 1, j + 1) * a) * b); }
  const t = new T.DataTexture(d, n, n); t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
export const noise = { value: null }, tick = { value: 0 }; const FOE = ['flesh', 'bone', 'iron', 'doll', 'husk', 'wraith', 'wrap', 'seg', 'mass'];
export const gulp = { value: new Float32Array(9) }; // 每个场地被肉吞掉几成：0–4 是五座厅，5–8 是四条弯道（和 zoneAt 同一个编号）
export const rotten = { value: 0 }; // 血肉增生到哪一步：0 干净，1 几乎全是肉
export const dark = { value: 0 }; // 停电时 1：连怪身上的轮廓光也灭掉
const GL = `
#ifdef FIG
uniform vec3 figC;
#define vColor figC
#endif
uniform float dark;uniform sampler2D nz;uniform float tick;${EYE}varying vec3 wP;varying vec3 wN;varying vec3 oP;varying float sd;
float fb(vec2 p){vec4 a=texture2D(nz,p);vec4 b=texture2D(nz,p*4.7+.3);return a.r*.42+a.g*.24+a.b*.14+b.g*.12+b.a*.08;}
uniform float rotten;uniform float gulp[9];
/*这一点在哪个场地，那里长了几成。边界跟着噪声歪一点，不会齐刷刷一条线*/
float gulpAt(vec3 p){vec2 a=abs(p.xz);if(a.x>24.6&&a.y>24.6)return p.x>0.?(p.z>0.?gulp[8]:gulp[5]):(p.z>0.?gulp[7]:gulp[6]);if(a.x>a.y)return a.x>24.6?(p.x>0.?gulp[1]:gulp[2]):gulp[0];return a.y>24.6?(p.z>0.?gulp[3]:gulp[4]):gulp[0];}
/*湿肉：筋膜、脂肪、青黑的血管，表面油亮*/
void meatAt(vec3 p,out vec3 c,out float r,out float g){vec2 q=p.xz+p.y*vec2(.71,.53);float a=fb(q*.21),b=fb(q*.83+a),v=1.-smoothstep(.0,.045,abs(fb(q*.34+2.3)-.5)),w=1.-smoothstep(.0,.035,abs(fb(q*1.1+5.1)-.52)),ft=smoothstep(.55,.68,a*.55+b*.45);c=mix(vec3(.085,.004,.006),vec3(.36,.022,.017),smoothstep(.32,.66,b));c=mix(c,vec3(.46,.27,.17)*(.5+b),ft*.6);c=mix(c,vec3(.035,.003,.012),v*.75);c=mix(c,vec3(.50,.20,.16),w*.22);r=mix(.34,.10,smoothstep(.4,.6,b));g=b*.030+v*.008+ft*.004;}`;
const TAKEN = ['floor', 'wall', 'iron', 'wood', 'soil', 'bark', 'pine'], TAKE = `{/*被肉吃掉：噪声的等高线随时间往外爬，边缘在搏动*/float rf=fb(wP.xz*.031+wP.y*vec2(.043,.027)+.2)+.09*(fb(wP.xz*.21+wP.y*.17)-.5)+.0035*sin(tick*2.1+wP.x*.7+wP.z*.5),th=mix(.74,.45,rotten)-.075*step(wP.z,-25.)-.34*pow(gulpAt(wP+vec3(rf*2.-1.,0.,rf*2.-1.)),.85),m=smoothstep(th,th+.022,rf);if(m>.003){vec3 mc;float mr,mg;meatAt(wP,mc,mr,mg);{float vd=length(vViewPosition);mg*=exp(-vd*.10);mr=max(mr,min(.42,.13+vd*.014));}float rim=smoothstep(0.,.5,m)*smoothstep(1.,.5,m);col=mix(col,mc*(1.-.5*rim),m);rough=mix(rough,mr,m);met*=1.-m;h=mix(h,mg+.02,m);}}`;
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
  meat: `float a=fb(vec2(atan(oP.x,oP.z)*.35+sd,oP.y*.32)),b=fb(vec2(atan(oP.x,oP.z)*1.3,oP.y*.55)+.4+sd),ri=smoothstep(.25,.9,sin(oP.y*46.+a*7.))*smoothstep(-.35,.1,oP.y)*smoothstep(.75,.4,oP.y);
 float ft=smoothstep(.44,.6,a*.6+b*.4+ri*.12);col=mix(vec3(.24,.018,.016)*(.5+b),vec3(.52,.36,.25)*(.55+.6*b),ft);col=mix(col,vec3(.07,.004,.004),smoothstep(.55,.7,fb(oP.xy*.9)));rough=mix(.2,.42,ft);h=ri*.01+b*.007+ft*.003;`,
  flesh: `float an=abs(atan(oP.x,oP.z)),f=fb(vec2(an*.5+sd,oP.y*.6+sd*.3)),st=fb(vec2(an*2.6+sd,oP.y*.35)),t=smoothstep(.53,.66,f);col=mix(vec3(.11,.007,.008),vec3(.27,.032,.024),st);col=mix(col,vec3(.42,.3,.22)*(.6+.6*st),t*.75);col=mix(col,vec3(.016,.003,.004),smoothstep(.47,.34,f)*.85);rough=mix(.3,.55,st);h=st*.004+t*.003;`,
  /*泡过水的人皮，接在她手脚上的那几块也用它*/
  doll: `float f=fb(oP.xy*1.3+sd),f2=fb(oP.xy*vec2(9.,3.)+sd);col=vec3(.40,.37,.34)*(.62+.5*f)*(.8+.35*f2);col=mix(col,vec3(.16,.12,.14),smoothstep(.55,.72,fb(oP.zy*2.6+sd+3.))*.6);rough=.42;h=f2*.002;`,
  /*伪人：0 区是西装，1 区是手，2 区是头。眼睛是翻拍的真人眼，从不眨*/
  husk: `float zn=floor(oP.y/10.+.01);vec3 q=oP;q.y-=zn*10.;float x=abs(q.x);
 float f=fb(q.xy*1.3+sd),f2=fb(vec2(q.x*7.+q.z*5.,q.y*6.)+sd),vn=1.-smoothstep(.0,.035,abs(fb(q.xy*2.3+q.z*1.7+5.)-.5));vec3 sk=vec3(.40,.365,.33)*(.72+.35*f)*(.90+.18*f2);sk=mix(sk,vec3(.17,.12,.15),smoothstep(.52,.70,fb(q.zy*2.2+sd+3.))*.65);sk=mix(sk,vec3(.12,.10,.17),vn*.28);
 if(zn<.5){float a=fb(q.xy*vec2(3.,1.)),wv=.5+.5*sin((q.x+q.z)*900.)*sin(q.y*900.);col=vec3(.017,.016,.018)*(.6+.8*a)*(.85+.3*wv);rough=.86;h=a*.002;float v=max(0.,q.y-1.16)*.26;if(q.z>.0&&q.y>1.16&&x<v){col=vec3(.34,.32,.27)*(.55+.6*a);col=mix(col,vec3(.10,.012,.010),smoothstep(.50,.62,fb(q.xy*2.1+sd)));rough=.75;if(x<.011+.016*smoothstep(1.42,1.18,q.y)){col=vec3(.055,.006,.009)*(.6+.7*a);rough=.45;}}if(q.y<.078){col=vec3(.012);rough=.22;}col=mix(col,vec3(.030,.022,.014),smoothstep(.30,.02,q.y)*.7*a);}
 else if(zn<1.5){col=sk*mix(vec3(1.),vec3(.55,.42,.45),smoothstep(.42,.62,f2));rough=.38;h=f2*.0016;}
 else{col=sk;rough=.40+.1*f2;h=f*.0012+vn*.0004;if(q.z>0.){vec2 e=vec2(x-.034,q.y-1.746);col*=1.-.72*exp(-dot(e*vec2(30.,34.),e*vec2(30.,34.)));vec4 y=eye(vec2(-(x-.034),e.y)/.0245,1.12,vec2(0.,.05),.30,.23+step(0.,q.x)*.21);float k=smoothstep(.55,.95,y.a)*smoothstep(.040,.052,q.z);col=mix(col,y.rgb*vec3(1.55,1.42,1.30),k);rough=mix(rough,.10,k*step(length(e),.02));
   vec2 m=vec2(q.x,q.y-1.622);float r=length(m/vec2(.027,.055));col=mix(col,vec3(.20,.045,.045)*(.5+f2),smoothstep(1.42,1.08,r));if(r<1.12&&q.z<.098){float tt=step(.013,.0)+smoothstep(.0095,.0075,abs(q.y-1.672))+smoothstep(.0075,.0060,abs(q.y-1.577));float gap=smoothstep(.10,.32,abs(fract(q.x*118.+.5)-.5));vec3 tc=vec3(.50,.40,.22)*(.35+.65*gap)*(.6+.6*f2);col=mix(vec3(.035,.004,.005),tc,clamp(tt,0.,1.)*smoothstep(.055,.07,q.z));rough=.16;}}
  float hr=smoothstep(-.02,.012,q.y-(1.800-smoothstep(.05,-.05,q.z)*.085)+.03*(fb(q.xz*6.)-.5)),st=fb(vec2(q.z*.8+q.y*.3,q.x*9.));col=mix(col,vec3(.014,.011,.010),hr*(.55+.45*smoothstep(.40,.56,st)));}
 if(!gl_FrontFacing){col=vec3(.17,.012,.012)*(.5+f2);rough=.2;}`,
  /*裹尸人：绷到发亮的人皮，正中一道粗针脚；vColor.b 的小数部分是被割开多少*/
  wrap: `float zn=floor(oP.y/10.+.01);vec3 q=oP;q.y-=zn*10.;float f=fb(q.xy*1.1+sd),f2=fb(vec2(q.x*5.+q.z*4.,q.y*5.)+sd),vn=1.-smoothstep(.0,.03,abs(fb(q.xy*1.7+q.z*1.9+5.)-.5));float fold=.5+.5*sin(q.y*74.+q.x*9.*sin(q.y*7.));
 col=vec3(.46,.30,.235)*(.62+.45*f)*(.86+.28*f2);col=mix(col,vec3(.30,.07,.055),smoothstep(.42,.60,fb(q.zy*1.6+sd+3.))*.60);col=mix(col,vec3(.13,.05,.085),vn*.55);col*=.72+.36*fold;rough=.24+.18*f2;h=fold*.0022+f2*.0010+vn*.0012;
 if(q.z>.0){float x=q.x+.010*sin(q.y*17.)+.004*sin(q.y*61.),dm=vColor.b>2.9&&vColor.b<4.?fract(vColor.b):0.,w=.0035+dm*.095*(.35+.65*sin(clamp((q.y-.80)/.66,0.,1.)*3.14))*(.7+.6*f2);if(zn<1.5&&q.y>.78){float g=smoothstep(w+.006,w,abs(x));vec3 mc;float mr,mg;meatAt(q*9.,mc,mr,mg);col=mix(col,mix(vec3(.05,.003,.004),mc*1.3,smoothstep(.0,.3,dm)*step(.012,abs(x))),g);rough=mix(rough,.07,g);float st=step(abs(fract(q.y*27.)-.5),.10)*step(abs(x),.020+w*.8)*step(w*.55,abs(x)+.012);col=mix(col,vec3(.020,.012,.012),st);h+=st*.004-g*.006;}}`,
  /*血肉 boss 的身体：各种肉、脂肪、皮拼在一起，缝里渗光*/
  mass: `vec3 mc;float mr,mg;meatAt(oP*1.35+sd,mc,mr,mg);float f=fb(oP.xy*.21+oP.z*.17+sd),sk=smoothstep(.50,.60,f);vec3 pale=vec3(.40,.235,.19)*(.6+.8*fb(oP.zy*.9+oP.x*.4));float cr=1.-smoothstep(.0,.035,abs(fb(oP.xz*.31+oP.y*.27+3.)-.5));col=mix(mc,pale,sk*.8);col=mix(col,vec3(.025,.002,.004),cr*.8);rough=mix(mr,.30,sk);h=mg*.9-cr*.02+sk*.012;`,
  /*闪影：几乎不反光的黑，只有湿的地方亮一线*/
  wraith: `float zn=floor(oP.y/10.+.01);vec3 q=oP;q.y-=zn*10.;float f=fb(vec2(q.x*4.+q.z*3.,q.y*2.)+sd),f2=fb(q.xy*vec2(6.,1.)+sd);col=vec3(.020,.018,.021)*(.4+1.1*f);rough=mix(.75,.22,smoothstep(.46,.60,f));h=f*.003;if(zn>2.5){col=vec3(.004,.0035,.004);rough=.34+.2*f2;}if(zn>1.5&&zn<2.5){vec2 m=vec2(q.x,q.y-1.692);col=mix(col,vec3(.001),smoothstep(1.2,.8,length(m/vec2(.018,.042))));}`,
  growth: `vec3 mc;float mr,mg;meatAt(oP*2.3+sd,mc,mr,mg);col=mc;rough=mr;h=mg*.6;if(sd>4.3&&oP.z>.25){vec2 e=(oP.xy-vec2(.04,.40))/.36;float bl=step(.035,fract(tick*.11+sd*.37));vec4 y=eye(e,1.12*bl,vec2(.25*sin(tick*.6+sd),.1*sin(tick*.43)),.34,fract(sd));col*=1.-.75*exp(-dot(e,e)*.9);float k=smoothstep(.4,.9,y.a);col=mix(col,y.rgb*vec3(1.5,1.3,.95),k);rough=mix(rough,.07,k);h*=1.-k;}`,
  sinew: `vec3 mc;float mr,mg;meatAt(oP*vec3(22.,9.,22.),mc,mr,mg);col=mc*1.15;rough=mr;h=mg*.07;`,
  eyeball: `float f=fb(oP.xy*1.7+sd);col=vec3(.42,.35,.31)*(.7+.5*f);col=mix(col,vec3(.30,.03,.02),smoothstep(.45,.62,fb(oP.xy*vec2(1.2,3.)+oP.z+sd))*.55);if(oP.z>.2){vec4 y=eye(oP.xy*1.05,2.2,vec2(.18*sin(tick*2.1+sd),.10*sin(tick*3.3+sd)),.42,.31+sd*.1);col=mix(col,y.rgb*1.6,smoothstep(.5,.95,y.a));}rough=.06;`,
  soil: `float a=fb(wP.xz*.05),b=fb(wP.xz*.45),c=fb(wP.xz*1.9);col=mix(vec3(.030,.020,.015),vec3(.050,.046,.024),smoothstep(.42,.6,a))*(.45+b)*(.7+.6*c);float w=smoothstep(.55,.63,fb(wP.xz*.04+.6));col*=1.-.55*w;rough=mix(.92,.07,w);h=(b*.02+c*.006)*(1.-w);`,
  bark: `float a=fb(vec2(atan(oP.x,oP.z)*1.4,oP.y*.12)),b=fb(vec2(atan(oP.x,oP.z)*3.,oP.y*.5));col=vec3(.055,.038,.028)*(.4+a*1.1)*(.6+.7*b);rough=.92;h=a*.02;`,
  pine: `float a=fb(wP.xz*.8+wP.y*.6),b=fb(vec2(atan(oP.x,oP.z)*4.,length(oP.xz)*1.3));col=mix(vec3(.010,.018,.012),vec3(.030,.040,.022),a)*(.5+b);rough=.9;h=b*.02;`,
  bone: `float f=fb(oP.zy*vec2(1.4,.5)+sd);col=mix(vec3(.5,.42,.3),vec3(.1,.02,.014),smoothstep(.42,.62,f));rough=.32;h=f*.004;`,
};
LOOK.seg = LOOK.husk.replace('if(zn<.5){', 'if(zn<.5){vec3 mc;float mr,mg;meatAt(q*7.,mc,mr,mg);float jn=max(smoothstep(.96,.80,q.y+.05*(f2-.5)),smoothstep(1.42,1.50,q.y+.05*(f2-.5)));col=mix(sk*mix(vec3(1.),vec3(.62,.40,.40),smoothstep(.45,.62,f)),mc*1.1,jn);rough=mix(.36,.14,jn);h=f2*.0016+jn*mg*.12;}else if(zn<-9.){');
// 五个地方：中央的一开始就在，东、北（室外）、西、南按撑过的时间一道道打开。c 中心，g 闸门在哪一侧，at 打开的秒数
export const HALLS = [
  { c: [0, 0], name: '', at: 0, lamps: [[-20, 3.2, -20, 0xff1a0c, 120, 26], [20, 3.2, 20, 0xff1a0c, 120, 26], [20, 4.2, -18, 0xb8d6a0, 50, 20], [-19, 4.2, 14, 0xa8c4d8, 60, 20]], back: [[0, 6.4, -23.4], [0, 0, -4], 0xff8a62, 900] },
  { c: [49, 0], g: [1, 0], name: '东侧冷库', at: 50, lamps: [[20, 4.2, -18, 0x9cc4ff, 110, 26], [20, 4.2, 18, 0x9cc4ff, 110, 26], [-19, 3.4, -20, 0xff1a0c, 60, 18], [0, 4.6, 21, 0xc8e0ff, 50, 20]], back: [[23, 6, 0], [2, 0, 0], 0x9fc4ff, 760] },
  { c: [-49, 0], g: [-1, 0], name: '西侧焚化间', at: 210, lamps: [[-21, 2.2, -12, 0xff6a18, 190, 28], [-21, 2.2, 12, 0xff6a18, 190, 28], [16, 3.4, -20, 0xff3010, 60, 18], [16, 3.4, 20, 0xff3010, 60, 18]], back: [[-23, 4.2, 0], [-2, 0, 0], 0xff7a2c, 1000] },
  { c: [0, 49], g: [0, 1], name: '南侧屠宰线', at: 310, lamps: [[-20, 3.2, 20, 0xff0e08, 150, 28], [20, 3.2, 20, 0xff0e08, 150, 28], [-20, 4.2, -10, 0xb8d6a0, 60, 20], [20, 4.2, -10, 0xb8d6a0, 60, 20]], back: [[0, 6, 23], [0, 0, 3], 0xff4a34, 900] },
  { c: [0, -49], g: [0, -1], wild: true, name: '北门外　血肉林', at: 125, lamps: [[-13, 5.4, -9, 0xcfe0b0, 210, 24], [12, 5.4, 6, 0xcfe0b0, 210, 24], [-11, 5.4, 14, 0xcfe0b0, 170, 22], [15, 5.4, -17, 0xff5a40, 200, 24]], back: [[-15, 13, -22], [3, 0, 4], 0xa08cff, 2600] },
];
const DOOR = 8, TALL = 5; // 门洞半宽、门高
// 四条弯道：把东、北、西、南四处接成一圈。s 是在哪个角，以 (±25, ±25) 为圆心、半径 18 到 30 米的四分之一圆环；e 是两头各接哪座厅
const EDGE = HALF + 1, RIN = 18, ROUT = 30, RMID = 24, GAP = 6;
export const ARCS = [
  { s: [1, -1], e: [1, 4], name: '东北弯道', at: 160, tint: [0x9cc4ff, 0xcfe0b0] },
  { s: [-1, -1], e: [2, 4], name: '西北弯道', at: 245, tint: [0xff6a18, 0xcfe0b0] },
  { s: [-1, 1], e: [2, 3], name: '西南弯道', at: 345, tint: [0xff6a18, 0xff0e08] },
  { s: [1, 1], e: [1, 3], name: '东南弯道', at: 420, tint: [0x9cc4ff, 0xff0e08], last: true },
];
// 弯道里的极坐标：q 从 0（东西厅那头）到 π/2（南北厅那头）
const bent = (A, q, r) => [A.s[0] * (EDGE + Math.cos(q) * r), A.s[1] * (EDGE + Math.sin(q) * r)];
for (const A of ARCS) { const [x, z] = A.c = bent(A, Math.PI / 4, RMID), L = (q, r, y, c, i, d) => { const p = bent(A, q, r); return [p[0] - x, y, p[1] - z, c, i, d]; }, P = (q, y) => { const p = bent(A, q, RMID); return [p[0] - x, y, p[1] - z]; }; A.lamps = [L(.16, 28.6, 3.4, A.tint[0], 150, 24), L(.58, 19.2, 3.4, 0xff1a0c, 90, 20), L(1.0, 28.6, 3.4, 0xff1a0c, 100, 22), L(1.42, 19.6, 3.4, A.tint[1], 150, 24)]; A.back = [P(1.35, 6.2), P(.8, 0), 0xff7a55, 900]; }
const ZONES = [...HALLS, ...ARCS];
// 她脚边那圈红光。单独算，不是场景里的灯：地面、肉、怪都照得到，她自己只照到腿脚（rig.js 里按高度遮掉），脸不会红
export const pool = { at: { value: new T.Vector3(0, 3.2, 0) }, to: { value: new T.Vector3() }, c: { value: new T.Color(1, .069, .03).multiplyScalar(190) }, glow: { value: new T.Vector4(0, 1, 0, 0) } }; // glow：横斩剑气走到哪，红光就照到哪（xyz 位置，w 亮度）。不另加一盏灯：多一盏全场材质都要重编
export const POOL = 'uniform vec3 poolAt,poolTo,poolC;uniform vec4 poolG;', poolLight = (mask = '1.') => `{vec3 pl=(viewMatrix*vec4(poolAt,1.)).xyz,pt=(viewMatrix*vec4(poolTo,1.)).xyz,pd=pl-geometryPosition;float pr=length(pd);pd/=pr;float pk=smoothstep(.765,1.,dot(-pd,normalize(pt-pl)))*pow(max(pr,.01),-1.6)*pow(clamp(1.-pow(pr/14.,4.),0.,1.),2.)*(${mask});if(pk>0.){IncidentLight ql;ql.direction=pd;ql.color=poolC*pk;ql.visible=true;RE_Direct(ql,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);}}
if(poolG.w>.01){vec3 gd=(viewMatrix*vec4(poolG.xyz,1.)).xyz-geometryPosition;float gr=dot(gd,gd);reflectedLight.directDiffuse+=material.diffuseColor*vec3(1.,.055,.025)*poolG.w*(.25+.75*max(0.,dot(geometryNormal,normalize(gd))))/(1.+gr*.45)*smoothstep(110.,20.,gr);}
#include <lights_fragment_end>`;
export const poolOn = s => { s.uniforms.poolAt = pool.at; s.uniforms.poolTo = pool.to; s.uniforms.poolC = pool.c; s.uniforms.poolG = pool.glow; };
// 整块身体的骨骼在显卡上算：11 根骨头，每根三行；每个顶点受两根影响
export const SKIN = `attribute vec4 skinB;uniform vec4 bones[33];
void boneRows(vec4 k,out vec4 a,out vec4 b,out vec4 c){int i=int(k.x+.5)*3,j=int(k.y+.5)*3;a=mix(bones[j],bones[i],k.z);b=mix(bones[j+1],bones[i+1],k.z);c=mix(bones[j+2],bones[i+2],k.z);}
vec3 posed(vec3 p){vec4 a,b,c,q=vec4(p,1.);boneRows(skinB,a,b,c);return vec3(dot(a,q),dot(b,q),dot(c,q));}
vec3 turned(vec3 n){vec4 a,b,c;boneRows(skinB,a,b,c);return vec3(dot(a.xyz,n),dot(b.xyz,n),dot(c.xyz,n));}`;
export function surface(kind, o = {}) {
  const fig = o.fig && { value: V(0, 0, 0) }, m = new T.MeshStandardMaterial({ color: 0xffffff, side: o.side || T.FrontSide, envMapIntensity: o.env ?? 1 });
  if (fig) { m.shadowSide = T.BackSide; m.defines = { ...m.defines, FIG: 1 }; m.userData.fig = fig; m.userData.bones = { value: new Float32Array(132) }; }
  const wan = m.userData.wan = { value: 0 }; // 坏死：发灰、发暗（外接肢体用）
  m.onBeforeCompile = s => {
    s.uniforms.wan = wan; s.uniforms.dark = dark; s.uniforms.rotten = rotten; s.uniforms.gulp = gulp; if (fig) { s.uniforms.figC = fig; s.uniforms.bones = m.userData.bones; }
    poolOn(s); s.uniforms.nz = noise; s.uniforms.tick = tick; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wP;varying vec3 wN;varying vec3 oP;varying float sd;\n#ifdef FIG\nattribute vec3 rest;\n' + SKIN + '\n#endif').replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n#ifdef FIG\nobjectNormal=turned(normal);\n#endif').replace('#include <begin_vertex>', `#include <begin_vertex>
 oP=position;\n#ifdef FIG\noP=rest;transformed=posed(position);\n#endif\nsd=0.;vec4 wq=vec4(transformed,1.);vec3 wn=objectNormal;\n#ifdef USE_INSTANCING\nwq=instanceMatrix*wq;wn=mat3(instanceMatrix)*wn;sd=fract(float(gl_InstanceID)*.61803)*7.;\n#endif\nwP=(modelMatrix*wq).xyz;wN=normalize(mat3(modelMatrix)*wn);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float wan;\n' + POOL + GL).replace('#include <tonemapping_fragment>', 'gl_FragColor.rgb=mix(gl_FragColor.rgb,mix(vec3(dot(gl_FragColor.rgb,vec3(.3,.59,.11))),gl_FragColor.rgb,.35)*vec3(.30,.27,.30),wan);\n#include <tonemapping_fragment>').replace('#include <lights_fragment_end>', (kind === 'flesh' || kind === 'bone' || kind === 'mass' ? '{IncidentLight rl;rl.direction=normalize(vec3(.5,.55,-.75));rl.color=vec3(2.6,1.15,.85);rl.visible=true;RE_Direct(rl,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);}\n' : '') + poolLight()).replace('#include <opaque_fragment>', (FOE.includes(kind) ? '#if defined(USE_COLOR)||defined(FIG)\n{/*轮廓光：冷色，越远越强，让怪从黑里分出来；精英是硫磺黄。r 受击 g 蓄力 b 色调（2 = 精英）*//*用模型本身的平滑法线：带凹凸的法线会把轮廓打碎成断线*/float nv=1.-saturate(abs(dot(normalize(vNormal),normalize(vViewPosition)))),ed=smoothstep(.25,.95,nv),far=smoothstep(2.,14.,length(vViewPosition)),el=step(1.5,vColor.b)*step(vColor.b,2.5),nb=step(vColor.b,1.4);outgoingLight*=mix(vec3(1.),vec3(.55,.75,1.25),vColor.b*nb);outgoingLight+=mix(vec3(.15,.21,.27),vec3(.95,.60,.06),el)*(ed*(.40+.75*far)+.012+.085*far+el*.05)*(1.-.97*dark);outgoingLight+=vec3(1.25,.07,.02)*vColor.g*(.05+ed*ed);outgoingLight=mix(outgoingLight,vec3(.75,.24,.18),vColor.r*.6);if(vColor.b>4.5){/*闪影：吃光的黑，湿处一线冷光，边缘偶尔跳几粒雪花*/float sn=fract(sin(dot(floor(gl_FragCoord.xy/2.),vec2(12.99,78.23))+floor(tick*24.))*43758.5);float hz=step(25.,oP.y);outgoingLight=outgoingLight*mix(.5,.13,hz)+(vec3(.15,.18,.22)*smoothstep(.45,.98,nv)*(.55+.45*sn)*(1.-.93*hz)+vec3(.35)*step(.992,sn)*smoothstep(.3,.9,nv)*(1.-hz))*(1.-.97*dark)+vec3(.9,.05,.03)*vColor.g*nv*.6+vec3(.8)*vColor.r*.5;}}\n#endif\n' : '') + '#include <opaque_fragment>').replace('#include <color_fragment>', (kind === 'flesh' || kind === 'bone' ? '{/*贴着镜头的怪变成网点，不挡住她*/float nq=length(vViewPosition),nh=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));if(nh>smoothstep(1.,2.3,nq)+.06)discard;}\n' : '') + `vec3 col=vec3(.1);float rough=.8,met=0.,h=0.;{${LOOK[kind]}}${TAKEN.includes(kind) ? TAKE : ''}\n#if defined(USE_COLOR)||defined(FIG)\nif(vColor.b>3.5){col=vec3(.012,.012,.015);rough=.8;h=0.;}\n#endif\ndiffuseColor.rgb=col;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=rough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=met;')
      .replace('#include <normal_fragment_maps>', `{vec3 px=dFdx(-vViewPosition),py=dFdy(-vViewPosition),r1=cross(py,normal),r2=cross(normal,px);float det=dot(px,r1);vec3 gd=sign(det)*(dFdx(h)*r1+dFdy(h)*r2);normal=normalize(abs(det)*normal-gd*2.*exp(-length(vViewPosition)*.09));}`);
  }; m.customProgramCacheKey = () => kind + (fig ? 'F' : ''); return m;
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
  get halls() { return HALLS; }
  constructor(scene) {
    noise.value = noiseTexture(); this.scene = scene; this.solid = []; this.time = 0; this.wildK = { value: 0 }; this.wildT = { value: 0 }; this.growths = [];
    scene.background = new T.Color(0x030203); scene.fog = new T.FogExp2(0x070304, .038);
    const iron = surface('iron'), wood = surface('wood'), wall = surface('wall'), meat = surface('meat'), H = HALF, add = (g, m, sh = true) => { const o = new T.Mesh(g, m); o.castShadow = sh; o.receiveShadow = true; scene.add(o); return o; };
    const floorM = surface('floor', { env: 1.5 }), rot = (g, [x, z]) => { if (!x) g.rotateY(-Math.PI / 2 * z); else if (x < 0) g.rotateY(Math.PI); return g; };
    // 有门洞的墙：两段墙加门楣；没有门洞的整面
    const W = []; for (const h of HALLS.slice(1)) for (const g of [boxAt(H + .5, 4, -16, 1, 8, 16), boxAt(H + .5, 4, 16, 1, 8, 16), boxAt(H + .5, TALL + 1.5, 0, 1, 3, DOOR * 2)]) W.push(rot(g, h.g)); add(merge(W), wall, false); add(new T.PlaneGeometry(H * 2, H * 2).rotateX(-Math.PI / 2), floorM, false);
    // 每座厅共用同一份柱子、吊轨、管子的几何体
    const cols = [], P0 = []; for (const x of [-14, 0, 14]) for (const z of [-14, 0, 14]) if (x || z) { cols.push(boxAt(x, 4, z, 1.1, 8, 1.1)); P0.push([x, z]); } const colG = merge(cols);
    const st = []; for (const x of [-18, -9, 0, 9, 18]) st.push(boxAt(x, 5.2, 0, .16, .05, H * 2), boxAt(x, 5.05, 0, .04, .28, H * 2), boxAt(x, 4.9, 0, .16, .05, H * 2)); for (let z = -21; z <= 21; z += 7) st.push(boxAt(0, 5.6, z, H * 2, .34, .2), boxAt(0, 6.9, z, H * 2, .2, .2)); for (const s of [-1, 1]) for (const e of [-16, 16]) for (const y of [3.3, 3.62]) { const g = new T.CylinderGeometry(.09, .09, 16, 10); g.rotateX(Math.PI / 2); g.translate(s * (H - .22), y, e); st.push(g); } const stG = merge(st);
    const hk = []; for (let i = 0; i < 60; i++) { const x = [-18, -9, 0, 9, 18][i % 5] + R(-.05, .05), z = R(-22, 22), l = R(1.2, 2.5), g = new T.CylinderGeometry(.012, .012, l, 4); g.translate(x, 4.9 - l / 2, z); const h = new T.TorusGeometry(.1, .014, 5, 12, 4.2); h.rotateY(R(0, 6)); h.translate(x, 4.9 - l - .1, z); hk.push(g, h); } const hkG = merge(hk);
    const TB = [[[-6.5, -10, .1], [7, 9.5, -.2], [-19, 7, 1.5], [19, -7, 1.6], [13, -20, 0]], [[-8, 16, .3], [10, -10, 1.4]], [[8, 16, -.3], [-10, -10, 1.5]], [[-9, 8, 0], [9, 8, .1], [-9, 19, .1], [9, 19, 0]]];
    this.bulbs = []; HALLS.forEach((h, i) => { const G = h.group = new T.Group(), [cx, cz] = h.c; G.visible = !i; scene.add(G); const put = (g, m, sh = true) => { const o = new T.Mesh(g, m); o.castShadow = sh; o.receiveShadow = true; o.position.set(cx, 0, cz); G.add(o); return o; };
      if (h.wild) h.growth = outdoor(this, h, { merge, boxAt, noise }); else { put(colG, wall); put(stG, iron); put(hkG, iron); for (const [x, z] of P0) this.solid.push({ x: cx + x, z: cz + z, r: .85 }); h.growth = indoor(G, h.c, P0, (a, b) => i ? !(h.g[0] === a && h.g[1] === b) : true); }
      const tb = [], tl = []; for (const [x, z, a] of TB[i] || []) { const q = new T.Matrix4().makeRotationY(a).setPosition(x, 0, z); tb.push(boxAt(0, .86, 0, 1.9, .16, .9).applyMatrix4(q)); for (const i of [-.8, .8]) for (const j of [-.34, .34]) tl.push(boxAt(i, .4, j, .1, .8, .1).applyMatrix4(q)); this.solid.push({ x: cx + x, z: cz + z, r: 1.05 }); } if (tb.length) { put(merge(tb), wood); put(merge(tl), iron); }
      if (i) { if (!h.wild) put(new T.PlaneGeometry(H * 2 + 2, H * 2 + 2).rotateX(-Math.PI / 2), floorM, false).position.y = -.002; if (!h.wild) put(merge([boxAt(H + .5, 4, 0, 1, 8, H * 2 + 2), ...[-1, 1].flatMap(s => [boxAt(-(H + 1 + GAP) / 2, 4, s * (H + .5), H + 1 - GAP, 8, 1), boxAt((H + 1 + GAP) / 2, 4, s * (H + .5), H + 1 - GAP, 8, 1), boxAt(0, TALL + 1.5, s * (H + .5), GAP * 2, 3, 1)])].map(g => rot(g, h.g))), wall, false);
      }
      for (const [x, y, z, c] of h.lamps) { const o = new T.Mesh(new T.BoxGeometry(.7, .14, .7), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(7) })); o.position.set(cx + x, y + .5, cz + z); this.bulbs.push(o); if (i) G.add(o); } });
    this.ring(iron, wall, floorM, hkG); this.gatesIn(iron);
    // 肉：每具分上下两截；中央 20 具，每座新厅开门时再挂 8 具
    this.phys = new Physics(H, this.solid, HALLS, DOOR, GAP, this.doors, ARCS.map(A => ({ A, at: (q, r) => bent(A, q, r), r: [RIN, ROUT] }))); this.meat = []; const MAX = 20 + 24, inst = (g, m, n) => { const o = new T.InstancedMesh(g, m, n); o.count = 0; o.castShadow = o.receiveShadow = true; o.frustumCulled = false; scene.add(o); return o; };
    this.im = { a: inst(carcass(.02, 1), meat, MAX), b: inst(carcass(-1, .02), meat, MAX), l: inst(new T.CylinderGeometry(.016, .016, 1, 6), iron, MAX * 4) };
    const spots = []; for (const x of [-18, -9, 9, 18]) for (const z of [-17.5, -10.5, -4, 4, 10.5, 17.5]) spots.push([x + R(-.2, .2), z + R(-.8, .8)]); spots.push([0, -7], [0, 7]); for (const [x, z] of spots) this.hang(x, z);
    // 光。只有几处，其余都让它黑
    scene.add(this.hemi = new T.HemisphereLight(0x33303c, 0x1a0606, .32));
    const lamp = (x, y, z, c, i, d) => { const l = new T.PointLight(c, i, d, 1.9); l.position.set(x, y, z); scene.add(l); return l; };
    this.lamps = HALLS[0].lamps.map(l => lamp(...l)); this.lit = 0; this.fade = 1; this.open = [HALLS[0]];
    const glow = (x, y, z, w, h, c, i, ry = 0) => { const o = new T.Mesh(new T.BoxGeometry(w, h, .06), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(i) })); o.position.set(x, y, z); o.rotation.y = ry; scene.add(o); this.bulbs.push(o); return o; };
    glow(-23.9, 3.2, -20, .5, .22, 0xff1a0c, 14, 1.57); glow(23.9, 3.2, 20, .5, .22, 0xff1a0c, 14, 1.57); glow(23.9, 4.2, -18, 1.6, .1, 0xd8f0c0, 7, 1.57); this.tube = glow(-23.9, 4.2, 14, 1.6, .1, 0xc8e0f8, 7, 1.57);
    // 北墙的大排风扇：后面有光，叶片转着切光
    { const b = new T.Mesh(new T.CircleGeometry(2.2, 40), new T.MeshBasicMaterial({ color: new T.Color(.85, .42, .3).multiplyScalar(2.6) })); b.position.set(0, 6.5, -H + .03); b.scale.setScalar(.6); scene.add(b); this.bulbs.push(b); const f = this.fan = new T.Group(); f.position.set(0, 6.5, -H + .2); f.scale.setScalar(.6); for (let i = 0; i < 6; i++) { const o = new T.Mesh(new T.BoxGeometry(.95, 2.1, .04), iron); o.position.y = 1.1; o.rotation.y = .5; const g = new T.Group(); g.rotation.z = i / 6 * Math.PI * 2; g.add(o); f.add(g); } f.add(new T.Mesh(new T.CylinderGeometry(.3, .3, .3, 16).rotateX(Math.PI / 2), iron)); scene.add(f); const rim = new T.Mesh(new T.TorusGeometry(2.3, .16, 8, 40), iron); rim.position.set(0, 6.5, -H + .15); rim.scale.setScalar(.6); scene.add(rim);
      const s = this.back = new T.SpotLight(0xff8a62, 900, 46, .5, .7, 1.7); s.position.set(0, 6.4, -H + .6); s.target.position.set(0, 0, -4); s.castShadow = true; s.shadow.mapSize.set(1024, 1024); s.shadow.camera.near = 1; s.shadow.bias = -.0004; s.shadow.normalBias = .03; s.shadow.autoUpdate = false; scene.add(s, s.target); }
    // 看得见的光柱
    this.shaft = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { t: { value: 0 }, nz: noise, c: { value: new T.Color(1, .4, .24) } }, vertexShader: 'varying vec3 p,n,v;void main(){p=(modelMatrix*vec4(position,1.)).xyz;vec4 m=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;v=-m.xyz;gl_Position=projectionMatrix*m;gl_Position.z=min(gl_Position.z,gl_Position.w*.9999);}', fragmentShader: 'uniform float t;uniform sampler2D nz;uniform vec3 c;varying vec3 p,n,v;void main(){float e=pow(abs(dot(normalize(n),normalize(v))),2.5),d=clamp((p.z+24.)/22.,0.,1.);float a=atan(p.y-6.5,p.x)*3.+t*1.1;float b=.55+.45*smoothstep(-.2,.5,sin(a*2.));float k=texture2D(nz,p.xz*.05+vec2(t*.01,t*.007)).r;gl_FragColor=vec4(c*e*b*k*.16*(1.-d)*(1.-d)*smoothstep(.3,3.,length(v)),1.);}' });
    { const g = new T.CylinderGeometry(6, 1.3, 22, 40, 1, true); g.rotateX(Math.PI / 2); const o = new T.Mesh(g, this.shaft); o.position.set(0, 4.2, -13.4); o.rotation.x = .22; scene.add(o); }
    // 跟着她的两盏：头顶的冷光投影子，背后的勾边光让她从黑里出来
    const k = this.key = new T.SpotLight(0xcfd8ee, 230, 22, .62, .85, 1.8); k.castShadow = true; k.shadow.mapSize.set(1024, 1024); k.shadow.camera.near = 2; k.shadow.camera.far = 14; k.shadow.bias = -.0006; k.shadow.normalBias = .03; scene.add(k, k.target);
    this.rim = { color: new T.Color(.72, .78, .9), intensity: 5 };
    // 空气里的灰
    { const n = 700, p = new Float32Array(n * 3); for (let i = 0; i < n; i++) { p[i * 3] = R(-H, H); p[i * 3 + 1] = R(.1, 6); p[i * 3 + 2] = R(-H, H); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); this.dust = new T.Points(g, new T.PointsMaterial({ color: 0x9a6a58, size: .022, transparent: true, opacity: .5, depthWrite: false })); this.dust.frustumCulled = false; /* 灰尘默认画成正方形，飘到镜头和人之间就放大成一块方块：改成圆的软点，贴近镜头时淡掉 */ this.dust.material.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float near;').replace('#include <fog_vertex>', '#include <fog_vertex>\nnear=smoothstep(1.2,3.2,-mvPosition.z);gl_PointSize=min(gl_PointSize,9.);'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float near;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a*=near*smoothstep(.5,.15,length(gl_PointCoord-.5));if(diffuseColor.a<.004)discard;'); }; scene.add(this.dust); }
  }
  hang(x, z) {
    const s = R(.82, 1.12), len = 4.9 - 1.95 * s - R(.1, .35), m = this.phys.hang(x, 4.9, z, len, s, R(0, 6.3)), O = () => new T.Object3D(); m.a = O(); m.b = O(); m.a.scale.setScalar(s); m.b.scale.setScalar(s); m.links = m.chain.map(() => { const c = O(); c.scale.y = len / m.chain.length; return c; }); m.a.position.set(x, 1.5, z); m.x = x; m.z = z; m.hp = 5; m.i = this.meat.length; this.meat.push(m); this.im.a.count = this.im.b.count = this.meat.length; this.im.l.count = this.meat.length * 4;
  }
  // ---- 弯道：两面弧墙、每隔一段一对壁柱和一道横梁，顶上三根跟着弯的吊轨
  ring(iron, wall, floorM, hooks) {
    const strip = (A, r0, r1, y0, y1, n = 40) => { const p = [], N = [], u = [], ix = []; for (let i = 0; i <= n; i++) { const q = i / n * Math.PI / 2, a = bent(A, q, r0), b = bent(A, q, r1); p.push(a[0], y0, a[1], b[0], y1, b[1]); const up = r0 === r1 ? 0 : 1, k = r0 === RIN ? 1 : -1; for (let j = 0; j < 2; j++) up ? N.push(0, y0 < 1 ? 1 : -1, 0) : N.push(A.s[0] * Math.cos(q) * k, 0, A.s[1] * Math.sin(q) * k); u.push(i / n, 0, i / n, 1); } for (let i = 0; i < n; i++) { const o = i * 2; ix.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(u, 2)); g.setIndex(ix);
      const v = (k, m) => p[ix[k] * 3 + m], e = [0, 1, 2].map(m => v(1, m) - v(0, m)), w = [0, 1, 2].map(m => v(2, m) - v(0, m)), c = [e[1] * w[2] - e[2] * w[1], e[2] * w[0] - e[0] * w[2], e[0] * w[1] - e[1] * w[0]]; if (c[0] * N[0] + c[1] * N[1] + c[2] * N[2] < 0) for (let k = 0; k < ix.length; k += 3) [ix[k], ix[k + 1]] = [ix[k + 1], ix[k]]; g.setIndex(ix); return g; };
    for (const A of ARCS) { const G = A.group = new T.Group(); G.visible = false; A.lift = 0; this.scene.add(G); const put = (g, m, sh = true) => { const o = new T.Mesh(g, m); o.castShadow = sh; o.receiveShadow = true; G.add(o); return o; };
      put(strip(A, RIN - .7, ROUT + .7, .006, .006), floorM, false); const W = [strip(A, RIN, RIN, 0, 8), strip(A, ROUT, ROUT, 0, 8)], I = []; for (const r of [21, 24, 27]) I.push(strip(A, r - .08, r + .08, 4.88, 4.88), strip(A, r, r, 4.9, 5.2));
      for (const r of [RIN + .12, ROUT - .12]) for (const y of [3.3, 3.62]) I.push(strip(A, r, r, y, y + .16)); // 贴墙的两根管子
      const turn = (g, q) => { const p = bent(A, q, 0); g.rotateY(Math.atan2(-A.s[1] * Math.sin(q), A.s[0] * Math.cos(q))); g.translate(p[0] - 0, 0, p[1] - 0); return g; };
      for (let i = 0; i <= 6; i++) { const q = .06 + i * (Math.PI / 2 - .12) / 6; W.push(turn(boxAt(RIN + .1, 4, 0, .55, 8, .9), q), turn(boxAt(ROUT - .1, 4, 0, .55, 8, .9), q)); I.push(turn(boxAt(RMID, 5.6, 0, 12, .34, .2), q)); }
      for (let i = 0; i < 26; i++) { const q = R(.08, 1.49), r = [21, 24, 27][i % 3], l = R(1.0, 2.0), [x, z] = bent(A, q, r), g = new T.CylinderGeometry(.012, .012, l, 4); g.translate(x, 4.9 - l / 2, z); const h = new T.TorusGeometry(.1, .014, 5, 12, 4.2); h.rotateY(R(0, 6)); h.translate(x, 4.9 - l - .1, z); I.push(g, h); }
      put(merge(W), wall, false); put(merge(I), iron); for (const [x, y, z, c] of A.lamps) { const o = new T.Mesh(new T.BoxGeometry(.5, .22, .5), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(8) })); o.position.set(A.c[0] + x, y + .3, A.c[1] + z); this.bulbs.push(o); G.add(o); }
      const L = []; for (let i = 0; i < 16; i++) { const q = R(.1, 1.47), out = i % 2, [x, z] = bent(A, q, out ? ROUT : RIN); L.push([x, i % 3 ? 0 : R(1, 4.5), z, R(.5, 1.15), R(.2, .75), Math.atan2(A.s[0] * Math.cos(q), A.s[1] * Math.sin(q)) + (out ? Math.PI : 0)]); } A.growth = new Growth(G, L); }
    // 血肉林那边是铁皮围栏，弯道口补一个水泥门框
    { const L = []; for (const s of [-1, 1]) { for (const e of [-1, 1]) L.push(boxAt(s * (HALF + .5), 4, -49 + e * (GAP + .6), 1.1, 8, 1.2)); L.push(boxAt(s * (HALF + .5), TALL + 1.5, -49, 1, 3, GAP * 2)); } const o = new T.Mesh(merge(L), wall); o.receiveShadow = true; HALLS[4].group.add(o); }
  }
  // 所有闸门放在一起管：a、b 是两边的区，n 从 a 指向 b，k 是开了多少，want 该不该开，lock 临时锁死
  gatesIn(iron) {
    this.doors = []; const add = (a, b, x, z, n, hw) => { const sl = []; for (let y = 0; y < 20; y++) sl.push(boxAt(0, -TALL + .125 + y * .25, 0, .16 + (y % 2) * .06, .24, hw * 2)); const g = merge(sl), t = n[0] ? 0 : Math.PI / 2; g.rotateY(t); const mesh = new T.Mesh(g, iron); mesh.castShadow = mesh.receiveShadow = true; mesh.position.set(x, TALL, z); this.scene.add(mesh);
      const signs = [-1, 1].map(e => { const o = new T.Mesh(new T.BoxGeometry(.08, .12, hw * .4).rotateY(t).translate(x + n[0] * e * .56, TALL + .35, z + n[1] * e * .56), new T.MeshBasicMaterial({ color: 0x300402 })); (b > 4 ? HALLS[a].group : e < 0 ? this.scene : HALLS[b].group).add(o); return o; }); if (b > 4) HALLS[a].group.attach(mesh); this.doors.push({ i: this.doors.length, a, b, x, z, n, hw, mesh, signs, k: 0, want: false, lock: false, solid: true }); };
    HALLS.forEach((h, i) => { if (i) add(0, i, h.g[0] * (HALF + .5), h.g[1] * (HALF + .5), h.g, DOOR); }); ARCS.forEach((A, k) => { add(A.e[0], 5 + k, A.s[0] * 49, A.s[1] * (HALF + .5), [0, A.s[1]], GAP); add(A.e[1], 5 + k, A.s[0] * (HALF + .5), A.s[1] * 49, [A.s[0], 0], GAP); }); this.web = '';
  }
  // ---- 厅、弯道与闸门
  hallAt(p) { let b = 0, d = 1e9; this.open.forEach(h => { const e = Math.max(Math.abs(p.x - h.c[0]), Math.abs(p.z - h.c[1])); if (e < d) { d = e; b = HALLS.indexOf(h); } }); return b; }
  // 0–4 是厅，5–8 是弯道
  zoneAt(p) { for (let k = 0; k < 4; k++) { const s = ARCS[k].s; if (ARCS[k].lift && p.x * s[0] > EDGE && p.z * s[1] > EDGE) return 5 + k; } return this.hallAt(p); }
  // 不出墙：能走的地方是厅、门洞、弯道的并集，出去了就拉回最近的一点
  confine(p, r) {
    if (this.arena) { const [x, z, h] = this.arena, e = h - r; p.x = clamp(p.x, x - e, x + e); p.z = clamp(p.z, z - e, z + e); return; } let bx = 0, bz = 0, bd = 1e9; const near = (x, z) => { const d = (x - p.x) ** 2 + (z - p.z) ** 2; if (d < bd) { bd = d; bx = x; bz = z; } }, box = (x0, x1, z0, z1) => near(clamp(p.x, x0, x1), clamp(p.z, z0, z1));
    for (const h of this.open) { const [x, z] = h.c, e = HALF - r; box(x - e, x + e, z - e, z + e); if (!bd) return; }
    for (const d of this.doors) if (d.k > .45) { const w = d.hw - r, a = .5 + r + .02; d.n[0] ? box(d.x - a, d.x + a, d.z - w, d.z + w) : box(d.x - w, d.x + w, d.z - a, d.z + a); }
    for (const A of ARCS) if (A.lift) { let u = Math.max(0, p.x * A.s[0] - EDGE), v = Math.max(0, p.z * A.s[1] - EDGE), l = Math.hypot(u, v); if (l < 1e-6) { u = v = l = 1; } const k = clamp(l, RIN + r, ROUT - r) / l; near(A.s[0] * (EDGE + u * k), A.s[1] * (EDGE + v * k)); } if (bd > 0) { p.x = bx; p.z = bz; }
  }
  collide(p, r) { for (const s of this.solid) { const dx = p.x - s.x, dz = p.z - s.z, q = s.r + r, d2 = dx * dx + dz * dz; if (d2 < q * q) { const d = Math.sqrt(d2) || 1; p.x = s.x + dx / d * q; p.z = s.z + dz / d * q; } } this.confine(p, r); }
  // 弯道里：直线会不会切到内墙；会就先沿着弯走一段
  bend(A, e, q) { const f = p => [p.x * A.s[0] - EDGE, p.z * A.s[1] - EDGE], [a, b] = f(e), [c, d] = f(q), x = c - a, z = d - b, t = clamp(-(a * x + b * z) / (x * x + z * z || 1), 0, 1); if (Math.hypot(a + x * t, b + z * t) > RIN + .45) return null; const w = Math.atan2(b, a), o = bent(A, w + Math.sign(Math.atan2(d, c) - w) * .42, clamp(Math.hypot(a, b), RIN + 2.5, ROUT - 2)); return { x: o[0], z: o[1] }; }
  // 前面三米内有柱子、台子正挡着：改走它边上，不然会顶着它原地踏步
  skirt(e, o) { const x = o.x - e.x, z = o.z - e.z, l = Math.hypot(x, z) || 1, dx = x / l, dz = z / l; for (const s of this.solid) { const a = s.x - e.x, b = s.z - e.z, t = a * dx + b * dz, c = a * dz - b * dx, w = s.r + .55; if (t < 0 || t > Math.min(l, s.r + 3) || Math.abs(c) > w) continue; const k = (c > 0 ? -1 : 1) * (w + .35); return { x: s.x + dz * k, z: s.z - dx * k }; } return o; }
  // 不在同一个区时，下一步往哪走：挑全程最短的那几扇门（绕圈有时比穿过中央近），先走到第一扇的另一边
  route(e, p) {
    const a = this.zoneAt(e), b = this.zoneAt(p); if (a === b) return a > 4 ? this.bend(ARCS[a - 5], e, p) : null; return this.skirt(e, this.way(e, p, a, b)); }
  way(e, p, a, b) { const D = this.doors, sig = D.map(d => d.k > .45 ? 1 : 0).join('');
    if (sig !== this.web) { this.web = sig; const n = D.length, M = this.far = D.map((d, i) => D.map((q, j) => { if (i === j) return 0; if (d.k <= .45 || q.k <= .45) return 1e6; const z = d.a === q.a || d.a === q.b ? d.a : d.b === q.a || d.b === q.b ? d.b : -1; return z < 0 ? 1e6 : z > 4 ? 37.7 : Math.hypot(d.x - q.x, d.z - q.z); })); for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) M[i][j] = Math.min(M[i][j], M[i][k] + M[k][j]); }
    let best = null, bd = 1e5; for (const d of D) { if (d.k <= .45 || d.a !== a && d.b !== a) continue; const l = Math.hypot(d.x - e.x, d.z - e.z); for (const q of D) { if (q.k <= .45 || q.a !== b && q.b !== b) continue; const t = l + this.far[d.i][q.i] + Math.hypot(q.x - p.x, q.z - p.z); if (t < bd) { bd = t; best = d; } } }
    if (!best) return { x: p.x, z: p.z }; const d = best, k = d.a === a ? 2.5 : -2.5, w = d.hw - 1.6, o = d.n[0] ? { x: d.x + d.n[0] * k, z: d.z + clamp(e.z - d.z, -w, w) } : { x: d.x + clamp(e.x - d.x, -w, w), z: d.z + d.n[1] * k }; return a > 4 && this.bend(ARCS[a - 5], e, o) || o;
  }
  // 环境音：五座厅各占多少
  air(p) { const w = [0, 0, 0, 0, 0], z = this.zoneAt(p); if (z < 5) w[z] = 1; else { const A = ARCS[z - 5], u = clamp(Math.atan2(p.z * A.s[1] - EDGE, p.x * A.s[0] - EDGE) / (Math.PI / 2), 0, 1); w[A.e[0]] = Math.sqrt(1 - u) * .8; w[A.e[1]] = Math.sqrt(u) * .8; } return w; }
  // 随便一个能站的地方。z 指定区
  spot(z) { if (z > 4) { const o = bent(ARCS[z - 5], .12 + Math.random() * 1.33, RIN + 2 + Math.random() * (ROUT - RIN - 4)); return { x: o[0], z: o[1] }; } const h = HALLS[z]; return { x: h.c[0] + [-18, -9, 0, 9, 18][Math.random() * 5 | 0], z: h.c[1] + (Math.random() * 2 - 1) * 21 }; }
  get zones() { const L = []; ZONES.forEach((h, i) => { if (!i || h.lift === 1) L.push(i); }); return L; }
  // 从吊轨上掉下来的位置：开着的地方，离她 8 到 24 米；一半落在她所在的那一区。封门时只落在里面
  dropPoint(p) { const Z = this.zones, own = this.zoneAt(p); for (let i = 0; i < 30; i++) { const q = this.spot(this.cage ?? (Math.random() < .5 ? own : Z[Math.random() * Z.length | 0])), d = Math.hypot(q.x - p.x, q.z - p.z); if (d > (this.cage === undefined || this.cage === null ? 8 : 6) && d < 24 && !this.solid.some(s => Math.hypot(s.x - q.x, s.z - q.z) < s.r + .4)) return q; } return null; }
  // 返回刚开始打开的厅或弯道。弯道要等两头的厅都开了才通
  gates(t) {
    const h = HALLS.find(h => h.g && !h.group.visible && t >= h.at); if (h) { h.group.visible = true; h.lift = 0; this.open.push(h); this.doors[HALLS.indexOf(h) - 1].want = true; if (!h.hung && !h.wild) { h.hung = true; for (const [x, z] of [[-18, -11], [-18, 11], [-9, -18], [-9, 18], [9, -4], [9, 11], [18, -11], [18, 5]]) this.hang(h.c[0] + x, h.c[1] + z); } return h; }
    const k = ARCS.findIndex(A => !A.group.visible && t >= A.at && A.e.every(i => HALLS[i].lift === 1)); if (k < 0) return null; const A = ARCS[k]; A.group.visible = true; A.lift = .001; this.doors[4 + k * 2].want = this.doors[5 + k * 2].want = true; return A;
  }
  // 锁住她所在的那一区的所有门；null 放开
  seal(z) { this.cage = z; for (const d of this.doors) d.lock = z !== null && z !== undefined && (d.a === z || d.b === z); }
  shut() { rotten.value = 0; this.cage = null; for (const h of ZONES) if (h.at) { h.group.visible = false; h.lift = 0; } for (const d of this.doors) { d.want = d.lock = false; d.k = 0; this.slide(d); } this.open = [HALLS[0]]; }
  slide(d) { const k = d.k * d.k * (3 - 2 * d.k), solid = d.k < .45; d.mesh.scale.y = Math.max(.03, 1 - k); if (solid !== d.solid) { d.solid = solid; this.phys.gate(d.i, !solid); } const c = d.lock ? [9 * (.55 + .45 * Math.sin(this.time * 9)), .1, .05] : !d.want ? [.03, .002, .001] : d.k < 1 ? [9 * (Math.sin(this.time * 24) > 0 ? 1 : .1), .5, .2] : [.5, 2.4, .9]; for (const o of d.signs) o.material.color.setRGB(...c); }
  light(dt, at) { // 走进另一座厅 3 米以后才换灯，站在门口不会闪
    const n = this.zoneAt(at), h = ZONES[n], inside = n > 4 ? Math.min(at.x * h.s[0], at.z * h.s[1]) > EDGE + 3 : Math.max(Math.abs(at.x - h.c[0]), Math.abs(at.z - h.c[1])) < HALF - 3; if (n !== this.lit && inside) { this.fade -= dt * 5; if (this.fade <= 0) { this.lit = n; this.fade = 0; const [cx, cz] = h.c; h.lamps.forEach(([x, y, z, c, , d], i) => { const l = this.lamps[i]; l.position.set(cx + x, y, cz + z); l.color.set(c); l.distance = d; }); const [p, q, c] = h.back; this.back.position.set(cx + p[0], p[1], cz + p[2]); this.back.target.position.set(cx + q[0], q[1], cz + q[2]); this.back.target.updateMatrixWorld(); this.back.color.set(c); this.dust.position.set(cx, 0, cz); } } else this.fade = Math.min(1, this.fade + dt * 3.5);
    { const K = this.wildK, w = ZONES[this.lit].wild ? this.fade : 0; K.value += (w - K.value) * (1 - Math.exp(-dt * 5)); this.sky.visible = K.value > .01; this.scene.fog.color.setRGB(.0021 + .012 * K.value, .0009 + .0036 * K.value, .0012 + .010 * K.value); this.scene.fog.density = .038 - .013 * K.value; }
    ZONES[this.lit].lamps.forEach((l, i) => this.lamps[i].intensity = l[4] * this.fade);
  }
  // 头那么高的地方，周围的灯合起来是什么颜色、多亮（1 = 白而亮）。颜色只留四成
  airAt(at, out) {
    let r = 0, g = 0, b = 0; for (const l of [...this.lamps, this.back]) { const d = l.position, q = (d.x - at.x) ** 2 + (d.y - 1.6) ** 2 + (d.z - at.z) ** 2, k = l.intensity / (q + 9); r += l.color.r * k; g += l.color.g * k; b += l.color.b * k; }
    const m = Math.max(r, g, b, 1e-4), v = .60 + .22 * Math.min(1, m / 5), t = .4; return out.setRGB(v * (1 - t + t * r / m), v * (1 - t + t * g / m), v * (1 - t + t * b / m));
  }
  // 用场景自己做环境反射，湿地面才会映出灯
  // 先放一张空的反光图：材质从一开始就是「有反光」的那一版，不必为了拍反光多编译一整套
  blank(gl) { const p = new T.PMREMGenerator(gl); this.scene.environment = p.fromScene(new T.Scene()).texture; this.scene.environmentIntensity = 0; p.dispose(); }
  reflect(gl) { const p = new T.PMREMGenerator(gl), hide = [this.dust]; hide.forEach(o => o.visible = false); const s = new T.Scene(); this.scene.environment = p.fromScene(this.scene, .02, .1, 60, { position: V(0, 1.6, 0) }).texture; this.scene.environmentIntensity = .9; hide.forEach(o => o.visible = true); p.dispose(); }
  // 刀经过一具肉：在刀口的位置给一个冲量；砍够了就断开，下半截自己掉下去
  cut(m, at, dir, power) { this.phys.hit(m, at, dir, power); if (m.cut) return false; m.hp -= 1; if (m.hp > 0) return false; this.phys.sever(m, dir); return true; }
  update(dt, at, camPos) {
    this.time += dt; const t = tick.value = this.wildT.value = this.time; this.sky.position.copy(camPos); for (const h of this.open) h.growth.update(t, gulp.value[HALLS.indexOf(h)]); ARCS.forEach((A, i) => { if (A.lift) A.growth.update(t, gulp.value[5 + i]); }); if ((this.tick = (this.tick || 0) + 1) % 3 === 0) this.back.shadow.needsUpdate = true; this.shaft.uniforms.t.value = t; this.fan.rotation.z = t * 1.1;
    this.light(dt, at); this.tube.visible = Math.sin(t * 13) * Math.sin(t * 3.7) + Math.sin(t * 41) * .3 > -.45; if (!this.lit && !this.tube.visible) this.lamps[3].intensity = 4; this.back.intensity = ZONES[this.lit].back[3] * this.fade * (.86 + .14 * Math.sin(t * 6.6)); this.shaft.uniforms.c.value.setRGB(1, .4, .24);
    for (const h of ZONES) if (h.at && h.group.visible && h.lift < 1) h.lift = Math.min(1, h.lift + dt / 1.6);
    for (const d of this.doors) { const to = d.want && !d.lock ? 1 : 0; if (d.k !== to) d.k = to ? Math.min(1, d.k + dt / 1.6) : Math.max(0, d.k - dt / .35); this.slide(d); }
    const d = V(at.x - camPos.x, 0, at.z - camPos.z).normalize(); this.key.position.set(at.x - d.x * 2.6 + d.z * 1.5, 6.6, at.z - d.z * 2.6 - d.x * 1.5); this.key.target.position.set(at.x + d.x * .6, .9, at.z + d.z * .6);
    pool.at.value.set(at.x + d.x * 3.6 - d.z * 1.6, 3.2, at.z + d.z * 3.6 + d.x * 1.6); pool.to.value.set(at.x, 1.2, at.z);
    // 停电：灯、背光、环境反射、看得见的灯泡一起灭；她身边留一点点，看得见自己
    { const k = 1 - (this.dim || 0); dark.value = 1 - k; for (const l of this.lamps) l.intensity *= k * k; this.back.intensity *= k * k; this.key.intensity = 230 * (.045 + .955 * k); pool.c.value.setRGB(1, .069, .03).multiplyScalar(190 * (.02 + .98 * k)); this.scene.environmentIntensity = .9 * (.04 + .96 * k); this.shaft.uniforms.c.value.multiplyScalar(k); this.rim.intensity = 5 * (.12 + .88 * k); this.hemi.intensity = .32 * (.05 + .95 * k); for (const b of this.bulbs) b.visible = k > .45; if (k <= .45) this.tube.visible = false; }
    // 开枪那一下：枪口的火把地面和怪照亮
    if (this.blaze > .01) { const b = this.blaze; pool.c.value.r += 620 * b; pool.c.value.g += 250 * b; pool.c.value.b += 70 * b; this.blaze *= Math.exp(-dt * 24); }
    // 全白房间：没有方向的白光，没有脚边那圈红
    { const h = this.hemi, w = !!this.arena; h.color.set(w ? 0xffffff : 0x33303c); h.groundColor.set(w ? 0xd8d4d2 : 0x1a0606); if (w) { h.intensity = 2.5; this.key.intensity = 90; pool.c.value.setScalar(0); this.rim.intensity = 0; this.scene.fog.color.setRGB(3.1, 3.1, 3.1); this.scene.fog.density = .004; } }
    this.phys.step(dt, at); const im = this.im; let any = false;
    for (const m of this.meat) { if (this.tick % 20 === m.i % 20 && this.tick > 400 && Math.hypot(m.x - at.x, m.z - at.z) > 13) this.phys.rest(m); if (this.phys.still(m)) { if (m.quiet) continue; m.quiet = true; } else m.quiet = false; any = true; const set = (b, o, im, i) => { this.phys.copy(b, o); o.updateMatrix(); im.setMatrixAt(i, o.matrix); }; set(m.top, m.a, im.a, m.i); set(m.low, m.b, im.b, m.i); m.chain.forEach((c, i) => set(c, m.links[i], im.l, m.i * 4 + i)); m.x = m.a.position.x; m.z = m.a.position.z; } if (any) for (const k in im) im[k].instanceMatrix.needsUpdate = true;
  }
}

// 血与火星：同一个池子；血落地变成地上的血迹
export class Gore {
  constructor(scene, n = 1500, marks = 420) {
    this.n = n; this.i = 0; this.p = Array.from({ length: n }, () => ({ on: 0, x: V(0, 0, 0), v: V(0, 0, 0), s: 0, k: 0 })); const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4); this.b = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4); g.setAttribute('a', this.a); g.setAttribute('b', this.b); g.instanceCount = 0;
    this.m = new T.Mesh(g, new T.ShaderMaterial({ side: T.DoubleSide, transparent: true, depthWrite: false, vertexShader: `attribute vec4 a,b;varying vec2 u;varying float k,z;void main(){u=position.xy;k=b.w;vec4 c=viewMatrix*vec4(a.xyz,1.);vec3 v=mat3(viewMatrix)*b.xyz;float l=length(v.xy);vec2 d=l>.01?v.xy/l:vec2(0,1),e=vec2(-d.y,d.x);float r=a.w;c.xy+=e*position.x*r+d*position.y*r*(1.+min(l*(k>.5?.22:.13)/max(r*22.,.3),k>.5?16.:7.));z=-c.z;gl_Position=projectionMatrix*c;}`,
      fragmentShader: `varying vec2 u;varying float k,z;void main(){float d=length(u);if(d>1.)discard;if(k>.5)gl_FragColor=vec4(vec3(9.,3.6,.9)*(1.-d),1.-d);else{float s=smoothstep(.5,.0,length(u-vec2(-.3,.35)));gl_FragColor=vec4(vec3(.10,.004,.004)*(.5+.5*u.y)+vec3(.5,.25,.22)*s*.22,smoothstep(1.,.75,d)*exp(-z*.03)*smoothstep(.5,1.5,z));/*贴着镜头的血滴淡掉，不然放大成一个球挡在人身上*/}}` })); this.m.frustumCulled = false; scene.add(this.m);
    this.mn = marks; this.mi = 0; const q = new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2); this.marks = new T.InstancedMesh(q, new T.MeshStandardMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), marks); this.marks.count = 0; this.marks.frustumCulled = false; this.marks.receiveShadow = true;
    this.marks.material.onBeforeCompile = s => { s.uniforms.nz = noise; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 mu;varying vec2 ms;').replace('#include <begin_vertex>', '#include <begin_vertex>\nmu=position.xz;ms=instanceMatrix[3].xz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D nz;varying vec2 mu;varying vec2 ms;').replace('#include <color_fragment>', 'float r=length(mu),e=texture2D(nz,normalize(mu+1e-4)*.11+ms*.37).b*.6+texture2D(nz,mu*.16+ms).g*.5;float k=smoothstep(.0,.07,e*1.25-r+.08);if(k<.02)discard;diffuseColor=vec4(.05,.0015,.002,k*.94);').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=.1;'); };
    scene.add(this.marks); this.o = new T.Object3D();
  }
  // sheet：连着喷的大片血（滑铲）。又细又密，只有少数落地留痕，不然一秒就把整场的血迹名额用光
  spray(at, dir, n, speed, spread, spark = 0, sheet = 0) { for (let i = 0; i < n; i++) { const p = this.p[this.i = (this.i + 1) % this.n], a = Math.random() * 6.28, c = Math.random() * 2 - 1, s = Math.sqrt(1 - c * c); p.on = spark ? .25 + Math.random() * .3 : 2.5; p.k = spark; p.dry = sheet ? Math.random() < .9 : undefined; p.x.copy(at); p.v.set(dir.x + s * Math.cos(a) * spread, dir.y + c * spread, dir.z + s * Math.sin(a) * spread).multiplyScalar(speed * (.25 + Math.random() ** 1.5)); p.s = spark ? .006 + Math.random() * .007 : (.008 + Math.random() ** 3 * .05) * (sheet ? .62 : 1); } }
  mark(x, z, s, dx = 0, dz = 0) { if (this.room?.on) return this.room.floor(x, z, s * .8, dx, dz); const o = this.o, i = this.mi = (this.mi + 1) % this.mn, l = Math.hypot(dx, dz); o.position.set(x, .004 + i * 6e-6, z); o.rotation.set(0, l > .1 ? Math.atan2(dx, dz) : Math.random() * 6.28, 0); o.scale.set(s, 1, s * (1 + Math.min(l * .16, 2.6))); o.updateMatrix(); this.marks.setMatrixAt(i, o.matrix); this.marks.count = Math.min(this.mn, Math.max(this.marks.count, i + 1)); this.marks.instanceMatrix.needsUpdate = true; }
  update(dt) { let n = 0; for (const p of this.p) { if (p.on <= 0) continue; p.on -= dt; p.v.y -= (p.k ? 9 : 13) * dt; p.v.multiplyScalar(1 - .5 * dt); p.x.addScaledVector(p.v, dt); if (this.room?.on && !p.k) { const e = this.room.edge; if (Math.abs(p.x.x - e[0]) > e[2] || Math.abs(p.x.z - e[1]) > e[2]) { if (p.s > .012) this.room.side(p.x.x, p.x.y, p.x.z, p.s * (2 + Math.random() * 4)); p.on = 0; continue; } } if (p.x.y < .01) { if (p.k) { p.v.y = Math.abs(p.v.y) * .4; p.x.y = .012; } else { if (p.s > (p.dry === false ? .01 : .016) && !p.dry) this.mark(p.x.x, p.x.z, p.s * (3 + Math.random() * 6), p.v.x, p.v.z); p.on = 0; continue; } } this.a.array.set([p.x.x, p.x.y, p.x.z, p.s], n * 4); this.b.array.set([p.v.x, p.v.y, p.v.z, p.k], n * 4); n++; } this.m.geometry.instanceCount = n; this.a.needsUpdate = this.b.needsUpdate = true; }
}
