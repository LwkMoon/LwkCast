/* ---- UI ---- */
$('#L').innerHTML=DEF.map(s=>`<b style="color:${s.c}">${s.n}</b><span>${s.w}</span>`).join('');
$('#pb').innerHTML=DEF.map((s,i)=>`<button data-i="${i}" style="border-color:${s.c}">${i+1} ${s.n}</button>`).join('')+'<button id="gd" class="on">Guide</button><button id="mn">Menu</button>';
$('#pb').onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.i)tgt=+b.dataset.i;else if(b.id=='gd'){guide^=1;b.classList.toggle('on')}else if(b.id=='mn')menu()};
$('#b1').onclick=()=>newGame('play');$('#b2').onclick=()=>newGame('prac');
$('#im').onclick=()=>{camOff();$('#ic').textContent='Webcam (pinch to draw)'};
$('#ic').onclick=()=>src=='cam'?(camOff(),$('#ic').textContent='Webcam (pinch to draw)'):camOn();
addEventListener('pagehide',camOff);$('#cal').onclick=()=>calStart();$('#gb').onclick=()=>grim(0);$('#vol').oninput=e=>{au();mg.gain.value=muted?0:e.target.value/100};$('#gr').onclick=grimClick;
menu();requestAnimationFrame(loop);
