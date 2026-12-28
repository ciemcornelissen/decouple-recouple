/* Interface to live/engine.js, which runs the controller on the visitor's machine. Until it is started, a recording of the same controller plays. */
'use strict';
(()=>{
const {$,$$,clamp,fit,dark:C,reduced}=DR,cv=$('#live-room'),gate=$('#gate'),SURPRISE=6.5,TAU=2*Math.PI;
const rnd=(a,b)=>a+Math.random()*(b-a),sign=()=>Math.random()<.5?-1:1,far=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);

/* ---- what differs per environment. A state is what the simulator reports; `at` picks what the pointer holds */
const inRoom=p=>{let x=clamp(p[0],22,202),y=clamp(p[1],22,202);if(x>97&&x<127)x=x<112?97:127;return [x,y]};
const L=.12,tip=q=>[L*(Math.cos(q[0])+Math.cos(q[0]+q[1])),L*(Math.sin(q[0])+Math.sin(q[0]+q[1]))];
const reach=(p,near)=>{const r=clamp(Math.hypot(...p),.046,.236),bend=Math.acos(clamp(r*r/(2*L*L)-1,-1,1)),both=[bend,-bend].map(b=>{const a=Math.atan2(p[1],p[0])-b/2-near[0];return [near[0]+a-TAU*Math.round(a/TAU),b]}),d=q=>Math.abs(q[0]-near[0])+Math.abs(q[1]-near[1]);return d(both[0])<=d(both[1])?both[0]:both[1]};
const ENVS={
  tworoom:{name:'TwoRoom',rec:'tworoom-2019',grab:'drag to shove',label:'TwoRoom. Click to place the goal, drag the agent to push it.',
    fresh(){const r=()=>rnd(22,202),l=Math.random()<.5,a=()=>rnd(22,92),b=()=>rnd(130,200);return [inRoom([l?a():b(),r()]),inRoom([l?b():a(),r()])]},
    first:[[186,176],[44,170]],point:s=>s,goalAt:g=>g,goalFrom:p=>inRoom(p),
    at:(p,s)=>far(p,s)<16?{from:s}:null,shove:(g,p,s)=>({d:[p[0]-s[0],p[1]-s[1]]}),still:(g,p)=>inRoom(p),
    kick:()=>({d:[sign()*rnd(18,40),sign()*rnd(18,40)]}),key:24,moves:[[0,1]],unit:p=>p},
  pusht:{name:'PushT',rec:'pusht-17344',grab:'drag to shove',label:'PushT. Click to place the goal, drag the block or the pusher.',
    first:null,fresh(){const t=TASKS[(ENVS.pusht.n=((ENVS.pusht.n??-1)+1)%TASKS.length)];return [t[0].slice(),t[1].slice()]},
    point:s=>[s[2],s[3]],goalAt:g=>[g[2],g[3]],goalFrom(p,g){const x=clamp(p[0],160,352),y=clamp(p[1],160,352);return [clamp(g[0]+x-g[2],30,482),clamp(g[1]+y-g[3],30,482),x,y,g[4]]},
    at(p,s){if(far(p,s)<28)return {what:0,from:[s[0],s[1]]};const c=Math.cos(s[4]),k=Math.sin(s[4]),x=p[0]-s[2],y=p[1]-s[3],u=c*x+k*y,v=-k*x+c*y;return (Math.abs(u)<66&&v>-6&&v<36)||(Math.abs(u)<21&&v>0&&v<126)?{what:1,from:p}:null},
    shove:(g,p)=>({what:g.what,d:[p[0]-g.from[0],p[1]-g.from[1]]}),still(g,p,s){const o=s.slice(),i=2*g.what;o[i]+=p[0]-g.from[0];o[i+1]+=p[1]-g.from[1];g.from=p;return o},
    kick:()=>({what:1,d:[sign()*rnd(30,60),sign()*rnd(30,60)],turn:rnd(-.5,.5)}),key:50,moves:[[0,1],[2,3]],unit:p=>p},
  reacher:{name:'Reacher',rec:'reacher-2140',grab:'drag to shove',label:'Reacher. Click to place the goal, drag the arm to push it.',
    first:[[2.5,.9],[-.35,-1.5]],fresh(){const q=()=>[rnd(-3.1,3.1),sign()*rnd(.4,2.3)],a=q();let b=q();while(far(tip(a),tip(b))<.12)b=q();return [a,b]},
    point:tip,goalAt:tip,goalFrom:(p,g,s)=>reach(p,s),
    at:(p,s)=>far(p,tip(s))<.03?{from:tip(s)}:null,shove:(g,p)=>({to:p}),still:(g,p,s)=>reach(p,s),
    kick:()=>({d:[sign()*rnd(.4,.9),sign()*rnd(.3,.7)]}),key:.05,moves:[[0,1]],unit:p=>[p[0],-p[1]]},
};
const TASKS=[[[334,112,216,382,1.919,10,9],[161,244,215,240,0.907]],[[245,198,171,359,3.992,-8,134],[352,243,284,258,0.578]],[[69,234,173,369,1.211,0,0],[171,423,250,265,0.66]],[[154,121,86,227,3.987,-2,84],[283,234,266,238,0.753]],[[399,142,387,282,2.731,109,76],[112,200,237,238,0.763]],[[324,108,241,442,2.625,0,0],[275,209,265,237,0.743]],[[339,105,196,174,5.299,-99,-139],[157,397,245,261,0.769]],[[161,305,196,281,3.516,-108,-39],[101,412,191,310,0.61]],[[265,255,251,300,1.56,-13,-4],[186,208,261,254,0.793]],[[157,249,117,122,5.277,-39,70],[279,162,214,201,5.561]],[[368,104,314,359,4.956,-35,-32],[100,376,175,282,0.92]],[[54,408,70,320,5.058,2,1],[247,315,258,259,0.742]],[[304,62,341,151,5.315,-43,93],[274,220,269,235,0.628]],[[159,355,174,327,3.258,14,72],[47,457,177,345,0.813]],[[268,423,105,193,5.238,0,0],[117,148,213,215,0.669]],[[308,259,150,396,5.12,61,136],[175,283,227,270,0.741]],[[313,90,162,154,4.703,88,-84],[279,232,260,221,1.222]],[[54,233,190,116,0.843,-1,-152],[295,225,279,227,1.079]],[[76,435,98,443,4.134,72,-113],[122,351,245,265,0.78]],[[373,359,281,192,3.623,0,0],[327,221,290,277,0.888]],[[326,293,148,418,4.221,23,119],[351,289,294,261,0.976]],[[409,275,178,433,1.384,-2,-12],[113,390,212,299,0.838]],[[386,399,382,289,1.383,25,-133],[268,244,258,256,0.75]],[[252,434,332,343,4.136,29,-8],[300,330,255,269,0.829]]];
/* ----------------------------------------------------------------------------------------------------------- */

let env='tworoom',W=ENVS.tworoom,t=null,info=null,rec=null,clock=0,view=null,goal=null,trail=[],cloud=null,plan=null,solve=null,phase='idle',grab=null,flash=0,seed=1,replans=0,pes=[],old=0,at=0,from=0,mark=0,shown='',seen=-1;
const busy=()=>phase==='planning'||phase==='running';
const cam=()=>{const s=Math.min(cv.clientWidth,cv.clientHeight)-20;return DR.camera(env,(cv.clientWidth-s)/2,(cv.clientHeight-s)/2,s)};
const world=e=>{const b=cv.getBoundingClientRect(),m=cam(),o=m(0,0),u=m(1,1);return [(e.clientX-b.left-o[0])/(u[0]-o[0]),(e.clientY-b.top-o[1])/(u[1]-o[1])]};

/* the four things it does, with this moment's numbers */
const steps=(on,o)=>{for(const [k,v] of Object.entries(o)){const e=$(`#steps [data-s=${k}] span`);if(v!=null&&e.innerHTML!==v)e.innerHTML=v}if(shown!==on){shown=on;$$('#steps li').forEach(l=>l.classList.toggle('on',on==='plan'?l.dataset.s==='plan':on==='run'&&l.dataset.s!=='plan'))}};
const WHY={start:'',goal:'New goal. ',stall:'Progress stalled. ',surprise:'That was a surprise. '};
const look=v=>`Prediction error: <b>${v.toFixed(1)}</b>${v>SURPRISE?'. Too far: plan again.':'.'}`,times=n=>n?` Planned again ${n} time${n>1?'s':''}.`:'';

const ask=$('#gate-text').textContent,button=$('#load');
function use(name){                                    /* show the recording of another environment, ready to start */
  t?.dispose();t=info=rec=null;env=name;W=ENVS[name];[view,goal]=W.first||W.fresh();clock=0;seen=-1;trail=[];pes=[];plan=solve=cloud=grab=null;phase='idle';
  cv.classList.remove('live');cv.style.touchAction='';cv.setAttribute('aria-label',W.label);gate.hidden=$('#drive-tag').hidden=false;$('.drive-buttons').hidden=true;$('#load-bar').hidden=true;button.disabled=false;button.textContent='Start '+W.name;$('#gate-text').textContent=ask;
  DR.run(W.rec).then(r=>{if(env===name)rec=r}).catch(()=>{});
}
DR.once($('#drive'),()=>DR.tabs($('#drive-env'),Object.values(ENVS).map(e=>e.name),i=>use(Object.keys(ENVS)[i])),'300px');
button.onclick=async()=>{
  const name=env,mine=()=>env===name;button.disabled=true;button.textContent='Starting';$('#load-bar').hidden=false;$('#load-bar i').style.width=0;$('#gate-text').textContent='Fetching the networks.';
  try{
    await DR.script(DR.base+'../lab/live/engine.js');if(!mine())return;const me=t=new LiveTracker();wire(me);
    me.on('progress',p=>{if(!mine()||t!==me)return;if(p.stage==='download'){$('#load-bar i').style.width=100*p.loaded/p.total+'%';$('#gate-text').textContent=`Fetching the networks: ${(p.loaded/1e6).toFixed(0)} of ${(p.total/1e6).toFixed(0)} MB.`}else $('#gate-text').textContent='Setting up: '+p.part+'.'});
    const i=await me.load({env:name});if(t!==me){me.dispose();return}info=i;ready();
  }catch(e){if(!mine())return;console.warn(e);t=null;button.disabled=false;button.textContent='Try again';$('#load-bar').hidden=true;$('#gate-text').textContent='It did not start: '+e.message}
};
function ready(){
  cv.style.touchAction='none';cv.classList.add('live');gate.hidden=$('#drive-tag').hidden=true;$('.drive-buttons').hidden=false;start();
}
function wire(me){
  const on=(k,f)=>me.on(k,d=>{if(t===me)f(d)});
  on('denoise',d=>{phase='planning';cloud=d;plan=solve=null;steps('plan',{plan:(WHY[d.reason]||'')+`Denoising <b>${d.K}</b> paths in latent space: step ${d.step} of ${d.steps}.`})});
  on('plan',d=>{plan=d;cloud=null;if(d.reason!=='start'&&d.reason!=='goal'){replans++;mark=1}phase='running';steps('run',{plan:`<b>${d.K}</b> paths ready.${times(replans)}`})});
  on('solve',d=>{solve=d;phase='running';pes.push([d.predErr,mark]);mark=0;pe();steps('run',{look:look(d.predErr),aim:`Path <b>${d.k+1}</b>${d.switched?', just switched':''}. Target <b>${d.best+1}</b> of ${d.tried}.`,act:`Frame <b>${d.frame}</b>. Solved in ${Math.round(d.ms)} ms.`})});
  on('frame',d=>{at=d.frame;view=Array.from(d.view);if(d.frame===0)trail=[];trail.push(view)});
  on('done',d=>{phase='done';if(d.success)flash=1;$('#go').textContent='Go again';steps('',{act:d.success?`<b>Goal reached</b> in ${d.frames-from} frames. Click anywhere to go on.`:'Out of time. Move the goal or go again.'})});
  on('error',d=>{phase='ready';steps('',{act:'The solver stopped: '+DR.esc(d.message)+'. Press “Go again”.'})});
}
const start=()=>{if(!info)return;trail=[];pes=[];old=from=0;plan=solve=cloud=null;replans=0;phase='planning';$('#go').textContent='Start over';steps('plan',{plan:'Encoding both views.',look:'',aim:'',act:''});t.start({state:view.slice(),goal:goal.slice(),seed:seed++});pe()};
$('#go').onclick=start;
$('#shuffle').onclick=()=>{t.stop();[view,goal]=W.fresh();start()};
const push=p=>{if(!t||!info)return;t.push(p);if(phase==='done'){replans=0;old=Math.max(0,trail.length-1);from=at;t.setGoal(goal);phase='planning'}};
$('#shove').onclick=()=>push(W.kick(view));
const setGoal=p=>{goal=W.goalFrom(p,goal,view);if(!info)return;if(busy()||phase==='done'){replans=0;old=Math.max(0,trail.length-1);from=at;t.setGoal(goal);phase='planning'}else start()};
cv.addEventListener('pointerdown',e=>{if(!info)return;const p=world(e);cv.setPointerCapture(e.pointerId);const h=W.at(p,view);grab=h?{...h,to:p}:{goal:1,to:p}});
cv.addEventListener('pointermove',e=>{if(grab)grab.to=world(e)});
cv.addEventListener('pointerup',()=>{if(!grab)return;const g=grab;grab=null;if(g.goal)setGoal(g.to);else if(far(g.to,g.from)*cam().k>5)push(W.shove(g,g.to,view))});
cv.addEventListener('pointercancel',()=>grab=null);
cv.addEventListener('keydown',e=>{const k={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];if(k&&info){e.preventDefault();const p=W.point(view),d=W.unit(k).map(v=>v*W.key),to=[p[0]+d[0],p[1]+d[1]];push(W.shove({what:1,from:p},to,p))}if((e.key==='Enter'||e.key===' ')&&info){e.preventDefault();start()}});

const poly=(m,a,S,from,n,[i,j])=>{const o=[];for(let k=from;k<from+n;k++)o.push(m(a[k*S+i],a[k*S+j]));return o};
const word=(x,p,s,col,dy=-16)=>{x.font='620 15px Archivo';x.textAlign='center';x.lineJoin='round';x.lineWidth=5;x.strokeStyle='#0d1426';const w=x.measureText(s).width/2+6,u=clamp(p[0],w,x.w-w),v=clamp(p[1]+dy,18,x.h-10);x.strokeText(s,u,v);x.fillStyle=col;x.fillText(s,u,v);x.textAlign='left'};
/* what the read-out network says a latent shows, as a state */
const decode=r=>env==='pusht'?[r[0],r[1],r[2],r[3],Math.atan2(r[5],r[4])]:env==='reacher'?[Math.atan2(r[3],r[2]),Math.atan2(r[5],r[4])]:[r[0],r[1]];
function draw(dt=0){
  const x=fit(cv),m=cam();x.lineJoin=x.lineCap='round';
  if(!info){
    if(!rec)return;clock+=reduced?0:dt;const f=reduced?30:Math.min(rec.n-1,(clock%(rec.n/14+2))*14),i=DR.solveAt(rec,f),s=rec.solves[i];DR.scene(x,m,rec,f,{paths:.9,aim:1,forecast:1,trail:1},C);
    if(i!==seen){seen=i;pes=rec.solves.slice(0,i+1).map(q=>[q.pe||0,q.rp&&q.f?1:0]);pe();steps('run',{plan:`<b>25</b> paths ready.${times(rec.solves.slice(1,i+1).filter(q=>q.rp).length)}`,look:look(s.pe||0),aim:`Path <b>${s.k+1}</b>${s.sw?', just switched':''}. Target <b>${(s.best??0)+1}</b> of 49.`,act:`Frame <b>${s.f}</b>. Five actions, then it looks again.`})}
    return;
  }
  const main=W.moves.length-1,room=env==='tworoom',g=grab&&grab.goal?W.goalFrom(grab.to,goal,view):goal,G=m(...W.goalAt(g)),B=m(...W.point(view));
  DR.stage(x,m,env,C);if(room){DR.ring(x,G,14*m.k,C.goal,2,.9);DR.disc(x,G,3*m.k,C.goal)}else DR.goal(x,m,{env,goal:g},C);if(env==='pusht')DR.ring(x,m(g[0],g[1]),15*m.k,C.goal,1.6,.8);
  x.globalCompositeOperation='lighter';
  if(cloud){const S=cloud.paths.length/(cloud.K*cloud.P),u=cloud.step/cloud.steps;W.moves.forEach((c,j)=>{for(let k=0;k<cloud.K;k++){const l=poly(m,cloud.paths,S,k*cloud.P,cloud.P,c);DR.line(x,l,C.plan,j===main?1.2:.8,(.12+.4*u)*(j===main?1:.6));if(u<.95)l.forEach(p=>DR.disc(x,p,2,C.plan,.7*(1-u)))}})}
  if(plan){const S=plan.paths.length/(plan.K*plan.P);W.moves.forEach((c,j)=>{for(let k=0;k<plan.K;k++){const on=k===(solve?solve.k:plan.k),b=j===main;DR.line(x,poly(m,plan.paths,S,k*plan.P,plan.P,c),C.plan,on?(b?2.6:1.6):b?1.1:.8,on?(b?1:.75):b?.42:.24)}})}
  x.globalCompositeOperation='source-over';
  const line=(a,b)=>{const l=trail.slice(a,b).map(s=>m(...W.point(s)));if(l.length>1)DR.line(x,l,'#fff',a?2.6:2,b?.28:.95)};
  if(old>1)line(0,old+1);if(trail.length>old+1)line(old,undefined);
  let now=view;if(grab&&!grab.goal&&!busy())now=W.still({...grab},grab.to,view);
  if(room)DR.disc(x,m(...now),5*m.k,'#fff');else DR.body(x,m,env,now,C);
  if(solve&&phase==='running'){
    const S=solve.target.length,aim=decode(solve.target),n=solve.forecast.length/S;W.moves.forEach((c,j)=>DR.line(x,[m(...(env==='pusht'?[view[c[0]],view[c[1]]]:W.point(view))),...poly(m,solve.forecast,S,0,n,c)],C.ctl,j===main?3.4:2));
    if(room){const r=m(...aim);DR.ring(x,r,11,C.ctl,2.6);DR.disc(x,r,3.5,C.ctl)}else DR.body(x,m,env,aim,C,{outline:true,color:C.ctl,width:2,alpha:.95});
  }
  if(grab&&!grab.goal&&busy()){const a=m(...grab.from),b=m(...grab.to);DR.line(x,[a,b],'#fff',3,.9);DR.ring(x,b,8,'#fff',2,.8)}
  if(trail.length-old<30&&phase!=='done'){const up=G[1]<B[1];word(x,G,'click to move the goal',C.goal,(up?-1:1)*(room?14*m.k+20:env==='pusht'?45*m.k+12:26)+(up?0:8));word(x,B,W.grab,C.ink,(up?1:-1)*(room?26:env==='pusht'?45*m.k+12:26)+(up?8:0))}
  if(flash>0){flash=Math.max(0,flash-dt*.8);DR.ring(x,G,20+80*(1-flash),C.goal,3,flash)}
}
function pe(){
  const x=fit($('#live-pe')),n=Math.max(30,pes.length),m=Math.max(SURPRISE*1.6,...pes.map(p=>p[0])),X=i=>6+(x.w-12)*i/(n-1),Y=v=>x.h-6-(x.h-14)*v/m;
  x.setLineDash([4,4]);DR.line(x,[[0,Y(SURPRISE)],[x.w,Y(SURPRISE)]],C.ctl,1.2,.8);x.setLineDash([]);x.font='400 14px Archivo';x.fillStyle=C.ctl;x.textAlign='right';x.fillText('plan again above this',x.w-2,Y(SURPRISE)-6);x.textAlign='left';
  if(pes.length>1)DR.line(x,pes.map((p,i)=>[X(i),Y(p[0])]),'#fff',2);pes.forEach((p,i)=>DR.disc(x,[X(i),Y(p[0])],p[1]?5.5:2.6,p[1]?C.plan:'#fff'));
}
DR.loop(cv,dt=>draw(dt));addEventListener('resize',pe);window.drive=()=>({env,phase,info,view,goal,frames:trail.length,replans,text:$('#steps').textContent});
})();
