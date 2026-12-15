'use strict';
const D=window.GAME_DATA, $=id=>document.getElementById(id);
const keys=['A','S','K','L'], colors=['#ef8cb0','#e8bc84','#b79af2','#68d1c5'], names=['Pecho','Hombros','Cadera','Giro'];
const levelNames=['Fácil','Normal','Difícil','Extremo'], storeKey='raqs_luluu_v1';
let saved={};try{saved=JSON.parse(localStorage.getItem(storeKey)||'{}')||{}}catch{}
if(typeof saved!=='object'||Array.isArray(saved))saved={};
function persist(){try{localStorage.setItem(storeKey,JSON.stringify(saved))}catch{}}
function unlocked(){return [1,2,3].every(n=>saved[n]?.passed)}
const music=new Audio(), voice=new Audio();music.preload='auto';voice.preload='auto';
let muted=false, currentScreen='menu', mode='menu', runId=0, game=null, clip=null, resultTimer=0, pausedFrom='', pausedAt=0, introStart=0, loadingError=false, introClipStarted=false;
const held=new Set(), cache=new Map();let lastFrame=null, reactionUntil=0, lastVoice=0;
let raf=0;
function url(s){return s.split('/').map(encodeURIComponent).join('/')}
function asset(n){return url('IMAGENES/'+n+'.webp')}
// Mix: measured source loudness is ~-8 LUFS for 1/3/4 and -20 for 2.
const musicGains={'MUSICA/NIVEL_001.mp3':.22,'MUSICA/NIVEL_002.mp3':.84,'MUSICA/NIVEL_003.mp3':.21,'MUSICA/NIVEL_004.mp3':.20,'MUSICA/MENU.mp3':.84,'MUSICA/PREPARARSE PARA NIVEL.mp3':.92};
const speechGroups={
 correct:['ACIERTO_001','ACIERTO_002','ACIERTO_003','ACIERTO_004'],
 error:['ERROR_001','ERROR_002','ERROR_003'],
 combo:['COMBO_001','COMBO_002','COMBO_003','COMBO_004'],
 rhythm:['DUM TEK TEK','DUM TEK TEK CORTO'],
 victory:['GANAR_001','GANAR_002'],
 defeat:['DERROTA_001','DERROTA_002','DERROTA_003']
};
const speechBags={},speechLast={};
let musicGain=.84,voiceActive=false,pendingVoice=null,voiceSerial=0,mixAt=performance.now();
function mixTarget(){return muted?0:musicGain*(voiceActive?.25:1)}
function updateMix(ms){const dt=Math.min(100,Math.max(0,ms-mixAt));mixAt=ms;const target=mixTarget(),tau=target<music.volume?45:180;music.volume=Math.max(0,Math.min(1, music.volume+(target-music.volume)*(1-Math.exp(-dt/tau))))}
function playMusic(path,loop=false){music.pause();music.src=url(path);music.loop=loop;musicGain=musicGains[path]??.80;music.volume=mixTarget();return music.play()}
function stopVoice(){voiceSerial++;pendingVoice=null;voiceActive=false;voice.pause();voice.removeAttribute('src');music.volume=mixTarget()}
function voiceDone(){voiceActive=false;const next=pendingVoice;pendingVoice=null;if(next&&next.run===runId&&mode==='playing')speak(next.name,true)}
voice.addEventListener('ended',voiceDone);
voice.addEventListener('error',voiceDone);
function canSpeak(){return !muted&&!voiceActive&&mode!=='paused'&&performance.now()-lastVoice>1050}
function speak(n,force=false){
 if(muted||mode==='paused'||(!force&&!canSpeak()))return false;
 const id=++voiceSerial;voice.pause();voiceActive=true;voice.src=url('VOZ/'+n+'.mp3');voice.volume=1;lastVoice=performance.now();
 voice.play().catch(()=>{if(id===voiceSerial)voiceDone()});return true
}
function pickSpeech(group){
 if(!speechBags[group]?.length){
  const a=[...speechGroups[group]];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}
  if(a.length>1&&a[a.length-1]===speechLast[group]){[a[0],a[a.length-1]]=[a[a.length-1],a[0]]}speechBags[group]=a
 }
 const n=speechBags[group].pop();speechLast[group]=n;return n
}
function speakGroup(group,priority=false){
 if(muted||mode==='paused')return false;
 if(priority&&voiceActive){pendingVoice={name:pickSpeech(group),run:runId};return true}
 if(!priority&&!canSpeak())return false;
 return speak(pickSpeech(group),priority)
}
function menuMusic(){if(music.src.endsWith('/MUSICA/MENU.mp3')&&!music.paused)return;playMusic('MUSICA/MENU.mp3',true).catch(()=>{})}
function screen(id){for(const el of document.querySelectorAll('.screen'))el.classList.toggle('active',el.id===id);currentScreen=id}
function home(){runId++;mode='menu';game=null;clip=null;held.clear();stopVoice();music.pause();$('overlay').hidden=true;$('result').hidden=true;screen('menu');menuMusic()}
function choose(){runId++;mode='select';held.clear();stopVoice();music.pause();game=null;clip=null;screen('select');renderLevels();menuMusic()}
function renderLevels(){
 const root=$('levelCards');root.replaceChildren();
 for(let i=0;i<4;i++){const l=D.levels[i], b=document.createElement('button');b.className='level-card';b.disabled=i===3&&!unlocked();
 const thumb=document.createElement('span');thumb.className='thumb';thumb.style.backgroundImage='url("'+url(l.bg)+'")';
 const info=document.createElement('span');info.className='info';const score=saved[i+1]?.best;
 const sub=document.createElement('small');sub.textContent=['Aprende los pasos','Sigue el ritmo','Domina la danza','Máxima precisión'][i];
 const rec=document.createElement('span');rec.className='record';rec.textContent=b.disabled?'🔒 Bloqueado':saved[i+1]?.passed?'✓ Superado · '+score+' pts':score?'Récord: '+score+' pts':'Sin récord';
 const title=document.createElement('strong');title.textContent=levelNames[i];const num=document.createElement('span');num.className='level-num';num.textContent='NIVEL 0'+(i+1);
 info.append(num,title,sub,rec);b.append(thumb,info);b.onclick=()=>startLevel(i);root.append(b)}
}
function setMute(){muted=!muted;music.muted=muted;voice.muted=muted;if(muted)stopVoice();else music.volume=mixTarget();$('muteBtn').textContent=muted?'♪̸':'♪';$('menuSound').textContent=muted?'♪ Activar música':'♪ Música';if(!muted&&mode==='menu')menuMusic()}
$('start').onclick=()=>{choose();speak('BIENVENIDA',true)};
$('menuSound').onclick=()=>{if(music.paused&&!muted){menuMusic();return}setMute()};
$('muteBtn').onclick=setMute;$('creditsBtn').onclick=()=>{screen('credits');menuMusic()};document.querySelectorAll('[data-home]').forEach(b=>b.onclick=home);
for(const id of ['helpBtn','rulesBtn'])$(id).onclick=()=>$('help').showModal();$('closeHelp').onclick=()=>$('help').close();
$('resetBtn').onclick=()=>{if(confirm('¿Borrar todos los récords y niveles desbloqueados de este navegador?')){saved={};persist();renderLevels()}};
$('retry').onclick=()=>{if(game)startLevel(game.index)};$('next').onclick=choose;
keys.forEach((k,i)=>{const b=document.createElement('button');b.className='key';b.style.setProperty('--key',colors[i]);b.dataset.key=k;b.innerHTML=k+'<small>'+names[i]+'</small>';b.setAttribute('aria-label',k+' '+names[i]);
 b.addEventListener('pointerdown',e=>{e.preventDefault();b.setPointerCapture(e.pointerId);down(k)});
 for(const e of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(e,()=>up(k));$('keys').append(b)});
function keyVisual(){for(const b of $('keys').children)b.classList.toggle('pressed',held.has(b.dataset.key))}
function fetchFrame(path){let e=cache.get(path);if(e){e.used=performance.now();return e}
 const im=new Image();e={im,ready:false,used:performance.now(),promise:null};cache.set(path,e);
 e.promise=new Promise(resolve=>{im.onload=()=>{e.ready=true;resolve(true)};im.onerror=()=>resolve(false);im.src=url(path)});
 return e
}
function prime(anim,first=0,count=24){const a=D.anim[anim];if(!a)return [];return a.slice(first,first+count).map(p=>fetchFrame(p).promise)}
function cleanCache(){if(cache.size<72)return;const now=performance.now();for(const [k,e] of cache){if(now-e.used>6500&&cache.size>60)cache.delete(k)}}
const dc=$('dancer').getContext('2d'), nc=$('notes').getContext('2d');
function drawFrame(anim,frame){const a=D.anim[anim];if(!a||!a.length)return;frame=Math.max(0,Math.min(a.length-1,frame));let e=fetchFrame(a[frame]);
 if(frame%5===0)prime(anim,frame,22);
 if(e.ready){lastFrame=e.im;dc.clearRect(0,0,900,1200);const w=e.im.naturalWidth,h=e.im.naturalHeight,s=Math.min(900/w,1200/h);dc.drawImage(e.im,(900-w*s)/2,1200-h*s,w*s,h*s)}
 else if(!lastFrame){dc.clearRect(0,0,900,1200)}
}
function setClip(anim,start,dur=null,loop=false){clip={anim,start,dur:dur??D.anim[anim].length/24,loop};prime(anim,0,24)}
function drawDancer(t){if(clip){const elapsed=Math.max(0,t-clip.start);const a=D.anim[clip.anim];let frame=Math.floor(elapsed*24);
 if(elapsed>=clip.dur){if(mode==='result'){drawFrame(clip.anim,a.length-1);return}clip=null;drawFrame('REPOSO_DANZA',0);return}
 if(clip.loop)frame%=a.length;drawFrame(clip.anim,frame);return}
 if((mode==='intro'&&!introClipStarted)||mode==='loading')drawFrame('REPOSO_ESPERA',Math.floor(performance.now()/1000*24)%D.anim.REPOSO_ESPERA.length);
 else drawFrame('REPOSO_DANZA',0)
}
function overlay(title,text,actions){$('overlayTitle').textContent=title;$('overlayText').textContent=text;const el=$('overlayActions');el.replaceChildren();for(const [label,fn] of actions){const b=document.createElement('button');b.textContent=label;b.onclick=fn;el.append(b)}$('overlay').hidden=false}
// Keep the percussion timestamps fixed, but change the dance vocabulary on
// every new run. Tap variants share the same duration; sustained variants
// must fit inside the original reserved duration. No notes are added at
// arbitrary times and no two dance clips can overlap.
function randomizeSequence(notes){
 let lastKey='',run=0,lastAnim='';
 const draw=a=>a[Math.floor(Math.random()*a.length)];
 const taps={A:['PECHO_01','PECHO_02','PECHO_03'],S:['HOMBROS_01'],K:['CADERA_01','CADERA_02','CADERA_03']};
 const round=x=>Math.round(x*1000)/1000;
 return notes.map(source=>{
  const n={...source};
  if(n.combo){n.key=draw(keys);n.fallback=randomizeSequence(n.fallback)}
  else if(n.hold){
   const choices=[];
   for(const [key,anim] of [['A','PECHO_SHIMMY'],['K','CADERA_SHIMMY'],['L','GIRO']]){
    const cycle=D.anim[anim].length/24;
    for(let k=1;k<=(key==='L'?1:4);k++){
     const hold=round(cycle*k);
     if(hold<=n.hold+.001&&hold>=n.hold*.77)choices.push({key,anim,hold})
    }
   }
   const alt=choices.filter(c=>run<2||c.key!==lastKey);
   if(alt.length||choices.length)Object.assign(n,draw(alt.length?alt:choices))
  }else{
   const weights=['A','A','A','A','K','K','K','K','S','S'];
   const eligible=weights.filter(k=>run<2||k!==lastKey);
   n.key=draw(eligible);const variants=taps[n.key].filter(a=>a!==lastAnim);n.anim=draw(variants.length?variants:taps[n.key])
  }
  run=n.key===lastKey?run+1:1;lastKey=n.key;lastAnim=n.anim;return n
 })
}
function initNote(n){return {...n,status:'pending',resolved:!n.combo}}
async function startLevel(index){
 if(index===3&&!unlocked())return;const id=++runId;stopVoice();held.clear();keyVisual();clip=null;lastFrame=null;loadingError=false;$('result').hidden=true;$('countdown').hidden=true;
 const l=D.levels[index];game={index,l,notes:randomizeSequence(l.notes).map(initNote),score:0,earned:0,judged:0,streak:0,bestStreak:0,hold:null,queued:null,comboCount:0,comboTotal:l.notes.filter(n=>n.combo).length,correctSinceVoice:0,errorSinceVoice:0,nextRhythmAt:15+Math.random()*4,rhythmCalls:0,lastResult:'PREPÁRATE',errorStreak:0,started:false};
 mode='loading';screen('game');$('background').style.backgroundImage='url("'+url(l.bg)+'")';$('levelLabel').textContent='NIVEL 0'+(index+1);$('levelName').textContent=levelNames[index];$('judgment').textContent='PREPÁRATE';$('comboStatus').textContent='COMBOS 0/'+game.comboTotal;$('reaction').classList.remove('show');updateHud(0);
 music.pause(); // Only local assets; playback begins on completion of the intro.
 overlay('Preparando el escenario','Cargando los primeros movimientos…',[['Volver',choose]]);
 const initial=['REPOSO_DANZA','REPOSO_ESPERA','INICIO DANZA', ...new Set(game.notes.slice(0,5).map(n=>n.anim))];
 const tasks=initial.flatMap(n=>prime(n,0,n==='INICIO DANZA'?50:24));
 const results=await Promise.all(tasks);
 if(id!==runId)return;
 if(results.some(x=>!x)){overlay('Faltan archivos','Extrae todo el ZIP en la misma carpeta y vuelve a intentarlo.',[['Reintentar',()=>startLevel(index)],['Niveles',choose]]);return}
 $('overlay').hidden=true;mode='intro';introStart=performance.now()/1000;introClipStarted=false;clip=null;
 playMusic('MUSICA/PREPARARSE PARA NIVEL.mp3').catch(()=>{});speak('HORA DE BAILAR',true);
}
function beginSong(){
 if(mode!=='intro')return;mode='starting';$('countdown').hidden=true;clip=null;
 const id=runId;
 playMusic(game.l.audio).then(()=>{if(id!==runId)return;mode='playing';game.started=true;$('overlay').hidden=true})
 .catch(()=>{if(id!==runId)return;mode='blocked';overlay('¡Lista para bailar!','Tu navegador necesita un toque para reproducir la música.',[['Iniciar música',()=>{mode='intro';beginSong()}],['Niveles',choose]])})
}
function clock(){return music.currentTime||0}
function scoreAccuracy(){return game?.judged?game.earned/game.judged:1}
function updateHud(t){if(!game)return;const g=game;$('score').textContent=String(g.score).padStart(6,'0');$('accuracy').textContent=Math.round(scoreAccuracy()*100)+'%';$('streak').textContent='Racha × '+g.streak;$('comboStatus').textContent='COMBOS '+g.comboCount+'/'+g.comboTotal;$('songProgress').style.width=Math.min(100,100*t/g.l.duration)+'%';$('timeLabel').textContent=fmt(t)+' / '+fmt(g.l.duration)}
function fmt(t){const n=Math.max(0,Math.floor(t));return Math.floor(n/60)+':'+String(n%60).padStart(2,'0')}
function react(good,text){const f=good?'IMAGEN LUULUU VA BIEN':'IMAGEN LUULUU VA MAL';$('reactionFace').src=asset(f);$('reactionText').src=asset(text);const r=$('reaction');r.classList.remove('show');void r.offsetWidth;r.classList.add('show');reactionUntil=performance.now()+2800}
function judge(n,val,label){
 if(n.status==='done'||n.status==='miss')return; n.status=val?'done':'miss';game.judged++;game.earned+=val;game.score+=Math.round(val*(n.combo?500:100));
 if(val){
  game.errorStreak=0;game.errorSinceVoice=0;game.streak++;game.correctSinceVoice++;game.bestStreak=Math.max(game.bestStreak,game.streak);
  if(n.combo){game.comboCount++;react(true,'EXTRAORDINARIO');if(!voiceActive)speak('FELIZ');game.correctSinceVoice=0}
  else if(game.correctSinceVoice>=3||(game.streak===1&&game.judged>1)){
   if(speakGroup('correct')){react(true,game.streak%6===0?'EXCELENTE':'MUY BIEN');game.correctSinceVoice=0}
  }
 }else{
  game.streak=0;game.correctSinceVoice=0;game.errorStreak++;game.errorSinceVoice++;
  if(game.errorStreak===1||game.errorSinceVoice>=2){
   if(speakGroup('error')){react(false,game.errorStreak>=4?'ERROR 2':'ERROR');game.errorSinceVoice=0}
   else if(game.errorStreak===1)react(false,'ERROR')
  }
 }
 $('judgment').textContent=label;$('judgment').style.color=val?'#fbd68f':'#ff91a7';updateHud(clock())
}
function resolveCombos(t){const g=game;for(let i=0;i<g.notes.length;i++){
 const n=g.notes[i];if(n.combo&&!n.resolved&&t>=n.t-g.l.travel-.1){
  // Only completed notes are used; the decision is fixed before the cue enters the lane.
  if(g.judged>0&&scoreAccuracy()>=g.l.comboAt){n.resolved=true;prime(n.anim,0,32)}
  else{g.notes.splice(i,1,...n.fallback.map(initNote));i--}
 }
}}
// Accept early key presses without overlapping dance clips. The next clip
// is buffered until its musical target and until the previous clip ends.
function launchNote(n,val,t){
 const g=game;
 if(n.hold){
  if(!held.has(n.key)){judge(n,0,'SUELTA DEMASIADO PRONTO');return}
  n.status='holding';g.hold={n,end:t+n.hold,val};
  setClip(n.anim,t,n.hold,n.anim.includes('SHIMMY'));
  $('judgment').textContent=n.combo?'¡COMBO! MANTÉN':'¡MANTÉN!';$('judgment').style.color='#ffe0a1';
  if(n.combo){react(true,'COMBO');speakGroup('combo',true)}
 }else{setClip(n.anim,t);judge(n,val,val===1?'¡PERFECTO!':'¡MUY BIEN!')}
}
function runQueued(t){
 const g=game,q=g.queued;if(!q)return;
 if(g.hold||t+0.001<q.n.t||(clip&&t+0.001<clip.start+clip.dur))return;
 g.queued=null;launchNote(q.n,q.val,t)
}
function down(k){
 if(!keys.includes(k)||held.has(k))return;held.add(k);keyVisual();if(mode!=='playing'||!game)return;
 const t=clock(),g=game;
 if(g.queued||g.hold)return;
 const n=g.notes.find(n=>n.status==='pending'&&n.resolved&&Math.abs(n.t-t)<=g.l.window&&n.key===k);
 if(!n)return;
 const err=Math.abs(n.t-t)/g.l.window;const val=err<=.52?1:err<=.82?.85:.70;
 n.status='queued';g.queued={n,val};prime(n.anim,0,24);runQueued(t);
}
function up(k){held.delete(k);keyVisual();if(mode!=='playing'||!game)return;
 if(game.queued?.n.key===k&&game.queued.n.hold){const q=game.queued;game.queued=null;judge(q.n,0,'SUELTA DEMASIADO PRONTO');return}
 if(!game.hold||game.hold.n.key!==k)return;
 const h=game.hold,t=clock();game.hold=null;
 if(t>=h.end-Math.min(.085,game.l.window*.45))judge(h.n,h.val,h.n.combo?'¡COMBO LOGRADO!':'¡PERFECTO!');
 else judge(h.n,0,'SUELTA DEMASIADO PRONTO');
 // Finish the visual clip at the natural pose even after a failed sustain.
}
document.addEventListener('keydown',e=>{const k=e.key.toUpperCase();if(mode==='playing'&&keys.includes(k)){e.preventDefault();if(!e.repeat)down(k)}else if((mode==='playing'||mode==='paused')&&e.key==='Escape'){e.preventDefault();togglePause()}});
document.addEventListener('keyup',e=>{if(keys.includes(e.key.toUpperCase()))up(e.key.toUpperCase())});
function togglePause(){
 if(mode==='playing'){
  mode='paused';pausedFrom='playing';pausedAt=clock();music.pause();stopVoice();held.clear();keyVisual();
  if(game.hold){const h=game.hold;game.hold=null;judge(h.n,0,'NOTA INTERRUMPIDA')}
  if(game.queued?.n.hold){const q=game.queued;game.queued=null;judge(q.n,0,'NOTA INTERRUMPIDA')}
  overlay('Pausa','Respira un momento. Lulúu te espera.',[['Continuar',togglePause],['Reiniciar',()=>startLevel(game.index)],['Niveles',choose]]);
 }else if(mode==='paused'){music.play().then(()=>{mode='playing';$('overlay').hidden=true}).catch(()=>{})}
}
$('pauseBtn').onclick=()=>{if(mode==='playing'||mode==='paused')togglePause();else if(mode==='intro'||mode==='loading')choose()};
document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode==='playing')togglePause()});window.addEventListener('blur',()=>{if(mode==='playing')togglePause()});
function gameUpdate(t){
 resolveCombos(t);
 if(game.hold&&t>=game.hold.end){const h=game.hold;game.hold=null;judge(h.n,held.has(h.n.key)?h.val:0,held.has(h.n.key)?(h.n.combo?'¡COMBO LOGRADO!':'¡PERFECTO!'):'ERROR')}
 runQueued(t);
 // Periodic spoken rhythm calls, alternating both recordings. The next call
 // waits for an available voice instead of talking over another phrase.
 if(game.rhythmCalls<3 && t>=game.nextRhythmAt && t<game.l.duration-5){
  const specialSoon=game.notes.some(n=>n.combo&&n.resolved&&n.status==='pending'&&n.t-t<5&&n.t>=t);
  if(!specialSoon&&speakGroup('rhythm')){game.rhythmCalls++;game.nextRhythmAt=t+30+Math.random()*6}
 }
 for(const n of game.notes){if(n.status==='pending'&&n.resolved&&t>n.t+game.l.window){judge(n,0,'FALLO');
  if(!clip&&!game.queued&&D.anim.ERRORES&&!game.notes.some(x=>x.status==='pending'&&x.t<t+D.anim.ERRORES.length/24+game.l.window+.1))setClip('ERRORES',t)}}
 const nearby=game.notes.filter(n=>n.status==='pending'&&n.resolved&&n.t-t<game.l.travel+1&&n.t>=t-.3);
 for(const n of nearby)prime(n.anim,0,Math.min(D.anim[n.anim].length,24));
 updateHud(t);
}
function rounded(ctx,x,y,w,h,r,fill){if(h<=0)return;ctx.beginPath();ctx.roundRect(x,y,w,h,Math.min(r,h/2,w/2));ctx.fillStyle=fill;ctx.fill()}
function drawNotes(t){
 const w=440,h=570,lane=110,hit=505,travel=game?.l.travel||2.5;nc.clearRect(0,0,w,h);
 for(let i=0;i<4;i++){
  const x=i*lane;rounded(nc,x+3,0,lane-6,h,7,'#140c1c');
  nc.fillStyle=colors[i]+'20';nc.fillRect(x+5,0,lane-10,hit);
  nc.fillStyle=colors[i]+'40';nc.fillRect(x+5,hit-12,lane-10,24);
  for(let j=1;j<=5;j++){nc.fillStyle='#ffffff0b';nc.fillRect(x+5,j*90,lane-10,1)}
  if(held.has(keys[i])){nc.fillStyle=colors[i]+'70';nc.fillRect(x+5,hit-12,lane-10,24)}
 }
 nc.save();nc.beginPath();nc.rect(0,0,w,hit+28);nc.clip();
 if(game)for(const n of game.notes){
  if(!n.resolved||n.status==='done'||n.status==='miss')continue;const dt=n.t-t;
  if(dt>travel+.1||dt<-.6&&!n.hold)continue;
  const i=keys.indexOf(n.key),x=i*lane+10,y=hit-(dt/travel)*hit, c=n.combo?'#ffd273':colors[i], width=lane-20;
  if(n.status==='holding'){const remain=Math.max(0,(game.hold?.end||t)-t);const top=hit-remain/travel*hit;rounded(nc,x,top,width,Math.max(8,hit-top),12,c+'94');rounded(nc,x,hit-15,width,29,8,c);nc.fillStyle='#2f1830';nc.font='bold 14px system-ui';nc.textAlign='center';nc.fillText('MANTÉN',x+width/2,hit+5);continue}
  if(n.hold){const top=y-n.hold/travel*hit;rounded(nc,x+10,top,width-20,Math.max(5,y-top),12,c+'95');nc.fillStyle='#ffffff80';nc.fillRect(x+width/2-2,Math.max(0,top),4,Math.max(0,y-Math.max(0,top)))}
  rounded(nc,x,y-15,width,30,7,c);nc.fillStyle='#301728';nc.textAlign='center';nc.font=n.combo?'bold 13px system-ui':'bold 19px system-ui';nc.fillText(n.combo?'COMBO '+n.key:n.key,x+width/2,y+6)
 }
 nc.restore();nc.strokeStyle='#ffe2a3';nc.lineWidth=3;nc.beginPath();nc.moveTo(3,hit);nc.lineTo(w-3,hit);nc.stroke();
 for(let i=0;i<4;i++){nc.fillStyle=colors[i];nc.textAlign='center';nc.font='600 17px system-ui';nc.fillText(keys[i],i*lane+lane/2,548)}
}
function finish(){
 if(mode!=='playing'||!game)return;const g=game;
 if(g.hold){let h=g.hold;g.hold=null;judge(h.n,0,'FALLO')}
 for(const n of g.notes){if((n.status==='pending'||n.status==='queued')&&n.resolved)judge(n,0,'FALLO')}
 const a=scoreAccuracy(),pass=a>=g.l.pass;mode='result';resultTimer=performance.now()/1000;held.clear();keyVisual();music.pause();stopVoice();setClip(pass?'VICTORIA':'DERROTA',0);const old=saved[g.index+1]||{};const previouslyUnlocked=unlocked();saved[g.index+1]={best:Math.max(old.best||0,g.score),passed:!!old.passed||pass};persist();
 $('resultArt').src=asset(pass?'LOGRADO':'INTENTA NUEVAMENTE');$('resultTitle').textContent=pass?'¡Nivel superado!':'¡Intenta de nuevo!';
 $('resultDetail').textContent=g.score+' puntos · '+Math.round(a*100)+'% precisión\nRacha máxima: '+g.bestStreak+' · Combos: '+g.comboCount+'/'+g.comboTotal+(!previouslyUnlocked&&unlocked()?'\n¡Nivel Extremo desbloqueado!':'');
 $('result').hidden=false;speakGroup(pass?'victory':'defeat',true)
}
music.addEventListener('ended',()=>{if(mode==='playing')finish()});
music.addEventListener('error',()=>{if(mode==='playing'||mode==='starting'){mode='blocked';overlay('No se pudo reproducir la música','Verifica que el archivo de audio esté junto al videojuego.',[['Reintentar',()=>startLevel(game.index)],['Niveles',choose]])}});
function tick(ms){
 raf=requestAnimationFrame(tick);updateMix(ms);if(currentScreen!=='game')return;
 if(reactionUntil<ms)$('reaction').classList.remove('show');
 if(mode==='intro'){
 const t=ms/1000-introStart;
 if(t<.7){clip=null;drawDancer(t)}
 else{if(!introClipStarted){introClipStarted=true;setClip('INICIO DANZA',.7)}drawDancer(t);$('countdown').hidden=false;$('countNumber').textContent=t<2.4?'3':t<3.4?'2':t<4.4?'1':'¡YA!'}
 drawNotes(0);
 if(t>=5.1)beginSong()
 }else if(mode==='playing'){
 const t=clock();gameUpdate(t);drawDancer(t);drawNotes(t);
 if(t>=game.l.duration+.25)finish()
 }else if(mode==='paused'){drawNotes(pausedAt);drawDancer(pausedAt)}
 else if(mode==='result'){drawDancer(ms/1000-resultTimer);drawNotes(game.l.duration)}
 else if(mode==='loading'){drawDancer(0);drawNotes(0)}
 if(Math.floor(ms/100)%15===0)cleanCache()
}
requestAnimationFrame(tick);
