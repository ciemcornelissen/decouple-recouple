'use strict';
const {$,$$,clamp,mix,ease,fit,loop,once,tabs,light,dark,reduced,deck,keys,drag,noise}=DR;
const ENV={droid:'Robot arm',pusht:'PushT',cube:'Cube',tworoom:'TwoRoom',reacher:'Reacher'};
const ARM=window.ARM_RUNS||[];                                      /* DROID runs with recorded plans */
/* ---- section bar ---- */
{
  const links=$$('#bar .links a'),secs=links.map(a=>$(a.getAttribute('href')));let on;
  const move=()=>{
    const y=scrollY,h=document.documentElement.scrollHeight-innerHeight,p=clamp(y/h);
    $('#bar').classList.toggle('on',y>innerHeight*.7);
    $('#progress').style.transform='scaleX('+p+')';$('#progress').style.setProperty('--inv',p?Math.min(1/p,40):0);
    let i=-1;secs.forEach((s,j)=>{if(s.getBoundingClientRect().top<innerHeight*.4)i=j});
    links.forEach((a,j)=>j===i?a.setAttribute('aria-current','true'):a.removeAttribute('aria-current'));if(on!==i)DR.centre(links[Math.max(0,on=i)]);
  };
  addEventListener('scroll',move,{passive:true});move();
}

/* the moment before a run: the scene, and p = how much of the finished paths is drawn on it */
const before=(x,cam,run,reel,C,p,dim=.5)=>{
  if(run.film&&reel)reel.draw(x,cam,dim);DR.stage(x,cam,run.env,C);DR.goal(x,cam,run,C);
  if(p>0)DR.fan(x,cam,run,0,{C,k:run.solves[0].k,to:Math.min(1,Math.ceil(p*48)/48)});DR.body(x,cam,run.env,DR.at(run,0),C);
};
/* of the places Q = [[x,y],...], the one where a window of w by h hides the least of the run */
const nook=(cam,run,w,h,Q)=>{const key='nook'+Q.length;if(run[key]==null){const W=run.paths.shape[2],P=[];for(let k=0;k<25;k+=6)for(let i=0;i<W;i+=2){const s=DR.path(run,0,k,i);P.push(cam(...DR.tip(run.env,s)),...DR.objects(run.env,s).map(o=>cam(...o)))}
  for(const s of [DR.at(run,0),run.goal])for(const o of [DR.tip(run.env,s),...DR.objects(run.env,s)])for(let j=0;j<25;j++)P.push(cam(...o));const n=Q.map(([a,b])=>P.filter(q=>q[0]>a-30&&q[0]<a+w+30&&q[1]>b-30&&q[1]<b+h+30).length);run[key]=n.indexOf(Math.min(...n))}
  const [x,y]=Q[run[key]];return {x,y,w,h}};
/* ---- hero: noise, paths, run ---- */
{
  const c=$('#hero'),pick=$('#hero-pick'),list=[...ARM.slice(0,1),'pusht-17344','cube-7005','reacher-2140','tworoom-1979'];
  let run=null,t=0,at=0,play=!reduced;const reel=DR.reel(()=>{if(!play)draw()});
  const btn=list.map((n,i)=>{const b=document.createElement('button');b.type='button';b.textContent=ENV[n.split('-')[0]];b.onclick=()=>go(i);pick.append(b);return b});
  async function go(i){at=i;btn.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));try{let r=await DR.run(list[i]);if(r.wide&&c.clientWidth>900)r=r.hero||(r.hero={...r,...r.wide,fans:null});if(at===i){run=r;if(r.film)reel.load(r.film,r.fps);t=reduced?4.6:0;draw();DR.run(list[(i+1)%list.length]).catch(()=>{})}}catch(e){console.warn(e)}}
  const T0=.5,TN=3,TP=.8;                                           /* hold noise, denoise, admire */
  function draw(){
    const x=fit(c);if(!run)return;
    const film=!!run.film,tall=run.aspect||1,wide=x.w>900,edge=wide?$('.title').getBoundingClientRect().right+44:0,C=dark;
    let size,cx,cy;
    if(film&&wide){size=tall<1?Math.max(x.w-edge+90,x.h/tall):Math.max(x.h,Math.min(x.w-edge+60,x.h*1.15));cx=x.w-size;cy=(x.h-size*tall)/2;      /* films run to the edge of the page */
      if(tall<1){size=Math.max(x.h/tall,x.w-edge+90)*1.12;cx=Math.max(x.w-size,edge-20-.42*size);cy=(x.h-size*tall)*.45}}      /* the bin, 42% into the wide robot film, starts where the title ends */
    else{size=wide?Math.min(x.h*.84,x.w-edge-36):Math.min(x.w-(film?0:24),(x.h-(film?0:20))/tall);cx=wide?edge+(x.w-36-edge-size)*.6:(x.w-size)/2;cy=(x.h-size*tall)/2-(wide?6:0)}
    const cam=DR.view(run,cx,cy,size),end=T0+TN+TP,fps=run.env==='tworoom'?22:run.env==='droid'?18:26;
    let think=null,f=Math.max(0,(t-end)*fps),out=clamp((f-(run.n-1))/fps/1.5);f=Math.min(f,run.n-1);
    if(film)f=t<end?(reel.sync(0,false),0):Math.min(run.n-1,reel.sync(f,play&&out===0,fps/(run.fps||20)));
    if(t<end&&run.noise){
      const u=clamp((t-T0)/TN);
      think=u;before(x,cam,run,reel,C,ease(clamp((t-T0-TN)/TP)),.5*(1-clamp((t-T0-TN)/TP)*.6));
    }else{
      DR.scene(x,cam,run,f,{reel,dim:.14,paths:.8,aim:1,forecast:1,trail:1,ghosts:0},C);
      if(out>0){const g=DR.at(run,run.n-1),os=DR.objects(run.env,g),o=os.length?os[os.length-1]:DR.tip(run.env,g);DR.ring(x,cam(...o),20+90*out,C.goal,3,(1-out)*.9)}
    }
    if(film&&wide){const g0=tall<1?Math.max(cx,edge*.42):cx,g1=tall<1?edge+40:Math.max(cx+size*.26,edge+20);if(g0>cx){x.fillStyle='#0a0f1e';x.fillRect(cx-1,0,g0-cx+1,x.h)}
      let g=x.createLinearGradient(g0,0,g1,0);g.addColorStop(0,'#0a0f1e');if(tall<1)g.addColorStop(.5,'rgba(10,15,30,.8)');g.addColorStop(1,'rgba(10,15,30,0)');x.fillStyle=g;x.fillRect(g0-1,0,g1-g0+1,x.h);
      g=x.createLinearGradient(0,x.h-110,0,x.h);g.addColorStop(0,'rgba(10,15,30,0)');g.addColorStop(1,'rgba(10,15,30,.85)');x.fillStyle=g;x.fillRect(cx,x.h-110,size,110)}
    if(run.lat&&run.lat.n){const lw=wide?Math.min(330,x.w*.23):Math.min(170,x.w*.42),lh=lw*.68,m=wide?Math.max(24,x.w*.03):10;const low=[x.w-lw-m,x.h-lh-(wide?84:m)],Q=[low,[x.w-lw-m,wide?28:m]];DR.latent(x,run.env==='droid'?{x:low[0],y:low[1],w:lw,h:lh}:nook(cam,run,lw,lh,Q),run,{u:think??1,f:think==null?f:null,C,alpha:.94*clamp(t/.4),title:'Latent space, 2D view'})}
    $('#hero-what').textContent=t<T0+TN&&run.noise?'Denoising 25 paths in latent space':out>0?'Goal reached':(run.env==='droid'?'Recorded trial, step ':'Recorded run, frame ')+Math.floor(f);
    if(out>=1&&play)go((at+1)%list.length);
  }
  loop(c,dt=>{if(play){t+=dt;draw()}});
  addEventListener('resize',()=>draw());
  $('#hero-stop').onclick=e=>{play=!play;e.target.textContent=play?'Pause':'Play';draw()};
  if(!play)$('#hero-stop').textContent='Play';
  go(0);
}
/* ---- the principle at a glance: look, plan in latent space, act in the scene ---- */
{
  const a=$('#idea-latent'),b=$('#idea-scene'),LIST=[...ARM.slice(0,1),'pusht-17344','cube-7005','tworoom-1979'],reel=DR.reel(()=>{});let run=null,t=0,want='';
  const U0=.7,U1=3.7,U2=4.7;
  function draw(){
    const x=fit(a),y=fit(b);if(!run)return;const film=!!run.film,C=film?dark:light,fps=clamp(run.n/7,12,26),go=reduced||t>=U2,m=film?0:8,cam=DR.view(run,m,m,y.w-2*m);
    let f=reduced?run.n*.45:Math.min(run.n-1,(t-U2)*fps);
    if(go){if(film)f=Math.min(run.n-1,reel.sync(f,!reduced&&f<run.n-1,fps/(run.fps||20)));DR.scene(y,cam,run,f,{reel,dim:.14,paths:.7,aim:1,forecast:1,trail:1},C)}
    else{if(film)reel.sync(0,false);before(y,cam,run,reel,C,ease(clamp((t-U1)/(U2-U1))),.45)}
    DR.latent(x,{x:0,y:0,w:x.w,h:x.h},run,{C:light,u:reduced?1:clamp((t-U0)/(U1-U0)),f:go?f:null,tags:'start',title:'Latent space, 2D view'});
    if(!reduced&&t>U2+run.n/fps+2.2)t=0;
  }
  loop($('#flow'),dt=>{t+=dt;draw()});addEventListener('resize',draw);
  once($('#idea'),()=>tabs($('#idea-env'),LIST.map(n=>ENV[n.split('-')[0]]),async i=>{const n=want=LIST[i];try{const r=await DR.run(n);if(want!==n)return;run=r;t=0;if(r.film)reel.load(r.film,r.fps);for(const k of ['now','goal'])$('#see-'+k).src='assets/runs/'+n+'-'+(k==='now'?'start':'goal')+'.webp';draw()}catch(e){console.warn(e)}}));
}
/* ---- long horizons: CEM and ours, same model, same episode ---- */
{
  const E=['pusht','cube','reacher','tworoom'],R={tworoom:[1979,2019,5554],reacher:[1351,7554,2140],pusht:[17344,2965,12574],cube:[7005,3933,1619,1179]},LIMIT={tworoom:150,reacher:200,pusht:235,cube:215},col=['tworoom','reacher','pusht','cube'];
  const ours=NUM.results.find(r=>r.n==='Ours').v,cem=NUM.results.find(r=>r.n==='Σ-LeWM CEM').v;
  const a=$('#duo-cem'),b=$('#duo-ours'),ep=$('#duo-ep'),redraw=()=>draw(d.frame),ra=DR.reel(()=>redraw()),rb=DR.reel(()=>redraw());let run=null,want='',pick='',pre=9;
  const PRE=4.2;                                                     /* seconds both sides think before the first action */
  const say=(x,s,col,film,top)=>{const sm=x.w<300;x.font='650 '+(sm?13:16)+'px Archivo';x.lineJoin='round';x.lineWidth=5;x.strokeStyle=film?'rgba(10,15,30,.85)':'#fff';const in_=run.env==='tworoom'?Math.min(x.w,x.h)*.05:0,y=top?(sm?24:30)+in_:x.h-(sm?14:20)-in_,l=(sm?12:18)+in_;x.strokeText(s,l,y);x.fillStyle=col;x.fillText(s,l,y)};
  const corner=(x,cam)=>{const w=x.w*(x.w<240?.7:.46),h=w*.72,m=x.w*.03;return nook(cam,run,w,h,[[x.w-w-m,x.h-h-m],[m,x.h-h-m],[x.w-w-m,x.h*.09+m]])};
  function draw(f){
    if(!run){fit(a);fit(b);return}
    const film=!!run.film,C=film?dark:light,think=pre<PRE,u=clamp((pre-.4)/2.6),sp=(d.speed||1)*24/20;
    {const x=fit(a),cam=DR.view(run,film?0:8,film?0:8,film?x.w:x.w-16),n=run.cem.shape[0],q={env:run.env,goal:run.goal,phys:run.cem,n,paths:run.paths};let g=Math.min(f,n-1);
      if(film){g=think?(ra.sync(0,false),0):Math.min(n-1,ra.sync(g,d.play&&f<d.max));ra.draw(x,cam,think?.45:.12)}
      DR.stage(x,cam,run.env,C);DR.goal(x,cam,run,C);
      if(!think)DR.trail(x,cam,q,g,C);DR.body(x,cam,run.env,DR.at(q,g),C);
      const S=run.search,done=run.cemHit!=null?f>=run.cemHit:f>=d.max;
      if(S&&!done){
        if(think){const it=DR.imagine(x,cam,run,0,u,C);say(x,x.w<330?(x.w<200?'Round ':'Trying actions: ')+(it+1)+' of 30':'Trying 300 action sequences, round '+(it+1)+' of 30',C.ctl,film,1)}
        else{const j=clamp(Math.floor(g/25),0,S.f.length-1),w=(g-S.f[j])/25;if(j&&w<.42){DR.imagine(x,cam,run,j,w/.36,C,1-clamp((w-.34)/.08));say(x,'Searching again',C.ctl,film,1)}DR.expect(x,cam,run,j,C,j?clamp((w-.3)/.1):1)}
      }
      if(done)say(x,run.cemHit!=null?'Solved at frame '+run.cemHit:'Not solved within '+LIMIT[run.env]+' frames',run.cemHit!=null?C.goal:C.ink,film)}
    {const x=fit(b),cam=DR.view(run,film?0:8,film?0:8,film?x.w:x.w-16);let g=Math.min(f,run.n-1);
      if(film)g=think?(rb.sync(0,false),0):Math.min(run.n-1,rb.sync(g,d.play&&f<run.n-1));
      if(think&&run.noise){before(x,cam,run,rb,C,ease(clamp((pre-3)/.8)),.45);DR.latent(x,corner(x,cam),run,{u,C,alpha:.96*clamp(pre/.3)*(1-clamp((pre-PRE+.3)/.3)),title:x.w<240?'':'Latent space, 2D view'});say(x,x.w<330?'In latent space':u<1?'Denoising 25 paths in latent space':'25 paths, one is followed first',C.plan,film,1)}
      else DR.scene(x,cam,run,g,{reel:rb,dim:.12,trail:1,paths:.6,aim:1,forecast:1},C);
      if(f>=run.n-1)say(x,'Solved at frame '+(run.n-1),C.goal,film)}
  }
  const d=deck($('#duo-deck'),{fps:24,watch:$('.duo'),on:(f,q)=>{if(f>0)pre=9;draw(f)}});
  loop($('.duo'),dt=>{if(pre<PRE&&run){pre+=dt;draw(0);if(pre>=PRE){pre=9;d.setPlay(true)}}});
  addEventListener('resize',redraw);
  once($('#problem'),()=>tabs($('#duo-env'),E.map(e=>ENV[e]),async i=>{
    const e=want=E[i],k=col.indexOf(e);$('#duo-cem-rate').innerHTML='<b>'+cem[k].toFixed(1)+'%</b> solved, of 150 episodes';$('#duo-ours-rate').innerHTML='<b>'+ours[k].toFixed(1)+'%</b> solved, of 150 episodes';
    $('#duo-note').textContent='Same world model, same start, same goal. Orange: what CEM imagines. Blue: sampled paths. Green: goal. Success rates: Table 1.';
    const H=e==='tworoom'?100:200;$('#sight').style.setProperty('--see',2500/H+'%');$('#sight-goal').textContent='goal, '+H+' frames away';
    ep.innerHTML=R[e].map(n=>`<option>${n}</option>`).join('');show(e,R[e][0]);
  }));
  ep.onchange=()=>show(want,ep.value);
  async function show(e,n){
    want=e;const key=pick=e+'-'+n;try{const r=await DR.run(key);if(pick!==key)return;run=r;if(r.film){ra.load(r.cemFilm);rb.load(r.film)}d.frame=0;d.range(Math.max(r.n-1,Math.min(r.cem.shape[0]-1,Math.round(r.n*1.25))));d.seek(0);if(!reduced&&r.search&&r.noise){pre=0;d.setPlay(false)}}catch(x){console.warn(x)}
  }
}

/* ---- method: one recorded run, driven by the scroll position ----
   top: the scene. bottom: the quantity the controller computes at that step */
{
  const c=$('#stage'),steps=$$('#method article'),LIST=['pusht-17344',...ARM.slice(0,1),'cube-7005','tworoom-1979'];
  let run=null,ins=null,img={},t=0,cur=-1,p=0,cov=[],tight=0,wide=0,name='',room=0;
  const L=light,reel=DR.reel(()=>{}),UNIT={pusht:[100/512,'% of the board'],cube:[1000,' mm'],droid:[1000,' mm'],tworoom:[1,' pixels']};
  const main=s=>run.env==='droid'||run.env==='tworoom'?DR.tip(run.env,s):DR.object(run.env,s);
  const say=v=>{const [k,u]=UNIT[run.env];return (v*k).toFixed(v*k<9.5&&u!==' mm'?1:0)+u};
  async function use(n){
    name=n;let r,q;try{r=await DR.run(n);await DR.script('assets/runs/'+n+'-inside.js');q=INSIDE[n];for(const k of ['M','ci'])if(q[k].b)q[k]=DR.unpack(q[k])}catch(e){return console.warn(e)}
    if(name!==n)return;run=r;ins=q;t=0;if(r.film)reel.load(r.film,r.fps);
    for(const k of ['start','goal']){img[k]=new Image();img[k].src='assets/runs/'+n+'-'+k+'.webp'}
    const [,K,W]=r.paths.shape;cov=[];                               /* mean and covariance of the 25 decoded paths at every waypoint */
    for(let w=0;w<W;w++){const P=[];for(let k=0;k<K;k++)P.push(main(DR.path(r,0,k,w)));const D=P[0].length,m=P[0].map((_,j)=>P.reduce((a,q)=>a+q[j]/K,0)),v=[];
      for(let a=0;a<D;a++)for(let b=a;b<D;b++)v.push(P.reduce((s,q)=>s+(q[a]-m[a])*(q[b]-m[b])/(K-1),0));cov.push({m,c:v,P,s:Math.sqrt((D===2?v[0]+v[2]:v[0]+v[3]+v[5])/D)})}
    wide=cov.reduce((b,q,i)=>q.s>cov[b].s?i:b,0);tight=cov.reduce((b,q,i)=>i>W*.12&&i<W*.88&&q.s<cov[b].s?i:b,Math.floor(W*.5));
    $('#spread-note').textContent='Spread in this run (standard deviation): '+say(cov[wide].s)+' at the widest, '+say(cov[tight].s)+' at the pinch.';
  }
  once($('#method'),()=>tabs($('#stage-env'),LIST.map(n=>ENV[n.split('-')[0]]),i=>use(LIST[i])));
  const measure=()=>{
    let i=0;const mid=innerHeight*(innerWidth>900?.55:.8);
    steps.forEach((s,j)=>{if(s.getBoundingClientRect().top<mid)i=j});
    const r=steps[i].getBoundingClientRect();p=clamp((mid-r.top)/(r.height||1));
    if(i!==cur){cur=i;t=0}
  };
  const label=s=>{const e=$('#stage-label');if(e.textContent!==s)e.textContent=s};
  const wrap=(x,str,px,py,w,lh)=>{let l='';for(const q of str.split(' ')){const n=l?l+' '+q:q;if(l&&x.measureText(n).width>w){x.fillText(l,px,py);py+=lh;l=q}else l=n}x.fillText(l,px,py);return py+lh};
  const head=(x,P,a,b,col)=>{x.font='620 15px Archivo';x.fillStyle=L.ink;x.fillText(a,P.x,P.y);if(b&&(P.w>430||P.two)){x.font=(col?'620':'400')+' 14px Archivo';x.fillStyle=col||L.dim;if(P.two)x.fillText(b,P.x,P.y+20);else{x.textAlign='right';x.fillText(b,P.x+P.w,P.y);x.textAlign='left'}}};
  /* a word with a thin line to the thing it names. It looks for a quiet spot near its anchor and stays there while the anchor moves a little */
  let busy=[];const slots={};
  const tag=(x,R,at,s,col,C,id)=>{
    x.font='620 14.500px Archivo';const w=x.measureText(s).width,key=cur+(id||s),O=[];
    for(const dy of [-44,48,-78,82,-120,124,-170,170])for(const dx of [24,-w-24,-w/2])O.push([dx,dy]);
    const cost=([dx,dy])=>{const u=at[0]+dx,v=at[1]+dy;let c=(Math.abs(dy)+Math.abs(dx+w/2)*.25)/45;if(u<R.x+6||u+w>R.x+R.w-6||v<R.y+18||v>R.y+R.h-8)c+=60;for(const [q,r,k] of busy)if(q>u-8&&q<u+w+8&&r>v-22&&r<v+10)c+=k;return c};
    let best=slots[key],now=best?cost(best):1e9;for(const o of O){const c=cost(o);if(c<now-(best?3:0)){now=c;best=o}}slots[key]=best;
    const u=clamp(at[0]+best[0],R.x+6,R.x+R.w-w-6),v=clamp(at[1]+best[1],R.y+18,R.y+R.h-8);for(let i=0;i<=6;i++)busy.push([u+w*i/6,v-6,6]);
    DR.line(x,[[clamp(at[0],u+4,u+w-4),v<at[1]?v+5:v-15],at],col,1.2,.9);
    x.lineJoin='round';x.lineWidth=5;x.strokeStyle=C===dark?'rgba(10,15,30,.9)':'#f5f7fb';x.strokeText(s,u,v);x.fillStyle=col;x.fillText(s,u,v);
  };
  const crowd=(cam,k,b,st)=>{busy=[];const W=run.paths.shape[2];for(let i=0;i<W;i+=3)for(const o of [DR.tip(run.env,DR.path(run,b,k,i)),...DR.objects(run.env,DR.path(run,b,k,i))])busy.push([...cam(...o),.5]);for(const z of [st,run.goal])for(const o of [DR.tip(run.env,z),...DR.objects(run.env,z)]){const q=cam(...o),r=run.env==='pusht'?36:16;for(let a=0;a<8;a++)busy.push([q[0]+r*Math.cos(a*.79),q[1]+r*Math.sin(a*.79),2.5]);busy.push([...q,2.5])}};
  const blob=(x,cam,q,g,col,fill,a)=>q.c.length===3?DR.ellipse(x,cam,q.m,q.c.map(v=>v*g*g),col,fill,a):DR.ellipse3(x,cam,q.m,q.c.map(v=>v*g*g),col,fill,a);
  function draw(){
    const x=fit(c);if(!run||!ins)return;
    const film=!!run.film,C=film?dark:light,env=run.env,BOXY=env==='tworoom'?[8,8,216,152]:null,ratio=run.aspect||(BOXY?144/208:1);
    /* the scene, and the quantity behind it: below, or beside it on a low, wide screen */
    const panel=Math.max(x.w<540?84:110,Math.min(210,x.h*.27)),gap=28,w1=Math.min(x.w,(x.h-panel-34)/ratio),w2=x.w>540?Math.min(x.w-Math.max(236,x.w*.33)-gap,(x.h-4)/ratio):0,side=w2>w1*1.06,free=x.w-w1,lens=side||free>=84,words=side||free>=190;
    room=clamp(room+(cur===2&&!side&&lens?.06:-.06));
    const w=side?w2:w1,R={x:side?0:mix(free/2,0,ease(room)),y:side?Math.max(0,(x.h-w*ratio)/2):0,w,h:w*ratio},PW=Math.min(x.w,Math.max(w,560)),k=run.solves[0].k,W=run.paths.shape[2],n=run.solves.length;
    const ph=side?cur===2?Math.min(150,x.h*.34):Math.min(250,x.h-20):Math.min(230,x.h-R.h-50),P=side?{x:R.w+gap,w:x.w-R.w-gap,h:ph,y:cur===2?R.y+R.h-ph+2:R.y+Math.max(16,(R.h-ph)/2)}:{x:(x.w-PW)/2,y:R.h+36,w:PW,h:ph};P.two=P.w<=430&&P.h>=130;
    const base=P.y+P.h-4,top=P.y+(P.two?36:14),H=base-top;
    const scene=(f,dim,fn)=>{const cam=DR.view(run,R.x,R.y,R.w,BOXY);x.save();x.beginPath();x.rect(R.x,R.y,R.w,R.h);x.clip();if(film){reel.sync(f,false);reel.draw(x,cam,dim)}DR.stage(x,cam,env,C);DR.goal(x,cam,run,C);fn(cam);x.restore()};
    if(cur<=0){
      /* image -> encoder -> vector, twice, with one shared encoder */
      const s=Math.min((x.h-90)/2,x.w*.36),gap=34,y0=(x.h-2*s-gap)/2,ew=Math.min(86,x.w*.13),ex=s+Math.max(14,x.w*.045),bx=ex+ew+Math.max(14,x.w*.045),bw=x.w-bx,cy=y0+s+gap/2;
      const q=[clamp((t-.3)/1.5),clamp((t-1.5)/1.5)];
      x.fillStyle='#e4e9f4';x.beginPath();x.moveTo(ex,y0+s*.18);x.lineTo(ex+ew,y0+s*.62);x.lineTo(ex+ew,y0+2*s+gap-s*.62);x.lineTo(ex,y0+2*s+gap-s*.18);x.closePath();x.fill();
      x.save();x.translate(ex+ew/2,cy);x.rotate(-Math.PI/2);x.textAlign='center';x.font='650 15px Archivo';x.fillStyle=L.ink;x.fillText('Encoder',0,-2);x.font='400 13.500px Archivo';x.fillStyle=L.dim;x.fillText('frozen world model',0,16);x.restore();
      ['start','goal'].forEach((m,i)=>{
        const y=y0+i*(s+gap),im=img[m],col=i?L.goal:L.ink,mid=y+s/2,ty=mix(mid,cy,.42),u=reduced?1:q[i],a=clamp(u*3),b=clamp(u*3-1),g=ease(clamp(u*1.5-.5));
        if(im&&im.complete&&im.naturalWidth)x.drawImage(im,0,y,s,s);x.strokeStyle=col;x.lineWidth=i?2:1.4;x.strokeRect(.7,y+.7,s-1.4,s-1.4);
        x.font='620 15px Archivo';x.fillStyle=col;x.fillText(i?'Goal view':'Current view',0,y-9);
        if(a>0)DR.line(x,[[s+3,mid],[mix(s+3,ex-2,a),mix(mid,ty,a)]],col,2.4);if(b>0)DR.line(x,[[ex+ew+2,mix(ty,cy,.3)],[mix(ex+ew+2,bx-6,b),mix(mix(ty,cy,.3),mid,b)]],col,2.4);
        if(u>0&&u<1){x.save();x.beginPath();x.rect(0,y,s,s);x.clip();x.fillStyle=i?'rgba(10,157,108,.22)':'rgba(11,16,32,.16)';x.fillRect(0,y+s*(u*1.6-.25),s,s*.25);x.restore()}
        if(g>0)DR.vector(x,'z',i?'g':'t',run.ends[i?'goal':'z'],bx+4,mid,Math.min(s*.8,170),col,L,g);
      });
      label('Each vector has '+run.ends.z.length+' numbers: one point in latent space.');return;
    }
    if(cur===1){
      /* the diffusion itself, in latent space. The scene only gets the finished paths */
      const u=reduced?1:clamp((p-.06)/.55),show=reduced?1:clamp((p-.61)/.14),flat=x.w>x.h*1.12;let A,B;
      if(flat){const bw=Math.min(x.w*.38,(x.h-34)/ratio);A={x:0,y:0,w:x.w-bw-24,h:x.h-4};B={x:x.w-bw,w:bw,h:bw*ratio};B.y=A.h-B.h}
      else{const bw=Math.min(x.w*.5,(x.h*.42-34)/ratio);B={x:0,w:bw,h:bw*ratio};A={x:0,y:0,w:x.w,h:x.h-B.h-24};B.y=A.h+20}
      DR.latent(x,A,run,{u,C:light,tags:'now',title:'Latent space, 2D view'});
      const cam=DR.view(run,B.x,B.y,B.w,BOXY);x.save();x.beginPath();x.rect(B.x,B.y,B.w,B.h);x.clip();if(film)reel.sync(0,false);before(x,cam,run,reel,C,show,.45);x.restore();
      x.font='620 15px Archivo';x.fillStyle=L.ink;if(flat){x.fillText(B.w>180?'Decoded onto the scene':'Decoded',B.x,B.y-10)}else{const tx=B.w+(x.w>540?26:14),tw=x.w-tx,ty=wrap(x,'Decoded onto the scene',tx,B.y+16,tw,20);x.font='400 14.500px Archivo';x.fillStyle=L.dim;wrap(x,'Only for us to look at. The planner and the controller never see this picture.',tx,ty+4,tw,x.w>540?21:18)}
      label(u<.999?'Denoising step '+Math.round(ease(u)*50)+' of 50. Both ends stay fixed.':env==='pusht'?'On the scene, thick: block, thin: pusher. Bold: the path followed first.':env==='cube'?'On the scene, thick: cube, thin: gripper. Bold: the path followed first.':'25 sampled paths. Bold: the path followed first.');return;
    }
    if(cur===2){
      const g=ease(clamp(t/1.2)),w0=Math.round(clamp(((reduced?.4:p)-.05)/.8)*(W-1)),q=cov[w0],what=env==='pusht'?'block':env==='cube'?'cube':env==='droid'?'gripper':'agent';
      let cam;scene(0,.5,c=>{cam=c;DR.fan(x,cam,run,0,{C,k:-1,alpha:.4});
        for(let i=2;i<W-2;i+=6)blob(x,cam,cov[i],g,C.plan,'rgba('+C.planSoft+',.07)',.4);
        if(env==='pusht')for(let j=0;j<25;j++)DR.body(x,cam,env,DR.path(run,0,j,w0),C,{outline:true,noAgent:true,color:C.ctl,alpha:.16});
        DR.body(x,cam,env,DR.at(run,0),C);blob(x,cam,q,1,C.ctl,'rgba('+C.ctlSoft+',.22)',1);q.P.forEach(a=>DR.disc(x,cam(...a),2.4,C.ctl,.85))});
      /* magnifier: the same dots and ellipse, enlarged, next to the scene when there is room */
      const o=cam(...q.m),D=q.P.map(a=>cam(...a)),sd=Math.sqrt(D.reduce((v,a)=>v+(a[0]-o[0])**2+(a[1]-o[1])**2,0)/48),cw=side?P.w:free-(words?24:8),r=side?Math.max(46,Math.min(P.w/2-2,(P.y-R.y-110)/2)):lens?Math.min(cw/2,130):Math.min(R.w*.21,110),zoom=clamp(r*.42/Math.max(sd,.3),1,24),e=r+10,z=side||lens?null:nook(cam,run,2*r,2*r,[[R.x+R.w-e-r,R.y+R.h-e-r],[R.x+10,R.y+R.h-e-r],[R.x+R.w-e-r,R.y+10],[R.x+10,R.y+10]]),
        lx=side?P.x+P.w/2:lens?x.w-cw/2-2:z.x+r,ly=side?R.y+r+2:lens?R.y+Math.max(r+2,R.h*.32):z.y+r,fade=side||!lens?1:clamp(room*2-1),dk=film&&!lens;
      if(fade>0){const ang=Math.atan2(ly-o[1],lx-o[0]);DR.ring(x,o,9,C.ctl,1.4,fade);DR.line(x,[[o[0]+9*Math.cos(ang),o[1]+9*Math.sin(ang)],[lx-r*Math.cos(ang),ly-r*Math.sin(ang)]],C.ctl,1.2,.8*fade);
        x.save();x.globalAlpha=fade;x.beginPath();x.arc(lx,ly,r,0,7);x.fillStyle=dk?'#0d1428':'#fff';x.fill();x.clip();const Z=a=>[lx+(a[0]-o[0])*zoom,ly+(a[1]-o[1])*zoom],V=dk?C:L;
        for(let j=0;j<25;j++){const l=[];for(let i=Math.max(0,w0-6);i<=Math.min(W-1,w0+6);i++)l.push(Z(cam(...main(DR.path(run,0,j,i)))));DR.line(x,l,V.plan,1.2,.45*fade)}
        const glass=(...a)=>Z(cam(...a));glass.k=cam.k*zoom;blob(x,glass,q,1,V.ctl,'rgba('+V.ctlSoft+',.2)',fade);D.forEach(a=>DR.disc(x,Z(a),3.6,V.ctl,.95*fade));x.restore();DR.ring(x,[lx,ly],r,V.ctl,2,fade);
        if(words){x.save();x.globalAlpha=fade;x.textAlign='center';x.font='400 13.500px Archivo';x.fillStyle=L.dim;x.fillText('enlarged '+(zoom<10?zoom.toFixed(1):Math.round(zoom))+'×',lx,ly+r+21);x.font='620 14.500px Archivo';x.fillStyle=L.ctl;const y=wrap(x,'Dots: the '+what+' in all 25 paths',lx,ly+r+44,cw,19);x.fillStyle=L.ink;wrap(x,'Ellipse: how much they disagree',lx,y+3,cw,19);x.restore()}}
      const mx=Math.max(...cov.map(q=>q.s))*1.05,Q=cov.map((q,i)=>[P.x+P.w*i/(W-1),base-H*.86*q.s/mx]);
      const near=q.s<cov[wide].s*.4,far=q.s>cov[wide].s*.72;head(x,P,'How far apart the 25 paths are',(near?'close together: follow closely':far?'spread out: room to deviate':'in between')+(P.two?'':' ('+say(q.s)+')'),L.ctl);
      x.fillStyle='rgba('+L.planSoft+',.13)';x.beginPath();x.moveTo(P.x,base);Q.forEach(a=>x.lineTo(...a));x.lineTo(P.x+P.w,base);x.fill();DR.line(x,Q,L.plan,2.2);DR.line(x,[[P.x,base],[P.x+P.w,base]],L.line,1);
      DR.line(x,[[Q[w0][0],base],Q[w0]],L.ctl,2);DR.disc(x,Q[w0],5.5,L.ctl);
      label(words?'Scroll to move from now to the goal. The ellipse is one standard deviation.':'Dots: the '+what+' in each path. Ellipse: one standard deviation.');return;
    }
    if(cur===3){
      const i=clamp(Math.floor((reduced?.2:clamp((p-.05)/.8))*n),0,n-1),s=run.solves[i],f=s.f,g=ease(clamp(t/.8)),now=DR.at(run,f),who=env==='pusht'?'pusher':env==='cube'?'cube':env==='droid'?'gripper':'agent';
      scene(f,.35,cam=>{DR.fan(x,cam,run,s.b,{C,k:s.k,alpha:.4});DR.trail(x,cam,run,f,C,2);DR.reach(x,cam,run,i,C,g);DR.body(x,cam,env,now,C);
        const B=j=>DR.row(run.bar,i,j),path=fn=>[cam(...fn(now)),...[0,1,2,3,4].map(j=>cam(...fn(B(j))))],own=path(env==='pusht'||env==='tworoom'||env==='droid'?s=>DR.tip(env,s):s=>DR.object(env,s));
        if(env==='pusht'){const b=B(4);DR.body(x,cam,env,b,C,{outline:true,color:C.ctl,alpha:.7,width:1.6,noAgent:true});const o=path(s=>DR.object(env,s));x.setLineDash([5,5]);DR.line(x,o,C.ink,1.6,.5);x.setLineDash([])}
        x.setLineDash([5,5]);DR.line(x,own,C.ink,2,.9);x.setLineDash([]);own.slice(1).forEach(q=>DR.disc(x,q,3.4,C.ink));
        crowd(cam,s.k,s.b,now);tag(x,R,own[5],'where it could end up',C.ctl,C);tag(x,R,own[0],who+' now',C.ink,C)});
      const M=ins.M,A=M.shape[2],cw=P.w/(A+.6),ch=(H-18)/5;let mx=0;for(let a=0;a<5*A;a++)mx=Math.max(mx,M[i*5*A+a]);
      head(x,P,P.w<330?'What each action moves':'How much each action moves each prediction','columns: actions, rows: predictions');
      for(let a=0;a<5;a++)for(let b=0;b<A;b++){const v=M[(i*5+a)*A+b]/mx;x.fillStyle='rgba('+L.ctlSoft+','+(.05+.95*v)+')';x.fillRect(P.x+b*cw+1,top+a*ch+1,cw-2,ch-2)}
      label('Dashed: current prediction. Ellipse: where better actions could end.');return;
    }
    if(cur===4){
      const i=clamp(Math.floor((reduced?.15:clamp((p-.05)/.8))*n),0,n-1),s=run.solves[i],f=s.f,NT=run.red.shape[1],red=run.red.subarray(i*NT,i*NT+NT),lo=Math.min(...red),okay=red.filter(v=>v-lo<=s.tol).length;
      const at=u=>DR.path(run,s.b,s.k,u*(W-1)),tgt=at(s.t);
      scene(f,.4,cam=>{DR.fan(x,cam,run,s.b,{C,k:s.k,alpha:.28});DR.trail(x,cam,run,f,C,2);DR.body(x,cam,env,DR.at(run,f),C);
        for(let j=0;j<NT;j+=NT>20?2:1){const ok=red[j]-lo<=s.tol;DR.disc(x,cam(...main(at(ins.ci[i*NT+j]))),3.8,ok?C.ctl:film?'#c4cde0':'#aab3c6',ok?.75:.95)}
        if(env==='pusht')DR.body(x,cam,env,tgt,C,{outline:true,color:C.ctl,width:2.2});if(env==='cube')DR.glass(x,cam,DR.object(env,tgt),tgt[7],.0205,C.ctlSoft,1.2);
        const q=cam(...main(tgt));DR.ring(x,q,11,C.ctl,2.8);DR.disc(x,q,4,C.ctl);crowd(cam,s.k,s.b,DR.at(run,f));tag(x,R,q,'aim here',C.ctl,C)});
      const sc=v=>Math.log1p(Math.max(0,v)/s.tol),mx=Math.max(2,...Array.from(red,(v,j)=>sc(v-lo))),bw=P.w/NT,h=H-6;
      head(x,P,'Fixable error if we aim there','near to far, log scale');
      for(let j=0;j<NT;j++){const ok=red[j]-lo<=s.tol,v=Math.max(2,sc(red[j]-lo)/mx*h*.94);x.fillStyle=j===s.best?L.ctl:ok?'rgba('+L.ctlSoft+',.42)':'#c3cad8';x.fillRect(P.x+j*bw+1,base-(j===s.best?Math.max(v,10):v),bw-2,j===s.best?Math.max(v,10):v)}
      const ty=base-Math.log1p(1)/mx*h*.94;x.setLineDash([4,4]);DR.line(x,[[P.x,ty],[P.x+P.w,ty]],L.ink,1.2,.7);x.setLineDash([]);
      $('#aim-note').textContent=okay+' of '+NT+' targets pass here. The furthest lies '+Math.round(100*s.t)+'% along the path.';
      label('Dashed: tolerance. Orange passes. Solid orange: the chosen target.');return;
    }
    const fps=run.fps?14:16,f=reduced?Math.min(60,run.n-1):Math.min(run.n-1,Math.max(0,(t-.3)*fps)),cam=DR.view(run,R.x,R.y,R.w,BOXY);
    const ff=film?Math.min(run.n-1,reel.sync(f,!reduced&&f<run.n-1&&f>0,fps/(run.fps||20))):f,i=DR.solveAt(run,ff);
    x.save();x.beginPath();x.rect(R.x,R.y,R.w,R.h);x.clip();DR.scene(x,cam,run,ff,{reel,dim:.14,paths:.7,aim:1,forecast:1,trail:1},C);x.restore();
    head(x,P,'Along the path','blue: where we are, orange: where we aim');
    const X=q=>P.x+P.w*q/(run.n-1),Y=v=>base-(H-14)*v,st=(key,col,lw)=>{const Q=[];run.solves.forEach((s,j)=>{if(s.f>f)return;Q.push([X(s.f),Y(s[key])],[X(Math.min(f,(run.solves[j+1]||{f:run.n-1}).f)),Y(s[key])])});if(Q.length>1)DR.line(x,Q,col,lw)};
    DR.line(x,[[P.x,Y(0)],[P.x+P.w,Y(0)]],L.line,1);DR.line(x,[[P.x,Y(1)],[P.x+P.w,Y(1)]],L.line,1);x.lineJoin='miter';st('t',L.ctl,2.6);st('s',L.plan,2.6);
    run.solves.forEach(s=>{if(s.sw&&s.f<=f){DR.line(x,[[X(s.f),base],[X(s.f),base-9]],L.ink,2)}});
    label(f>=run.n-1?'Goal reached after '+n+' rounds and '+run.solves.filter(s=>s.sw).length+' path switches':'Round '+(i+1)+' of '+n+'. Black ticks: path switches.');
    if(t>run.n/fps+2.8)t=0;
  }
  loop(c,dt=>{measure();t+=dt;draw()});
}

/* ---- x-ray ---- */
{
  const EP={droid:ARM,pusht:['pusht-17344','pusht-2965','pusht-12574'],cube:['cube-7005','cube-3933','cube-1619','cube-1179'],reacher:['reacher-2140','reacher-7554','reacher-1351'],tworoom:['tworoom-1979','tworoom-2019','tworoom-5554']};
  const T={droid:'The planner was trained without actions, yet its paths reach for the object and carry it to the goal.',pusht:'Thin blue: the pusher, which first loops around the block. Orange T: where the controller wants the block next.',cube:'Blue cubes: where the plan expects the cube. Orange: the target. Thin blue: the gripper.',reacher:'The plan sweeps the arm towards the green pose.',tworoom:'The narrow door forces every path through the same few pixels.'};
  const LAY=[['paths','plan','25 sampled paths','Where to go. The followed one is bold.'],['ghosts','plan','Plan as poses','The followed path, at intervals.'],['aim','ctl','Target','The furthest point still correctable.'],['forecast','ctl','Prediction','Where the corrected actions lead.'],['reach','ctl','Reach','What the actions can reach. Cross: without a correction.'],['trail','ink','What happened','The recorded motion.']];
  const ICON={paths:'<path d="M2 7C16 3 28 9 44 5M2 11H44M2 15C16 19 28 13 44 17" stroke-width="1.3"/>',ghosts:'<path d="M2 11H44" stroke-width="1.3" opacity=".5"/><circle cx="8" cy="11" r="5"/><circle cx="23" cy="11" r="5"/><circle cx="38" cy="11" r="5"/>',aim:'<circle cx="23" cy="11" r="8" stroke-width="2.4"/><circle cx="23" cy="11" r="1.8" stroke-width="3"/>',forecast:'<path d="M2 11H44" stroke-width="3.4"/><path d="M8 11h.01M20 11h.01M32 11h.01M43 11h.01" stroke-width="7.5" stroke-linecap="round"/>',reach:'<ellipse cx="23" cy="11" rx="20" ry="9" stroke-width="1.6" fill="var(--ctl)" fill-opacity=".16"/><path d="M20 8l6 6M26 8l-6 6" stroke-width="1.8"/>',trail:'<path d="M2 11H44" stroke-width="3.4"/>'};
  const L={paths:1,ghosts:1,aim:1,forecast:1,reach:1,trail:1},c=$('#x-canvas'),reel=DR.reel(()=>show(d.frame)),E=Object.keys(EP).filter(e=>EP[e].length);let run=null;
  $('#x-layers').innerHTML=LAY.map(([k,col,n,s])=>`<button type="button" data-k="${k}" aria-pressed="${!!L[k]}"><svg width="46" height="22" fill="none" stroke="var(--${col})" aria-hidden="true">${ICON[k]}</svg><span>${n}<small>${s}</small></span><i class="switch" style="--on:var(--${col})" aria-hidden="true"></i></button>`).join('');
  $$('#x-layers button').forEach(b=>b.onclick=()=>{L[b.dataset.k]=L[b.dataset.k]?0:1;b.setAttribute('aria-pressed',String(!!L[b.dataset.k]));show(d.frame)});
  const show=f=>{
    if(!run)return;const x=fit(c),tall=run.aspect||1,z=Math.min(x.w,x.h/tall);if(run.film)f=Math.min(run.n-1,reel.sync(f,d.play&&f<d.max,(d.speed||1)*(run.fps?.75:1)));
    DR.scene(x,DR.view(run,(x.w-z)/2,(x.h-z*tall)/2,z),run,f,{...L,reel,dim:.1},dark);
    const i=DR.solveAt(run,f),s=run.solves[i],R=run.solves.slice(0,i+1);
    $('#x-read').innerHTML=`<dt>Progress along the path</dt><dd>${Math.round(100*s.s)}%</dd><dt>Aiming at</dt><dd>${Math.round(100*s.t)}%</dd><dt>Path switches so far</dt><dd>${R.filter(q=>q.sw).length}</dd><dt>New sets of paths</dt><dd>${R.filter(q=>q.rp).length}</dd>`;
  };
  const d=deck($('#x-deck'),{fps:20,rate:1,watch:$('.x'),on:show});
  keys(c,d);
  const sel=$('#x-ep');
  const loadRun=async n=>{$('#x-text').textContent=(window.ARM_TEXT||{})[n]||T[n.split('-')[0]];try{const r=await DR.run(n);run=r;if(r.film)reel.load(r.film,r.fps);d.fps=r.fps?15:20;d.range(r.n-1);d.seek(0)}catch(e){console.warn(e)}};
  sel.onchange=()=>loadRun(sel.value);
  once($('#xray'),()=>tabs($('#x-env'),E.map(e=>ENV[e]),i=>{const e=E[i];sel.innerHTML=EP[e].map(n=>`<option value="${n}">${e==='droid'?(window.ARM_NAMES||{})[n]||n:n.split('-')[1]}</option>`).join('');loadRun(EP[e][0])}));
  addEventListener('resize',()=>show(d.frame));
}

/* ---- latent distance (Figure 7) ---- */
{
  const ids=[7005,3933,1619],[va,vb]=$$('#fig7 video'),im=$('#fig7 img'),c=$('#fig7-plot');let tr=null;
  const draw=f=>{
    const x=fit(c);if(!tr)return;const C=light,l=44,r=50,slim=x.w<560,h=x.h-(slim?50:30),w=x.w-l-r,n=tr.hit,m=Math.ceil(Math.max(...tr.loss,...tr.cem)*2)/2,X=i=>l+w*i/n,Y=v=>14+(h-14)*(1-v/m),P=v=>14+(h-14)*(1-v);
    x.font='400 14px Archivo';x.fillStyle=C.dim;for(const v of [0,m/2,m]){DR.line(x,[[l,Y(v)],[l+w,Y(v)]],C.line,1);x.fillText(v.toFixed(1),6,Y(v)+5)}x.textAlign='right';x.fillText('goal',x.w-4,P(1)+5);x.fillText('start',x.w-4,P(0)+5);x.textAlign='left';
    x.fillStyle='rgba('+C.planSoft+',.09)';x.beginPath();x.moveTo(X(0),P(0));tr.frontier.forEach((v,i)=>{x.lineTo(X(i),P(v));x.lineTo(X(Math.min(n,i+1)),P(v))});x.lineTo(X(n),P(0));x.fill();
    const pts=a=>a.slice(0,n+1).map((v,i)=>[X(i),Y(v)]);x.lineJoin='round';DR.line(x,pts(tr.cem),'#8a93a8',2.4);DR.line(x,pts(tr.loss),C.ctl,2.6);
    const i=Math.min(n,Math.floor(f));DR.line(x,[[X(i),10],[X(i),h]],C.ink,1);DR.disc(x,[X(i),Y(tr.cem[i])],5,'#6b748a');DR.disc(x,[X(i),Y(tr.loss[i])],5,C.ctl);
    x.font='600 14px Archivo';const q=[[Y(tr.loss[i]),'Ours '+tr.loss[i].toFixed(2),C.ctl],[Y(tr.cem[i]),'CEM '+tr.cem[i].toFixed(2),'#59627a']].sort((a,b)=>a[0]-b[0]),right=X(i)+14+Math.max(...q.map(a=>x.measureText(a[1]).width))>l+w,tx=X(i)+(right?-10:10);x.textAlign=right?'right':'left';if(q[1][0]-q[0][0]<18){const m2=(q[0][0]+q[1][0])/2;q[0][0]=m2-9;q[1][0]=m2+9}
    q.forEach(([y,s,k])=>{x.lineWidth=5;x.strokeStyle='#fff';x.strokeText(s,tx,y-6);x.fillStyle=k;x.fillText(s,tx,y-6)});x.textAlign='left';
    x.font='400 14px Archivo';x.fillStyle=C.dim;x.fillText('Lines: latent error to the goal',l,x.h-(slim?24:4));x.fillStyle=C.plan;if(!slim)x.textAlign='right';x.fillText('Shaded: where along the path we aim',slim?l:l+w,x.h-4);x.textAlign='left';
    c.setAttribute('aria-valuenow',i);c.setAttribute('aria-valuemax',n);c.setAttribute('aria-valuetext',`Frame ${i}. Ours ${tr.loss[i].toFixed(2)}, CEM ${tr.cem[i].toFixed(2)}. Cube ${Math.round(tr.cube[i])} millimetres from its goal.`);
  };
  const d=deck($('#fig7-deck'),{fps:20,watch:$('#fig7'),video:va,on:(f,q)=>{draw(f);if(vb.readyState){if(Math.abs(vb.currentTime-va.currentTime)>.07)vb.currentTime=va.currentTime;if(q.play&&!va.paused&&vb.paused)vb.play().catch(()=>{});if((va.paused||f>=q.max)&&!vb.paused)vb.pause()}}});
  keys(c,d);drag(c,e=>{const b=c.getBoundingClientRect();if(tr)d.seek(Math.round(clamp((e.clientX-b.left-44)/(b.width-94))*tr.hit),false)});
  once($('#replay'),()=>tabs($('#episodes'),ids.map(n=>'Episode '+n),i=>{
    const n=ids[i];tr=traces[n];const F=tr.frontier,j=F.reduce((b,v,k)=>k&&v-F[k-1]>F[b]-F[b-1]?k:b,1),h=tr.hit;
    $('#jump-story').innerHTML=`CEM brings the arm to its goal pose but never moves the cube. At frame ${h} it looks closer to the goal than ours (latent error <b>${tr.cem[h].toFixed(2)}</b> against <b>${tr.loss[h].toFixed(2)}</b>), yet its cube is still <b>${Math.round(tr.cemCube[h]/10)} cm</b> away. Ours is <b>${Math.round(tr.cube[h]/10)} cm</b> away, and done. So we follow a path, not the distance.`;
    va.loop=false;vb.src='assets/cube-'+n+'-cem.mp4';vb.poster='assets/cube-'+n+'-cem.jpg';vb.preload='auto';vb.load();im.src='assets/cube-'+n+'-goal.jpg';d.film('assets/cube-'+n+'-hd.mp4','assets/cube-'+n+'-hd.jpg',h+1);draw(0);
  }));
  addEventListener('resize',()=>draw(d.frame));
}

/* ---- kicks ---- */
{
  const v=$('#kick-film'),c=$('#kick-plot');let K=null;
  const text={'cube-recovered':'The cube jumps, and the next view no longer matches the prediction. That surprise makes ours plan again at once, and it succeeds. Without surprise, the controller never notices and keeps following the old path.','pusht-recovered':'The T is shoved and turned mid-push. Ours plans again at once and succeeds. Without surprise, the controller only plans again once progress has stalled, 150 frames later. That is too late.'};
  const draw=f=>{
    const x=fit(c);if(!K)return;const C=dark,l=44,r=14,h=x.h-30,w=x.w-l-r,all=[...K.ours,...K.stall],m=K.kind==='residual'?13:Math.ceil(Math.max(...all.map(a=>a[1]))/20)*20,X=i=>l+w*i/K.end,Y=q=>16+(h-16)*(1-Math.min(m,q)/m);
    x.font='400 14px Archivo';x.fillStyle=C.dim;for(const q of K.kind==='residual'?[0,4,8,12]:[0,m/2,m]){DR.line(x,[[l,Y(q)],[l+w,Y(q)]],C.line,1);x.fillText(q,8,Y(q)+5)}
    DR.line(x,[[X(40),12],[X(40),h]],C.ink,1.5,.8);x.fillStyle=C.ink;x.font='600 14px Archivo';x.fillText('Object moved',X(40)+8,24);
    if(K.kind==='residual'){x.setLineDash([5,5]);DR.line(x,[[l,Y(5.5)],[l+w,Y(5.5)]],C.ctl,1.2,.8);x.setLineDash([]);x.fillStyle=C.ctl;x.textAlign='right';x.fillText('ask for new paths above this',l+w,Y(5.5)-7);x.textAlign='left'}
    const cut=a=>a.filter(q=>q[0]<=f+.01),pts=a=>a.map(q=>[X(q[0]),Y(q[1])]);x.lineJoin='round';
    DR.line(x,pts(K.stall),'#7b87a3',1.3,.28);DR.line(x,pts(K.ours),C.ctl,1.3,.28);DR.line(x,pts(cut(K.stall)),'#a4aec5',2.4);DR.line(x,pts(cut(K.ours)),C.ctl,2.8);
    for(const [F,S,col] of [[K.stallFires,K.stall,'#a4aec5'],[K.oursFires,K.ours,C.plan]])for(const q of F)if(q<=f+.5&&q<=K.end){const p=S.reduce((b,a)=>Math.abs(a[0]-q)<Math.abs(b[0]-q)?a:b);DR.disc(x,[X(q),Y(p[1])],6,'#0a0f1e');DR.ring(x,[X(q),Y(p[1])],6,col,2.6)}
    if(K.hit&&f>=K.hit){const p=K.ours[K.ours.length-1];x.fillStyle=C.goal;x.font='650 14px Archivo';x.fillText('Solved',X(Math.min(p[0],K.hit))+9,Y(p[1])-6)}
    DR.line(x,[[X(Math.min(f,K.end)),12],[X(Math.min(f,K.end)),h]],C.ink,1,.5);
    x.font='400 14px Archivo';x.fillStyle=C.dim;x.fillText(K.kind==='residual'?'Surprise: distance between prediction and view':'Block distance to its goal, simulator units',l,x.h-4);
    if(x.w>620){x.textAlign='right';x.fillText('Orange: ours. Grey: without surprise. Rings: new paths.',l+w,x.h-4);x.textAlign='left'}
    c.setAttribute('aria-valuenow',Math.floor(f));c.setAttribute('aria-valuemax',K.end);
    for(const [id,F,hit] of [['#kick-a',K.oursFires,K.hit],['#kick-b',K.stallFires,null]]){const e=$(id),n=F.filter(q=>q<=f+.5).length,ok=hit&&f>=hit,s=(ok?'Solved at frame '+hit+'. ':'')+(n?'New paths: '+n+(n>1?' times':' time'):f>=40?'No new paths':'');if(e.textContent!==s){e.textContent=s;e.className=ok?'ok':''}}
  };
  const d=deck($('#kick-deck'),{fps:20,watch:$('.kick-films'),video:v,on:draw});v.loop=true;
  keys(c,d);drag(c,e=>{const b=c.getBoundingClientRect();d.seek(Math.round(clamp((e.clientX-b.left-44)/(b.width-58))*K.end),false)});
  once($('#recovery'),()=>tabs($('#kicks'),['Cube','PushT'],i=>{K=KICKS[i];$('#kick-note').textContent=text[K.film];d.film('assets/'+K.film+'.mp4','assets/'+K.film+'.jpg',K.end+1);draw(0)}));
  addEventListener('resize',()=>draw(d.frame));
  const g=(name,rows)=>`<div class="hgroup">${name}</div>`+rows.map(([n,a,s,us])=>hbar(n,a,s,us)).join('');
  $('#kick-bars').innerHTML=g('Cube',[['Without surprise',9.3,3.1],['With surprise',64,6,1],['+ retrained planner',75.3,4.2,1]])+g('PushT',[['Without surprise',48,6],['With surprise',45.3,8.1,1],['+ retrained planner',63.3,12.7,1]]);
}
function hbar(n,a,s,us){return `<div class="hbar${us?' us':''}"><span>${n}</span><div class="t"><i style="width:${a}%"></i></div><b>${a.toFixed(1)}${s==null?'':' ± '+s.toFixed(1)}</b></div>`}

/* ---- DROID ---- */
{
  /* name, title, ours, pi0.5 (solved of 12), film, layout, frames, then per panel the step at which the task was solved */
  const TASK=window.ARM_FILMS;
  const WALL=['bowl','can','marker','banana','sequence'];
  const v=$('#droid-film');let task=0,mode=0;
  const status=f=>{const h=TASK[task][5];$$('#droid-names small').forEach((e,i)=>{const ok=h[i]!=null&&f>=h[i],end=f>=TASK[task][4]-2,s=ok?'Solved at step '+h[i]:end?'Not solved':'';if(e.textContent!==s){e.textContent=s;e.className=ok?'ok':end?'no':''}})};
  const d=deck($('#droid-deck'),{fps:20,watch:$('#droid-compare'),video:v,unit:'Step',on:status});
  const show=()=>{
    if(mode===1)return;const T=TASK[task],f=T[0];
    $('#droid-names').innerHTML=['Ours','π<sub>0.5</sub>','LeWM, action search'].map(s=>'<span><b>'+s+'</b><small></small></span>').join('');
    d.film(...['.mp4','.jpg'].map(e=>'assets/arm-'+f+e),T[4]);v.setAttribute('aria-label',T[1]);
  };
  once($('#droid'),()=>{
    const pick=tabs($('#tasks'),TASK.map(t=>t[1]),i=>{task=i;if(mode===1)setMode(0);show()});
    const setMode=tabs($('#droid-mode'),['Side by side','All 60 trials'],i=>{mode=i;$('#droid-compare').hidden=i===1;$('#droid-wall').hidden=i!==1;if(i===1){v.pause();wall()}else show()});
  });
  const top=(a,b)=>a>=b?' class="top"':'';
  $('#droid-rows').innerHTML='<tr class="us"><td>Ours</td>'+TASK.map(t=>`<td${top(t[2],t[3])}>${t[2]}</td>`).join('')+'<td class="top">39 of 60</td></tr><tr><td>π<sub>0.5</sub>, as released</td>'+TASK.map(t=>`<td${top(t[3],t[2])}>${t[3]}</td>`).join('')+'<td>34 of 60</td></tr>'+['LeWM, adapted, action search','H-JEPA, adapted','V-JEPA 2-AC, as released'].map(n=>`<tr><td>${n}</td>${'<td>0</td>'.repeat(5)}<td>0 of 60</td></tr>`).join('');
  let built=false;
  function wall(){
    if(built)return;built=true;const w=$('#wall-film');
    DR.script('lab/trials.js').then(()=>{
      $('#wall-cells').innerHTML=WALL.map((q,i)=>trials.filter(t=>t.task===i).map(t=>{const ok=t.hit!=null&&t.hit>=0,w=ok?'solved at step '+t.hit:'missed',n=TASK.find(z=>z[0]===q)[1];return `<a href="lab/index.html#flight/${t.id}" class="${ok?'ok':'miss'}" title="${n}, layout ${t.layout}: ${w}" aria-label="${n}, layout ${t.layout}, ${w}"></a>`}).join('')).join('');
    });
    const e=deck($('#wall-deck'),{fps:10,watch:$('.wall'),video:w,total:false,unit:'Tick',on(){}});e.film('lab/wall.mp4','lab/contact.jpg',157);
  }
}

/* ---- take a part out: the controller as a machine ---- */
{
  const L=NUM.loop,D=NUM.dev,mean=a=>a[4]?a[4][0]:a.slice(0,4).reduce((s,v)=>s+v[0],0)/4,E=['TwoRoom','Reacher','PushT','Cube'];   /* the paper's mean where it prints one */
  /* id, label, small label, x, y, w, colour, what happens without it, without, with, development seeds */
  const S=[
    ['line','Planner','paths to the goal',228,20,176,'plan','Follow a straight line in latent space. That line is not a route.',D.straight,D.ours,1],
    ['k1','25 samples','instead of one',430,20,170,'plan','One path: no spread to read, nothing to switch to.',D.k1,D.ours,1],
    ['iso','Precision','from the spread',430,128,170,'plan','Every latent direction counts equally.',D.iso,D.ours,1],
    ['noswitch','Path switching','to a cheaper one',430,236,170,'ctl','Stay on the first path, even when another gets easier.',L.noswitch,L.ours],
    ['total','Fixable error','ignore the rest',430,344,170,'ctl','Count error that no action can fix too. The controller no longer dares to aim ahead.',L.total,L.ours],
    ['fixed','Adaptive reach','aim as far as fixable',228,344,176,'ctl','Move the target at one fixed pace. Tuned per environment, that gives '+mean(L.tuned).toFixed(1)+'%.',L.fixed,L.ours],
    ['nodrift','Model correction','learn from the last error',20,236,182,'ctl','Take predictions as they are, without correcting for the last error.',L.nodrift,L.ours],
    ['noreplan','New paths','when progress stalls',20,128,182,'plan','The first 25 paths have to last the whole episode.',L.noreplan,L.ours]];
  const FIX=[['eye','Camera image',20,20,182],['act','Act for 5 frames',20,344,182]],H=72,box={};S.forEach(s=>box[s[0]]=[s[3],s[4],s[5]]);FIX.forEach(f=>box[f[0]]=[f[2],f[3],f[4]]);
  const mid=(k,e)=>{const [x,y,w]=box[k];return {l:[x,y+H/2],r:[x+w,y+H/2],t:[x+w/2,y],b:[x+w/2,y+H]}[e]};
  const W=[['eye','r','line','l'],['line','r','k1','l'],['k1','b','iso','t'],['iso','b','noswitch','t'],['noswitch','b','total','t'],['total','l','fixed','r'],['fixed','l','act','r'],['act','t','nodrift','b'],['nodrift','t','noreplan','b'],['noreplan','t','eye','b']];
  const node=(k,a,b,col,i)=>{const [x,y,w]=box[k];return `<g class="part ${col}" ${i==null?'':`data-i="${i}" role="button" tabindex="0" aria-pressed="false" aria-label="Remove: ${a}"`} transform="translate(${x} ${y})"><rect width="${w}" height="${H}" rx="4"/><text x="16" y="${b?31:42}">${a}</text>${b?`<text class="s" x="16" y="52">${b}</text>`:''}${i==null?'':`<text class="d" x="${w-14}" y="52" text-anchor="end"></text>`}</g>`};
  $('#machine').innerHTML=`<svg viewBox="0 0 620 436" role="group" aria-label="The controller as a loop of parts">${W.map(([a,p,b,q],i)=>{const m=mid(a,p),n=mid(b,q);return `<path class="wire ${i<4?'plan':'ctl'}" data-a="${a}" data-b="${b}" d="M${m}L${n}"/>`}).join('')}${FIX.map(f=>node(f[0],f[1],'','fix')).join('')}${S.map((s,i)=>node(s[0],s[1],s[2],s[6],i)).join('')}<foreignObject x="228" y="112" width="176" height="212"><canvas xmlns="http://www.w3.org/1999/xhtml" id="mind"></canvas></foreignObject></svg>`;
  $('#board-bars').innerHTML=E.map(e=>`<div class="col"><b></b><div class="tube"><div class="full"></div><div class="now"></div></div><span>${e}</span></div>`).join('');
  let off=-1,run=null,t=0;
  const show=i=>{
    off=i;t=0;const s=S[i],full=s?s[9]:L.ours,now=s?s[8]:L.ours,id=s&&s[0],gone=id==='line'?['line','k1','iso','noswitch']:id==='k1'?['k1','iso','noswitch']:s?[id]:[];
    $$('#machine .part[data-i]').forEach(g=>{const q=S[+g.dataset.i],me=+g.dataset.i===i;g.setAttribute('aria-pressed',String(me));g.classList.toggle('gone',gone.includes(q[0]));$('.d',g).textContent=me?'−'+Math.max(0,mean(q[9])-mean(q[8])).toFixed(1):''});
    $$('#machine .wire').forEach(w=>w.classList.toggle('gone',gone.includes(w.dataset.a)||gone.includes(w.dataset.b)));
    $$('.col',$('#board-bars')).forEach((c,j)=>{$('.full',c).style.height=full[j][0]+'%';$('.now',c).style.height=now[j][0]+'%';$('b',c).textContent=now[j][0].toFixed(1)});
    $('#board-text').innerHTML=s?`<h3>Without ${s[1].toLowerCase().replace('25 samples','the 25 samples').replace('planner','the planner').replace('precision','the precision')}: ${mean(now).toFixed(1)}%</h3><p>${s[7]}</p><button type="button">Put it back</button>`:`<h3>Everything in place: ${mean(full).toFixed(1)}%</h3><p>Mean success over the four environments.</p>`;
    const b=$('#board-text button');if(b)b.onclick=()=>show(-1);
    $('#board-note').textContent='Tables 3 to 5.'+(s?' Hatched: success lost.':'')+(gone.length>1?' Dashed blocks go with it.':'');
  };
  $$('#machine .part[data-i]').forEach(g=>{const f=()=>show(+g.dataset.i===off?-1:+g.dataset.i);g.onclick=f;g.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();f()}}});
  /* the middle: what the controller is working with, drawn from a recorded TwoRoom run; the removal is illustrated */
  once($('#parts'),async()=>{try{run=await DR.run('tworoom-1979')}catch(e){}});
  loop($('#mind'),dt=>{
    t+=reduced?9:dt;const x=fit($('#mind'));if(!run)return;const C=light,id=off<0?'':S[off][0],w=x.w-8,h=w*144/208,y0=(x.h-h)/2-6,cam=DR.camera('tworoom',4,y0,w,[8,8,216,152]),k=run.solves[0].k,N=run.paths.shape[2],T=(t*.13)%1,a=DR.at(run,0),g=run.goal;
    x.save();x.beginPath();x.rect(0,y0-4,x.w,h+8);x.clip();DR.stage(x,cam,'tworoom',C);DR.goal(x,cam,run,C);
    const slow=id==='total'||id==='fixed'?.35:1,u=clamp(T*1.15*slow),ahead=id==='total'?.03:id==='fixed'?.05:.16,pt=q=>id==='line'?[mix(a[0],g[0],q),mix(a[1],g[1],q)]:DR.path(run,0,id==='noswitch'||q<.35?k:k,q*(N-1));
    if(id==='line')DR.line(x,[cam(...pt(0)),cam(...pt(1))],C.plan,2);else if(id==='k1'){const P=[];for(let i=0;i<N;i+=3)P.push(cam(...pt(i/(N-1))));DR.line(x,P,C.plan,2)}else DR.fan(x,cam,run,0,{C,k,alpha:id==='noswitch'?.5:.9});
    if(id!=='line')for(const q of [.2,.36,.52,.7,.86]){const m=[0,0],P=[];for(let j=0;j<25;j++){const z=DR.path(run,0,j,q*(N-1));P.push(z);m[0]+=z[0]/25;m[1]+=z[1]/25}let A=0,B=0,D2=0;for(const z of P){A+=(z[0]-m[0])**2/24;B+=(z[0]-m[0])*(z[1]-m[1])/24;D2+=(z[1]-m[1])**2/24}
      const flat=id==='k1'||id==='iso';DR.ellipse(x,cam,flat?pt(q):m,flat?[60,0,60]:[A,B,D2],C.ctl,'rgba('+C.ctlSoft+',.1)',.8)}
    const p=cam(...pt(u)),q=cam(...pt(clamp(u+ahead)));DR.line(x,[p,q],C.ctl,2.4);DR.ring(x,q,5,C.ctl,2);DR.disc(x,p,4.5,C.ink);x.restore();
    x.font='400 12.500px Archivo';x.fillStyle=C.dim;x.textAlign='center';x.fillText('What it works with',x.w/2,x.h-8);x.textAlign='left';
  });
  show(-1);
  const R=NUM.results;$('#result-table').innerHTML='<thead><tr><th>Method</th><th>TwoRoom</th><th>Reacher</th><th>PushT</th><th>Cube</th><th>Mean</th><th>ms per frame</th></tr></thead><tbody>'+R.map(q=>`<tr class="${q.n==='Ours'?'us':''}"><td>${q.n}</td>${q.v.map((v,i)=>`<td>${v.toFixed(1)} ± ${q.sd[i].toFixed(1)}</td>`).join('')}<td>${Math.round(q.ms)}</td></tr>`).join('')+'</tbody>';
}

/* ---- door to the Control Room ---- */
{
  const c=$('#door-canvas');let r=null,a=0;once(c,async()=>{try{r=await DR.run('tworoom-1979')}catch(e){}});
  loop(c,dt=>{const x=fit(c);if(!r||!r.lat)return;a+=reduced?0:dt*.25;const P=r.lat.p,[B,K,W]=P.shape,z=r.lat.z,s=Math.min(x.w,x.h*1.5)/34,ca=Math.cos(a),sa=Math.sin(a),pt=(q,i)=>{const u=q[i]*ca-q[i+1]*sa,v=q[i]*sa+q[i+1]*ca;return [x.w/2+u*s,x.h/2-(q[i+2]+v*.3)*s,v]};
    for(let k=0;k<K;k++){const L=[];for(let w=0;w<W;w++)L.push(pt(P,(k*W+w)*3));DR.line(x,L,dark.plan,1,.38)}
    const O=[];for(let i=0;i<z.shape[0];i++)O.push(pt(z,i*3));DR.line(x,O,'#fff',2.2);DR.disc(x,O[O.length-1],5,dark.ctl)});
}
$('#copy').onclick=async e=>{const t=$('#cite code').textContent;try{await navigator.clipboard.writeText(t);e.target.textContent='Copied'}catch{const r=document.createRange();r.selectNodeContents($('#cite code'));getSelection().removeAllRanges();getSelection().addRange(r);e.target.textContent='Selected, copy by hand'}setTimeout(()=>e.target.textContent='Copy BibTeX',2500)};
