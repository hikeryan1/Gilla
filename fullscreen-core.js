// Native fullscreen where supported; otherwise fill the available browser viewport.
export function attachGameFullscreen({doc=globalThis.document,win=globalThis.window,panel,button,onResize=()=>{}}){
 let active=false,nativeEntered=false,generation=0;
 const current=()=>doc.fullscreenElement||doc.webkitFullscreenElement||null;
 function setActive(value){
  active=value;
  doc.body.classList.toggle('play-view',value);
  button.textContent=value?'Exit full screen':'Full screen';
  button.setAttribute('aria-pressed',String(value));
  button.setAttribute('aria-label',value?'Exit full screen':'Enter full screen');
  onResize();
  win.requestAnimationFrame?.(onResize);
 }
 async function exit(){
  generation++;
  const exitMethod=doc.exitFullscreen||doc.webkitExitFullscreen;
  if(current()===panel&&exitMethod){try{await exitMethod.call(doc);}catch{}}
  nativeEntered=false;setActive(false);
 }
 async function toggle(){
  if(active){await exit();return;}
  const id=++generation;setActive(true);
  // Called directly by the click handler: browsers require a user gesture.
  const req=panel.requestFullscreen||panel.webkitRequestFullscreen;
  if(req){
   try{
    await req.call(panel);
    if(id!==generation){if(current()===panel)await exit();return;}
    nativeEntered=current()===panel;
   }catch{ /* Keep the viewport fallback active. */ }
  }
 }
 function changed(){
  if(current()===panel){nativeEntered=true;setActive(true);}
  else if(nativeEntered){nativeEntered=false;generation++;setActive(false);}
 }
 function key(e){if(e.key==='Escape'&&active&&!current()){e.preventDefault();void exit();}}
 button.addEventListener('click',()=>void toggle());
 doc.addEventListener('fullscreenchange',changed);
 doc.addEventListener('webkitfullscreenchange',changed);
 win.addEventListener('keydown',key);
 setActive(false);
 return {toggle,exit,isActive:()=>active};
}
