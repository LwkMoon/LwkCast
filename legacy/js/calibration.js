/* ---- calibration: lighting, hand visibility, distance, pinch ---- */
const CAL={ok:{light:0,hand:0,dist:0,pinch:0},lum:0,ls:0,pm:0,done:0,c:document.createElement('canvas')};CAL.c.width=16;CAL.c.height=12;
async function calStart(){if(src!='cam')await camOn();if(src!='cam')return;au();vid.classList.add('big');G={m:'cal',t:0};stroke=[];$('#m').style.display='none';$('#pb').style.display='none';CAL.ok={light:0,hand:0,dist:0,pinch:0};CAL.done=0}
function calFeed(pd,pm){CAL.ok.hand=1;CAL.pm=pm;CAL.ok.dist=pm>.1&&pm<.34?1:0;if(pd<.38)CAL.ok.pinch=1}
function calLost(){CAL.ok.hand=0;CAL.ok.dist=0}
function calLight(t){if(t-CAL.ls<400||vid.readyState<2)return;CAL.ls=t;const x=CAL.c.getContext('2d',{willReadFrequently:true});x.drawImage(vid,0,0,16,12);const d=x.getImageData(0,0,16,12).data;let s=0;for(let i=0;i<d.length;i+=4)s+=.2126*d[i]+.7152*d[i+1]+.0722*d[i+2];CAL.lum=s/192;CAL.ok.light=CAL.lum>45&&CAL.lum<225?1:0}
function dCal(){const t=performance.now();calLight(t);const k=CAL.ok,all=k.light&&k.hand&&k.dist&&k.pinch;
g.save();g.fillStyle='rgba(7,8,15,.55)';g.fillRect(0,0,W,H);g.textAlign='center';g.fillStyle='#efe8da';g.font='30px Georgia,serif';g.fillText('Calibration',W/2,H*.2);
const it=[['light','Good lighting',CAL.lum<=45?'Too dark — add light in front of you':'Too bright — reduce glare behind the camera'],['hand','Hand visible','Raise one hand into view'],['dist','Hand distance',CAL.pm<=.1?'Move your hand closer':'Move your hand back a little'],['pinch','Pinch detected','Touch thumb and index fingertip together']];
g.font='17px system-ui';it.forEach(([n,l,h],i)=>{const y=H*.3+i*46,o=k[n];g.fillStyle=o?'#6dffb0':'#8a8d99';g.fillText((o?'✓  ':'○  ')+l,W/2,y);if(!o){g.font='13px system-ui';g.fillStyle='#b89b5e';g.fillText(h,W/2,y+20);g.font='17px system-ui'}});
g.fillStyle=all?'#6dffb0':'#8a8d99';g.font='16px system-ui';g.fillText(all?'Tracking is good. Returning to menu…':'Esc to skip',W/2,H*.3+4*46+16);g.restore();
if(all){CAL.done=CAL.done||t;if(t-CAL.done>1400){saveD.cal=1;sv();menu('<small style="color:#6dffb0">Calibration complete — tracking looks good.</small>')}}else CAL.done=0}
