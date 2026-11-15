/* ---- render ---- */
const gl=(i,cx,cy,s,col)=>{const d=DEF[i],p=d.cl?d.p.concat([d.p[0]]):d.p;g.beginPath();p.forEach(([u,v],j)=>g[j?'lineTo':'moveTo'](cx+(u-.5)*s*2,cy+(v-.5)*s*2));g.strokeStyle=col;g.lineWidth=1.6;g.stroke()};
function dc(c){const s=DEF[c.i],t=c.t,k=Math.min(1,t/.45),e=1-(1-k)**3,R=(70+c.q*.5)*e,a=t>.45?Math.max(0,1-(t-.45)/.55):1;g.save();g.translate(c.x,c.y);g.globalAlpha=a;g.strokeStyle=g.fillStyle=s.c;g.shadowColor=s.c;g.shadowBlur=14;g.lineWidth=1.5;
[[1,1,[]],[.82,-1.4,[3,9]],[.6,2,[]]].forEach(([r,v,d])=>{g.save();g.rotate(RM?0:t*v*(c.i==2?3:1));g.setLineDash(d);g.beginPath();g.arc(0,0,R*r,0,7);g.stroke();g.restore()});
g.save();g.rotate(-t*.8);for(let j=0;j<12;j++){g.rotate(Math.PI/6);g.fillRect(R*.9,-1,6,2+j%3)}g.restore();
g.rotate(t*(c.i==0?1.2:.6));const n=[3,0,6,4,8,2][c.i];g.beginPath();
if(!n){for(let j=0;j<60;j++){const r=R*.55*j/60,an=j*.25;g.lineTo(r*Math.cos(an),r*Math.sin(an))}}
else if(n==2){const r=Math.max(0,R*.55*(t>.3?1-(t-.3)*2.5:1));g.moveTo(-r,-r);g.lineTo(r,r);g.moveTo(-r,r);g.lineTo(r,-r)}
else{const m=c.i==4?16:n;for(let j=0;j<=m;j++){const an=j/m*6.283-1.57,r=R*(c.i==4?(j%2?.25:.55):.55);g.lineTo(r*Math.cos(an),r*Math.sin(an))}}
g.stroke();g.globalAlpha=a*.6;g.beginPath();g.arc(0,0,R*.12*(1+k*2),0,7);g.fill();g.restore()}
function bolt(f){g.save();g.strokeStyle=f.c;g.shadowColor=f.c;g.shadowBlur=20;g.lineWidth=3;g.globalAlpha=1-f.t*2;g.beginPath();let y=0,x=f.x+(f.s-.5)*80;g.moveTo(x,y);for(let j=1;j<9;j++){y=f.y*j/8;x=j==8?f.x:f.x+(Math.sin(j*12.9+f.s*99)*30);g.lineTo(x,y)}g.stroke();g.restore()}
function draw(){const T=performance.now()/1000;g.save();if(shake>0&&!RM)g.translate((Math.random()-.5)*shake*14,(Math.random()-.5)*shake*14);
const gr=g.createLinearGradient(0,0,0,H);gr.addColorStop(0,'#05060c');gr.addColorStop(1,'#12101c');g.fillStyle=gr;g.fillRect(-20,-20,W+40,H+40);
g.fillStyle='#efe8da';stars.forEach(s=>{g.globalAlpha=.15+.35*Math.abs(Math.sin(T*.6+s[2]));g.fillRect(s[0]*W,s[1]*H,1.4,1.4)});g.globalAlpha=1;
{g.globalCompositeOperation='lighter';[[.25,.3,'60,40,140'],[.75,.55,'20,90,120'],[.5,.9,'120,50,60']].forEach(([a,b,c],i)=>{const x=W*(a+.06*Math.sin(T*.07+i)),y=H*(b+.05*Math.cos(T*.05+i*2)),r=Math.max(W,H)*.55,gg=g.createRadialGradient(x,y,0,x,y,r);gg.addColorStop(0,`rgba(${c},.16)`);gg.addColorStop(1,`rgba(${c},0)`);g.fillStyle=gg;g.fillRect(0,0,W,H)});g.globalCompositeOperation='source-over'}
dEnv(T);if((G.m=='prac'&&guide)||G.tut==1){g.save();g.globalAlpha=.16;const b=Math.min(W,H)*.45;g.translate(W/2-b/2,H/2-b/2);g.scale(b/(b),1);gl(tgt,b/2,b/2,b/2,DEF[tgt].c);g.restore()}
if(G.m=='play'||G.m=='over'){const w=Math.max(0,G.ward)/3,fl=G.wf||0,y=BY(),a=(.25+.75*w)*(.85+.15*Math.sin(T*9))+fl;g.save();g.globalCompositeOperation='lighter';const gg=g.createLinearGradient(0,y-70,0,y+14);gg.addColorStop(0,'rgba(214,184,110,0)');gg.addColorStop(.85,`rgba(214,184,110,${.28*a})`);gg.addColorStop(1,'rgba(214,184,110,0)');g.fillStyle=gg;g.fillRect(0,y-70,W,84);g.strokeStyle=fl>0?'#fff':'#e6c982';g.shadowColor='#d6b86e';g.shadowBlur=18;g.globalAlpha=Math.min(1,a);g.lineWidth=2;g.beginPath();g.moveTo(0,y);g.lineTo(W,y);g.stroke();g.lineWidth=1;g.globalAlpha*=.6;for(let X=-((T*30)%52);X<W;X+=52){g.beginPath();g.moveTo(X,y);g.lineTo(X+13,y-9);g.lineTo(X+39,y-9);g.lineTo(X+52,y);g.stroke()}g.restore();g.save();g.translate(W/2,H*.92);g.strokeStyle='rgba(184,155,94,.5)';g.shadowColor='#b89b5e';g.shadowBlur=8;for(let r=0;r<2;r++){g.save();g.rotate(T*(r?-.6:.4));g.setLineDash(r?[2,8]:[14,6]);g.beginPath();g.arc(0,0,26+r*14,0,7);g.stroke();g.restore()}g.restore()}
for(const e of en){const c=DEF[e.w].c;g.save();g.translate(e.x,e.y);g.shadowColor=c;g.shadowBlur=e.fl>0?30:12;g.strokeStyle=c;g.fillStyle=e.fl>0?'#fff':'#0b0c14';g.lineWidth=2.5;g.beginPath();
if(e.k=='H')g.arc(0,0,20,0,7);else if(e.k=='R'){g.moveTo(-16,-14);g.lineTo(16,-14);g.lineTo(0,20);g.closePath()}else{g.moveTo(0,-22);g.lineTo(20,0);g.lineTo(0,22);g.lineTo(-20,0);g.closePath()}
g.fill();g.stroke();if(e.k=='C'&&e.ch>0){g.strokeStyle='#cdb8ff';g.beginPath();g.arc(0,0,29,-1.57,-1.57+6.283*e.ch/3);g.stroke()}
g.shadowBlur=0;g.fillStyle='#222';g.fillRect(-18,28,36,3);g.fillStyle=c;g.fillRect(-18,28,36*Math.max(0,e.hp/e.m),3);gl(e.w,0,-40,9,c);g.restore()}
g.globalCompositeOperation='lighter';
for(const h of hos){g.fillStyle='#cdb8ff';g.shadowColor='#cdb8ff';g.shadowBlur=16;g.beginPath();g.arc(h.x,h.y,8,0,7);g.fill()}g.shadowBlur=0;
for(const q of proj)if(q.px){g.fillStyle=DEF[q.i].c;g.shadowColor=g.fillStyle;g.shadowBlur=18;g.beginPath();g.arc(q.px,q.py,7,0,7);g.fill()}
circ.forEach(dc);fxs.forEach(f=>{if(f.k=='b')bolt(f);else{g.strokeStyle=f.c;g.globalAlpha=1-f.t*2;g.lineWidth=2;g.beginPath();g.arc(f.x,f.y,f.t*H*1.2,0,7);g.stroke();g.globalAlpha=1}});
part.forEach(q=>{g.globalAlpha=Math.max(0,q.l/q.m);g.fillStyle=q.c;g.fillRect(q.x,q.y,2.5,2.5)});g.globalAlpha=1;g.globalCompositeOperation='source-over';
if(stroke.length>1){g.save();g.lineCap=g.lineJoin='round';g.shadowColor=`rgb(${TRC()})`;g.shadowBlur=18;for(let j=1;j<stroke.length;j++){const f=j/stroke.length;g.strokeStyle=`rgba(${TRC()},${.15+.85*f})`;g.lineWidth=1+5*f;const a=stroke[j-1],b=stroke[j],c=stroke[Math.min(j+1,stroke.length-1)];g.beginPath();g.moveTo((a[0]+b[0])/2*W,(a[1]+b[1])/2*H);g.quadraticCurveTo(b[0]*W,b[1]*H,(b[0]+c[0])/2*W,(b[1]+c[1])/2*H);g.stroke()}g.restore()}
if(src=='cam'&&cur){g.strokeStyle=cur[2]?'#b9a4ff':'rgba(239,232,218,.6)';g.lineWidth=2;g.beginPath();g.arc(cur[0]*W,cur[1]*H,cur[2]?10:14,0,7);g.stroke()}
g.restore();
{const vg=g.createRadialGradient(W/2,H/2,Math.min(W,H)*.3,W/2,H/2,Math.max(W,H)*.8);vg.addColorStop(0,'rgba(0,0,0,0)');vg.addColorStop(1,'rgba(0,0,0,.55)');g.fillStyle=vg;g.fillRect(0,0,W,H)}
dSkel();if(G.m=='cal')dCal();dTut();dSnap();dDn();
if(act()){g.font='14px system-ui';g.textBaseline='top';g.fillStyle='#efe8da';const top=G.m=='prac'?44:0;
if(G.m=='play'){g.fillText('Score '+G.score,14,14);g.textAlign='center';g.fillText('Wave '+G.wave,W/2,14);g.textAlign='right';g.fillStyle='#b89b5e';g.fillText('◆ '.repeat(Math.max(0,G.ward)).trim()+' ◇'.repeat(3-Math.max(0,G.ward)),W-14,14);g.textAlign='left';
const bw=Math.min(240,W*.5),bx=W/2-bw/2,by=H-34;g.fillStyle='#1b1c28';g.fillRect(bx,by,bw,8);g.fillStyle='#4fb8ff';g.fillRect(bx,by,bw*G.mana/100,8);g.fillStyle='#8a8d99';g.font='12px system-ui';g.textAlign='center';g.fillText('MANA  '+Math.floor(G.mana)+(G.mult>1?'   COMBO x'+G.mult:''),W/2,by+14);spellBar()}
g.textAlign='left';g.fillStyle='#8a8d99';g.font='11px ui-monospace,monospace';g.fillText((src=='cam'?'WEBCAM '+(cur?'tracking':'searching hand'):'MOUSE/TOUCH')+' · Esc: menu/cancel · M: mute',14,H-18);
if(msg){g.globalAlpha=Math.min(1,msg.l);g.fillStyle=msg.c;g.font='24px Georgia,serif';g.textAlign='center';g.fillText(msg.t,W/2,H*.12+top);g.globalAlpha=1}g.textAlign='left'}}
function loop(n){const dt=Math.min(.05,(n-(loop.l||n))/1000);loop.l=n;hand(n);upd(dt);draw();requestAnimationFrame(loop)}
