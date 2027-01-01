import {ambientLevels} from './halls-atmosphere-core.js';
// Original procedural room tone and mechanical settling sounds. No music,
// recordings, footsteps or creature effects. Explicit user audio opt-in.
export function createHallsAudio(button){
 let ctx=null,master=null,humGain=null,buzzGain=null,airGain=null,noise=null,last=0,nextCreak=0,enabled=false,sequence=0;
 const level=(value=0)=>{const g=ctx.createGain();g.gain.value=value;return g;};
 const filter=(type,freq,q=.7)=>{const f=ctx.createBiquadFilter();f.type=type;f.frequency.value=freq;f.Q.value=q;return f;};
 const smooth=(node,value,tau=.15)=>node.gain.setTargetAtTime(value,ctx.currentTime,tau);
 function build(){
  const AC=window.AudioContext||window.webkitAudioContext;if(!AC)throw Error('Sound unavailable');
  ctx=new AC();master=level();master.connect(ctx.destination);
  noise=ctx.createBuffer(1,Math.round(ctx.sampleRate*4),ctx.sampleRate);
  const data=noise.getChannelData(0);let seed=18473,prev=0;
  for(let i=0;i<data.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;prev=.83*prev+.17*(seed/2147483648-1);data[i]=prev;}
  const air=ctx.createBufferSource();air.buffer=noise;air.loop=true;airGain=level();air.connect(filter('lowpass',360)).connect(airGain).connect(master);air.start();
  const hum=ctx.createOscillator();hum.type='sine';hum.frequency.value=60;humGain=level();hum.connect(humGain).connect(master);hum.start();
  const buzz=ctx.createOscillator();buzz.type='triangle';buzz.frequency.value=120;buzzGain=level();buzz.connect(filter('lowpass',380)).connect(buzzGain).connect(master);buzz.start();
 }
 function mute(){if(ctx&&master)smooth(master,0,.09);}
 function stop(){enabled=false;mute();button.textContent='Enable sound';button.setAttribute('aria-pressed','false');}
 button.onclick=async()=>{
  if(enabled){stop();return;}
  try{if(!ctx)build();await ctx.resume();enabled=true;last=-1;nextCreak=ctx.currentTime+8;button.textContent='Mute sound';button.setAttribute('aria-pressed','true');}
  catch{stop();button.textContent='Sound unavailable';}
 };
 function creak(pan){
  const t=ctx.currentTime,src=ctx.createBufferSource(),band=filter('bandpass',430,4),g=level();
  src.buffer=noise;band.frequency.setValueAtTime(430,t);band.frequency.exponentialRampToValueAtTime(160,t+1.15);
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.075,t+.32);g.gain.exponentialRampToValueAtTime(.0001,t+1.35);
  src.connect(band).connect(g);
  if(ctx.createStereoPanner){const p=ctx.createStereoPanner();p.pan.value=pan;g.connect(p).connect(master);}else g.connect(master);
  src.start(t,sequence%2,1.4);
 }
 function update({active=true,distance=12,light=.8,pan=0}={}){
  if(!ctx||!enabled)return;
  if(!active){mute();return;}
  const t=ctx.currentTime;
  if(t-last>=.10){last=t;const a=ambientLevels({distance,light,active});smooth(master,a.master);smooth(humGain,a.hum);smooth(buzzGain,a.buzz);smooth(airGain,a.air);}
  if(t>=nextCreak){sequence++;creak(pan*.6+(sequence%2?-.18:.18));nextCreak=t+11+(sequence*7%13);}
 }
 document.addEventListener('visibilitychange',()=>{if(document.hidden)mute();});window.addEventListener('pagehide',mute);
 return {update,stop};
}
