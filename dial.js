/* 手回し映写機のガラスのダイヤル（/flow で使う）。
   車輪と腕は渡された角度で回り、取っ手は軸のまわりを自分で回る。光は左上に固定して描く。
   汚れ（曇りのムラ・手垢・ほこり）は、最初に出したあとで1部品ずつ焼き、部品と一緒に回す。
   使い方：const d=Dial(canvas,ボタン,取っ手の角度);d.turn(角度) */
const Dial=(cv,btn,D0)=>{
const T=Math.PI*2,D=T/360,L=0;
const S=560,U=S/222,mk=()=>{const c=document.createElement('canvas');c.width=c.height=S;const g=c.getContext('2d');g.setTransform(U,0,0,U,S/2,S/2);return g};
const wipe=g=>{g.save();g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,S,S);g.restore()};
const cir=(g,x,y,r,f)=>{g.beginPath();g.arc(x,y,Math.max(0,r),0,T);if(f){g.fillStyle=f;g.fill()}};
const conic=(g,cs,x=0,y=0,off=-2.36)=>{const q=g.createConicGradient(off,x,y);cs.forEach((c,i)=>q.addColorStop(i/(cs.length-1),c));return q};
const mask=f=>{const g=mk();g.fillStyle='#fff';f(g);return g.canvas};
const cut=(g,f)=>{g.globalCompositeOperation='destination-out';f();g.globalCompositeOperation='source-over'};
const tm=mk(),li=mk();
const soft=(m,sh)=>{const c=document.createElement('canvas');c.width=c.height=S;const g=c.getContext('2d');g.shadowColor='#000b';g.shadowBlur=sh*U*.9;g.shadowOffsetX=S*2;g.drawImage(m,-S*2,0);return c};
const wheel=mask(g=>{cir(g,0,0,84,'#fff');cut(g,()=>{for(let i=0;i<6;i++){g.save();g.rotate(i*T/6);g.beginPath();g.arc(0,0,69,.12,T/6-.12);g.arc(0,0,38,T/6-.26,.26,true);g.closePath();g.lineJoin='round';g.fill();g.restore()}})});
const arm=mask(g=>{g.beginPath();g.arc(0,0,41,.5,T-.5);g.lineTo(76,-10);g.arc(76,0,10,-T/4,T/4);g.closePath();g.fill()});
const disc=mask(g=>cir(g,0,0,100,'#fff')),knob=mask(g=>cir(g,0,0,100,'#fff')),face=mask(g=>cir(g,0,0,84,'#fff'));
let rs=7;const rnd=()=>(rs=(rs*16807)%2147483647)/2147483647,GR=(()=>{const a=new Float32Array(65536);for(let i=0;i<65536;i++)a[i]=rnd();return a})();
const vn=(x,y)=>{const i=Math.floor(x),j=Math.floor(y),f=x-i,h=y-j,u=f*f*(3-2*f),w=h*h*(3-2*h),q=(a,b)=>GR[(a&255)+((b&255)<<8)];return(q(i,j)*(1-u)+q(i+1,j)*u)*(1-w)+(q(i,j+1)*(1-u)+q(i+1,j+1)*u)*w},fb=(x,y)=>vn(x,y)*.55+vn(x*2.1+9,y*2.1)*.28+vn(x*4.3,y*4.3+5)*.17,ss=(a,b,x)=>{x=Math.max(0,Math.min(1,(x-a)/(b-a)));return x*x*(3-2*x)};
/* 汚れ：透明度のムラ（曇り）、手垢（指紋と、のびた皮脂）、すみにたまるほこり。
   z:模様の大きさ pr:指紋 [x,y,向き,大きさ] dk:白いボタン用に暗くする */
function wearG(m,L,seed,z,pr,dk=0){rs=seed*977+3;const k=.35,c=document.createElement('canvas');c.width=c.height=S;const g=c.getContext('2d'),sm=document.createElement('canvas'),N=Math.round(34/Math.sqrt(z));sm.width=sm.height=N;sm.getContext('2d').drawImage(m,0,0,N,N);g.imageSmoothingQuality='high';g.drawImage(sm,0,0,S,S);const B=g.getImageData(0,0,S,S).data;g.clearRect(0,0,S,S);g.drawImage(m,0,0);const I=g.getImageData(0,0,S,S),d=I.data;
  const HZ=dk?[120,122,132]:[222,230,240],GS=dk?[128,116,104]:[255,250,238],DU=dk?[118,108,94]:[216,207,190],ps=pr.slice(0,1+L).map(([x,y,r,q])=>[x,y,Math.cos(r),Math.sin(r),q]);
  for(let y=0;y<S;y++)for(let x=0;x<S;x++){const i=(y*S+x)*4,al=d[i+3];if(!al)continue;const X=(x-S/2)/U,Y=(y-S/2)/U,ra=Math.hypot(X,Y),an=Math.abs(Math.atan2(Y,X))+ra*.012,u=X/z,v=Y/z,e=1-B[i+3]/255,w=fb(u/30+seed*3+50,v/30+seed+50),w2=fb(u/13+seed*5+80,v/13+90),
      /* 指がよく通る輪は、こすれて透明に近い */
      rub=z===1?ss(62,72,ra)*(1-ss(80,90,ra))*ss(.3,.6,vn(an*1.6+20,seed)):0,
      haze=(ss(.34,.74,w)*.30+ss(.5,.78,w2)*ss(.4,.65,w)*.16+.03)*k*(1-.75*rub),
      smear=ss(.52,.82,vn(ra/z/9+seed*4+30,an*(z===1?2.2:1.2)+60)*.75+w2*.3)*(.55+.45*vn(ra/z/1.7+70,an*3+12))*.2*k,
      dust=(ss(.12,.5,e)*(.35+.65*w2)*.5+ss(.55,.9,w2)*.05)*Math.min(1.5,k),spk=rnd()<.006*k*(.4+e*3+w)?.25+rnd()*.55:0;
      let f=0;for(const[px,py,co,si,q]of ps){const a=X-px,b=Y-py,A=(a*co+b*si)/q,Q=(b*co-a*si)/q,r=(A/11.5)**2+(Q/16)**2;if(r>2.6)continue;const tr=Q>0?ss(2.6,.2,(A/10)**2+(Q/27)**2)*.42*vn(A/1.3+px,Q/14+py):0;const t=Math.hypot(A*1.15,(Q-2)*.8+Math.abs(A)*.22),wv=vn(A/5+px,Q/5+py)*1.5,rg=.5+.5*Math.sin((t+wv)*(q>2?9:5.6));f=Math.max(f,tr,(1-ss(.45,1.1,r))*(.42+.5*rg*ss(.3,.65,vn(A/5+py,Q/5+9)))*(.45+.55*vn(A/3.4+py,Q/3.4+30)))}
      f*=.52*Math.min(1.35,.55+k*.45);
      let R=0,G=0,Bb=0,A=0;const over=(C,a)=>{a=Math.min(.92,a);if(a<=0)return;const o=a+A*(1-a);R=(C[0]*a+R*A*(1-a))/o;G=(C[1]*a+G*A*(1-a))/o;Bb=(C[2]*a+Bb*A*(1-a))/o;A=o},h=dk?.75:1;
      over(HZ,haze*h);over(GS,smear*h);over(DU,dust*h);over(GS,f*h);over(DU,spk);d[i]=R;d[i+1]=G;d[i+2]=Bb;d[i+3]=A*al}
  g.putImageData(I,0,0);return c}
const tex=(g,c,a,x=0,y=0,z=1)=>{g.save();g.translate(x,y);g.rotate(a);g.scale(z,z);g.drawImage(c,-111,-111,222,222);g.restore()};
function glass(g,m,a,al=1,sh=6){const w=(m.sd=m.sd||soft(m,sh));g.save();g.globalAlpha=.42;g.translate(sh*.4,sh);g.rotate(a);g.drawImage(w,-111,-111,222,222);g.restore();
  const sha=(k,dx,dy)=>{k.save();k.translate(dx,dy);k.rotate(a);k.drawImage(m,-111,-111,222,222);k.restore()},put=(c,o)=>{g.globalAlpha=o;g.drawImage(c,-111,-111,222,222);g.globalAlpha=1};
  wipe(tm);sha(tm,0,0);tm.globalCompositeOperation='source-in';tm.fillStyle=conic(tm,['#ffffff8c','#ffffff2b','#ffffff12','#ffffff2e','#ffffff66','#ffffff24','#ffffff0e','#ffffff30','#ffffff8c']);tm.fillRect(-111,-111,222,222);tm.globalCompositeOperation='source-over';put(tm.canvas,al);
  for(const[dx,dy,o]of[[1,1.3,.95],[-.8,-1,.5]]){wipe(li);sha(li,0,0);li.globalCompositeOperation='destination-out';sha(li,dx,dy);li.globalCompositeOperation='source-over';put(li.canvas,o)}}
/* 動かない台座と、ボタンが沈む穴は1度だけ描く */
let base,W={},rot=0;const still=()=>{const g=mk();g.save();g.shadowColor='#0009';g.shadowBlur=18;g.shadowOffsetY=12;cir(g,0,0,99,'#1c1c22');g.restore();cut(g,()=>cir(g,0,0,99,'#000'));let q=g.createRadialGradient(0,0,60,0,0,100);q.addColorStop(0,'#ffffff0d');q.addColorStop(.7,'#ffffff14');q.addColorStop(1,'#ffffff42');cir(g,0,0,99,q);q=g.createLinearGradient(-50,-90,50,95);q.addColorStop(0,'#ffffff3d');q.addColorStop(.42,'#ffffff08');q.addColorStop(1,'#0000004d');cir(g,0,0,99,q);
    g.lineWidth=1.3;g.strokeStyle=conic(g,['#fff','#ffffff55','#ffffff1f','#ffffff30','#ffffffd0','#ffffff40','#ffffff1a','#ffffff55','#fff']);g.beginPath();g.arc(0,0,98.6,0,T);g.stroke();g.lineWidth=.7;g.strokeStyle='#ffffff30';g.beginPath();g.arc(0,0,88,0,T);g.stroke();for(let i=0;i<6;i++){const x=Math.cos(i*T/6+.52)*93.3,y=Math.sin(i*T/6+.52)*93.3;cir(g,x,y,2,'#ffffff40');cir(g,x-.5,y-.6,.8,'#fff')}if(W.p)tex(g,W.p,0);base=g.canvas};
const well=(()=>{const g=mk();let q=g.createLinearGradient(0,-41,0,41);q.addColorStop(0,'#08080b');q.addColorStop(.6,'#1b1b21');q.addColorStop(1,'#3a3a44');cir(g,0,0,40.5,q);g.lineWidth=1.1;q=g.createLinearGradient(0,-41,0,41);q.addColorStop(0,'#0009');q.addColorStop(1,'#ffffffb0');g.strokeStyle=q;g.beginPath();g.arc(0,0,40.6,0,T);g.stroke();return g.canvas})();
/* 取っ手：半透明のピンクのガラス玉。軸のまわりを自分で回る。
   光（左上の照り返し・右下に抜ける光・ふちの反射）は動かさず、玉に付いた薄い茶色の汚れだけを回して、回転が分かるようにする */
const grime=(()=>{const n=132,c=document.createElement('canvas');c.width=c.height=n;const g=c.getContext('2d'),I=g.createImageData(n,n),d=I.data;
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){const u=(x-n/2)/(n/2),v=(y-n/2)/(n/2),r=Math.hypot(u,v),i=(y*n+x)*4;if(r>1)continue;const a=vn(u*1.7+31,v*1.7+12),
      /* 片側のふちに薄くたまった茶色と、指でのびた拭き跡（ふちに沿ってかすれる帯）。点々にはしない */
      t=Math.atan2(v,u),side=ss(.2,1.05,u*.85+v*.5+(a-.5)*.35)*ss(.3,.9,r)*.85,w=t+2.3,band=Math.exp(-(((r-.56-w*.07+(a-.5)*.12)/.15)**2))*ss(-1.15,-.35,w)*ss(1.25,.2,w)*(.45+.55*vn(r*13+9,t*1.6+20))*.8,q=Math.min(.68,side+band)*ss(1,.9,r);
    d[i]=104;d[i+1]=58;d[i+2]=30;d[i+3]=q*255}
  g.putImageData(I,0,0);return c})();
function grip(g,x,y,h,k){const R=18.5;let q=g.createRadialGradient(x+4,y+9,6,x+4,y+9,26);q.addColorStop(0,'#000b');q.addColorStop(1,'#0000');cir(g,x+4,y+9,26,q);
  q=g.createRadialGradient(x+5,y+8,1,x,y,R);q.addColorStop(0,'#ffc6d1e0');q.addColorStop(.45,'#f0718ac4');q.addColorStop(.84,'#b23350d9');q.addColorStop(1,'#f08ba0e6');cir(g,x,y,R,q);
  g.save();g.translate(x,y);g.rotate(k);g.drawImage(grime,-R,-R,R*2,R*2);if(W.k){g.globalAlpha=.6;g.scale(.18,.18);g.drawImage(W.k,-111,-111,222,222)}g.restore();
  /* 右下に抜ける光 */
  g.save();cir(g,x,y,R);g.clip();q=g.createRadialGradient(x+7,y+9.5,0,x+7,y+9.5,11);q.addColorStop(0,'#fff0f3a6');q.addColorStop(.5,'#ffb3c147');q.addColorStop(1,'#ffb3c100');cir(g,x+7,y+9.5,11,q);
  /* 左上の光源の映り込み */
  g.translate(x-6.2,y-8.4);g.rotate(-.62);g.scale(1,.56);q=g.createRadialGradient(0,0,0,0,0,9.4);q.addColorStop(0,'#fff');q.addColorStop(.52,'#ffffffe0');q.addColorStop(.7,'#ffffff57');q.addColorStop(1,'#fff0');cir(g,0,0,9.4,q);g.restore();
  cir(g,x-11.6,y+1.2,1.25,'#ffffffb3');g.lineCap='round';g.lineWidth=1;g.strokeStyle='#ffffffb8';g.beginPath();g.arc(x,y,R-.7,2.75,5.1);g.stroke();g.lineWidth=.8;g.strokeStyle='#ffd9e08c';g.beginPath();g.arc(x,y,R-1.2,.2,1.35);g.stroke()}
const G=cv.getContext('2d');cv.width=cv.height=S;G.setTransform(U,0,0,U,S/2,S/2);
let k=0,kv=0,av=0,last=0,raf=0;
function draw(){const g=G,a=rot*D,h=a+D0*D,x=Math.cos(h)*76,y=Math.sin(h)*76;wipe(g);g.drawImage(base,-111,-111,222,222);
  glass(g,wheel,a,.62);if(W.w)tex(g,W.w,a);glass(g,arm,h,1,8);if(W.a)tex(g,W.a,h);g.drawImage(well,-111,-111,222,222);grip(g,x,y,h,k)}
/* つまみは、腕の動きに引かれて逆向きに回り始め、腕が止まったあとも少し空回りして止まる */
let seenRot=0;function step(n){const dt=Math.min(.05,Math.max(.004,(n-last)/1e3));last=n;const v=(rot-seenRot)*D/dt;seenRot=rot;av+=(v-av)*Math.min(1,dt*18);
  const drive=Math.max(-16,Math.min(16,-1.5*av)),on=Math.abs(av)>.12;kv+=(on?drive-kv:-kv)*(1-Math.exp(-dt*(on?9:1.9)));k+=kv*dt;draw();raf=Math.abs(kv)>.05||Math.abs(av)>.02?requestAnimationFrame(step):0;if(!raf)kv=av=0}
still();draw();
[()=>{W.p=wearG(disc,L,2,1,[]);still()},()=>W.w=wearG(face,L,4,1,[[52,-38,.7,1],[-46,48,-.5,1.05]]),()=>W.a=wearG(arm,L,6,.8,[[50,0,1.5,.62]]),()=>W.k=wearG(knob,L,9,3,[[12,14,.5,5.2]]),()=>btn.style.setProperty('--tx',`url(${wearG(disc,L,12,2.4,[[22,20,-.45,4.4]],1).toDataURL()})`)].forEach((f,i)=>setTimeout(()=>{f();draw()},500+i*120));
return{turn(r){if(r===rot)return;rot=r;if(!raf){last=performance.now();raf=requestAnimationFrame(step)}},get grip(){return k}}};
