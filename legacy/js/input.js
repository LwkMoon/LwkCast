/* ---- stroke input (shared by mouse, touch, webcam) ---- */
const act=()=>G.m=='play'||G.m=='prac';
function begin(x,y){if(!act())return;stroke=[[x,y,performance.now()]];humOn(1)}
function mv(x,y){if(!stroke.length)return;const l=stroke[stroke.length-1];if(Math.hypot((x-l[0])*W,(y-l[1])*H)>3&&stroke.length<700){stroke.push([x,y,performance.now()]);humSet(Math.min(1,Math.hypot((x-l[0])*W,(y-l[1])*H)/40));part.length<600&&Math.random()<.5&&part.push({x:x*W,y:y*H,vx:(Math.random()-.5)*40,vy:(Math.random()-.5)*40,gy:0,l:.5,m:.5,c:`rgb(${TRC()})`})}}
function cancel(){stroke=[];humOn(0)}
function end(){const s=stroke;stroke=[];humOn(0);if(!act()||s.length<2)return;const r=recog(s.map(p=>[p[0]*W,p[1]*H]),src=='cam'?1:0);if(!r)return;
if(r.bad){say(r.amb?'Ambiguous glyph':'Unrecognized','#8a8d99');sfx.bad();return}
let cx=0,cy=0;s.forEach(p=>{cx+=p[0]*W;cy+=p[1]*H});cx/=s.length;cy/=s.length;snapAdd(r.i,s);cast(r.i,r.q,cx,cy)}
cv.addEventListener('pointerdown',e=>{if(src!='ptr')return;au();cv.setPointerCapture(e.pointerId);begin(e.clientX/W,e.clientY/H)});
cv.addEventListener('pointermove',e=>{if(src=='ptr')mv(e.clientX/W,e.clientY/H)});
cv.addEventListener('pointerup',e=>{if(src=='ptr')end()});
cv.addEventListener('pointercancel',()=>cancel());
addEventListener('keydown',e=>{if(e.key=='Escape'){stroke.length?cancel():(act()||G.m=='cal')&&menu()}if(e.key=='h'||e.key=='H')skel^=1;if(e.key=='['||e.key==']')zoneSet(ZS+(e.key==']'?.05:-.05));if(e.key=='m'||e.key=='M')muted^=1;mg&&(mg.gain.value=muted?0:.6)});
