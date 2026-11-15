/* ---- state ---- */
let G={m:'menu'},stroke=[],src='ptr',saveD={v:2,b:0,w:0,tr:0,tut:0,sp:DEF.map(()=>({c:0,b:0,p:0}))},ST=null,tgt=0,guide=1,mt=0,msg=null,shake=0;
try{saveD=Object.assign(saveD,JSON.parse(localStorage.getItem('lwkcast1')||'{}'))}catch(e){}
if(!Array.isArray(saveD.sp)||saveD.sp.length!=DEF.length)saveD.sp=DEF.map(()=>({c:0,b:0,p:0}));
const sv=()=>{try{localStorage.setItem('lwkcast1',JSON.stringify(saveD))}catch(e){}};
const stars=[...Array(90)].map(()=>[Math.random(),Math.random(),Math.random()*6]);
const part=[],circ=[],proj=[],hos=[],fxs=[];let en=[];const dnum=[];
function say(t,c){msg={t,c,l:1.4}}
function newGame(m){G={m,score:0,wave:1,ward:3,mana:100,mult:1,last:-1,lt:-9,rec:0,t:0,sp:1,k:0,cs:0,ba:0,bm:1};en.length=circ.length=proj.length=hos.length=part.length=0;dnum.length=0;$('#m').style.display='none';$('#pb').style.display=m=='prac'?'flex':'none';au();if(m=='play'&&!saveD.tut){G.tut=1;G.sp=999;tgt=0;en.push({k:'H',x:W/2,y:H*.12,w:0,hp:40,m:40,ch:0,slow:0,fl:0,wn:0})}}
function menu(txt){sv();vid.classList.remove('big');G.m='menu';stroke=[];$('#m').style.display='flex';$('#pb').style.display='none';$('#r').innerHTML=txt||`<small>Best score ${saveD.b} · Best wave ${saveD.w}</small>`}
