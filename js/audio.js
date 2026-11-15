/* ---- audio: procedural synth → reverb + compressor, ambient pad, drawing hum ---- */
let ac,mg,mb,cp,nb,muted=0,hm,hg;const RR=(a,b)=>a+Math.random()*(b-a);
function au(){if(!ac){ac=new(window.AudioContext||window.webkitAudioContext)();cp=ac.createDynamicsCompressor();cp.threshold.value=-18;cp.ratio.value=5;mg=ac.createGain();mg.gain.value=muted?0:.6;mb=ac.createGain();
const rv=ac.createConvolver(),n=ac.sampleRate*2.4|0,ib=ac.createBuffer(2,n,ac.sampleRate),rg=ac.createGain();for(let c=0;c<2;c++){const d=ib.getChannelData(c);for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/n,2.6)}
rv.buffer=ib;rg.gain.value=.34;mb.connect(mg);mb.connect(rv);rv.connect(rg);rg.connect(mg);mg.connect(cp);cp.connect(ac.destination);
nb=ac.createBuffer(1,ac.sampleRate,ac.sampleRate);const d=nb.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
hm=ac.createOscillator();hm.type='triangle';hm.frequency.value=180;hg=ac.createGain();hg.gain.value=0;const hf=ac.createBiquadFilter();hf.type='lowpass';hf.frequency.value=900;hm.connect(hf).connect(hg).connect(mb);hm.start();ambient()}
ac.state=='suspended'&&ac.resume()}
function tn(f,ty,d,v,f2,dl=0,det=0){if(!ac||muted)return;const o=ac.createOscillator(),e=ac.createGain(),t=ac.currentTime+dl;o.type=ty;o.frequency.setValueAtTime(f,t);f2&&o.frequency.exponentialRampToValueAtTime(f2,t+d);o.detune.value=det;e.gain.setValueAtTime(.0001,t);e.gain.linearRampToValueAtTime(v,t+.008);e.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(e).connect(mb);o.start(t);o.stop(t+d+.03)}
function nz(d,v,f1,f2,ty='bandpass',dl=0,q=2){if(!ac||muted)return;const s=ac.createBufferSource(),f=ac.createBiquadFilter(),e=ac.createGain(),t=ac.currentTime+dl;s.buffer=nb;s.loop=true;f.type=ty;f.Q.value=q;f.frequency.setValueAtTime(f1,t);f.frequency.exponentialRampToValueAtTime(f2,t+d);e.gain.setValueAtTime(.0001,t);e.gain.linearRampToValueAtTime(v,t+.01);e.gain.exponentialRampToValueAtTime(.0001,t+d);s.connect(f).connect(e).connect(mb);s.start(t);s.stop(t+d+.03)}
function sw(f1,f2,d,v,dl=0,ty='sine'){if(!ac||muted)return;const o=ac.createOscillator(),e=ac.createGain(),t=ac.currentTime+dl;o.type=ty;o.frequency.setValueAtTime(f1,t);o.frequency.exponentialRampToValueAtTime(f2,t+d);e.gain.setValueAtTime(.0001,t);e.gain.exponentialRampToValueAtTime(v,t+d);e.gain.linearRampToValueAtTime(0,t+d+.02);o.connect(e).connect(mb);o.start(t);o.stop(t+d+.05)}
function crk(n,d,fc,v,dl=0){for(let i=0;i<n;i++)nz(RR(.01,.03),v,fc*RR(.6,1.4),fc*.5,'bandpass',dl+RR(0,d),4)}
const SND=[
()=>{nz(.7,.5,1200,120,'lowpass',.38);tn(130,'sawtooth',.6,.28,32,.4);tn(65,'sine',.7,.5,28,.4);sw(200,900,.4,.12,0,'triangle');crk(14,.6,3000,.4)},
()=>{for(let i=0;i<7;i++)tn(RR(250,500),'sine',.12,.12,RR(700,1200),.05*i+.2);sw(180,540,.4,.1);nz(.8,.25,250,2200,'bandpass',.25,6);tn(196,'sine',.9,.12,0,.42,8);tn(294,'sine',.9,.08,0,.42,-8)},
()=>{nz(.9,.5,300,3200,'bandpass',.15,8);nz(.6,.3,2800,600,'bandpass',.55,6);sw(500,1800,.45,.06);tn(1200,'sine',.5,.04,2200,.45)},
()=>{tn(58,'sine',.9,.7,26,.45);tn(95,'square',.4,.18,40,.45);nz(.5,.5,500,60,'lowpass',.45);crk(5,.5,500,.3,.45);sw(70,180,.4,.2)},
()=>{nz(.12,.7,6000,2000,'highpass',.43);tn(2400,'square',.18,.14,70,.43);tn(42,'sine',.7,.7,24,.45);tn(1500,'sine',.9,.08,0,.45);tn(2230,'sine',.9,.06,0,.45);crk(10,.3,5000,.3,.43);sw(300,3000,.4,.08,0,'sawtooth')},
()=>{sw(300,1800,.45,.18);sw(450,2700,.45,.1,0,'triangle');[1760,2349,2960].forEach((f,i)=>tn(f,'sine',.8,.06,0,.47+i*.03));tn(90,'sine',.9,.4,30,.47)}];
const sfx={ok:q=>{const b=q>=95?880:q>=85?740:q>=70?660:520;tn(b,'sine',.3,.12,0,0,6);tn(b*1.5,'triangle',.4,.07,0,.05);q>=85&&tn(b*2,'sine',.5,.06,0,.1)},
bad:()=>{tn(180,'triangle',.25,.1,90);nz(.15,.1,800,200,'lowpass')},
hit:i=>{[()=>nz(.15,.3,2500,300,'lowpass'),()=>tn(300,'sine',.12,.18,140),()=>nz(.12,.3,3000,800),()=>tn(80,'sine',.2,.4,40),()=>nz(.08,.4,5000,1500,'highpass'),()=>tn(500,'sine',.2,.1,100)][i]();tn(200,'sine',.1,.2,70)},
kill:()=>[523,659,784,1047].forEach((f,i)=>tn(f,'triangle',.4,.08,0,i*.05)),
wave:()=>[392,494,587,784,988].forEach((f,i)=>{tn(f,'sine',.8,.1,0,i*.09,5);tn(f/2,'triangle',.8,.06,0,i*.09)}),
ward:()=>{tn(110,'sawtooth',.7,.35,30);nz(.5,.4,900,80,'lowpass');tn(55,'sine',.9,.5,25)},
warn:()=>{tn(240,'sawtooth',.35,.1,480);tn(244,'sawtooth',.35,.1,488)},
cfire:()=>{tn(160,'square',.35,.14,50);nz(.3,.3,1500,200,'lowpass')},
over:()=>[330,277,220,165].forEach((f,i)=>tn(f,'triangle',.9,.12,0,i*.22))};
function humOn(on){if(!hg||!ac)return;hg.gain.setTargetAtTime(on&&!muted?.04:0,ac.currentTime,.05)}
function humSet(s){if(!hg||muted)return;hm.frequency.setTargetAtTime(150+s*350,ac.currentTime,.05);hg.gain.setTargetAtTime(.03+.05*s,ac.currentTime,.05)}
function ambient(){const o=[55,55.4,82.4].map(f=>{const x=ac.createOscillator();x.type='sawtooth';x.frequency.value=f;return x}),f=ac.createBiquadFilter(),l=ac.createOscillator(),lg=ac.createGain(),a=ac.createGain();f.type='lowpass';f.frequency.value=260;l.frequency.value=.07;lg.gain.value=140;l.connect(lg).connect(f.frequency);a.gain.value=.045;o.forEach(x=>{x.connect(f);x.start()});l.start();f.connect(a).connect(mb);
const sc=[220,261.6,293.7,329.6,392,440,523.3];(function n(){if(!muted){const f=sc[Math.random()*7|0]*(Math.random()<.3?.5:1);tn(f,'sine',3.5,.035,0,0,4);tn(f*2,'triangle',2,.012)}setTimeout(n,RR(1800,4200))})()}
