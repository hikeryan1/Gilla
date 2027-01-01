// Optional original sound effects only: quiet ventilation and distant
// footfall-like pulses. No soundtrack, recordings or sudden loud effects.
export function createEscapeAudio(button){
 let context=null,master=null,ambient=null,noise=null,next=0,enabled=false;
 const stop=()=>{enabled=false;if(master&&context)master.gain.setTargetAtTime(0,context.currentTime,.09);button.textContent='Enable sound';button.setAttribute('aria-pressed','false');};
 button.onclick=async()=>{
  if(enabled){stop();return;}
  try{
   if(!context){
    const AC=window.AudioContext||window.webkitAudioContext;if(!AC)throw Error('Sound unavailable');
    context=new AC();master=context.createGain();master.gain.value=0;master.connect(context.destination);
    const rate=context.sampleRate,buffer=context.createBuffer(1,rate*2,rate),data=buffer.getChannelData(0);let last=0,seed=19273;
    for(let i=0;i<data.length;i++){seed=(seed*1664525+1013904223)>>>0;last=.94*last+.06*(seed/2147483648-1);data[i]=last;}
    noise=buffer;ambient=context.createBufferSource();ambient.buffer=buffer;ambient.loop=true;
    const filter=context.createBiquadFilter();filter.type='lowpass';filter.frequency.value=380;
    const level=context.createGain();level.gain.value=.065;ambient.connect(filter).connect(level).connect(master);ambient.start();
   }
   await context.resume();enabled=true;master.gain.setTargetAtTime(.60,context.currentTime,.15);button.textContent='Disable sound';button.setAttribute('aria-pressed','true');
  }catch{stop();button.textContent='Sound unavailable';}
 };
 function update(round,player,yaw,active){
  if(!enabled||!context)return;
  const now=context.currentTime;master.gain.setTargetAtTime(active?.60:0,now,.10);
  if(!active||round.phase!=='running'||now<next)return;
  const h=round.hunter,dx=h.pos.x-player.x,dz=h.pos.z-player.z,d=Math.hypot(dx,dz);
  if(d>12||h.speed<.3){next=now+.18;return;}
  const source=context.createBufferSource(),filter=context.createBiquadFilter(),level=context.createGain();source.buffer=noise;
  filter.type='lowpass';filter.frequency.value=160+Math.min(90,(12-d)*7);
  const amplitude=Math.max(.005,(1-d/12)*.12);level.gain.setValueAtTime(0,now);level.gain.linearRampToValueAtTime(amplitude,now+.018);level.gain.exponentialRampToValueAtTime(.0001,now+.20);
  source.connect(filter).connect(level);
  if(context.createStereoPanner){const pan=context.createStereoPanner();pan.pan.value=Math.max(-1,Math.min(1,(Math.cos(yaw)*dx-Math.sin(yaw)*dz)/Math.max(1,d)));level.connect(pan).connect(master);}else level.connect(master);
  source.start(now,0,.21);next=now+Math.max(.24,.7-h.speed*.07);
 }
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&context&&master)master.gain.setTargetAtTime(0,context.currentTime,.06);});
 return {update,stop};
}
