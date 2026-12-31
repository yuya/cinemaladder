/* 手回し映写機のガラスのダイヤルと、真ん中の映写レンズ（/2026best で使う）。
   どちらも WebGL で、1コマを1回の描画で済ませる（重ね描きをやめて、古い iPhone や Mac でも軽く回るように）。
   使えない端末では dial-2d.js（同じ見た目を Canvas 2D で描く、重い予備）を読み込む。
   使い方：const d=Dial(canvas,取っ手の角度);d.turn(角度)　const l=Lens(canvas);l.draw(位置, 番号=>画像か null, 番号=>絵の明るさ) */
const GLK=(()=>{
const VS='attribute vec2 a;varying vec2 v;uniform vec4 q;void main(){v=a;vec2 p=q.xy+a*q.zw;gl_Position=vec4(p.x*2.-1.,1.-p.y*2.,0,1);}';
const open=cv=>{const o={alpha:true,antialias:false,depth:false,stencil:false,premultipliedAlpha:true};try{return cv.getContext('webgl',o)}catch{return null}};
const prog=(g,fs)=>{const p=g.createProgram();for(const[t,s]of[[g.VERTEX_SHADER,VS],[g.FRAGMENT_SHADER,'precision highp float;varying vec2 v;'+fs]]){const h=g.createShader(t);g.shaderSource(h,s);g.compileShader(h);g.attachShader(p,h)}g.bindAttribLocation(p,0,'a');g.linkProgram(p);if(!g.getProgramParameter(p,g.LINK_STATUS))throw Error(g.getProgramInfoLog(p)||'gl');
  const u={},n=g.getProgramParameter(p,g.ACTIVE_UNIFORMS);for(let i=0;i<n;i++){const x=g.getActiveUniform(p,i).name;u[x]=g.getUniformLocation(p,x)}return{p,u}};
const quad=g=>{g.bindBuffer(g.ARRAY_BUFFER,g.createBuffer());g.bufferData(g.ARRAY_BUFFER,new Float32Array([0,0,1,0,0,1,1,1]),g.STATIC_DRAW);g.enableVertexAttribArray(0);g.vertexAttribPointer(0,2,g.FLOAT,false,0,0)};
const tex=(g,unit,src,w,h,f)=>{const t=g.createTexture();g.activeTexture(g.TEXTURE0+unit);g.bindTexture(g.TEXTURE_2D,t);for(const[k,x]of[[g.TEXTURE_MIN_FILTER,g.LINEAR],[g.TEXTURE_MAG_FILTER,g.LINEAR],[g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE],[g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE]])g.texParameteri(g.TEXTURE_2D,k,x);
  if(w)g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false),g.texImage2D(g.TEXTURE_2D,0,f||g.RGBA,w,h,0,f||g.RGBA,g.UNSIGNED_BYTE,src);else g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true),g.texImage2D(g.TEXTURE_2D,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,src);return t};
/* アプリの切り替えなどで描く場所を失ったら、作り直す */
const keep=(cv,make,again)=>{cv.addEventListener('webglcontextlost',e=>{e.preventDefault();again(null)});cv.addEventListener('webglcontextrestored',()=>{try{again(make())}catch{}})};
let old;const spare=()=>old=old||new Promise((ok,ng)=>{const s=document.createElement('script');s.src='/dial-2d.js';s.onload=ok;s.onerror=ng;document.head.append(s)});
return{open,prog,quad,tex,keep,spare}})();

const Dial=(cv,D0)=>{
const T=Math.PI*2,D=T/360,S=560,U=S/222;cv.width=cv.height=S;
const g=GLK.open(cv);
if(!g){let r=0,x=null;GLK.spare().then(()=>{x=Dial2D(cv,D0);x.turn(r)}).catch(()=>{});return{turn(v){r=v;x?.turn(v)}}}
/* ---- 部品の絵（はじめに1度だけ） ---- */
const mk=(n=S,read)=>{const c=document.createElement('canvas');c.width=c.height=n;const k=c.getContext('2d',{willReadFrequently:!!read});k.setTransform(U,0,0,U,n/2,n/2);return k};
const cir=(k,x,y,r,f)=>{k.beginPath();k.arc(x,y,Math.max(0,r),0,T);if(f){k.fillStyle=f;k.fill()}};
const conic=(k,cs)=>{const q=k.createConicGradient(-2.36,0,0);cs.forEach((c,i)=>q.addColorStop(i/(cs.length-1),c));return q};
const wheel=mk(S,1);cir(wheel,0,0,84,'#fff');wheel.globalCompositeOperation='destination-out';for(let i=0;i<6;i++){wheel.save();wheel.rotate(i*T/6);wheel.beginPath();wheel.arc(0,0,69,.12,T/6-.12);wheel.arc(0,0,38,T/6-.26,.26,true);wheel.closePath();wheel.fill();wheel.restore()}
const arm=mk(S,1);arm.fillStyle='#fff';arm.beginPath();arm.arc(0,0,41,.5,T-.5);arm.lineTo(76,-10);arm.arc(76,0,10,-T/4,T/4);arm.closePath();arm.fill();
const soft=(m,sh)=>{const c=document.createElement('canvas');c.width=c.height=S;const k=c.getContext('2d',{willReadFrequently:true});k.shadowColor='#000b';k.shadowBlur=sh*U*.9;k.shadowOffsetX=S*2;k.drawImage(m.canvas,-S*2,0);return k};
/* 赤＝車輪、緑＝腕、青＝車輪の影、透明度＝腕の影 */
const masks=(()=>{const o=new Uint8Array(S*S*4);[wheel,arm,soft(wheel,6),soft(arm,8)].forEach((k,j)=>{const d=k.getImageData(0,0,S,S).data;for(let i=3,q=j;i<d.length;i+=4,q+=4)o[q]=d[i]});return o})();
/* ガラスの照り返し：光は左上に固定なので、向きだけで決まる */
const light=(()=>{const a=[0x8c,0x2b,0x12,0x2e,0x66,0x24,0x0e,0x30,0x8c],o=new Uint8Array(512);for(let i=0;i<512;i++){const t=i/511*8,k=Math.min(7,t|0);o[i]=a[k]+(a[k+1]-a[k])*(t-k)}return o})();
let wear=null;
/* 動かない台座 */
const still=()=>{const k=mk();k.save();k.shadowColor='#0009';k.shadowBlur=18;k.shadowOffsetY=12;cir(k,0,0,99,'#1c1c22');k.restore();k.globalCompositeOperation='destination-out';cir(k,0,0,99,'#000');k.globalCompositeOperation='source-over';let q=k.createRadialGradient(0,0,60,0,0,100);q.addColorStop(0,'#ffffff0d');q.addColorStop(.7,'#ffffff14');q.addColorStop(1,'#ffffff42');cir(k,0,0,99,q);q=k.createLinearGradient(-50,-90,50,95);q.addColorStop(0,'#ffffff3d');q.addColorStop(.42,'#ffffff08');q.addColorStop(1,'#0000004d');cir(k,0,0,99,q);
  k.lineWidth=1.3;k.strokeStyle=conic(k,['#fff','#ffffff55','#ffffff1f','#ffffff30','#ffffffd0','#ffffff40','#ffffff1a','#ffffff55','#fff']);k.beginPath();k.arc(0,0,98.6,0,T);k.stroke();k.lineWidth=.7;k.strokeStyle='#ffffff30';k.beginPath();k.arc(0,0,88,0,T);k.stroke();for(let i=0;i<6;i++){const x=Math.cos(i*T/6+.52)*93.3,y=Math.sin(i*T/6+.52)*93.3;cir(k,x,y,2,'#ffffff40');cir(k,x-.5,y-.6,.8,'#fff')}
  if(wear)k.drawImage(wear,0,S,S,S,-111,-111,222,222);return k.canvas};
/* 中央の穴のふち（穴には Lens を置く） */
const rim=()=>{const k=mk();k.lineWidth=1.1;k.strokeStyle=conic(k,['#ffffff70','#ffffff28','#ffffff18','#ffffff50','#ffffffd0','#ffffff50','#ffffff18','#ffffff28','#ffffff70']);k.beginPath();k.arc(0,0,40.4,0,T);k.stroke();return k.canvas};
/* 取っ手：半透明のピンクのガラス玉。左半分＝玉、右半分＝手前の照り返し。間に、回るくすみ（指紋と曇り）をはさむ */
const KN=184,KU=KN/U,ball=()=>{const c=document.createElement('canvas');c.width=KN*2;c.height=KN;const k=c.getContext('2d'),R=18.5;k.setTransform(U,0,0,U,KN/2,KN/2);
  let q=k.createRadialGradient(3,9,6,3,9,25);q.addColorStop(0,'#0009');q.addColorStop(1,'#0000');cir(k,3,9,25,q);q=k.createRadialGradient(4,7,1,0,0,R);q.addColorStop(0,'#ffc2cd');q.addColorStop(.5,'#f26d85e6');q.addColorStop(.86,'#a92c48e6');q.addColorStop(1,'#ff9fb0');cir(k,0,0,R,q);
  k.setTransform(U,0,0,U,KN*1.5,KN/2);k.lineWidth=.9;k.strokeStyle='#ffffffb0';k.beginPath();k.arc(0,0,18,2.7,5.2);k.stroke();k.translate(-5.5,-8.5);k.rotate(-.6);k.scale(1,.55);q=k.createRadialGradient(0,0,0,0,0,8.5);q.addColorStop(0,'#fff');q.addColorStop(.5,'#ffffffb8');q.addColorStop(1,'#fff0');cir(k,0,0,8.5,q);return c};
const FS=`uniform sampler2D B,M,L,W,R,K;uniform vec4 r;uniform vec2 k,n;uniform float w;
vec4 o;void put(vec4 c){o=c+o*(1.-c.a);}
vec2 t(vec2 p,vec2 a){return vec2(p.x*a.x+p.y*a.y,p.y*a.x-p.x*a.y)/222.+.5;}
void white(float a){put(vec4(a));}
void main(){vec2 p=(v-.5)*222.;float d=length(p);if(d<39.){gl_FragColor=vec4(0);return;}o=texture2D(B,v);if(d<98.){   // 穴の中と、車輪の外は計算しない
 float f=texture2D(L,vec2((fract((atan(p.y,p.x)+2.36)/6.2831853)*511.+.5)/512.,.5)).r;
 float s=texture2D(M,t(p-vec2(2.4,6.),r.xy)).b*.42;put(vec4(0,0,0,s));
 float m=texture2D(M,t(p,r.xy)).r;white(f*m*.62);
 white(m*(1.-texture2D(M,t(p-vec2(1.,1.3),r.xy)).r)*.95);white(m*(1.-texture2D(M,t(p+vec2(.8,1.),r.xy)).r)*.5);
 if(w>0.&&d<90.)put(texture2D(W,t(p,r.xy)*.5)*w);
 s=texture2D(M,t(p-vec2(3.2,8.),r.zw)).a*.42;put(vec4(0,0,0,s));
 m=texture2D(M,t(p,r.zw)).g;white(f*m);
 white(m*(1.-texture2D(M,t(p-vec2(1.,1.3),r.zw)).g)*.95);white(m*(1.-texture2D(M,t(p+vec2(.8,1.),r.zw)).g)*.5);
 if(w>0.&&d<90.)put(texture2D(W,t(p,r.zw)*.5+vec2(.5,0.))*w);
 }if(d<42.){o*=smoothstep(39.8,40.2,d);put(texture2D(R,v));}
 vec2 q=p-k,h=q/${KU.toFixed(5)}+.5;if(h.x>0.&&h.x<1.&&h.y>0.&&h.y<1.){put(texture2D(K,vec2(h.x*.5,h.y)));
  vec2 e=vec2(q.x*n.x+q.y*n.y,q.y*n.x-q.x*n.y)/37.;if(w>0.&&max(abs(e.x),abs(e.y))<.49)put(texture2D(W,vec2(.5)+(e+.5)*${(148/1120).toFixed(6)})*w);
  put(texture2D(K,vec2(.5+h.x*.5,h.y)));}
 gl_FragColor=o;}`;
let P=null,rot=0,k=0,kv=0,av=0,last=0,raf=0;
const make=()=>{const x=GLK.prog(g,FS);GLK.quad(g);g.useProgram(x.p);GLK.tex(g,0,still());GLK.tex(g,1,masks,S,S);GLK.tex(g,2,light,512,1,g.LUMINANCE);GLK.tex(g,4,rim());GLK.tex(g,5,ball());if(wear)GLK.tex(g,3,wear);else GLK.tex(g,3,new Uint8Array(4),1,1);
  ['B','M','L','W','R','K'].forEach((n,i)=>g.uniform1i(x.u[n],i));g.uniform4f(x.u.q,0,0,1,1);g.uniform1f(x.u.w,wear?1:0);g.viewport(0,0,S,S);g.disable(g.BLEND);return x.u};
const draw=()=>{if(!P)return;const a=rot*D,h=a+D0*D;g.uniform4f(P.r,Math.cos(a),Math.sin(a),Math.cos(h),Math.sin(h));g.uniform2f(P.k,Math.cos(h)*76,Math.sin(h)*76);g.uniform2f(P.n,Math.cos(k),Math.sin(k));g.drawArrays(g.TRIANGLE_STRIP,0,4)};
/* つまみは、腕の動きに引かれて逆向きに回り始め、腕が止まったあとも少し空回りして止まる */
let seenRot=0;function step(n){const dt=Math.min(.05,Math.max(.004,(n-last)/1e3));last=n;const v=(rot-seenRot)*D/dt;seenRot=rot;av+=(v-av)*Math.min(1,dt*18);
  const drive=Math.max(-37,Math.min(37,-3.45*av)),on=Math.abs(av)>.12;kv+=(on?drive-kv:-kv)*(1-Math.exp(-dt*(on?9:1.9)));k=(k+kv*dt)%T;draw();raf=Math.abs(kv)>.05||Math.abs(av)>.02?requestAnimationFrame(step):0;if(!raf)kv=av=0}
P=make();draw();GLK.keep(cv,make,p=>{P=p;draw()});
/* 汚れ（曇りのムラ・手垢・ほこり）は焼いてある絵を読む。左上＝車輪、右上＝腕、左下＝台座、右下＝つまみ */
const im=new Image();im.onload=()=>{wear=im;if(P)P=make();draw()};im.src='/brand/dial-wear.webp';
return{turn(r){if(r===rot)return;rot=r;if(!raf){last=performance.now();raf=requestAnimationFrame(step)}},redraw:draw,get grip(){return k}}};

/* 真ん中のボタンの映写レンズ。奥にある絵（いまの作品のポスター）を、縁で強く曲げて映す。
   文字を読めるように、絵の明るさに合わせて暗い層の濃さを変える（明るい絵ほど濃く。文字の後ろはさらに少し濃く） */
const Lens=cv=>{
const S=200,N=44;cv.width=cv.height=S;const g=GLK.open(cv);
if(!g){let x=null;GLK.spare().then(()=>{x=Lens2D(cv)}).catch(()=>{});return{draw:(p,i)=>x?x.draw(p,i):true}}
const cl=(v,a,b)=>Math.max(a,Math.min(b,v)),COPY='uniform sampler2D A;uniform float e;void main(){vec2 p=vec2(v.x,v.y);gl_FragColor=e>0.?(texture2D(A,p+vec2(e,e))+texture2D(A,p+vec2(-e,e))+texture2D(A,p+vec2(e,-e))+texture2D(A,p-vec2(e,e)))*.25:vec4(texture2D(A,p).rgb,1.);}',
FS=`uniform sampler2D A,Z;uniform float dim;
vec3 at(sampler2D s,vec2 u,float f,float c){return vec3(texture2D(s,.5+u*(f+c)*.5).r,texture2D(s,.5+u*f*.5).g,texture2D(s,.5+u*(f-c)*.5).b);}
float sq(float x){return x*x;}
void main(){vec2 u=(v-.5)*${S}./98.5;float r=length(u),aa=clamp((1.-r)*98.5+.5,0.,1.);if(aa<=0.){gl_FragColor=vec4(0);return;}
 float e=max(1.-r,0.),dl=r>0.?-(u.x/r*.55+u.y/r*.835):0.,t=clamp(e/.34,0.,1.),b=pow(1.-t,2.4),f=.74-1.1*b,c=.05*b;
 float rim=exp(-sq((e-.022)/.02)),z=exp(-sq((r-.8)/.012)),pd=max(0.,dl),nd=max(0.,-dl);
 float l=clamp((rim*(.14+.95*pow(pd,2.2)+.7*nd*nd*nd)+b*.16*pd+z*.16+exp(-(sq(u.x+.42)/.03+sq(u.y+.6)/.01))*.42)*1.1,0.,1.);
 float m=(1.-clamp(b*.34*nd*(1.-rim)+exp(-sq((r-.9)/.09))*.3,0.,.8))*(1.-min(.8,dim*(1.-b*.6+.16*exp(-(u.x*u.x/.32+u.y*u.y/.07)))));
 vec3 q=mix(at(A,u,f,c),at(Z,u,f,c),clamp(b*3.2,0.,1.));gl_FragColor=vec4(q*m*(1.-l)+l,1.)*aa;}`;
let G=null,dim=.4;const have=new Map();   // ポスター → 送りずみの絵（使った順に24枚まで）
const make=()=>{have.clear();const c=GLK.prog(g,COPY),l=GLK.prog(g,FS);GLK.quad(g);const fb=[[S,1],[N,2]].map(([n,unit])=>{const t=GLK.tex(g,unit,null,n,n),f=g.createFramebuffer();g.bindFramebuffer(g.FRAMEBUFFER,f);g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_2D,t,0);return f});g.useProgram(l.p);g.uniform1i(l.u.A,1);g.uniform1i(l.u.Z,2);g.uniform4f(l.u.q,0,1,1,-1);g.useProgram(c.p);g.uniform1i(c.u.A,0);return{c,l,fb}};
const send=im=>{const t=GLK.tex(g,0,im);if(have.size>23){const[o,q]=have.entries().next().value;have.delete(o);g.deleteTexture(q)}return t};
G=make();GLK.keep(cv,make,x=>{G=x;API.ready?.()});
const API={ready:null,draw(pos,img,lum){if(!G||g.isContextLost())return false;const{c,l,fb}=G;let L=0,W=0;
  g.useProgram(c.p);g.activeTexture(g.TEXTURE0);g.bindFramebuffer(g.FRAMEBUFFER,fb[0]);g.viewport(0,0,S,S);g.clearColor(.141,.141,.169,1);g.clear(g.COLOR_BUFFER_BIT);g.uniform1f(c.u.e,0);const w=1.12,h=w*1.5;
  for(let k=Math.floor(pos)-1;k<=pos+2;k++){const m=img(k);if(!m)continue;const a=Math.max(0,1-Math.abs(k-pos));L+=a*(lum?.(k)??.45);W+=a;const t=have.get(m)||send(m);have.delete(m);have.set(m,t);g.bindTexture(g.TEXTURE_2D,t);g.uniform4f(c.u.q,.5-w/2+(k-pos)*w,.5+h*.45,w,-h);g.drawArrays(g.TRIANGLE_STRIP,0,4)}
  g.bindFramebuffer(g.FRAMEBUFFER,fb[1]);g.viewport(0,0,N,N);g.uniform1i(c.u.A,1);g.uniform1f(c.u.e,1.1/S);g.uniform4f(c.u.q,0,1,1,-1);g.drawArrays(g.TRIANGLE_STRIP,0,4);g.uniform1i(c.u.A,0);
  const goal=cl(1-.36/Math.max(L+.14*(1-W),.01),.3,.66);dim+=(goal-dim)*.35;
  g.useProgram(l.p);g.bindFramebuffer(g.FRAMEBUFFER,null);g.viewport(0,0,S,S);g.uniform1f(l.u.dim,dim);g.uniform4f(l.u.q,0,0,1,1);g.drawArrays(g.TRIANGLE_STRIP,0,4);
  return Math.abs(goal-dim)>.01}};return API};
