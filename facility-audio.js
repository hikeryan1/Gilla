// Original non-musical sound effects: ventilation, contact footsteps, metal
// creaks, door motors. Everything is synthesized locally and opt-in.
export function createFacilityAudio(){
 let ctx=null,master=null,amb=null,enabled=false,stepDistance=0,side=1,nextNoise=12,clock=0,hunterStep=0,buffers={};
 function noiseBuffer(seconds,kind){
  const b=ctx.createBuffer(1,Math.ceil(seconds*ctx.sampleRate),ctx.sampleRate),a=b.getChannelData(0);let smooth=0;
  for(let i=0;i<a.length;i++){
   const t=i/ctx.sampleRate,r=Math.random()*2-1;smooth=smooth*.88+r*.12;
   if(kind==='hum')a[i]=smooth*.55;
   else if(kind==='step')a[i]=(smooth*.75+r*.13+Math.sin(t*168*Math.PI)*.23)*Math.exp(-t*28);
   else if(kind==='metal')a[i]=(smooth*.36+Math.sin(t*2*Math.PI*(322-t*38))*.12+Math.sin(t*2*Math.PI*83)*.22)*Math.exp(-t*5);
   else if(kind==='motor')a[i]=(smooth*.5+Math.sin(t*2*Math.PI*(60+t*18))*.15)*Math.sin(Math.PI*t/seconds)**.7;
  }return b;
 }
 async function setEnabled(on){
  enabled=!!on;
  if(!ctx&&on){
   const AC=window.AudioContext||window.webkitAudioContext;if(!AC)throw Error('Audio unavailable');ctx=new AC();master=ctx.createGain();master.gain.value=0;master.connect(ctx.destination);
   buffers={hum:noiseBuffer(3,'hum'),step:noiseBuffer(.24,'step'),metal:noiseBuffer(.8,'metal'),motor:noiseBuffer(.75,'motor')};
   const s=ctx.createBufferSource();s.buffer=buffers.hum;s.loop=true;amb=ctx.createGain();amb.gain.value=.48;const filter=ctx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=380;s.connect(filter).connect(amb).connect(master);s.start();
  }
  if(ctx){if(on)await ctx.resume();master.gain.setTargetAtTime(on?.24:0,ctx.currentTime,.16);}
 }
 function sound(kind,volume=.5,pan=0,rate=1){
  if(!ctx||!enabled||ctx.state!=='running')return;
  const s=ctx.createBufferSource();s.buffer=buffers[kind];s.playbackRate.value=rate;const g=ctx.createGain();g.gain.value=volume;
  s.connect(g);if(ctx.createStereoPanner){const p=ctx.createStereoPanner();p.pan.value=Math.max(-1,Math.min(1,pan));g.connect(p).connect(master);}else g.connect(master);s.start();
 }
 function update(dt,distance,p,layout){
  if(!enabled)return;clock+=dt;stepDistance+=distance;
  const stride=p.crouched?.43:.66;
  if(stepDistance>=stride){stepDistance%=stride;side*=-1;sound('step',p.crouched?.38:.85,side*.22,.91+Math.random()*.17);}
  if(clock>=nextNoise){
   nextNoise=clock+11+Math.random()*14;
   const c=layout.cells.filter(c=>Math.hypot(c.x-p.x,c.z-p.z)>6&&Math.hypot(c.x-p.x,c.z-p.z)<18);
   if(c.length){const at=c[Math.floor(Math.random()*c.length)],dx=at.x-p.x,dz=at.z-p.z,n=Math.hypot(dx,dz),pan=(dx*Math.cos(p.yaw)-dz*Math.sin(p.yaw))/n;
    sound(Math.random()<.65?'metal':'step',.55*Math.max(.15,1-n/23),pan,.68+Math.random()*.33);}
  }
  if(amb&&ctx)amb.gain.setTargetAtTime(layout.power.mode==='emergency'?.14:.48,ctx.currentTime,.5);
 }
 function hunter(dt,p,h,level){
  if(!enabled||!h||h.level!==level||h.moving<.25)return;
  const dx=h.x-p.x,dz=h.z-p.z,n=Math.max(.3,Math.hypot(dx,dz));if(n>18){hunterStep=0;return;}
  hunterStep+=dt*h.moving;if(hunterStep>.85){hunterStep%=.85;const pan=(dx*Math.cos(p.yaw)-dz*Math.sin(p.yaw))/n;
   sound('step',Math.min(1.35,4.5/(n+2)),pan,.62);if(h.state==='chase'&&n<7)sound('metal',.14,pan,.65);}
 }
 function visibility(hidden){if(ctx){if(hidden)ctx.suspend();else if(enabled)ctx.resume();}}
 return {setEnabled,update,hunter,visibility,signal:()=>sound('metal',.38,0,.83),decoy:()=>sound('metal',.57,0,1.5),door:()=>sound('motor',.65),lift:()=>sound('motor',.8,0,.7),power:()=>sound('metal',.55,0,.6)};
}
