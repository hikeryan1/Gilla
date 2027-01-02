// Single-mode survival lobby with visible asset readiness.
const $=id=>document.getElementById(id);
const lobby=$('lobby'),startButton=$('survival-start'),loadingText=$('lobby-loading'),retry=$('lobby-retry');
const hud=document.createElement('div');hud.className='lobby-hud';
const back=document.createElement('button');back.type='button';back.textContent='Lobby';
const clockText=document.createElement('span');clockText.style.marginLeft='8px';
hud.append(back,clockText);$('room-view').appendChild(hud);

let playing=false,time=0,last=performance.now(),best=0,loadBegan=performance.now();
try{best=Math.max(0,Number(localStorage.getItem('gilla-best'))||0);}catch{}
const format=s=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');
const setText=(el,text)=>{if(el.textContent!==text)el.textContent=text;};
function readiness(){
 const room=$('room-load'),assets=$('actor-status')?.textContent??'';
 const roomReady=room?.hidden===true;
 const ready=roomReady&&/Monster:\s*loaded/i.test(assets)&&/Player:\s*(loaded|fallback)/i.test(assets);
 const failed=/Monster:\s*unavailable/i.test(assets)||/could not start/i.test(room?.textContent??'');
 if(ready)return {ready:true,failed:false,message:'Ready to play'};
 if(failed)return {ready:false,failed:true,message:roomReady?'The monster could not load. Retry loading.':(room?.textContent||'The game could not start. Retry loading.')};
 const message=roomReady?(assets||'Loading character models…'):(room?.textContent||'Loading game files…');
 return {ready:false,failed:false,message};
}
function showReadiness(now=performance.now()){
 const status=readiness();
 startButton.disabled=!status.ready;
 const slow=!status.failed&&!status.ready&&now-loadBegan>18000;
 setText(loadingText,status.message+(slow?' · Still loading, please wait or retry.':''));
 retry.hidden=status.ready;
 return status.ready;
}
function monster(on){const box=$('hunter-enabled');if(!box)return;box.checked=on;box.disabled=true;box.dispatchEvent(new Event('change'));}
function open(){playing=false;monster(false);lobby.hidden=false;hud.hidden=true;clockText.textContent='';$('lobby-best').textContent=best?'Best survival: '+format(best):'';showReadiness();}
function start(){if(playing||!showReadiness())return;time=0;last=performance.now();$('room-reset')?.click();monster(true);playing=true;hud.hidden=false;lobby.hidden=true;}
startButton.onclick=start;
back.onclick=open;
$('room-reset')?.addEventListener('click',()=>{time=0;last=performance.now();});
function tick(now){
 const dt=Math.max(0,Math.min(.25,(now-last)/1000));last=now;
 if(playing){
  const caught=$('hunter-caught')?.hidden===false,ready=readiness().ready;
  if(ready&&!caught&&!document.hidden)time+=dt;
  if(time>best){best=time;try{localStorage.setItem('gilla-best',best);}catch{}}
  setText(clockText,ready?'Survived '+format(time):'Loading the monster…');
 }else showReadiness(now);
 requestAnimationFrame(tick);
}
open();requestAnimationFrame(tick);
