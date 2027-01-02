// Single-mode survival lobby.
const $=id=>document.getElementById(id);
const style=document.createElement('style');
style.textContent=`#lobby{position:fixed;inset:0;z-index:1000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:24px;overflow:auto;text-align:center;background:radial-gradient(circle,#3a351a,#0c0b06);color:#f3e9b0;font-family:system-ui,sans-serif}
#lobby[hidden]{display:none}#lobby h2{margin:0;font-size:2.2rem}#lobby button{width:min(340px,100%);padding:18px;border-radius:12px;border:2px solid #c9b85a;background:#1c1a0d;color:inherit;font-size:1.25rem;cursor:pointer}
#lobby small{display:block;font-size:.85rem;opacity:.75;margin-top:6px}
.lobby-hud{position:absolute;left:10px;top:48px;z-index:6;color:#fff;text-shadow:0 1px 3px #000;font:600 15px system-ui}
#warp-monster{display:none!important}`;
document.head.appendChild(style);
const lobby=document.createElement('div');lobby.id='lobby';
lobby.innerHTML=`<h2>The Yellow Halls</h2>
<button type="button" id="survival-start">Survive the Monster<small>Stay alive as long as you can.</small></button>
<div id="lobby-best"></div>`;
document.body.appendChild(lobby);
const hud=document.createElement('div');hud.className='lobby-hud';
const back=document.createElement('button');back.type='button';back.textContent='Lobby';
const clockText=document.createElement('span');clockText.style.marginLeft='8px';
hud.append(back,clockText);$('room-view').appendChild(hud);

let playing=false,time=0,last=performance.now(),best=0;
try{best=Math.max(0,Number(localStorage.getItem('gilla-best'))||0);}catch{}
const format=s=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');
function monster(on){const box=$('hunter-enabled');if(!box)return;box.checked=on;box.disabled=true;box.dispatchEvent(new Event('change'));}
function open(){playing=false;monster(false);lobby.hidden=false;hud.hidden=true;clockText.textContent='';$('lobby-best').textContent=best?'Best survival: '+format(best):'';}
function start(){if(playing)return;time=0;last=performance.now();$('room-reset')?.click();monster(true);playing=true;hud.hidden=false;lobby.hidden=true;}
$('survival-start').onclick=start;
back.onclick=open;
$('room-reset')?.addEventListener('click',()=>{time=0;last=performance.now();});
function tick(now){
 const dt=Math.max(0,Math.min(.25,(now-last)/1000));last=now;
 const ready=$('room-load')?.hidden!==false&&/Monster: loaded/.test($('actor-status')?.textContent??'Monster: loaded');
 if(playing){
  const caught=$('hunter-caught')?.hidden===false;
  if(ready&&!caught&&!document.hidden)time+=dt;
  if(time>best){best=time;try{localStorage.setItem('gilla-best',best);}catch{}}
  clockText.textContent=ready?'Survived '+format(time):'Loading the monster…';
 }
 requestAnimationFrame(tick);
}
open();requestAnimationFrame(tick);
