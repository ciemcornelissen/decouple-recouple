/* Shared by the project page and the Control Room: unpacking recorded runs and drawing them. No dependencies. */
(function(){
'use strict';
const DR=window.DR={};
const base=document.currentScript.src.replace(/core\.js.*$/,'');
DR.base=base;
DR.reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
DR.$=(s,r=document)=>r.querySelector(s);
DR.$$=(s,r=document)=>[...r.querySelectorAll(s)];
DR.clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
DR.mix=(a,b,t)=>a+(b-a)*t;
DR.ease=t=>t<0?0:t>1?1:t*t*(3-2*t);
DR.esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

/* palette: plan = blue, control = orange, what happened = ink or white, goal = green */
DR.dark={bg:'#0a0f1e',ink:'#f3f5fa',dim:'#8e98b0',line:'#2a344c',wall:'#5b6783',plan:'#6f97ff',planSoft:'111,151,255',ctl:'#ff7a33',ctlSoft:'255,122,51',goal:'#3fd8a4',goalSoft:'63,216,164',obj:'#aeb9d0',objSoft:'174,185,208'};
DR.light={bg:'#ffffff',ink:'#0b1020',dim:'#5d6781',line:'#dde2ec',wall:'#0b1020',plan:'#2a55f5',planSoft:'42,85,245',ctl:'#ec4a0a',ctlSoft:'236,74,10',goal:'#0a9d6c',goalSoft:'10,157,108',obj:'#6d7890',objSoft:'109,120,144'};

/* packed arrays: 16-bit fixed point, base64 */
DR.unpack=o=>{
  const s=atob(o.b),u=new Uint8Array(s.length);
  for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);
  const h=new Int16Array(u.buffer),f=new Float32Array(h.length);
  for(let i=0;i<h.length;i++)f[i]=(h[i]+32767)*o.s+o.lo;
  f.shape=o.n;return f;
};
const scripts={};
DR.script=src=>scripts[src]||(scripts[src]=new Promise((ok,no)=>{
  const s=document.createElement('script');s.src=src;s.onload=ok;
  s.onerror=()=>{delete scripts[src];s.remove();no(new Error('Could not load '+src))};
  document.head.append(s);
}));
const runs={};
DR.run=name=>runs[name]||(runs[name]=load(name).catch(e=>{delete runs[name];throw e}));
const load=async name=>{
  await DR.script(base+'runs/'+name+'.js');
  const r=window.RUNS[name];
  for(const k of ['phys','paths','fc','ref','bar','reach','red','free','ac','loss','mm','cem'])if(r[k])r[k]=DR.unpack(r[k]);
  for(const k of ['p','z','fc','ref','n'])if(r.lat&&r.lat[k])r.lat[k]=DR.unpack(r.lat[k]);
  if(r.noise){for(const k of ['noisy','guess'])if(r.noise[k])r.noise[k]=DR.unpack(r.noise[k])}
  if(r.search)for(const k of ['y','plan'])r.search[k]=DR.unpack(r.search[k]);
  r.name=name;
  return r;
};

/* canvas helpers */
DR.fit=c=>{
  const d=Math.min(2,window.devicePixelRatio||1),w=c.clientWidth,h=c.clientHeight;
  const W=Math.round(w*d),H=Math.round(h*d);
  if(c.width!==W||c.height!==H){c.width=W;c.height=H}
  const x=c.getContext('2d');x.setTransform(d,0,0,d,0,0);x.clearRect(0,0,w,h);
  x.w=w;x.h=h;return x;
};
/* calls fn(dt, now) on every frame while el is on screen */
DR.loop=(el,fn)=>{
  let on=false,last=0,id=0,st={visible:false};
  const tick=now=>{
    if(!on){id=0;return}
    const dt=Math.min(.1,(now-last)/1000);last=now;fn(dt,now);id=requestAnimationFrame(tick);
  };
  const set=v=>{on=v&&!document.hidden;st.visible=v;if(on&&!id){last=performance.now();id=requestAnimationFrame(tick)}};
  new IntersectionObserver(e=>set(e[e.length-1].isIntersecting),{rootMargin:'80px'}).observe(el);
  document.addEventListener('visibilitychange',()=>set(st.visible));
  return st;
};
DR.once=(el,fn,margin='600px')=>{
  const o=new IntersectionObserver(e=>{if(e.some(x=>x.isIntersecting)){o.disconnect();fn()}},{rootMargin:margin});o.observe(el);
};

/* world extents [x0,y0,x1,y1]; y grows downwards on screen */
const BOX={tworoom:[8,8,216,216],pusht:[0,0,512,512],reacher:[-.31,.31,.31,-.31]};
DR.camera=(env,x,y,size,box)=>{                 /* size = width on screen; box crops the world */
  const [a,b,c,d]=box||BOX[env];
  const kx=size/(c-a),ky=Math.sign(d-b)*Math.abs(kx);
  const f=(px,py)=>[x+(px-a)*kx,y+(py-b)*ky];
  f.k=Math.abs(kx);f.x=x;f.y=y;f.size=size;return f;
};
/* Cube and DROID are filmed. Their states are 3D positions, projected into the camera image with the recorded 3x4 matrix r.cam (to units of the film's width).
   main = what the heavier line follows: the object on Cube, the fingertips on DROID */
const FILMED={cube:{tip:3,objects:[0],main:'object',half:.02},droid:{tip:0,objects:[4,7],main:'tip'}};
DR.filmed=env=>env in FILMED;
DR.view=(r,x,y,size,box)=>{
  if(!FILMED[r.env])return DR.camera(r.env,x,y,size,box);
  const M=r.cam,f=(a,b,c)=>{const w=M[2][0]*a+M[2][1]*b+M[2][2]*c+M[2][3];return [x+size*(M[0][0]*a+M[0][1]*b+M[0][2]*c+M[0][3])/w,y+size*(M[1][0]*a+M[1][1]*b+M[1][2]*c+M[1][3])/w]};
  const g=r.goal,o=FILMED[r.env].tip,p=f(g[o],g[o+1],g[o+2]),q=f(g[o],g[o+1]+.01,g[o+2]);
  f.k=100*Math.hypot(q[0]-p[0],q[1]-p[1]);f.x=x;f.y=y;f.size=size;f.high=size*(r.aspect||1);f.film=true;return f;
};
/* a recorded film that a canvas draws from. sync(frame, playing) returns the frame that is really on screen, so overlays stay glued to it */
DR.reel=ready=>{
  const v=document.createElement('video'),im=new Image();let src='',idle=0,fps=20;
  Object.assign(v,{muted:true,playsInline:true,preload:'auto',className:'reel',tabIndex:-1});v.setAttribute('aria-hidden','true');document.body.append(v);
  const o={v,load(name,rate=20){if(name===src)return;src=name;fps=rate;im.src=base+name+'.jpg';v.src=base+name+'.mp4';v.load()},
    sync(f,play,speed=1){
      clearTimeout(idle);idle=setTimeout(()=>v.pause(),400);
      if(v.readyState<2)return play?0:f;
      const cur=v.currentTime*fps,last=v.duration*fps-1;
      if(play&&f<last-.5){
        if(v.paused||Math.abs(cur-f)>7){if(Math.abs(cur-f)>1.5&&!v.seeking)v.currentTime=(f+.5)/fps;v.playbackRate=DR.clamp(speed,.25,4);v.play().catch(()=>{})}
        return v.seeking?f:Math.max(0,cur-.3);
      }
      if(!v.paused)v.pause();
      if(!v.seeking&&Math.abs(cur-Math.floor(f)-.5)>.45)v.currentTime=Math.min(v.duration-.01,(Math.floor(f)+.5)/fps);
      return f;
    },
    draw(x,cam,dim=0){
      const w=cam.size,h=cam.high,i=v.readyState>=2?v:im.complete&&im.naturalWidth?im:null;
      if(i)x.drawImage(i,cam.x,cam.y,w,h);else{x.fillStyle='#131a2c';x.fillRect(cam.x,cam.y,w,h)}
      if(dim){x.fillStyle='rgba(10,15,30,'+dim+')';x.fillRect(cam.x,cam.y,w,h)}
    }};
  v.addEventListener('seeked',()=>ready&&ready());v.addEventListener('loadeddata',()=>ready&&ready());im.onload=()=>ready&&ready();
  return o;
};
const line=(x,pts,style,w,a=1)=>{x.globalAlpha=a;x.strokeStyle=style;x.lineWidth=w;x.beginPath();pts.forEach((p,i)=>i?x.lineTo(p[0],p[1]):x.moveTo(p[0],p[1]));x.stroke();x.globalAlpha=1};
DR.line=line;
const disc=(x,p,r,fill,a=1)=>{x.globalAlpha=a;x.fillStyle=fill;x.beginPath();x.arc(p[0],p[1],r,0,7);x.fill();x.globalAlpha=1};
const ring=(x,p,r,style,w=2,a=1)=>{x.globalAlpha=a;x.strokeStyle=style;x.lineWidth=w;x.beginPath();x.arc(p[0],p[1],r,0,7);x.stroke();x.globalAlpha=1};
DR.disc=disc;DR.ring=ring;
const TEE=[[-60,0],[60,0],[60,30],[15,30],[15,120],[-15,120],[-15,30],[-60,30]];
const tee=(x,cam,bx,by,th)=>{
  const c=Math.cos(th),s=Math.sin(th);x.beginPath();
  TEE.forEach(([u,v],i)=>{const p=cam(bx+c*u-s*v,by+s*u+c*v);i?x.lineTo(p[0],p[1]):x.moveTo(p[0],p[1])});x.closePath();
};
const armPts=(cam,a,b)=>{
  const e=[.12*Math.cos(a),.12*Math.sin(a)],f=[e[0]+.12*Math.cos(a+b),e[1]+.12*Math.sin(a+b)];
  return [cam(0,0),cam(...e),cam(...f)];
};
DR.tip=(env,s)=>{
  if(FILMED[env]){const o=FILMED[env].tip;return [s[o],s[o+1],s[o+2]]}
  if(env==='reacher'){const a=s[0],b=s[1];return [.12*Math.cos(a)+.12*Math.cos(a+b),.12*Math.sin(a)+.12*Math.sin(a+b)]}
  return [s[0],s[1]];
};
DR.objects=(env,s)=>env==='pusht'?[[s[2],s[3]]]:FILMED[env]?FILMED[env].objects.filter(o=>o+2<s.length).map(o=>[s[o],s[o+1],s[o+2]]):[];
DR.object=(env,s)=>DR.objects(env,s)[0]||null;
/* the lines that stand for one path: [point of a state, thin alpha, thin width, bold width, bold alpha] */
const lines=env=>env==='pusht'||env==='cube'?[[s=>DR.tip(env,s),.24,.9,1.8,.75],[s=>DR.object(env,s),.42,1,2.6,1]]:env==='droid'?[[s=>DR.tip(env,s),.5,1.1,3,1]]:[[s=>DR.tip(env,s),.42,.9,1.8,1]];
DR.lines=lines;
/* glass box: an object pose drawn into a film */
const glass=(x,cam,p,yaw,h,rgb,a=1)=>{
  const c=Math.cos(yaw),s=Math.sin(yaw),q=(u,v,w)=>cam(p[0]+h*(c*u-s*v),p[1]+h*(s*u+c*v),p[2]+h*w),F=[[[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1]],[[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]],[[-1,-1,-1],[1,-1,-1],[1,-1,1],[-1,-1,1]],[[-1,1,-1],[1,1,-1],[1,1,1],[-1,1,1]],[[-1,-1,-1],[-1,1,-1],[-1,1,1],[-1,-1,1]],[[1,-1,-1],[1,1,-1],[1,1,1],[1,-1,1]]];
  x.save();x.lineJoin='round';for(const f of F){x.beginPath();f.forEach((v,i)=>{const m=q(...v);i?x.lineTo(...m):x.moveTo(...m)});x.closePath();x.fillStyle='rgba('+rgb+','+.13*a+')';x.fill();x.strokeStyle='rgba('+rgb+','+.8*a+')';x.lineWidth=1.3;x.stroke()}x.restore();
};
DR.glass=glass;

/* the empty scene */
DR.stage=(x,cam,env,C)=>{
  if(FILMED[env])return;
  x.save();
  if(env==='tworoom'){
    x.fillStyle=C.wall;
    const r=(a,b,c,d)=>{const p=cam(a,b),q=cam(c,d);x.fillRect(p[0],p[1],q[0]-p[0],q[1]-p[1])};
    const t=1.1;
    r(12-t,12-t,12+t,212+t);r(212-t,12-t,212+t,212+t);r(12-t,12-t,212+t,12+t);r(12-t,212-t,212+t,212+t);
    r(107,12,117,35);r(107,63,117,212);
  }else if(env==='pusht'){
    const p=cam(4,4),q=cam(508,508);x.strokeStyle=C.wall;x.lineWidth=1.5;x.strokeRect(p[0],p[1],q[0]-p[0],q[1]-p[1]);
  }else if(env==='reacher'){
    x.strokeStyle=C.line;x.lineWidth=1;
    for(const R of [.08,.16,.24])ring(x,cam(0,0),R*cam.k,C.line,1);
    line(x,[cam(-.28,0),cam(.28,0)],C.line,1);line(x,[cam(0,-.28),cam(0,.28)],C.line,1);
  }
  x.restore();
};
/* one state of the scene; how = {fill, stroke, alpha, width} */
DR.body=(x,cam,env,s,C,how={})=>{
  if(FILMED[env])return;
  const a=how.alpha??1,main=how.color||C.ink;
  x.save();x.lineJoin='round';x.lineCap='round';
  if(env==='pusht'){
    tee(x,cam,s[2],s[3],s[4]);
    x.globalAlpha=a;
    if(how.outline){x.strokeStyle=main;x.lineWidth=how.width||1.2;x.stroke()}
    else{x.fillStyle=how.object||C.obj;x.fill()}
    if(!how.noAgent){
      const p=cam(s[0],s[1]);
      if(how.outline)ring(x,p,15*cam.k,main,how.width||1.2,a);else disc(x,p,15*cam.k,main,a);
    }
  }else if(env==='reacher'){
    const P=armPts(cam,s[0],s[1]);
    line(x,P,main,(how.width||.02*cam.k),a);
    if(!how.outline){disc(x,P[0],.013*cam.k,C.wall,a);disc(x,P[2],.013*cam.k,how.tip||C.ink,a)}
    else disc(x,P[2],.009*cam.k,main,a);
  }else if(env==='tworoom'){
    const p=cam(s[0],s[1]);
    if(how.outline)ring(x,p,5*cam.k,main,how.width||1.5,a);else disc(x,p,4.6*cam.k,main,a);
  }
  x.restore();
};
/* recorded run accessors */
DR.at=(r,f)=>{                                  /* interpolated physical state at (fractional) frame f */
  const c=r.phys.shape[1],n=r.phys.shape[0];f=DR.clamp(f,0,n-1);
  const i=Math.min(n-2,Math.floor(f)),t=f-i,o=[];
  for(let j=0;j<c;j++){
    let a=r.phys[i*c+j],b=r.phys[(i+1)*c+j];
    const ang=(r.env==='pusht'&&j===4)||r.env==='reacher';
    if(ang){while(b-a>Math.PI)b-=2*Math.PI;while(b-a<-Math.PI)b+=2*Math.PI}
    o.push(a+(b-a)*t);
  }
  return o;
};
DR.solveAt=(r,f)=>{let i=0;while(i+1<r.solves.length&&r.solves[i+1].f<=f+1e-6)i++;return i};
DR.path=(r,bank,k,i)=>{                         /* decoded waypoint i (fractional) of path k */
  const [,K,W,c]=r.paths.shape,o=[];i=DR.clamp(i,0,W-1);
  const a=Math.min(W-2,Math.floor(i)),t=i-a,p=((bank*K+k)*W+a)*c;
  for(let j=0;j<c;j++){
    let u=r.paths[p+j],v=r.paths[p+c+j];
    const ang=(r.env==='pusht'&&j===4)||r.env==='reacher';
    if(ang){while(v-u>Math.PI)v-=2*Math.PI;while(v-u<-Math.PI)v+=2*Math.PI}
    if(r.env==='cube'&&j===7){while(v-u>Math.PI/4)v-=Math.PI/2;while(v-u<-Math.PI/4)v+=Math.PI/2}
    o.push(u+(v-u)*t);
  }
  return o;
};
DR.row=(a,...idx)=>{                            /* last-axis slice of a packed array */
  let p=0;const s=a.shape;for(let i=0;i<idx.length;i++)p=p*s[i]+idx[i];
  const c=s[s.length-1];return a.subarray(p*c,p*c+c);
};
/* a family of paths as polylines, for the moving point and (PushT) for the block */
DR.fan=(x,cam,r,bank,opt={})=>{
  const [,K,W]=r.paths.shape,C=opt.C||DR.dark,k0=opt.k??-1,from=opt.from||0,to=opt.to??1,L=lines(r.env),a=opt.alpha??1,g=C===DR.dark?(cam.film?.5:.62):1;
  const key=[bank,cam.x,cam.y,cam.size,cam.k,from,to].join(),memo=r.fans||(r.fans=new Map());
  let P=memo.get(key);
  if(!P){
    const i0=Math.floor(from*(W-1)),i1=Math.ceil(to*(W-1));P=[];
    for(let k=0;k<K;k++)P.push(L.map(()=>new Path2D()));
    for(let k=0;k<K;k++)for(let i=i0;i<=i1;i++){const s=DR.path(r,bank,k,DR.clamp(i,from*(W-1),to*(W-1)));L.forEach((l,j)=>{const p=cam(...l[0](s));i===i0?P[k][j].moveTo(p[0],p[1]):P[k][j].lineTo(p[0],p[1])})}
    if(memo.size>12)memo.clear();memo.set(key,P);
  }
  x.save();x.lineJoin='round';x.strokeStyle=C.plan;if(C===DR.dark&&!cam.film)x.globalCompositeOperation='lighter';   /* on film, adding light would turn blue into white */
  for(let k=0;k<K;k++)if(k!==k0)L.forEach((l,j)=>{x.globalAlpha=a*g*l[1];x.lineWidth=l[2];x.stroke(P[k][j])});
  if(k0>=0)L.forEach((l,j)=>{if(cam.film){x.globalAlpha=a*l[4]*.6;x.lineWidth=l[3]+3;x.strokeStyle='#0a1024';x.stroke(P[k0][j]);x.strokeStyle=C.plan}x.globalAlpha=a*l[4];x.lineWidth=l[3];x.stroke(P[k0][j])});
  x.restore();
};
/* reach on a film: m = 3D covariance [xx,xy,xz,yy,yz,zz] at p, seen by the camera */
DR.ellipse3=(x,cam,p,m,style,fill,a=1)=>{
  const h=1e-3,o=cam(...p),J=[0,1,2].map(i=>{const q=cam(...p.map((v,j)=>j===i?v+h:v));return [(q[0]-o[0])/h,(q[1]-o[1])/h]}),S=[[m[0],m[1],m[2]],[m[1],m[3],m[4]],[m[2],m[4],m[5]]],c=(u,v)=>{let t=0;for(let i=0;i<3;i++)for(let j=0;j<3;j++)t+=J[i][u]*S[i][j]*J[j][v];return t};
  const A=c(0,0),B=c(0,1),D=c(1,1),t=(A+D)/2,q=Math.sqrt(Math.max(0,((A-D)/2)**2+B*B));
  x.save();x.translate(...o);x.rotate(.5*Math.atan2(2*B,A-D));x.beginPath();x.ellipse(0,0,Math.sqrt(t+q),Math.sqrt(Math.max(1,t-q)),0,0,7);
  x.globalAlpha=a;if(fill){x.fillStyle=fill;x.fill()}if(style){x.strokeStyle=style;x.lineWidth=1.6;x.stroke()}x.restore();
};
/* where the actions lead before they are corrected: the centre of the reach */
const cross=(x,p,C)=>{for(const d of [1,-1])line(x,[[p[0]-6,p[1]-6*d],[p[0]+6,p[1]+6*d]],C.ctl,2.2)};
/* scroll a wide link strip so that this link is in the middle */
DR.centre=a=>{const p=a.parentElement;if(p.scrollWidth>p.clientWidth)p.scrollTo({left:a.offsetLeft-p.offsetLeft-(p.clientWidth-a.offsetWidth)/2})};
DR.reach=(x,cam,r,i,C,g=1)=>{
  const b=DR.row(r.bar,i,4),m=Array.from(DR.row(r.reach,i),v=>v*g*g),col=C.ctl,fill='rgba('+C.ctlSoft+',.12)';
  if(!FILMED[r.env])return DR.ellipse(x,cam,DR.tip(r.env,b),m,col,'rgba('+C.ctlSoft+',.07)',.9);
  const o=FILMED[r.env].main==='object';DR.ellipse3(x,cam,o?DR.object(r.env,b):DR.tip(r.env,b),m.slice(0,6),col,fill,.95);
};
DR.ellipse=(x,cam,p,m,style,fill,a=1)=>{        /* m = [xx, xy, yy], one full budget */
  const [A,B,D]=m,t=(A+D)/2,q=Math.sqrt(Math.max(0,((A-D)/2)**2+B*B)),l1=Math.sqrt(t+q),l2=Math.sqrt(Math.max(1e-12,t-q));
  let th=.5*Math.atan2(2*B,A-D);const c=cam(p[0],p[1]);
  const flip=cam(0,1)[1]<cam(0,0)[1]?-1:1;
  x.save();x.translate(c[0],c[1]);x.rotate(th*flip);x.beginPath();x.ellipse(0,0,l1*cam.k,l2*cam.k,0,0,7);
  x.globalAlpha=a;if(fill){x.fillStyle=fill;x.fill()}if(style){x.strokeStyle=style;x.lineWidth=1.3;x.stroke()}x.restore();
};
DR.trail=(x,cam,r,f,C,w=2.4)=>{
  const c=r.phys.shape[1],film=FILMED[r.env],now=DR.at(r,f),L=film?lines(r.env):[[s=>DR.tip(r.env,s)]];x.save();x.lineJoin=x.lineCap='round';
  L.forEach((l,j)=>{const pts=[];for(let i=0;i<=Math.floor(f);i++)pts.push(cam(...l[0](r.phys.subarray(i*c,i*c+c))));pts.push(cam(...l[0](now)));line(x,pts,film?'#fff':C.ink,film?(j?2.4:1.8):w,film?(j||L.length<2?.95:.55):.95)});x.restore();
};
DR.goal=(x,cam,r,C,a=1)=>{
  if(r.env==='cube'){glass(x,cam,DR.object('cube',r.goal),r.goal[7]||0,.021,C.goalSoft,a);const p=cam(...DR.tip('cube',r.goal));ring(x,p,7,C.goal,2,a);return}
  if(r.env==='droid'){for(const o of DR.objects('droid',r.goal).slice(0,r.one?1:2)){const p=cam(...o);ring(x,p,15,C.goal,2.2,a);disc(x,p,3,C.goal,a)}return}
  if(r.env==='pusht'){
    x.save();tee(x,cam,r.goal[2],r.goal[3],r.goal[4]);x.globalAlpha=a;x.fillStyle='rgba('+C.goalSoft+',.22)';x.fill();x.strokeStyle=C.goal;x.lineWidth=1.6;x.stroke();x.restore();
  }else if(r.env==='reacher')DR.body(x,cam,'reacher',r.goal,C,{outline:true,color:C.goal,width:.012*cam.k,alpha:.55*a});
  else{const p=cam(r.goal[0],r.goal[1]);ring(x,p,7*cam.k,C.goal,2,a);disc(x,p,2.4*cam.k,C.goal,a)}
};
/* the same picture on top of a film; everything is projected into the camera */
const filmed=(x,cam,r,f,L)=>{
  const C=DR.dark,env=r.env,i=DR.solveAt(r,f),s=r.solves[i],W=r.paths.shape[2],cube=env==='cube',P=lines(env);
  x.save();x.beginPath();x.rect(cam.x,cam.y,cam.size,cam.high);x.clip();
  if(L.reel)L.reel.draw(x,cam,L.dim??.18);
  if(!L.noGoal)DR.goal(x,cam,r,C,.9);
  if(L.paths)DR.fan(x,cam,r,s.b,{C,k:s.k,alpha:L.paths===true?1:L.paths});
  if(L.ghosts)for(let g=1;g<=6;g++){const q=DR.path(r,s.b,s.k,(s.s+(1-s.s)*g/6)*(W-1));if(cube)glass(x,cam,DR.object(env,q),q[7],.02,C.planSoft,.6);else ring(x,cam(...DR.tip(env,q)),7,C.plan,1.8,.8)}
  if(L.trail)DR.trail(x,cam,r,f,C);
  if(L.reach){DR.reach(x,cam,r,i,C);const b=DR.row(r.bar,i,4);cross(x,cam(...(cube?DR.object(env,b):DR.tip(env,b))),C)}
  if(L.forecast){const now=DR.at(r,s.f);x.save();x.lineJoin=x.lineCap='round';P.forEach((l,j)=>{const q=[cam(...l[0](now))];for(let m=0;m<5;m++)q.push(cam(...l[0](DR.row(r.fc,i,m))));line(x,q,C.ctl,j||P.length<2?3.4:2);if(j||P.length<2)q.slice(1).forEach(p=>disc(x,p,3,C.ctl))});x.restore()}
  if(L.aim){const q=DR.path(r,s.b,s.k,s.t*(W-1)),p=cam(...DR.tip(env,q));if(cube)glass(x,cam,DR.object(env,q),q[7],.0205,C.ctlSoft,1.25);ring(x,p,cube?6:10,C.ctl,cube?2:2.8);disc(x,p,cube?2.5:4,C.ctl)}
  x.restore();return {i,s};
};
/* full picture of a run at frame f. L = {paths, ghosts, aim, reach, forecast, trail, reel} */
DR.scene=(x,cam,r,f,L={},C=DR.dark)=>{
  if(FILMED[r.env])return filmed(x,cam,r,f,L);
  const i=DR.solveAt(r,f),s=r.solves[i],W=r.paths.shape[2],env=r.env;
  DR.stage(x,cam,env,C);DR.goal(x,cam,r,C);
  if(L.paths)DR.fan(x,cam,r,s.b,{C,k:s.k,alpha:L.paths===true?1:L.paths});
  if(L.ghosts&&env==='tworoom')for(let g=1;g<=6;g++)ring(x,cam(...DR.tip(env,DR.path(r,s.b,s.k,(s.s+(1-s.s)*g/7)*(W-1)))),7,C.plan,1.8,.8);
  else if(L.ghosts){
    const n=env==='pusht'?9:12;
    for(let g=1;g<=n;g++){
      const u=s.s+(1-s.s)*g/n;
      DR.body(x,cam,env,DR.path(r,s.b,s.k,u*(W-1)),C,{outline:true,color:C.plan,alpha:.42*(1-.55*g/n),noAgent:true,width:env==='reacher'?1.4:1.1});
    }
  }
  if(L.trail)DR.trail(x,cam,r,f,C);
  const now=DR.at(r,f);
  if(L.reach){
    x.save();x.beginPath();if(env==='reacher')x.arc(...cam(0,0),.24*cam.k,0,7);else{const b=env==='pusht'?[4,4,508,508]:[13,13,211,211],p=cam(b[0],b[1]),q=cam(b[2],b[3]);x.rect(p[0],p[1],q[0]-p[0],q[1]-p[1])}
    x.clip();DR.reach(x,cam,r,i,C);cross(x,cam(...DR.tip(env,DR.row(r.bar,i,4))),C);x.restore();
  }
  DR.body(x,cam,env,now,C,{object:C.obj,color:C.ink});
  if(L.forecast){
    const pts=[cam(...DR.tip(env,DR.at(r,s.f)))];
    for(let j=0;j<5;j++)pts.push(cam(...DR.tip(env,DR.row(r.fc,i,j))));
    x.save();x.lineJoin=x.lineCap='round';line(x,pts,C.ctl,3.2);x.restore();
    pts.slice(1).forEach(p=>disc(x,p,2.6,C.ctl));
  }
  if(L.aim){
    const a=DR.path(r,s.b,s.k,s.t*(W-1));
    if(env==='pusht'||env==='reacher')DR.body(x,cam,env,a,C,{outline:true,color:C.ctl,width:env==='reacher'?3:2.2,alpha:.95});
    else{const p=cam(...DR.tip(env,a));ring(x,p,8,C.ctl,2.2);disc(x,p,3,C.ctl)}
  }
  return {i,s};
};
/* the segmented control used on both pages */
DR.tabs=(el,labels,fn,start=0)=>{
  el.setAttribute('role','group');
  const b=labels.map((l,i)=>{const n=document.createElement('button');n.type='button';n.innerHTML=l;n.onclick=()=>pick(i);el.append(n);return n});
  const pick=(i,quiet)=>{b.forEach((n,j)=>n.setAttribute('aria-pressed',String(i===j)));if(!quiet)fn(i)};
  pick(start);return pick;
};

const icon=on=>on?'<svg width="14" height="14" aria-hidden="true"><path d="M2 1h3.600v12H2zM8.4 1H12v12H8.400z" fill="currentColor"/></svg>':'<svg width="14" height="14" aria-hidden="true"><path d="M3 1l9.5 6L3 13z" fill="currentColor"/></svg>';

/* ---- one transport for canvases (virtual clock) and films (video clock) ---- */
function deck(el,o){
  el.innerHTML='<button type="button"></button><input type="range" min="0" value="0" step="1" aria-label="Frame"><output></output><select aria-label="Playback speed">'+[.25,.5,1,2].map(v=>`<option value="${v}"${v===(o.rate||1)?' selected':''}>${v}×</option>`).join('')+'</select>';
  const btn=DR.$('button',el),bar=DR.$('input',el),out=DR.$('output',el),sel=DR.$('select',el),v=o.video;
  const d={frame:0,max:1,fps:o.fps||20,play:!DR.reduced,loop:o.loop??true,rest:0};
  const paint=()=>{bar.value=Math.floor(d.frame);bar.style.setProperty('--v',d.max?100*d.frame/d.max:0);out.textContent=o.label?o.label(d):(o.unit||'Frame')+' '+Math.floor(d.frame)+(o.total===false?'':' of '+d.max)};
  const state=()=>{btn.innerHTML=icon(d.play);btn.setAttribute('aria-label',d.play?'Pause':'Play')};
  const show=()=>{paint();o.on(d.frame,d)};
  d.setPlay=p=>{d.play=p;state();if(v)p&&seen.visible?v.play().catch(()=>{}):v.pause()};
  d.seek=(f,p)=>{d.frame=DR.clamp(f,0,d.max);d.rest=0;if(v&&v.readyState)v.currentTime=(d.frame+.02)/d.fps;if(p!==undefined)d.setPlay(p);show()};
  d.range=n=>{d.max=n;bar.max=n;d.frame=Math.min(d.frame,n);show()};
  btn.onclick=()=>{if(!d.play&&d.frame>=d.max-.5)d.seek(0);d.setPlay(!d.play)};
  bar.oninput=()=>d.seek(+bar.value,false);
  sel.onchange=()=>{if(v)v.playbackRate=+sel.value};
  let was=false;
  const seen=DR.loop(o.watch||el.parentElement,dt=>{
    if(v){
      if(!was&&d.play&&v.paused&&v.readyState){v.play().catch(()=>{})}
      if(!v.paused||v.seeking){const f=Math.min(d.max,v.currentTime*d.fps);if(!v.seeking&&Math.abs(f-d.frame)>.01){d.frame=f;show()}}
      was=d.play&&!v.paused;return;
    }
    if(!d.play)return;
    if(d.frame>=d.max){d.rest+=dt;if(d.rest>1.6){if(d.loop)d.seek(0);else d.setPlay(false)}return}
    d.frame=Math.min(d.max,d.frame+dt*d.fps*sel.value);show();
  });
  if(v){
    new IntersectionObserver(e=>{const on=e[e.length-1].isIntersecting;if(!on)v.pause();else if(d.play)v.play().catch(()=>{})}).observe(o.watch||el.parentElement);
    v.onclick=()=>btn.onclick();v.onended=()=>{if(!v.loop){d.frame=d.max;d.setPlay(false);show()}};
    d.film=(src,poster,frames)=>{v.poster=poster||'';v.src=src;v.preload='auto';v.playbackRate=+sel.value;d.max=frames-1;bar.max=d.max;d.frame=0;v.load();show();if(d.play&&seen.visible)v.play().catch(()=>{})};
  }
  state();return d;
}
const keys=(el,d)=>el.addEventListener('keydown',e=>{const k={ArrowLeft:-1,ArrowRight:1,PageUp:10,PageDown:-10}[e.key];if(k){e.preventDefault();d.seek(Math.round(d.frame)+k*(e.shiftKey?5:1),false)}if(e.key===' '){e.preventDefault();d.setPlay(!d.play)}});
const drag=(el,fn)=>{let on=false;el.addEventListener('pointerdown',e=>{on=true;el.setPointerCapture(e.pointerId);fn(e)});el.addEventListener('pointermove',e=>on&&fn(e));for(const n of ['pointerup','pointercancel'])el.addEventListener(n,()=>on=false)};

/* a column vector with a few of its numbers. C = palette, g = 0..1 writes it out */
DR.vector=(x,name,sub,z,px,cy,h,col,C,g=1)=>{
  const rows=[z[0],z[1],z[2],null,z[z.length-1]],rh=h/rows.length,big=rh>25,fs=Math.min(17,rh*.82),num=v=>(v<0?'−':'')+Math.abs(v).toFixed(2);x.save();x.globalAlpha=DR.clamp(g*3);
  x.font='italic '+(big?27:20)+'px Stix, Georgia, serif';x.fillStyle=col;x.fillText(name,px,cy+6);let w=x.measureText(name).width;x.font='italic '+(big?18:14)+'px Stix, Georgia, serif';x.fillText(sub,px+w+1,cy+13);w+=x.measureText(sub).width+9;x.font='400 '+(big?24:18)+'px Stix, Georgia, serif';x.fillText('=',px+w,cy+6);
  const l=px+w+(big?27:21),bw=big?84:64,t=cy-h/2,e=8;for(const [q,d] of [[l,1],[l+bw,-1]])DR.line(x,[[q+d*e,t],[q,t],[q,t+h],[q+d*e,t+h]],col,2,DR.clamp(g*3));
  x.font='500 '+fs+'px Archivo';x.fillStyle=C.ink;x.textAlign='right';rows.forEach((v,i)=>{x.globalAlpha=DR.clamp(g*7-1-i);const y=t+rh*(i+.5)+fs*.36;if(v==null)for(const d of [-6,0,6])DR.disc(x,[l+bw/2,t+rh*(i+.5)+d],1.6,C.dim,DR.clamp(g*7-1-i));else x.fillText(num(v),l+bw-(big?15:10),y)});
  x.restore();
};
/* latent space, seen along the two directions in which the finished paths vary most. Turned so that now is on the left and the goal on the right */
const flat=r=>{
  if(r.flat)return r.flat;
  const L=r.lat,a=[L.z[0],L.z[1]],g=[L.g[0],L.g[1]],th=Math.atan2(g[1]-a[1],g[0]-a[0]),c=Math.cos(th),s=Math.sin(th),turn=(u,v)=>[c*(u-a[0])+s*(v-a[1]),c*(v-a[1])-s*(u-a[0])];
  const [B,K,W]=L.p.shape,P=[];for(let b=0;b<B;b++){P.push([]);for(let k=0;k<K;k++){const q=[];for(let w=0;w<W;w++){const i=((b*K+k)*W+w)*3;q.push(turn(L.p[i],L.p[i+1]))}P[b].push(q)}}
  const [S,,V]=L.n?L.n.shape:[0,0,0],N=[],G=turn(...g);for(let q=0;q<S;q++){N.push([]);for(let k=0;k<K;k++){const l=[];for(let w=0;w<V;w++){const i=((q*K+k)*V+w)*2;l.push(turn(L.n[i],L.n[i+1]))}l.push(G);N[q].push(l)}}
  const Z=[];for(let i=0;i<L.z.shape[0];i++)Z.push(turn(L.z[i*3],L.z[i*3+1]));const F=[];for(let i=0;i<L.z.shape[0];i++){const l=[];for(let j=0;j<5;j++){const o=(i*5+j)*3;l.push(turn(L.fc[o],L.fc[o+1]))}F.push(l)}
  let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;for(const q of [...P.flat(2),...Z]){x0=Math.min(x0,q[0]);x1=Math.max(x1,q[0]);y0=Math.min(y0,q[1]);y1=Math.max(y1,q[1])}
  return r.flat={P,N,Z,F,G,box:[x0,y0,x1,y1]};
};
/* a window on latent space at R = {x,y,w,h}. o.u: how far the denoising is, 0..1, or o.q: the recorded step. o.f: frame of the run, once it moves */
DR.latent=(x,R,r,o={})=>{
  const q=flat(r),C=o.C||DR.dark,a=o.alpha??1,[x0,y0,x1,y1]=q.box,pad=o.pad??Math.max(14,Math.min(R.w,R.h)*.1),k=Math.min((R.w-2*pad)/(x1-x0),(R.h-2*pad)/(y1-y0)),cx=R.x+R.w/2-k*(x0+x1)/2,cy=R.y+R.h/2+k*(y0+y1)/2,at=p=>[cx+k*p[0],cy-k*p[1]],u=o.u??1,big=R.w>330;
  x.save();x.globalAlpha=a;x.fillStyle=C===DR.dark?'#0e1529':'#fff';x.fillRect(R.x,R.y,R.w,R.h);x.beginPath();x.rect(R.x,R.y,R.w,R.h);x.clip();
  x.fillStyle=C===DR.dark?'rgba(142,152,176,.22)':'rgba(93,103,129,.2)';const g=big?30:20;for(let i=g/2;i<R.w;i+=g)for(let j=g/2;j<R.h;j+=g)x.fillRect(R.x+i-.6,R.y+j-.6,1.4,1.4);
  x.lineJoin=x.lineCap='round';const S=q.N.length-1,done=o.q!=null?+(o.q>=S-1e-3):clamp01((u-.93)/.07),i=o.f==null?0:DR.solveAt(r,o.f),sv=r.solves[i],PB=q.P[sv.b];
  if(done<1&&S>0){const e=o.q!=null?o.q:DR.ease(clamp01(u/.93))*S,j=Math.min(S-1,Math.floor(e)),t=e-j,v=e/S;
    for(let n=0;n<q.N[0].length;n++){const l=q.N[j][n].map((p,w)=>at([DR.mix(p[0],q.N[j+1][n][w][0],t),DR.mix(p[1],q.N[j+1][n][w][1],t)]));line(x,l,C.plan,1,a*(1-done)*(.06+.4*v*v));if(v<.98)for(const p of l)disc(x,p,big?2:1.5,C.plan,a*(1-done)*(1-v*.9)*.65)}}
  if(done>0){for(let n=0;n<PB.length;n++)if(n!==sv.k)line(x,PB[n].map(at),C.plan,big?1.1:.9,a*done*(C===DR.dark?.5:.42));line(x,PB[sv.k].map(at),C.plan,big?2.8:2.2,a*done)}
  const Z=at(q.G);ring(x,Z,big?9:6,C.goal,big?2.6:2,a);disc(x,Z,big?3.5:2.5,C.goal,a);let now=at(q.Z[0]);
  if(o.f!=null){const s1=r.solves[Math.min(i+1,r.solves.length-1)].f,t=s1>sv.f?clamp01((o.f-sv.f)/(s1-sv.f)):0,A=q.Z[i],B=q.Z[Math.min(i+1,q.Z.length-1)];now=at([DR.mix(A[0],B[0],t),DR.mix(A[1],B[1],t)]);
    line(x,[...q.Z.slice(0,i+1).map(at),now],C.ink,big?2.4:1.8,a*.95);const T=PB[sv.k],w=sv.t*(T.length-1),b=Math.min(T.length-2,Math.floor(w)),m=at([DR.mix(T[b][0],T[b+1][0],w-b),DR.mix(T[b][1],T[b+1][1],w-b)]);
    line(x,[at(A),...q.F[i].map(at)],C.ctl,big?3:2.2,a);ring(x,m,big?9:6.5,C.ctl,big?2.6:2,a);disc(x,m,big?3.5:2.5,C.ctl,a)}
  disc(x,now,big?6:4.5,C.ink,a);
  if(o.tags){x.font='620 14.500px Archivo';x.lineWidth=5;x.strokeStyle=C===DR.dark?'#0e1529':'#fff';for(const [p,s,c] of [[at(q.Z[0]),o.tags,C.ink],[Z,'goal',C.goal]]){const w=x.measureText(s).width,tx=clamp01((p[0]-w/2-R.x-6)/(R.w-w-12))*(R.w-w-12)+R.x+6,ty=p[1]+28>R.y+R.h-6?p[1]-17:p[1]+28;x.globalAlpha=a;x.strokeText(s,tx,ty);x.fillStyle=c;x.fillText(s,tx,ty)}}
  x.restore();x.save();x.globalAlpha=a;x.strokeStyle=C.line;x.lineWidth=1;x.strokeRect(R.x+.5,R.y+.5,R.w-1,R.h-1);
  if(o.title){x.font=(big?'620 15px':'620 13px')+' Archivo';x.lineWidth=5;x.lineJoin='round';x.strokeStyle=C===DR.dark?'#0e1529':'#fff';x.strokeText(o.title,R.x+12,R.y+(big?25:20));x.fillStyle=C.ink;x.fillText(o.title,R.x+12,R.y+(big?25:20))}
  x.restore();
};
const clamp01=v=>v<0?0:v>1?1:v;

/* decoded denoising state at fractional step q: dots that become lines */
function noise(x,cam,r,q,alpha=1,C=DR.dark,which='noisy'){
  const A=r.noise[which],[S,K,W,c]=A.shape,a=Math.min(S-2,Math.floor(q)),t=q-a,u=q/(S-1),L=lines(r.env),film=cam.film?1.5:1;
  const get=(s,k,w)=>{const p=((s*K+k)*W+w)*c;return A.subarray(p,p+c)};
  x.save();x.lineJoin='round';
  for(let k=0;k<K;k++)L.forEach((l,j)=>{
    const P=[];for(let w=0;w<W;w++){const p=cam(...l[0](get(a,k,w))),o=cam(...l[0](get(a+1,k,w)));P.push([DR.mix(p[0],o[0],t),DR.mix(p[1],o[1],t)])}
    DR.line(x,P,C.plan,.8*film,alpha*Math.min(1,film*(.05+.36*u*u)));
    if(u<.98&&(!j||cam.film))for(const p of P)DR.disc(x,p,1.7,C.plan,alpha*(1-u)*.6);
  });
  x.restore();
}
/* what CEM imagines at its j-th decision: 40 of the 300 candidates of one round, the best one bold. u in 0..1 runs through the recorded rounds.
   Only the pusher or gripper is drawn: the readout cannot place an object that search has left behind */
DR.imagine=(x,cam,r,j,u,C,alpha=1)=>{
  const Y=r.search.y,[,R,N,T,c]=Y.shape,a=Math.min(R-2,Math.floor(u*(R-1))),t=DR.ease(DR.clamp((u*(R-1)-a)*1.6-.3)),at=(q,k,w)=>{const p=(((j*R+q)*N+k)*T+w)*c;return Y.subarray(p,p+c)};
  x.save();x.lineJoin=x.lineCap='round';
  for(let k=N-1;k>=0;k--){const P=[];for(let w=0;w<T;w++){const p=cam(...DR.tip(r.env,at(a,k,w))),o=cam(...DR.tip(r.env,at(a+1,k,w)));P.push([DR.mix(p[0],o[0],t),DR.mix(p[1],o[1],t)])}
    line(x,P,C.ctl,k?1.1:3,alpha*(k?.5:1));disc(x,P[T-1],k?2:4,C.ctl,alpha*(k?.7:1))}
  x.restore();return r.search.it[a+(t>.5?1:0)];
};
/* what the executed actions were predicted to do */
DR.expect=(x,cam,r,j,C,alpha=1)=>{
  const c=r.search.plan.shape[2],T=r.search.plan.shape[1],P=[];for(let w=0;w<T;w++)P.push(cam(...DR.tip(r.env,r.search.plan.subarray((j*T+w)*c,(j*T+w)*c+c))));
  x.save();x.lineJoin=x.lineCap='round';line(x,P,C.ctl,3,alpha);P.slice(1).forEach(p=>disc(x,p,2.8,C.ctl,alpha));x.restore();
};

Object.assign(DR,{deck,keys,drag,noise});
})();
