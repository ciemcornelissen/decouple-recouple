/* Map of the latent space. 9,000 to 10,500 dataset frames per environment, placed by the encoder.
   Six principal components go to the GPU; sliders blend components 4-6 in and unfold the cloud into physical space. */
'use strict';
(()=>{
const {$,$$,clamp,mix,ease,once,tabs,unpack}=DR,cv=$('#map'),ov=$('#map-over');
const E=['tworoom','reacher','pusht','cube'],NAME=['TwoRoom','Reacher','PushT','Cube'];
const SAY={tworoom:'One room, as the world model sees it. Each dot is a camera view. The encoder never got a position, yet neighbouring dots are typically less than a pixel apart in the real room. Random pairs: 59 pixels.',
 reacher:'Two joint angles make a doughnut. The encoder crumples it, yet neighbouring dots show almost the same pose. Unfold it below.',
 pusht:'Block position, block angle and pusher in one cloud. In three dimensions neighbours are only roughly alike. In six, they are almost the same situation.',
 cube:'At the centre, the gripper is at the cube. Further out, they are further apart (correlation 0.82). Distance was never a training label.'};
const PHYS={tworoom:'The room',reacher:'Joint angles, as a torus',pusht:'Block position and angle',cube:'Cube position'};
const COL={tworoom:[['Left to right',0,'seq'],['Top to bottom',1,'seq']],reacher:[['Shoulder angle',0,'cyc'],['Elbow angle',1,'cyc']],pusht:[['Block angle',0,'cyc'],['Block, left to right',1,'seq'],['Pusher to block distance',2,'seq']],cube:[['Gripper to cube distance',2,'seq'],['Table, left to right',1,'seq'],['Cube height',0,'seq'],['Gripper opening',3,'seq']]};
const SEQ=[[42,85,245],[111,108,255],[214,92,196],[255,122,51],[255,214,140]],CYC=[[74,116,255],[186,96,232],[255,122,51],[246,205,95],[63,216,164],[74,116,255]];
const ramp=(P,t)=>{t=clamp(t)*(P.length-1);const i=Math.min(P.length-2,Math.floor(t)),f=t-i;return P[i].map((v,j)=>mix(v,P[i+1][j],f)/255)};
let gl,prog,loc={},buf={},A=null,R=null,env='tworoom',want=0,yaw=.6,pitch=.32,fold=0,foldTo=0,tour=0,clock=0,seen=1,hover=-1,showRun=true,idle=9,sheet={},appear=0,last='';
const VS=`attribute vec3 a,b,m;attribute vec3 c;attribute float r;uniform float fold,tour,yaw,pitch,ap,px,dpr;uniform vec2 sc,off;varying vec3 col;varying float al;
void main(){float f=clamp(fold*1.6-r*.6,0.,1.);f=f*f*(3.-2.*f);vec3 p=mix(cos(tour)*a+sin(tour)*b,m,f);
float cy=cos(yaw),sy=sin(yaw),cx=cos(pitch),sx=sin(pitch);p=vec3(p.x*cy-p.y*sy,p.x*sy+p.y*cy,p.z);vec3 q=vec3(p.x,p.z*cx-p.y*sx,p.z*sx+p.y*cx);
float w=1./(1.+q.z*.22);gl_Position=vec4(q.xy*w*sc+off,q.z*.1,1.);float g=clamp(ap*1.8-r*.8,0.,1.);gl_PointSize=(px*w)*dpr*g;col=c;al=clamp(.95-q.z*.42,.25,1.)*g;}`;
const FS=`precision mediump float;varying vec3 col;varying float al;void main(){float d=length(gl_PointCoord-.5);if(d>.5)discard;gl_FragColor=vec4(col*al,al)*smoothstep(.5,.36,d);}`;
function init(){
  gl=cv.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:true});if(!gl)return false;
  const sh=(t,s)=>{const o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(o));return o};
  prog=gl.createProgram();gl.attachShader(prog,sh(gl.VERTEX_SHADER,VS));gl.attachShader(prog,sh(gl.FRAGMENT_SHADER,FS));gl.linkProgram(prog);gl.useProgram(prog);
  for(const n of ['fold','tour','yaw','pitch','ap','px','dpr','sc','off'])loc[n]=gl.getUniformLocation(prog,n);
  for(const n of ['a','b','m','c','r'])buf[n]=gl.createBuffer();
  gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);return true;
}
const put=(n,d,k)=>{gl.bindBuffer(gl.ARRAY_BUFFER,buf[n]);gl.bufferData(gl.ARRAY_BUFFER,d,gl.STATIC_DRAW);const l=gl.getAttribLocation(prog,n);gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,k,gl.FLOAT,false,0,0)};
function colour(){
  const [,j,kind]=COL[env][+$('#map-colour').value],n=A.n,k=A.c.shape[1],o=new Float32Array(n*3),v=new Float32Array(n);
  for(let i=0;i<n;i++)v[i]=A.c[i*k+j];const s=Float32Array.from(v).sort(),lo=kind==='cyc'?-Math.PI:s[Math.floor(n*.01)],hi=kind==='cyc'?Math.PI:s[Math.floor(n*.99)];
  for(let i=0;i<n;i++)o.set(ramp(kind==='cyc'?CYC:SEQ,(v[i]-lo)/(hi-lo||1)),i*3);A.rgb=o;if(gl)put('c',o,3);
}
async function pick(i){
  want=i;const e=E[i];
  try{await Promise.all([DR.script('atlas/'+e+'.js'),DR.script('atlas/'+e+'-run.js')])}catch(x){$('#map-note').textContent='Map unavailable. Reload to retry.';return}
  if(want!==i)return;const a=ATLAS[e],r=ATLASRUN[e];
  if(!a.ready){for(const k of ['p','m','c'])a[k]=unpack(a[k]);for(const k of ['p','pm','z','zm','fc','fcm'])r[k]=unpack(r[k]);
    a.a=new Float32Array(a.n*3);a.b=new Float32Array(a.n*3);a.r=new Float32Array(a.n);let s=7;for(let q=0;q<a.n;q++){for(let j=0;j<3;j++){a.a[q*3+j]=a.p[q*6+j];a.b[q*3+j]=a.p[q*6+3+j]}s=(s*16807)%2147483647;a.r[q]=s/2147483647}if(e==='tworoom'){for(const m of [a.m,r.pm,r.zm,r.fcm,r.gm])for(let q=1;q<m.length;q+=3)m[q]*=-1}if(e==='cube'){for(const m of [a.m,r.pm,r.zm,r.fcm,r.gm])for(let q=2;q<m.length;q+=3)m[q]=m[q]*.5-.16}a.ready=1}
  A=a;R=r;env=e;hover=-1;appear=DR.reduced?1:0;clock=0;
  if(!sheet[e]){sheet[e]=new Image();sheet[e].src='atlas/'+e+'.webp'}
  $('#map-colour').innerHTML=COL[e].map((c,j)=>`<option value="${j}">${c[0]}</option>`).join('');
  if(gl){put('a',A.a,3);put('b',A.b,3);put('m',A.m,3);put('r',A.r,1)}colour();
  $('#map-say').textContent=SAY[e];$('#map-phys').textContent=PHYS[e];
  const v3=A.v.slice(0,3).reduce((x,y)=>x+y);
  $('#map-note').textContent=`Each dot: one of ${A.n.toLocaleString('en')} frames. Axes: the first 3 of 192 principal components, ${Math.round(100*v3)}% of the variance. Blue: 25 plans. White: the run. Orange: predictions.`;
}
/* the same transform on the CPU, for lines and picking */
function proj(p6,o6,m3,o3,W,H,S){
  const f=ease(clamp(fold*1.6-.3)),c=Math.cos(tour),s=Math.sin(tour),v=[0,1,2].map(j=>mix(c*p6[o6+j]+s*p6[o6+3+j],m3[o3+j],f)),cy=Math.cos(yaw),sy=Math.sin(yaw),cx=Math.cos(pitch),sx=Math.sin(pitch);
  const x=v[0]*cy-v[1]*sy,y=v[0]*sy+v[1]*cy,q=[x,v[2]*cx-y*sx,v[2]*sx+y*cx],w=1/(1+q[2]*.22);
  return [W*(.5+S.ox)+q[0]*w*S.s,H*(.5-S.oy)-q[1]*w*S.s,q[2]];
}
const frame=(W,H)=>{const wide=W>900;return {s:wide?Math.min(H*.36,W*.27):Math.min(H*.3,W*.42),ox:wide?.15:0,oy:wide?.085:W<=640?.02:-.02}};
function near(px,py){
  const W=cv.clientWidth,H=cv.clientHeight,S=frame(W,H);let b=-1,d=30*30;
  A.pic.forEach((i,j)=>{const p=proj(A.p,i*6,A.m,i*3,W,H,S),e=(p[0]-px)**2+(p[1]-py)**2+(p[2]+1)*60;if(e<d){d=e;b=j}});return b;
}
function picture(j){
  const x=$('#map-pic canvas').getContext('2d'),im=sheet[env];if(!im||!im.complete||!im.naturalWidth)return;const k=env+j;if(k===last)return;last=k;
  x.imageSmoothingQuality='high';x.drawImage(im,(j%32)*64,Math.floor(j/32)*64,64,64,0,0,128,128);
}
function tick(dt){
  if(!A)return;idle+=dt;const flat=foldTo>.5&&env==='tworoom';if(flat){if(idle>.6)yaw+=(Math.round(yaw/2/Math.PI)*2*Math.PI-yaw)*Math.min(1,dt*2)}else if(idle>3&&!DR.reduced)yaw+=dt*.12;if(idle>.6){const g=foldTo>.5?{tworoom:1.38,reacher:.75,pusht:.5,cube:.3}[env]:.32;pitch+=(g-pitch)*Math.min(1,dt*1.6)}appear=Math.min(1,appear+dt*.8);fold+=(foldTo-fold)*Math.min(1,dt*7);clock+=dt;
  const d=Math.min(2,devicePixelRatio||1),W=cv.clientWidth,H=cv.clientHeight,S=frame(W,H);
  if(gl){
    if(cv.width!==Math.round(W*d)||cv.height!==Math.round(H*d)){cv.width=Math.round(W*d);cv.height=Math.round(H*d)}
    gl.viewport(0,0,cv.width,cv.height);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1f(loc.fold,fold);gl.uniform1f(loc.tour,tour);gl.uniform1f(loc.yaw,yaw);gl.uniform1f(loc.pitch,pitch);gl.uniform1f(loc.ap,appear);gl.uniform1f(loc.px,W>900?4.6:3.4);gl.uniform1f(loc.dpr,d);gl.uniform2f(loc.sc,2*S.s/W,2*S.s/H);gl.uniform2f(loc.off,2*S.ox,2*S.oy);
    gl.drawArrays(gl.POINTS,0,A.n);
  }
  const x=DR.fit(ov),P=(a,i,m)=>proj(a,i*6,m,i*3,W,H,S);x.lineJoin=x.lineCap='round';
  if(!gl)for(let i=0;i<A.n;i+=2){const p=P(A.p,i,A.m),c=A.rgb;x.fillStyle=`rgba(${c[i*3]*255|0},${c[i*3+1]*255|0},${c[i*3+2]*255|0},.7)`;x.fillRect(p[0]-1,p[1]-1,2.4,2.4)}
  if(showRun&&appear>.6){
    const n=R.z.shape[0],T=n*.34+3.2,t=DR.reduced?T-1:clock%T,g=clamp(t/1.2),e=ease(g);
    const [K,Q]=R.p.shape;x.globalCompositeOperation='lighter';
    for(let k=0;k<K;k++){const L=[];for(let w=0;w<=e*(Q-1);w++)L.push(P(R.p,k*Q+w,R.pm));DR.line(x,L,'#8fb0ff',k===R.k?2.2:1,k===R.k?.95:.34)}
    x.globalCompositeOperation='source-over';
    const at=clamp((t-1.2)/.34,0,n-1),i=Math.floor(at),Z=[];for(let j=0;j<=i;j++)Z.push(P(R.z,j,R.zm));
    if(i<n-1&&at>i){const q=P(R.z,i+1,R.zm),o=Z[i];Z.push([mix(o[0],q[0],at-i),mix(o[1],q[1],at-i)])}
    DR.line(x,Z,'#0a0f1e',6,.6);DR.line(x,Z,'#fff',3);const h=Z[Z.length-1],F=[h];for(let j=0;j<5;j++)F.push(P(R.fc,i*5+j,R.fcm));if(at<n-1)DR.line(x,F,DR.dark.ctl,3.4);
    DR.disc(x,h,6.5,'#fff');const G=proj(R.g,0,R.gm,0,W,H,S);DR.ring(x,G,12,DR.dark.goal,3);DR.disc(x,G,4,DR.dark.goal);DR.ring(x,Z[0],9,'#fff',2);
    x.font='600 15px Archivo';x.fillStyle='#fff';x.lineWidth=4;x.strokeStyle='#0a0f1e';for(const [q,s,c] of [[Z[0],'start','#fff'],[G,'goal',DR.dark.goal]]){x.strokeText(s,q[0]+15,q[1]-9);x.fillStyle=c;x.fillText(s,q[0]+15,q[1]-9)}
  }
  let j=hover;if(j<0){const step=Math.floor(clock/1.6);j=(step*397+11)%A.pic.length}
  const p=P(A.p,A.pic[j],A.m);DR.ring(x,p,9,'#fff',2.2);picture(j);
  const box=$('#map-pic canvas').getBoundingClientRect(),me=ov.getBoundingClientRect();if(W>900){const a=[box.right-me.left,box.top-me.top+20];DR.line(x,[a,[a[0]+26,a[1]],[p[0]+(p[0]<a[0]?9:-9),p[1]]],'#fff',1,.5)}
}
try{if(!init())gl=null}catch(e){console.warn(e);gl=null}
tabs($('#map-env'),NAME,pick);
$('#map-colour').onchange=colour;
$('#map-fold').oninput=e=>{foldTo=e.target.value/1000;e.target.style.setProperty('--v',e.target.value/10);if(DR.reduced)fold=foldTo};
$('#map-tour').oninput=e=>{tour=e.target.value/1000*Math.PI/2;e.target.style.setProperty('--v',e.target.value/10)};
$('#map-run').onclick=e=>{showRun=!showRun;e.target.setAttribute('aria-pressed',String(showRun));clock=0};
let from=null;
cv.addEventListener('pointerdown',e=>{from=[e.clientX,e.clientY,yaw,pitch];cv.setPointerCapture(e.pointerId);idle=0});
cv.addEventListener('pointermove',e=>{if(from){yaw=from[2]+(e.clientX-from[0])*.007;pitch=clamp(from[3]+(e.clientY-from[1])*.006,-1.5,1.5);idle=0}else if(A){const b=cv.getBoundingClientRect(),j=near(e.clientX-b.left,e.clientY-b.top);hover=j;if(j>=0)idle=1.5}});
for(const n of ['pointerup','pointercancel'])cv.addEventListener(n,()=>from=null);cv.addEventListener('pointerleave',()=>hover=-1);
cv.addEventListener('keydown',e=>{const k={ArrowLeft:[-.15,0],ArrowRight:[.15,0],ArrowUp:[0,.12],ArrowDown:[0,-.12]}[e.key];if(k){e.preventDefault();yaw+=k[0];pitch=clamp(pitch+k[1],-1.5,1.5);idle=0}});
DR.loop(cv,tick);
})();
