/* ---- effects ---- */
function burst(x,y,c,n,s,gy=0,l=.8){for(let i=0;i<n*PM&&part.length<700;i++){const a=Math.random()*6.283,v=s*(.3+Math.random());part.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,gy,l,m:l,c})}}
/* ---- spells ---- */
function cast(i,q,x,y){const s=DEF[i],st=saveD.sp[i];st.c++;st.b=Math.max(st.b,q);
if(G.m=='play'){if(G.t<G.rec)return;if(G.mana<s.cost){say('Not enough mana','#ff5a5a');sfx.bad();return}
G.mana-=s.cost;G.rec=G.t+.25;if(G.tut==1){G.tut=2;G.sp=2;saveD.tut=1;G.te=G.t+10}G.cs++;G.ba=Math.max(G.ba,q);if(G.t-G.lt>4)G.mult=1;else if(i!=G.last)G.mult=Math.min(5,G.mult+1);if(q>=85)G.score+=10*G.mult;G.last=i;G.lt=G.t;G.bm=Math.max(G.bm,G.mult)}
sfx.ok(q);say(`${s.n} · ${grade(q)} ${q}`+(G.m=='prac'&&i!=tgt?`  (target: ${DEF[tgt].n})`:''),s.c);circ.push({x,y,i,q,t:0,f:0});SND[i]();unl()}
function fire(c){const s=DEF[c.i];burst(c.x,c.y,s.c,30,260,c.i==3?400:0,.7);flash=.3;fc=s.c;
if(G.m!='play')return;
if(c.i==5){burst(c.x,c.y,s.c,50,500,0,.9);fxs.push({k:'r',x:c.x,y:c.y,c:s.c,t:0});en.forEach(e=>{if(e.k=='C'&&e.ch>0){e.ch=-1.5;G.score+=150*G.mult;burst(e.x,e.y,s.c,25,200)}});hos.forEach(h=>{G.score+=100*G.mult;burst(h.x,h.y,s.c,20,200)});hos.length=0;return}
let t=null;en.forEach(e=>{if(!t||e.y>t.y)t=e});if(t)proj.push({x:c.x,y:c.y,e:t,i:c.i,q:c.q,t:0,d:c.i==3?.6:.35})}
function hit(e,i,q){const s=DEF[i],wk=e.w==i,dm=30*(.6+.6*q/100)*(wk?2:1)*[1.2,1,1,1.6,1.3][i];e.hp-=dm;e.fl=.15;sfx.hit(i);dnum.push({x:e.x,y:e.y-24,v:Math.round(dm),l:.9,c:wk?'#fff':s.c,w:wk});saveD.sp[i].p=Math.max(saveD.sp[i].p,Math.round(dm));G.score+=Math.round(dm);burst(e.x,e.y,s.c,20,240,i==3?300:0);
if(i==1)e.slow=3;if(i==2){e.y-=H*.1;shake=.2}if(i==4)fxs.push({k:'b',x:e.x,y:e.y,c:s.c,t:0,s:Math.random()});if(i==3||i==0)shake=Math.max(shake,.25);
if(e.hp<=0){G.score+=Math.round((100+(wk?50:0))*G.mult);G.k++;const pw=G.wave;G.wave=1+Math.floor(G.k/8);if(G.wave!=pw){say('Wave '+G.wave,'#efe8da');sfx.wave();G.mana=Math.min(100,G.mana+25)}burst(e.x,e.y,s.c,35,300);en.splice(en.indexOf(e),1);sfx.kill()}}
function spawn(){const w=G.wave,r=Math.random();let k='H';if(w>=3&&r<.25)k='C';else if(w>=2&&r<.55)k='R';const hp={H:60,R:38,C:55}[k];en.push({k,x:W*(.12+.76*Math.random()),y:-30,w:Math.random()*5|0,hp,m:hp,ch:0,slow:0,fl:0,wn:0})}
const BY=()=>H*.84;
function hurt(){G.ward--;G.wf=.5;shake=.5;sfx.ward();if(G.ward<=0){const nb=G.score>saveD.b,nw=G.wave>saveD.w;saveD.b=Math.max(saveD.b,G.score);saveD.w=Math.max(saveD.w,G.wave);sv();const t=`<small style="color:var(--fg);font-size:15px">Wards broken · Score ${G.score}${nb?' (new best!)':''} · Wave ${G.wave}${nw?' (new best!)':''}<br>Spells ${G.cs} · Best accuracy ${G.ba} · Best combo x${G.bm}</small>`;menu(t);G.m='over';sfx.over()}}
function upd(dt){const p=G.m=='play';if(G.m=='menu'||G.m=='over')return;G.t+=dt;flash=Math.max(0,flash-dt*1.5);for(let i=dnum.length-1;i>=0;i--){dnum[i].y-=45*dt;if((dnum[i].l-=dt)<=0)dnum.splice(i,1)}G.wf=Math.max(0,(G.wf||0)-dt);shake=Math.max(0,shake-dt);if(msg&&(msg.l-=dt)<0)msg=null;
if(p){G.mana=Math.min(100,G.mana+8*dt);if(G.t-G.lt>4)G.mult=1;if((G.sp-=dt)<=0){spawn();G.sp=Math.max(1,3.1-G.wave*.22)}
for(const e of en.slice()){e.fl-=dt;e.slow-=dt;if(Math.random()<.35*PM)part.push({x:e.x+(Math.random()-.5)*10,y:e.y-10,vx:0,vy:-30,gy:0,l:.5,m:.5,c:DEF[e.w].c});const v=({H:.045,R:.126,C:.036})[e.k]*H*(e.slow>0?.4:1);
if(e.k=='C'&&e.y>H*.28){e.ch+=dt;if(e.ch>0&&!e.wn){e.wn=1;sfx.warn()}if(e.ch>=3){hos.push({x:e.x,y:e.y});e.ch=-1;e.wn=0;sfx.cfire()}}else e.y+=v*dt;
if(e.k=='C'&&e.ch<0&&e.y>H*.28)e.ch=Math.min(0,e.ch);if(e.y>=BY()){en.splice(en.indexOf(e),1);hurt();if(G.m!='play')return}}
for(const h of hos.slice()){h.y+=H*.27*dt;if(h.y>=BY()){hos.splice(hos.indexOf(h),1);hurt();if(G.m!='play')return}}
for(const q of proj.slice()){q.t+=dt;if(!en.includes(q.e)){proj.splice(proj.indexOf(q),1);continue}const k=Math.min(1,q.t/q.d);q.px=q.x+(q.e.x-q.x)*k;q.py=q.y+(q.e.y-q.y)*k;burst(q.px,q.py,DEF[q.i].c,1,60);if(k>=1){proj.splice(proj.indexOf(q),1);hit(q.e,q.i,q.q)}}}
for(const c of circ.slice()){c.t+=dt;const s=DEF[c.i],a=Math.random()*6.283,R=70+c.q*.5,px=c.x+Math.cos(a)*R,py=c.y+Math.sin(a)*R;
if(c.t<.45&&Math.random()<PM){const i=c.i;part.push({x:px,y:py,vx:[0,-Math.sin(a)*80,200,0,Math.random()*200-100,-Math.cos(a)*120][i],vy:[-70,Math.cos(a)*80,Math.random()*40-20,-80,Math.random()*200-100,-Math.sin(a)*120][i],gy:i==3?300:0,l:.6,m:.6,c:s.c})}
if(c.t>.45&&!c.f){c.f=1;fire(c)}if(c.t>1)circ.splice(circ.indexOf(c),1)}
for(const f of fxs.slice())if((f.t+=dt)>.5)fxs.splice(fxs.indexOf(f),1);
for(let i=part.length-1;i>=0;i--){const q=part[i];q.l-=dt;q.vy+=q.gy*dt;q.x+=q.vx*dt;q.y+=q.vy*dt;if(q.l<=0)part.splice(i,1)}}
