/* ---- spells & templates ---- */
const sp=[...Array(40)].map((_,i)=>{const t=i/39,a=t*Math.PI*4,r=1-t*.9;return[.5+.5*r*Math.cos(a),.5+.5*r*Math.sin(a)]});
const sc=[...Array(30)].map((_,i)=>{const t=i/29;return[.5-.5*Math.sin(t*6.283),t]});
const DEF=[
{n:'Cinder',c:'#ff7a2e',cost:18,w:'triangle',p:[[.5,0],[1,1],[0,1]],cl:1},
{n:'Undertow',c:'#2fe3ff',cost:22,w:'spiral',p:sp},
{n:'Gale',c:'#a8ffd9',cost:16,w:'S-curve',p:sc},
{n:'Stoneward',c:'#c8924f',cost:24,w:'square',p:[[0,0],[1,0],[1,1],[0,1]],cl:1},
{n:'Arcflash',c:'#ffd23a',cost:26,w:'zigzag',p:[[0,.9],[.25,.1],[.5,.9],[.75,.1],[1,.9]]},
{n:'Null',c:'#cdb8ff',cost:32,w:'X-glyph (↖ ↘ ← ↗ in one stroke)',p:[[0,0],[1,1],[0,1],[1,0]]}];
const rsmp=(p,n)=>{let L=0;for(let i=1;i<p.length;i++)L+=Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]);const I=L/(n-1),o=[p[0]],q=p.slice();let a=0;for(let i=1;i<q.length;i++){const d=Math.hypot(q[i][0]-q[i-1][0],q[i][1]-q[i-1][1]);if(a+d>=I&&d>0){const t=(I-a)/d,m=[q[i-1][0]+t*(q[i][0]-q[i-1][0]),q[i-1][1]+t*(q[i][1]-q[i-1][1])];o.push(m);q.splice(i,0,m);a=0}else a+=d}while(o.length<n)o.push(q[q.length-1]);return o.slice(0,n)};
const nm=p=>{let a=1e9,b=1e9,c=-1e9,d=-1e9;p.forEach(([u,v])=>{a=Math.min(a,u);c=Math.max(c,u);b=Math.min(b,v);d=Math.max(d,v)});const M=Math.max(c-a,d-b),w=Math.max(c-a,.15*M),h=Math.max(d-b,.15*M);return p.map(([u,v])=>[(u-a)/w,(v-b)/h])};
const rot=(p,a)=>p.map(([x,y])=>{x-=.5;y-=.5;return[x*Math.cos(a)-y*Math.sin(a)+.5,x*Math.sin(a)+y*Math.cos(a)+.5]});
const TP=[];DEF.forEach((s,i)=>{const add=p=>[0,-.22,.22].forEach(a=>{const q=rot(p,a);[q,q.slice().reverse()].forEach(w=>{TP.push({i,p:nm(rsmp(w,48))});if(s.cl)TP.push({i,p:nm(rsmp(rsmp(w,100).slice(0,86),48))})})});if(s.cl){for(let r=0;r<s.p.length;r++){const v=s.p.slice(r).concat(s.p.slice(0,r));add(v.concat([v[0]]))}}else add(s.p)});
const dist=(a,b)=>{let d=0;for(let i=0;i<a.length;i++)d+=Math.hypot(a[i][0]-b[i][0],a[i][1]-b[i][1]);return d/a.length};
function rdp(p,e){if(p.length<3)return p;let m=0,k=0;const a=p[0],b=p[p.length-1],dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy)||1;for(let i=1;i<p.length-1;i++){const d=Math.abs(dy*p[i][0]-dx*p[i][1]+b[0]*a[1]-b[1]*a[0])/l;if(d>m){m=d;k=i}}return m>e?rdp(p.slice(0,k+1),e).slice(0,-1).concat(rdp(p.slice(k),e)):[a,b]}
/* shape features: total turning (spirals curl far more than polygons), corner count (triangle vs square), closedness */
function feat(px){const r=rsmp(px,64),xs=r.map(p=>p[0]),ys=r.map(p=>p[1]),dg=Math.hypot(Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys))||1;let T=0;for(let i=2;i<r.length;i++){const a=Math.atan2(r[i-1][1]-r[i-2][1],r[i-1][0]-r[i-2][0]),b=Math.atan2(r[i][1]-r[i-1][1],r[i][0]-r[i-1][0]);let d=b-a;while(d>Math.PI)d-=6.283;while(d<-Math.PI)d+=6.283;T+=d}
const gap=Math.hypot(r[0][0]-r[63][0],r[0][1]-r[63][1])/dg,e=.09*dg;let V;if(gap<.3){let f=0,m=0;r.forEach((p,i)=>{const d=Math.hypot(p[0]-r[0][0],p[1]-r[0][1]);if(d>m){m=d;f=i}});V=rdp(r.slice(0,f+1),e).length+rdp(r.slice(f),e).length-1}else V=rdp(r,e).length;let X=0;const cc=(a,b,c)=>(c[1]-a[1])*(b[0]-a[0])>(b[1]-a[1])*(c[0]-a[0]);for(let i=0;i<62&&!X;i++)for(let j=i+3;j<63;j++)if(cc(r[i],r[j],r[j+1])!=cc(r[i+1],r[j],r[j+1])&&cc(r[i],r[i+1],r[j])!=cc(r[i],r[i+1],r[j+1])){X=1;break}return{T:Math.abs(T),gap,c:V-1,x:X}}
function recog(px,len=0){const W2=len?3:2;if(px.length>6)px=px.map((p,i)=>{let x=0,y=0,n=0;for(let k=Math.max(0,i-W2);k<=Math.min(px.length-1,i+W2);k++){x+=px[k][0];y+=px[k][1];n++}return[x/n,y/n]});let L=0;for(let i=1;i<px.length;i++)L+=Math.hypot(px[i][0]-px[i-1][0],px[i][1]-px[i-1][1]);if(px.length<6||L<40)return null;
const s=nm(rsmp(px,48)),raw=DEF.map(()=>9);TP.forEach(t=>{const d=dist(s,t.p);if(d<raw[t.i])raw[t.i]=d});const F=feat(px),pb=raw.slice();
if(F.T<7)pb[1]+=.3;else if(F.T<9)pb[1]+=.1;[0,3].forEach(i=>{if(F.T<4.3)pb[i]+=.25;if(F.T>8.5)pb[i]+=.25});[2,4].forEach(i=>{if(F.T>3.2)pb[i]+=.3});
if(F.c<=3)pb[3]+=.16;if(F.c<=2)pb[3]+=.1;if(F.c>=4)pb[0]+=.14;if(F.c>=5)pb[0]+=.06;if(F.c<=3&&F.T>4.3&&F.T<8)pb[0]-=.04;if(F.c==4&&F.T>4.3&&F.T<8)pb[3]-=.04;
if(!F.x)pb[5]+=.3;if(F.gap<.3)pb[5]+=.2;
const o=pb.map((d,i)=>[d,i]).sort((a,b)=>a[0]-b[0]);if(o[0][0]>(len?.44:.34))return{bad:1};
if(o[1][0]-o[0][0]<(len?.012:.01))return{bad:1,amb:1};
return{i:o[0][1],q:Math.round(Math.max(0,Math.min(100,100*(1-raw[o[0][1]]/(len?.52:.38))+(len?8:0)))),conf:o[1][0]-o[0][0]}}
const grade=q=>q>=95?'Perfect':q>=85?'Excellent':q>=70?'Stable':'Unstable';
