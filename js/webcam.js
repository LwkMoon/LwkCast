/* ---- webcam: MediaPipe hand tracking (local vendor files first, CDN fallback) ---- */
let rf=0,ZS=.5,ZN={},hl,HC=[],cur=null,lm=null,pin=0,cf=0,seen=0,lastDet=0,skel=1,camBusy=0;
const OE=(mc=.4,b=1.6)=>{let px,dx=0,pt;const a=(f,d)=>{const r=6.283*f*d;return r/(r+1)};return(x,t)=>{if(px==null){px=x;pt=t;return x}const d=Math.max(.001,(t-pt)/1000);pt=t;dx+=a(1,d)*((x-px)/d-dx);px+=a(mc+b*Math.abs(dx),d)*(x-px);return px}};
let fx=OE(),fy=OE();
const URLR=p=>new URL(p,location.href).href,ok=u=>fetch(u,{method:'HEAD'}).then(r=>r.ok).catch(()=>false);
const clamp=v=>Math.max(0,Math.min(1,v));
function camOff(){vid.srcObject&&vid.srcObject.getTracks().forEach(t=>t.stop());vid.srcObject=null;vid.style.display='none';hl&&hl.close&&hl.close();hl=null;cur=lm=null;pin=0;src='ptr';$('#ic').classList.remove('on');$('#im').classList.add('on');$('#ic').textContent='Webcam (pinch to draw)'}
async function camOn(){if(camBusy||src=='cam')return;camBusy=1;au();$('#ic').textContent='Starting camera…';
try{if(!navigator.mediaDevices)throw{name:'Insecure',message:'Camera needs https or localhost.'};
vid.srcObject=await navigator.mediaDevices.getUserMedia({video:{width:{ideal:640},height:{ideal:480},facingMode:'user'}});await vid.play();
const lv=await ok(URLR('vendor/tasks-vision/vision_bundle.mjs')),V=lv?URLR('vendor/tasks-vision'):'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14',
 lmod=await ok(URLR('vendor/hand_landmarker.task')),mp=lmod?URLR('vendor/hand_landmarker.task'):'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const M=await import(V+(lv?'/vision_bundle.mjs':'/vision_bundle.mjs')),f=await M.FilesetResolver.forVisionTasks(V+'/wasm');HC=M.HandLandmarker.HAND_CONNECTIONS||[];
const mk=d=>M.HandLandmarker.createFromOptions(f,{baseOptions:{modelAssetPath:mp,delegate:d},runningMode:'VIDEO',numHands:1,minHandDetectionConfidence:.5,minTrackingConfidence:.5});
try{hl=await mk('GPU')}catch(e){hl=await mk('CPU')}
src='cam';vid.style.display='block';$('#ic').classList.add('on');$('#im').classList.remove('on');$('#ic').textContent='Webcam (on)';$('#r').innerHTML='<small>Webcam on. Pinch thumb + index to draw. Press H to toggle the hand skeleton.</small>'}
catch(e){camOff();const d=e.name=='NotAllowedError'?'Camera permission was denied.':e.name=='NotFoundError'?'No camera found.':'Webcam could not start ('+(e.message||e.name)+').';$('#r').innerHTML='<small style="color:#ff9a7a">'+d+' Mouse/touch still works.</small>'}
camBusy=0}
function hand(n){if(src!='cam'||!hl||vid.readyState<2||n-lastDet<22)return;lastDet=n;let r;try{r=hl.detectForVideo(vid,n)}catch(e){return}
lm=r.landmarks&&r.landmarks[0];
if(!lm){if(stroke.length&&n-seen>450){cancel();pin=0}if(!stroke.length)pin=0;if(n-seen>450){cur=null;fx=OE();fy=OE();pn=null;G.m=='cal'&&calLost()}return}
seen=n;const T=lm[4],I=lm[8],pm=Math.hypot(lm[0].x-lm[9].x,lm[0].y-lm[9].y)||.1,pd=Math.hypot(T.x-I.x,T.y-I.y)/pm,q=mapPt((T.x+I.x)/2,(T.y+I.y)/2),sm=lazy(fx(q[0],n)*W,fy(q[1],n)*H),px=sm[0],py=sm[1];cur=[px,py,pd<.38];
if(G.m=='cal')calFeed(pd,pm);
if(!pin){if(pd<.38){if(++cf>=2){pin=1;cf=0;rf=0;begin(px,py)}}else cf=0}else{if(pd>.6){if(++rf>=2){pin=0;rf=0;stroke.length>10&&stroke.splice(-3);end()}}else{rf=0;mv(px,py)}}}
/* active zone: a comfortable box of the camera frame maps to the whole screen, so small hand moves cover the arena */
function zoneSet(v){ZS=Math.max(.4,Math.min(.95,v));ZN={x0:.5-ZS/2,x1:.5+ZS/2,y0:Math.max(0,.45-ZS/2),y1:Math.max(0,.45-ZS/2)+ZS};if(G.m!='menu')say('Reach '+Math.round(ZS*100)+'%','#8a8d99')}
zoneSet(.5);
function mapPt(x,y){return[clamp((1-x-ZN.x0)/(ZN.x1-ZN.x0)),clamp((y-ZN.y0)/(ZN.y1-ZN.y0))]}
function dSkel(){if(src!='cam'||!hl)return;const r=vid.getBoundingClientRect();if(!r.width)return;g.save();g.lineWidth=1.5;g.strokeStyle=cur&&cur[2]?'#b9a4ff':'rgba(184,155,94,.9)';g.strokeRect(r.left,r.top,r.width,r.height);g.setLineDash([4,4]);g.strokeStyle='rgba(239,232,218,.4)';g.strokeRect(r.left+r.width*ZN.x0,r.top+r.height*ZN.y0,r.width*(ZN.x1-ZN.x0),r.height*(ZN.y1-ZN.y0));g.setLineDash([]);if(lm&&skel){g.strokeStyle='rgba(239,232,218,.65)';g.beginPath();HC.forEach(c=>{const a=lm[c.start],b=lm[c.end];g.moveTo(r.left+(1-a.x)*r.width,r.top+a.y*r.height);g.lineTo(r.left+(1-b.x)*r.width,r.top+b.y*r.height)});g.stroke()}g.restore()}
/* lazy brush: the pen only moves once the hand leaves a small radius, so tremor is ignored and curves stay silky */
let pn=null;function lazy(tx,ty){if(!pn)pn=[tx,ty];const L=Math.min(W,H)*.028,dx=tx-pn[0],dy=ty-pn[1],d=Math.hypot(dx,dy);if(d>L){const k=(d-L)/d;pn[0]+=dx*k;pn[1]+=dy*k}return[pn[0]/W,pn[1]/H]}
