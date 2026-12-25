'use strict';
(()=>{
const {$,$$,clamp,mix,ease,fit,loop,once,tabs,dark:C,unpack,reduced,deck,keys,noise}=DR;
const setv=(e,v)=>e.style.setProperty('--v',v);

/* ---- instrument bar ---- */
{
  const links=$$('#bar .links a'),secs=links.map(a=>$(a.getAttribute('href')));
  const move=()=>{const h=document.documentElement.scrollHeight-innerHeight,p=clamp(scrollY/h);$('#progress').style.transform='scaleX('+p+')';$('#progress').style.setProperty('--inv',p?Math.min(1/p,40):0);
    let i=0;secs.forEach((s,j)=>{if(s.getBoundingClientRect().top<innerHeight*.4)i=j});links.forEach((a,j)=>j===i?a.setAttribute('aria-current','true'):a.removeAttribute('aria-current'))};
  addEventListener('scroll',move,{passive:true});move();
}
/* heat map: orange below zero, blue above, dark at zero */
const tint=(v,m)=>{v=clamp(v/m,-1,1);const a=Math.pow(Math.abs(v),.8),q=v>0?[111,151,255]:[255,122,51];return [mix(17,q[0],a)|0,mix(25,q[1],a)|0,mix(48,q[2],a)|0]};
const heat=(x,A,rows,cols,px,py,w,h,m,off=0,mono)=>{
  const c=document.createElement('canvas');c.width=cols;c.height=rows;const g=c.getContext('2d'),im=g.createImageData(cols,rows);
  for(let i=0;i<rows*cols;i++){const v=A[off+i],q=mono?mono(v):tint(v,m);im.data.set([q[0],q[1],q[2],255],i*4)}
  g.putImageData(im,0,0);x.imageSmoothingEnabled=false;x.drawImage(c,px,py,w,h);x.imageSmoothingEnabled=true;
};
const text=(x,s,px,py,col=C.dim,font='400 14px Archivo',al='left')=>{x.font=font;x.fillStyle=col;x.textAlign=al;x.fillText(s,px,py);x.textAlign='left'};
/* the TwoRoom runs shown here stay in the upper part of the room, so those views are cropped to it */
const BOX=[8,8,216,152],crop=(sel,env)=>$(sel).classList.toggle('crop',env==='tworoom');
const KC=(r,x)=>{const env=r.env;if(r.film){const h=r.aspect||1,s=Math.min(x.w,x.h/h);return DR.view(r,(x.w-s)/2,(x.h-s*h)/2,s)}if(env==='tworoom'&&x.w>x.h*1.2)return DR.camera(env,0,(x.h-x.w*144/208)/2,x.w,BOX);const m=14,s=Math.min(x.w,x.h)-2*m;return DR.camera(env,(x.w-s)/2,(x.h-s)/2,s)};

/* the point that matters: the cube on Cube, the block on PushT, otherwise what moves */
const main=(env,s)=>env==='cube'||env==='pusht'&&s.length>3?DR.object(env,s):DR.tip(env,s),apart=(p,o)=>Math.hypot(...p.map((v,i)=>v-o[i]));
/* ---- noise to plan ---- */
{
  const RUN=['pusht-17344','droid-sequence','cube-7005','reacher-2140','tworoom-1979'],U=[['units of a 512-unit table',1],['millimetres',1000],['millimetres',1000],['millimetres',1000],['pixels',1]],reel=DR.reel(()=>draw(d.frame));let r=null,ins=null,err=null,want=0,unit=U[0];
  const at=step=>{const s=r.noise.steps;let i=0;while(i<s.length-2&&s[i+1]<=step)i++;return i+clamp((step-s[i])/(s[i+1]-s[i]))};
  const draw=step=>{
    if(!r)return;const q=at(step);
    for(const [id,w] of [['#noise-a','noisy'],['#noise-b','guess']]){const x=fit($(id)),cam=KC(r,x);if(r.film){reel.sync(0,false);reel.draw(x,cam,.5)}DR.stage(x,cam,r.env,C);DR.goal(x,cam,r,C,.9);noise(x,cam,r,q,1.5,C,w);DR.body(x,cam,r.env,DR.at(r,0),C)}
    const x=fit($('#mat-a')),[S,W,D]=ins.mat.shape,i=Math.min(S-2,Math.floor(q)),f=q-i,o=new Float32Array(W*D);for(let w=0;w<W;w++)for(let d=0;d<D;d++)o[d*W+w]=mix(ins.mat[(i*W+w)*D+d],ins.mat[((i+1)*W+w)*D+d],f);
    heat(x,o,D,W,0,0,x.w,x.h,2.6);
    const y=fit($('#noise-plot')),l=46,b=y.h-26,w=y.w-l-10,m=Math.max(...err.n)*1.08,X=s=>l+w*s/50,Y=v=>b-(b-12)*v/m,st=r.noise.steps;
    for(const v of [0,m/2.16,m/1.08]){DR.line(y,[[l,Y(v)],[l+w,Y(v)]],C.line,1);text(y,v.toFixed(v<10&&v>0?1:0),4,Y(v)+5)}
    DR.line(y,err.n.map((v,j)=>[X(st[j]),Y(v)]),C.plan,2.4);DR.line(y,err.g.map((v,j)=>[X(st[j]),Y(v)]),C.ctl,2.6);DR.line(y,[[X(step),8],[X(step),b]],'#fff',1,.6);
    y.lineWidth=6;y.strokeStyle=C.bg;y.font='650 14.5px Archivo';for(const [s,j,A,col] of [['the paths',3,err.n,C.plan],['its guess',2,err.g,C.ctl]]){y.strokeText(s,X(st[j])+10,Y(A[j])-9);text(y,s,X(st[j])+10,Y(A[j])-9,col,'650 14.5px Archivo')}text(y,'step 0',l,y.h-6);text(y,'step 50',l+w,y.h-6,C.dim,'400 14px Archivo','right');
  };
  const d=deck($('#noise-deck'),{fps:9,watch:$('#noise .pair'),unit:'Step',on:draw});d.max=50;$('#noise-deck input').max=50;
  once($('#noise'),()=>tabs($('#noise-env'),['PushT','Robot arm','Cube','Reacher','TwoRoom'],async i=>{
    want=i;const n=RUN[i],a=await DR.run(n);await DR.script('../assets/runs/'+n+'-inside.js');if(want!==i)return;const q=INSIDE[n];if(!q.mat.shape){q.mat=unpack(q.mat);q.guess=unpack(q.guess);q.M=unpack(q.M)}
    r=a;ins=q;unit=U[i];if(r.film)reel.load(r.film,r.fps);crop('#noise',r.env);const N=r.noise.noisy,G=r.noise.guess,[S,K,W,c]=N.shape,tip=(A,s,k,w)=>main(r.env,A.subarray(((s*K+k)*W+w)*c,((s*K+k)*W+w)*c+c));
    const dist=A=>Array.from({length:S},(_,s)=>{let t=0;for(let k=0;k<K;k++)for(let w=1;w<W-1;w++){const p=tip(A,s,k,w),o=tip(N,S-1,k,w);t+=apart(p,o)}return t/K/(W-2)*unit[1]});
    err={n:dist(N),g:dist(G)};const j=r.noise.steps.findIndex(s=>s>=10);
    $('#mat-n').textContent=r.ends?r.ends.z.length:192;
    $('#noise-cap').textContent=`Distance to the finished paths, in ${unit[0]}. At step ${r.noise.steps[j]} the guess is ${err.g[j].toFixed(err.g[j]<10?1:0)} away, the paths ${err.n[j].toFixed(err.n[j]<10?1:0)}.`;
    d.seek(0,!reduced);
  }));
  addEventListener('resize',()=>draw(d.frame));
}

/* ---- reach: try 49 targets near to far, keep the furthest whose fixable error is gone ---- */
{
  let R=null,r=null,want=0,memo={},hand=null,held=false,tot=false,d=null;const B=$('#r-b'),G=$('#reach-bars'),reel=DR.reel(()=>d&&draw()),T=120,grey='#8995b3';
  const toB=v=>10*Math.pow(v/1000,1.5),fromB=b=>1000*Math.pow(b/10,1/1.5);
  const errors=(i,b)=>{
    const n=R.lam.shape[2],e=[],f=[];
    for(let c=0;c<49;c++){
      const o=(i*49+c)*n,L=[],G=[];let g=0;for(let j=0;j<n;j++){L.push(Math.pow(10,R.lam[o+j]));G.push(Math.pow(10,R.g2[o+j]));g+=G[j]}
      const q=Math.pow(10,R.rqr[i*49+c]),free=Math.pow(10,R.ef[i*49+c]);let v=q;
      if(b>0){const mx=Math.max(...L)*1e-9;let s=0,ell=0;for(let j=0;j<n;j++)if(L[j]>mx)s+=G[j]/L[j]/L[j];
        if(s>b*b){let lo=0,hi=Math.sqrt(g)/b;for(let k=0;k<50;k++){const m=(lo+hi)/2;let t=0;for(let j=0;j<n;j++)t+=G[j]/(L[j]+m)/(L[j]+m);t>b*b?lo=m:hi=m}ell=hi}
        for(let j=0;j<n;j++)if(ell||L[j]>mx)v-=G[j]*(L[j]+2*ell)/(L[j]+ell)/(L[j]+ell)}
      f.push(free);e.push(Math.max(v,free));
    }
    return {e,f};
  };
  const judge=(i,b,total)=>{const k=[r.name,i,b,total].join();if(memo.k===k)return memo.v;const {e,f}=errors(i,b),crit=total?e:e.map((v,j)=>v-f[j]),lo=Math.min(...crit),tol=R.tol[i];let best=0,pass=0;crit.forEach((v,j)=>{if(v<=lo+tol){best=j;pass++}});memo={k,v:{e,f,crit,lo,tol,best,pass}};return memo.v};
  const at=()=>{const i=Math.min(R.f.length-1,Math.floor(d.frame/T)),u=clamp(d.frame/T-i),b=toB(+B.value),J=judge(i,b,tot);let c=J.best,seen=48,move=0;
    if(hand!=null)c=hand;else if(u<.5){c=seen=Math.min(48,Math.floor(u/.5*49))}else if(u<.62)c=Math.round(mix(48,J.best,ease((u-.5)/.12)));else if(u>.86)move=ease((u-.86)/.14);
    return {i,u,b,J,c,seen,move,sweep:hand==null&&u<.62}};
  const draw=()=>{
    if(!R)return;const {i,b,J,c,seen,move,sweep}=at(),x=fit($('#reach-view')),cam=KC(r,x),s=r.solves[R.i[i]],W=r.paths.shape[2],env=r.env,next=R.f[i+1]??R.f[i],f=mix(R.f[i],next-R.f[i]>12?R.f[i]:next,move),ok=J.crit[c]<=J.lo+J.tol,col=ok?C.ctl:grey,soft=ok?C.ctlSoft:'137,149,179';
    if(r.film){reel.sync(f,false);reel.draw(x,cam,.3)}
    DR.stage(x,cam,env,C);DR.goal(x,cam,r,C);DR.fan(x,cam,r,s.b,{C,k:s.k,alpha:.45});DR.trail(x,cam,r,f,C,2);
    const on=j=>DR.path(r,s.b,s.k,R.ci[i*49+j]*(W-1));
    for(let j=0;j<49;j++){const p=cam(...main(env,on(j)));if(j>seen)DR.ring(x,p,3,'#fff',1,.35);else DR.disc(x,p,j===c?5:3.2,J.crit[j]<=J.lo+J.tol?C.ctl:grey,.95)}
    /* the prediction after the best correction for target c, blended between recorded budgets */
    const g=R.bud,D=R.dec,z=D.shape[4];let q=0;while(q<g.length-2&&g[q+1]<b)q++;const t=clamp((b-g[q])/(g[q+1]-g[q])),row=(h,j)=>{const o=(((i*49+c)*g.length+h)*5+j)*z;return D.subarray(o,o+z)},now=DR.at(r,R.f[i]),tg=on(c),a=1-move;
    x.lineJoin=x.lineCap='round';
    DR.lines(env).forEach((l,m,A)=>{const last=m===A.length-1,L=[cam(...l[0](now))],Z=[L[0]];for(let j=0;j<5;j++){const u=cam(...l[0](row(q,j))),v=cam(...l[0](row(q+1,j)));L.push([mix(u[0],v[0],t),mix(u[1],v[1],t)]);Z.push(cam(...l[0](row(0,j))))}
      if(last){x.setLineDash([5,6]);DR.line(x,Z,'#fff',1.8,.7*a);x.setLineDash([])}DR.line(x,L,C.ctl,last?4:2,a);if(last){L.slice(1).forEach(p=>DR.disc(x,p,3.4,C.ctl,a));x.setLineDash([2,6]);DR.line(x,[L[5],cam(...l[0](tg))],col,2,a);x.setLineDash([])}});
    if(env==='cube')DR.glass(x,cam,DR.object(env,tg),tg[7]||0,.0205,soft,1.2*a);else if(env==='pusht')DR.body(x,cam,env,tg,C,{outline:true,noAgent:true,color:col,width:2.6,alpha:a});else if(env==='reacher')DR.body(x,cam,env,tg,C,{outline:true,color:col,width:3,alpha:a});
    if(env!=='pusht')DR.ring(x,cam(...main(env,tg)),env==='cube'?16:12,col,2.6,a);
    DR.body(x,cam,env,DR.at(r,f),C);
    bars(i,b,J,c,seen,ok);tell(i,b,J,c,sweep,ok);
  };
  const bars=(i,b,J,c,seen,ok)=>{
    const y=fit(G),w=(y.w-4)/49,base=y.h-24,H=base-34,sc=v=>Math.log1p(Math.max(0,v)/J.tol),big=Math.max(...J.crit.map(v=>sc(tot?v:v-J.lo)),1.4);
    text(y,tot?'Total error left':'Fixable error left',4,16,C.ink,'620 15px Archivo');text(y,'log scale',y.w-4,16,C.dim,'400 14px Archivo','right');
    for(let j=0;j<49;j++){const h=Math.max(3,sc(tot?J.crit[j]:J.crit[j]-J.lo)/big*H),good=J.crit[j]<=J.lo+J.tol;y.globalAlpha=j>seen?.18:1;y.fillStyle=j===c?(ok?C.ctl:'#e4e9f4'):good?'rgba('+C.ctlSoft+',.5)':'#4a5677';y.fillRect(2+j*w+1,base-h,w-2,h)}y.globalAlpha=1;
    const ty=base-sc(tot?J.lo+J.tol:J.tol)/big*H;y.setLineDash([4,4]);DR.line(y,[[2,ty],[y.w-2,ty]],'#fff',1.2,.85);y.setLineDash([]);text(y,'allowed',6,ty-6,'#fff','400 14px Archivo');text(y,'near',4,y.h-6);text(y,'far along the path',y.w-4,y.h-6,C.dim,'400 14px Archivo','right');
  };
  let said='';const tell=(i,b,J,c,sweep,ok)=>{
    const paper=Math.abs(b-R.beta)<.03,h=hand!=null?(ok?`<b>Target ${c+1} passes.</b> The actions can fix nearly all there is to fix.`:`<b>Target ${c+1}: too far.</b> Too much error is left.`)
      :sweep?'<b>Testing targets.</b> For each: the best the next 25 actions could do.'
      :`<b>Aims at target ${J.best+1} of 49</b>, the furthest that passes.`+(tot?` Error that no action can fix now counts too. Without it: target ${judgeOther(i,b)+1}.`:!paper?(J.best===R.best[i]?' The paper’s budget gives the same one.':` With the paper’s budget: target ${R.best[i]+1}.`):'');
    if(h!==said){said=h;$('#reach-say').innerHTML=h}
    const o=toB(+B.value).toFixed(1)+(paper?' (paper)':'');if(B.nextElementSibling.textContent!==o)B.nextElementSibling.textContent=o;setv(B,B.value/10);
  };
  const judgeOther=(i,b)=>{const m=memo,v=judge(i,b,false).best;memo=m;return v};
  d=deck($('#reach-deck'),{fps:30,watch:$('#reach .reach'),on:()=>draw(),label:q=>'Moment '+(R?Math.min(R.f.length,Math.floor(q.frame/T)+1)+' of '+R.f.length:'')});
  const settle=()=>{if(!R)return;const i=Math.min(R.f.length-1,Math.floor(d.frame/T));d.seek((i+.7)*T,false)};
  B.oninput=()=>{hand=null;settle()};tabs($('#r-judge'),['Judge by fixable error','Judge by total error'],i=>{tot=!!i;hand=null;if(R)settle()});
  const point=e=>{if(!R)return;const b=G.getBoundingClientRect();if(hand==null){held=d.play;d.setPlay(false)}hand=clamp(Math.floor((e.clientX-b.left-2)/(b.width-4)*49),0,48);draw()},drop=()=>{if(hand==null)return;hand=null;if(held)d.setPlay(true);draw()};
  G.addEventListener('pointermove',point);G.addEventListener('pointerdown',point);G.addEventListener('pointerleave',drop);G.addEventListener('blur',drop);
  G.addEventListener('keydown',e=>{const k={ArrowLeft:-1,ArrowRight:1}[e.key];if(k&&R){e.preventDefault();if(hand==null){held=d.play;d.setPlay(false)}hand=clamp((hand??judge(at().i,toB(+B.value),tot).best)+k,0,48);draw()}if(e.key==='Escape')drop()});
  once($('#reach'),()=>tabs($('#reach-env'),['PushT','Cube','Reacher','TwoRoom'],async i=>{
    want=i;const e=['pusht','cube','reacher','tworoom'][i];await DR.script('data/reach-'+e+'.js');const q=REACH[e];if(!q.lam.shape)for(const k of ['lam','g2','rqr','ef','dec','ci'])q[k]=unpack(q[k]);
    const a=await DR.run(q.run);if(want!==i)return;R=q;r=a;hand=null;memo={};if(r.film)reel.load(r.film,r.fps);crop('#reach',r.env);B.value=fromB(q.beta);d.frame=0;d.range(q.f.length*T-1);d.seek(DR.reduced?.7*T:0,!DR.reduced);
  }));
  addEventListener('resize',draw);window.reachLab=()=>({at:R&&at(),R});
}

/* ---- solver ---- */
{
  let S=null,at=0,room=null;
  const L=[
    ['rem','# look'],
    ['z = <b>encoder</b>(frame)','Where we are','192','The encoder turns the view into 192 numbers.',(x)=>bars(x,S.z,C.ink)],
    ['if <b>surprised</b>(z, forecast) or <b>stalled</b>():','Should we plan again?','1',()=>`The last prediction missed this view by ${S.pe.toFixed(2)} in latent distance. Above 6.5, or when progress stalls, the planner samples new paths. Not this time.`,x=>gauge(x)],
    ['    paths = <b>planner</b>(noise, z, goal)','The followed path','100 × 192','One of the 25 paths, every second waypoint, left to right.',x=>map(x,flip(S.path,50,192),192,50,2.6)],
    ['rem','# ask the world model'],
    ['z_bar = <b>world_model</b>(z, u)','Where the current actions lead','5 × 192','Five predictions, five frames apart, for the actions left over from the previous solve.',x=>map(x,S.bar,5,192,2.6)],
    ['M = <b>jacobian</b>(world_model, u)','What each action changes','960 × 50','Rows: the five predictions, every fourth coordinate. Columns: 25 frames, two action values each. The empty triangle is time: late actions cannot change early predictions.',x=>map(x,S.M,S.M.shape[0],50,.22)],
    ['rem','# choose a path and a target'],
    ['k = <b>choose_path</b>(paths, z_bar + drift, M)','Fixable error of every path','25 × 16','Rows: 25 paths. Columns: targets, near to far. Dark: fixable. At the furthest column that passes, the cheapest path wins if it beats the current one by a margin.',x=>map(x,S.selred,25,16,1,v=>{const a=clamp(Math.log1p(Math.max(0,v)/S.tol)/3.4);return [mix(17,255,a)|0,mix(25,150,a)|0,mix(48,90,a)|0]})],
    ['Q = 1 / max(<b>spread</b>(paths, k, a), floor)','How firmly to hold each coordinate','5 × 192','How far the other paths are from ours, squared and averaged. Bright: they agree, so stay close. Dark: let it go.',x=>{const s=Float32Array.from(S.Q).sort(),lo=s[s.length*.03|0],hi=s[s.length*.97|0];map(x,S.Q,5,192,1,v=>{const a=clamp((v-lo)/(hi-lo));return [mix(17,150,a)|0,mix(25,185,a)|0,mix(48,255,a)|0]})}],
    ['e, e_free = <b>residual</b>(z_bar - path[a], Q, M, <em>beta</em>)','Two errors per target','49 + 49','Error left with the action budget (full bar) and without a budget (dark). Log scale.',x=>errs(x,false)],
    ['a = <b>furthest</b>(e - e_free &lt;= min + <em>chi2</em>)','The target','1 of 49',()=>`The difference decides. ${passes()} targets are within tolerance. The furthest is number ${S.best+1}.`,x=>errs(x,true)],
    ['rem','# solve and act'],
    ['H, g = M.T @ Q @ M, M.T @ Q @ r','The least-squares problem','50 × 50','How pairs of action values affect the prediction together.',x=>map(x,S.H,50,50,quant(S.H,.985))],
    ['du = -<b>solve</b>(H + lam * I, g)   <em># |du| = beta</em>','The correction','25 × 2',()=>`Damping ${S.ell.toFixed(1)} keeps the change within the budget of ${S.beta.toFixed(2)}. `,x=>acts(x,S.du)],
    ['u = <b>clip</b>(u + du)','The new actions','25 × 2','The actions after three such steps.',x=>acts(x,S.u)],
    ['<b>execute</b>(u[:5])','Five frames, then again','5 × 2','Dashed: the old prediction. Orange: the new one. Blue ring: the target.',x=>result(x)]
  ];
  const rows=L.map((l,i)=>[l,i]).filter(([l])=>l[0]!=='rem');
  const quant=(A,q)=>{const s=Float32Array.from(A,Math.abs).sort();return s[Math.floor((s.length-1)*q)]||1};
  const flip=(A,r,c)=>{const o=new Float32Array(r*c);for(let i=0;i<r;i++)for(let j=0;j<c;j++)o[j*r+i]=A[i*c+j];return o};
  const map=(x,A,r,c,m,mono)=>heat(x,A,r,c,0,0,x.w,x.h,m,0,mono);
  const passes=()=>{let lo=1e9;for(let i=0;i<49;i++)lo=Math.min(lo,S.e[i]-S.ef[i]);let n=0;for(let i=0;i<49;i++)if(S.e[i]-S.ef[i]<=lo+S.tol)n++;return n};
  const bars=(x,z,col)=>{const m=x.h/2,b=x.w/z.length;x.fillStyle=col;for(let i=0;i<z.length;i++){const v=clamp(z[i]/3.2,-1,1)*m*.96;x.fillRect(i*b,v>0?m-v:m,Math.max(1,b-.8),Math.max(1,Math.abs(v)))}};
  const gauge=x=>{const y=x.h*.5,X=v=>14+(x.w-28)*v/13;x.fillStyle='#17213d';x.fillRect(X(0),y-22,X(13)-X(0),44);x.fillStyle='rgba('+C.ctlSoft+',.35)';x.fillRect(X(6.5),y-22,X(13)-X(6.5),44);x.fillStyle=C.plan;x.fillRect(X(0),y-22,X(S.pe)-X(0),44);DR.line(x,[[X(6.5),y-40],[X(6.5),y+40]],C.ctl,3);text(x,'plan again',X(6.5)+12,y-32,C.ctl,'650 15px Archivo');text(x,'this frame: '+S.pe.toFixed(2),X(0),y+46,C.plan,'650 15px Archivo')};
  const errs=(x,diff)=>{const w=x.w/49,b=x.h-8,sc=v=>Math.log1p(Math.max(0,v)/S.tol);let lo=1e9,m=0;for(let i=0;i<49;i++){lo=Math.min(lo,S.e[i]-S.ef[i]);m=Math.max(m,sc(S.e[i]))}
    for(let i=0;i<49;i++){const d=S.e[i]-S.ef[i],ok=d-lo<=S.tol,h=sc(diff?d-lo:S.e[i])/m*(b-20);x.fillStyle=diff?(i===S.best?C.ctl:ok?'rgba('+C.ctlSoft+',.5)':'#4a5677'):'#ff9a63';x.fillRect(i*w+1,b-Math.max(3,h),w-2,Math.max(3,h));if(!diff){const q=sc(S.ef[i])/m*(b-20);x.fillStyle='#3a466a';x.fillRect(i*w+1,b-q,w-2,q)}}
    if(diff){const y=b-Math.log1p(1)/m*(b-20);x.setLineDash([5,5]);DR.line(x,[[0,y],[x.w,y]],'#fff',1.4,.85);x.setLineDash([]);text(x,'tolerance',x.w-4,y-8,'#fff','400 14px Archivo','right')}};
  const acts=(x,u)=>{const w=x.w/25;let m=0;for(const v of u)m=Math.max(m,Math.abs(v));[0,1].forEach(j=>{const y=x.h*(.27+.48*j),h=x.h*.21;text(x,j?'down and up':'left and right',2,y-h-6);DR.line(x,[[0,y],[x.w,y]],C.line,1);for(let i=0;i<25;i++){const v=u[i*2+j]/m*h;x.fillStyle=i<5?C.ctl:'#5b74c4';x.fillRect(i*w+2,v>0?y-v:y,w-4,Math.max(1.5,Math.abs(v)))}});text(x,'orange: executed before the next solve',x.w-2,x.h-4,C.ctl,'400 14px Archivo','right')};
  const result=x=>{if(!room)return;const w=x.w,cam=DR.camera('tworoom',0,-w*.02,w,[8,20,216,216]);x.save();DR.stage(x,cam,'tworoom',C);DR.goal(x,cam,room,C);const i=DR.solveAt(room,S.frame);DR.fan(x,cam,room,room.solves[i].b,{C,k:S.k,alpha:.5});const Z=cam(...S.xy.z),P=a=>[Z,...a.map(p=>cam(...p))];x.setLineDash([5,6]);DR.line(x,P(S.xy.bar),'#fff',2,.8);x.setLineDash([]);DR.line(x,P(S.xy.fc),C.ctl,4);DR.ring(x,cam(...S.xy.ref[4]),10,C.plan,3);DR.disc(x,Z,9,'#fff');x.restore()};
  const show=()=>{
    if(!S)return;const l=rows[at][0];$$('#code button').forEach((b,i)=>b.setAttribute('aria-selected',String(i===at)));
    $('#tensor h3').textContent=l[1];$('#tensor .shape').textContent=l[2]==='1'?'one number':l[2]+' values';$('#tensor .say').textContent=typeof l[3]==='function'?l[3]():l[3];l[4](fit($('#tensor canvas')));$('#sv-at').textContent='Line '+(at+1)+' of '+rows.length;
  };
  const go=i=>{at=(i+rows.length)%rows.length;show()};
  $('#code').innerHTML=L.map((l,i)=>l[0]==='rem'?`<div class="rem">${l[1]}</div>`:`<button type="button" role="option" tabindex="-1" data-i="${rows.findIndex(r=>r[1]===i)}">${l[0]}</button>`).join('');
  $$('#code button').forEach(b=>b.onclick=()=>go(+b.dataset.i));$('#sv-prev').onclick=()=>go(at-1);$('#sv-next').onclick=()=>go(at+1);
  $('#code').addEventListener('keydown',e=>{if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();go(at+(e.key==='ArrowDown'?1:-1))}});
  once($('#solver'),async()=>{await DR.script('data/solve.js');S=SOLVE;for(const k in S)if(S[k]&&S[k].b)S[k]=unpack(S[k]);$('#sv-frame').textContent=S.frame;room=await DR.run('tworoom-1979');await document.fonts?.ready;show()});
  addEventListener('resize',show);
}

/* ---- forecasts ---- */
{
  const RUN=['pusht-17344','droid-sequence','cube-7005','reacher-2140','tworoom-1979'],AHEAD=r=>r.ahead||[5,10,15,20,25],U=[['units of a 512-unit table',1,'the block'],['millimetres',1000,'the gripper'],['millimetres',1000,'the cube'],['millimetres',1000,'the fingertip'],['pixels',1,'the agent']],reel=DR.reel(()=>draw(d.frame));let r=null,want=0,gap=[],med=[],u=U[0];
  const med5=a=>{const s=[...a].sort((x,y)=>x-y);return s.length?s[(s.length-1)>>1]:0};
  const draw=f=>{
    if(!r)return;if(r.film)f=Math.min(r.n-1,reel.sync(f,d.play&&f<d.max,.9));const x=fit($('#fc-view')),cam=KC(r,x),n=r.solves.length,P=DR.lines(r.env);if(r.film)reel.draw(x,cam,.25);DR.stage(x,cam,r.env,C);DR.goal(x,cam,r,C);x.lineJoin='round';const now=DR.solveAt(r,f);
    for(let i=0;i<n;i++){if(r.solves[i].f>f)break;const on=i===now;P.forEach((l,m)=>{const main=m===P.length-1,L=[cam(...l[0](DR.at(r,r.solves[i].f)))];for(let j=0;j<5;j++)L.push(cam(...l[0](DR.row(r.fc,i,j))));DR.line(x,L,C.ctl,on?(main?3.4:2):main?1.4:.9,on?1:main?.45:.25);if(main)DR.disc(x,L[5],on?4:2.4,C.ctl,on?1:.6)})}
    DR.trail(x,cam,r,f,C,3);DR.body(x,cam,r.env,DR.at(r,f),C);
    const y=fit($('#fc-plot')),l=44,b=y.h-44,w=y.w-l-12,m=Math.max(...gap.flat())*1.05,X=j=>l+w*(j+.5)/5,Y=v=>b-(b-34)*v/m;text(y,'Prediction against what happened',4,16,C.ink,'620 15px Archivo');
    for(const v of [0,m/2,m/1.05]){DR.line(y,[[l,Y(v)],[l+w,Y(v)]],C.line,1);text(y,v.toFixed(0),4,Y(v)+5)}
    gap.forEach((g,j)=>{g.forEach((v,q)=>DR.disc(y,[X(j)+((q*37)%23-11)*1.1,Y(v)],2.6,C.ctl,q>now?.12:q===now?1:.45));text(y,AHEAD(r)[j],X(j),b+20,C.ink,'500 14.5px Archivo','center')});
    DR.line(y,med.map((v,j)=>[X(j),Y(v)]),'#fff',2.4);med.forEach((v,j)=>DR.disc(y,[X(j),Y(v)],4.5,'#fff'));text(y,r.ahead?'steps ahead':'frames ahead',l+w/2,y.h-6,C.dim,'400 14px Archivo','center');
  };
  const d=deck($('#fc-deck'),{fps:18,watch:$('#forecast .reach'),on:draw});
  once($('#forecast'),()=>tabs($('#fc-env'),['PushT','Robot arm','Cube','Reacher','TwoRoom'],async i=>{
    want=i;const a=await DR.run(RUN[i]);if(want!==i)return;r=a;if(r.film)reel.load(r.film,r.fps);crop('#forecast',r.env);u=U[i];gap=[0,1,2,3,4].map(j=>r.solves.map((s,q)=>[s,q]).filter(([s])=>s.f+AHEAD(r)[j]<r.n).map(([s,q])=>apart(main(r.env,DR.row(r.fc,q,j)),main(r.env,DR.at(r,s.f+AHEAD(r)[j])))*u[1]));med=gap.map(med5);
    const A=AHEAD(r),w=r.ahead?'steps':'frames';$('#fc-every').textContent=r.ahead?'six steps':'five frames';$('#fc-say').textContent=`Each orange thread predicts ${A[4]} ${w}. After ${r.ahead?'six':'five'}, the controller looks and solves again.`;
    $('#fc-note').textContent=`How far off ${u[2]} was, in ${u[0]}. White: the median, ${med[0].toFixed(1)} after ${A[0]} ${w}, ${med[4].toFixed(1)} after ${A[4]}.`;
    d.frame=0;d.range(r.n-1);d.seek(0);
  }));
  addEventListener('resize',()=>draw(d.frame));
}

/* ---- flights: the film with the path of the fingertips drawn in it, and one timeline ---- */
{
  const TASK=['Cube to bowl','Can to bin','Marker to bin','Banana to bin','Cube, then banana'],WHY={stall:'progress stalled',surprise:'surprise'},c=$('#fl-view'),b=$('#fl-time'),v=document.createElement('video');let t=null,f=0,uv=[];
  Object.assign(v,{muted:true,playsInline:true,className:'reel',tabIndex:-1});v.setAttribute('aria-hidden','true');document.body.append(v);
  const draw=q=>{
    if(q!==undefined)f=q;if(!t)return;const x=fit(c),s=Math.min(x.w,x.h),ox=(x.w-s)/2,oy=(x.h-s)/2,P=i=>[ox+s*uv[i][0],oy+s*uv[i][1]],N=Math.min(Math.floor(f),uv.length-1);
    x.save();x.beginPath();x.rect(ox,oy,s,s);x.clip();if(v.readyState>=2)x.drawImage(v,ox,oy,s,s);else{x.fillStyle='#131a2c';x.fillRect(ox,oy,s,s)}
    x.lineCap='round';for(const past of [0,1])for(let i=1;i<uv.length;i++)if((i<=N)==past)DR.line(x,[P(i-1),P(i)],t.grip[i-1]?C.ctl:C.plan,past?3.6:1.4,past?.95:.45);
    t.plan.forEach((p,i)=>{if(p[2]&&i*6<uv.length){const q=P(i*6);x.save();x.translate(...q);x.rotate(Math.PI/4);x.fillStyle='#fff';x.globalAlpha=i*6<=N?1:.4;x.fillRect(-5,-5,10,10);x.restore()}});
    if(t.hit!=null&&t.hit<=N)DR.ring(x,P(t.hit),13,C.goal,3);DR.ring(x,P(N),9,'#fff',2.6);x.restore();line(N);
  };
  const line=N=>{
    const x=fit(b),l=x.w>640?128:0,w=x.w-l-8,n=t.n,X=i=>l+w*i/n,top=26,h=x.h-top-52,z=t.tip.map(p=>p[2]),lo=Math.min(...z),hi=Math.max(...z),Y=v=>top+h*(1-(v-lo)/(hi-lo||1)),y2=x.h-40;
    if(l){text(x,'Fingertip height',0,top+14,C.ink,'620 14.5px Archivo');text(x,'Path followed',0,y2+15,C.ink,'620 14.5px Archivo')}
    x.fillStyle='rgba('+C.ctlSoft+',.14)';let a=null;for(let i=0;i<=n;i++){const on=i<n&&t.grip[i];if(on&&a==null)a=i;if(!on&&a!=null){x.fillRect(X(a),top,X(i)-X(a),h);a=null}}
    for(let i=1;i<z.length;i++)DR.line(x,[[X(i-1),Y(z[i-1])],[X(i),Y(z[i])]],t.grip[i-1]?C.ctl:C.plan,2.4);
    let s=0;const S=t.plan;for(let i=1;i<=S.length;i++)if(i===S.length||S[i][0]!==S[s][0]||S[i][2]){const x0=X(s*6),x1=X(Math.min(n,i*6));x.fillStyle=N>=s*6&&N<i*6?C.plan:'#26335a';x.fillRect(x0+1,y2,Math.max(2,x1-x0-2),22);if(x1-x0>26)text(x,S[s][0]+1,(x0+x1)/2,y2+16,N>=s*6&&N<i*6?'#0a0f1e':C.dim,'620 13.5px Archivo','center');s=i}
    let last=-1e9;S.forEach((p,i)=>{if(p[2]){const u=X(i*6);DR.line(x,[[u,top],[u,y2+22]],'#fff',1.2,.5);if(u-last>150){last=u;const r=u>x.w-160;text(x,'new paths: '+(WHY[p[2]]||p[2]),u+(r?-5:5),15,'#fff','400 13.5px Archivo',r?'right':'left')}}});
    if(t.hit!=null){const u=X(t.hit),r=u>x.w-90;DR.line(x,[[u,top],[u,y2+22]],C.goal,2.4);text(x,'goal met',u+(r?-6:6),x.h-3,C.goal,'620 14px Archivo',r?'right':'left')}
    DR.line(x,[[X(N),top-6],[X(N),y2+26]],'#fff',2.4);DR.disc(x,[X(N),Y(z[N])],5,'#fff');
  };
  const d=deck($('#fl-deck'),{fps:20,watch:$('#flight .flight'),video:v,unit:'Step',on:draw});v.loop=true;v.addEventListener('loadeddata',()=>draw());v.addEventListener('seeked',()=>draw());
  const jump=e=>{if(!t)return;const q=b.getBoundingClientRect(),l=q.width>640?128:0;d.seek(Math.round(clamp((e.clientX-q.left-l)/(q.width-l-8))*t.n),false)};DR.drag(b,jump);
  const open=(id,push)=>{
    t=trials.find(q=>q.id===id)||trials.find(q=>q.id==='sequence09');const M=trialCams[t.task];uv=t.tip.map(p=>{const h=M.map(m=>(m[0]*p[0]+m[1]*p[1]+m[2]*p[2])/1000+m[3]);return [h[0]/h[2],h[1]/h[2]]});
    $$('#fl-grid button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.id===t.id)));const n=t.plan.filter(p=>p[2]).length,sw=t.plan.filter(p=>p[1]).length;
    $('#fl-what').innerHTML=`<b>${TASK[t.task]}, layout ${t.layout}. ${t.hit==null?'Missed.':'Solved at step '+t.hit+(t.rest?'.':', later lost again.')}</b> It switched paths ${sw===1?'once':sw+' times'} and ${n?'sampled a new set '+(n===1?'once':n+' times'):'never needed a new set'}.`;
    d.film('films/'+t.id+'.mp4','',t.n+1);f=0;draw(0);if(push)history.replaceState(null,'','#flight/'+t.id);
  };
  let ready=null;const start=()=>ready||(ready=DR.script('trials.js').then(()=>{
    $('#fl-grid').innerHTML=TASK.map((n,i)=>`<span>${n}</span>`+trials.filter(q=>q.task===i).map(q=>`<button type="button" data-id="${q.id}" class="${q.hit==null?'miss':''}" title="Layout ${q.layout}: ${q.hit==null?'missed':'solved'}" aria-label="${n}, layout ${q.layout}, ${q.hit==null?'missed':'solved'}"></button>`).join('')).join('');
    $$('#fl-grid button').forEach(b=>b.onclick=()=>open(b.dataset.id,true));
  }));
  const route=()=>{const m=location.hash.match(/^#flight\/(\w+)/);if(m)start().then(()=>{open(m[1]);$('#flight').scrollIntoView()})};
  once($('#flight'),()=>start().then(()=>{if(!t)open('sequence09')}));addEventListener('hashchange',route);route();addEventListener('resize',()=>draw());
}
})();
