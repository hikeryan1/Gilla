const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));
export const ARENA={halfX:172,halfZ:228};
export const RAMPS=[
 {x:-77,z:48,w:13,len:27,h:5.2},
 {x:0,z:-16,w:15,len:30,h:6.8},
 {x:83,z:-60,w:13,len:23,h:4.4},
 {x:-70,z:-145,w:11,len:22,h:3.8},
];
export const BLOCKS=[
 {x:-139,z:-105,w:21,d:72,h:9,kind:'garage'},
 {x:139,z:72,w:21,d:66,h:11,kind:'garage'},
 {x:119,z:-157,w:38,d:22,h:8,kind:'containers'},
 {x:-123,z:159,w:35,d:18,h:7,kind:'containers'},
 {x:42,z:118,w:17,d:17,h:2.6,kind:'island'},
 {x:-38,z:-97,w:20,d:13,h:2.8,kind:'island'}
];
export function groundAt(x,z){
 for(let i=0;i<RAMPS.length;i++){const r=RAMPS[i],u=(r.z-z)/r.len;
 if(Math.abs(x-r.x)<=r.w*.5&&u>=0&&u<=1)return {height:r.h*u,slope:r.h/r.len,idx:i};}
 return {height:0,slope:0,idx:-1};
}
export function createCar(){return {x:0,z:182,y:0,yaw:0,vx:0,vz:0,vy:0,steer:0,pitch:0,air:false,ground:groundAt(0,182),boost:100,boosting:false,gear:1,manual:false,engine:true,drift:0,score:0,best:0,airTime:0,distance:0,impact:0,speed:0,forwardSpeed:0,slip:0};}
export function resetCar(c){const best=c.best,manual=c.manual;Object.assign(c,createCar(),{best,manual});}
export function shiftGear(c,n){c.gear=clamp(c.gear+n,1,6);}
export function stepCar(c,input={},dt=1/120){
 dt=clamp(dt,0,1/30);if(!dt)return c;
 const steer=clamp(input.steer||0,-1,1),throttle=clamp(input.gas||0,0,1),brake=clamp(input.brake||0,0,1),hand=!!input.handbrake;
 const fX=Math.sin(c.yaw),fZ=-Math.cos(c.yaw),rX=Math.cos(c.yaw),rZ=Math.sin(c.yaw);
 let forward=c.vx*fX+c.vz*fZ,side=c.vx*rX+c.vz*rZ,speed=Math.hypot(c.vx,c.vz);
 const nitro=!!input.boost&&c.boost>0.5&&throttle>.15&&c.engine&&!c.air;
 c.boosting=nitro;c.boost=clamp(c.boost+(nitro?-24:8)*dt,0,100);
 if(!c.manual)c.gear=clamp(Math.floor(Math.max(forward,0)/11)+1,1,6);
 const max=nitro?83:c.manual?Math.min(67,10+c.gear*10):67;
 c.steer+=(steer-c.steer)*(1-Math.exp(-dt*12));
 if(!c.air){
  let accel=c.engine?throttle*(12.8-6*Math.min(1,Math.max(0,forward)/max)):0;
  if(nitro)accel+=12;
  if(brake>.02){if(forward>1.2)accel-=brake*24;else if(throttle<.05)accel-=brake*6.0;}
  const drag=(.055+speed*.00115)*forward;
  forward+=(accel-drag)*dt;
  forward=clamp(forward,-10,max);
  const turn=c.steer*(hand?1.5:1.15)*Math.min(1,Math.abs(forward)/4)*Math.max(.27,1-speed/96)*Math.sign(forward);
  c.yaw=wrap(c.yaw+turn*dt);
  // Preserve momentum during steering, then apply lateral tire grip.
  const newF=Math.sin(c.yaw),newZ=-Math.cos(c.yaw),newR=Math.cos(c.yaw),newRZ=Math.sin(c.yaw);
  const vx=fX*forward+rX*side,vz=fZ*forward+rZ*side;
  forward=vx*newF+vz*newZ;
  side=(vx*newR+vz*newRZ)*Math.exp(-dt*(hand?.85:8.2));
  if(hand)forward*=Math.exp(-dt*.2);
  c.vx=newF*forward+newR*side;c.vz=newZ*forward+newRZ*side;
  c.slip=Math.atan2(Math.abs(side),Math.max(1,Math.abs(forward)));
 }else{c.vx*=Math.exp(-.025*dt);c.vz*=Math.exp(-.025*dt);c.yaw=wrap(c.yaw+steer*.16*dt);c.slip=0;}
 const px=c.x,pz=c.z;
 c.x+=c.vx*dt;c.z+=c.vz*dt;
 c.impact=Math.max(0,c.impact-dt*2);
 const bump=()=>{c.impact=Math.min(1,Math.hypot(c.vx,c.vz)/18);c.vx*=.25;c.vz*=.25;};
 const margin=2;
 if(Math.abs(c.x)>ARENA.halfX-margin){c.x=clamp(c.x,-ARENA.halfX+margin,ARENA.halfX-margin);bump();c.vx*=-.8;}
 if(Math.abs(c.z)>ARENA.halfZ-margin){c.z=clamp(c.z,-ARENA.halfZ+margin,ARENA.halfZ-margin);bump();c.vz*=-.8;}
 for(const b of BLOCKS){
  if(c.y>b.h+.3)continue;
  const dx=c.x-b.x,dz=c.z-b.z,wx=b.w/2+1.25,wz=b.d/2+1.25;
  if(Math.abs(dx)<wx&&Math.abs(dz)<wz){if(wx-Math.abs(dx)<wz-Math.abs(dz)){c.x=b.x+Math.sign(dx||px-b.x||1)*wx;bump();c.vx*=-.7;}else{c.z=b.z+Math.sign(dz||pz-b.z||1)*wz;bump();c.vz*=-.7;}}
 }
 const g=groundAt(c.x,c.z);
 if(!c.air){
  if(c.ground.idx>=0&&g.idx!==c.ground.idx&&c.y>g.height+.1){
   c.air=true;c.vy=Math.max(0,-c.vz*c.ground.slope);c.airTime=0;
  }else{c.y=g.height;c.pitch=Math.atan(g.slope*Math.cos(c.yaw));}
 }
 if(c.air){
  c.airTime+=dt;c.vy-=17*dt;c.y+=c.vy*dt;
  c.pitch+=(clamp(Math.atan2(c.vy,Math.max(4,Math.hypot(c.vx,c.vz))),-.32,.32)-c.pitch)*Math.min(1,dt*5);
  if(c.y<=g.height&&c.vy<=0){c.air=false;c.y=g.height;c.vy=0;c.score+=Math.round(c.airTime*110);c.impact=.25;c.airTime=0;c.pitch=0;}
 }
 c.ground=g;c.speed=Math.hypot(c.vx,c.vz);c.forwardSpeed=c.vx*Math.sin(c.yaw)-c.vz*Math.cos(c.yaw);
 c.distance+=Math.hypot(c.x-px,c.z-pz);const drifting=!c.air&&c.slip>.16&&c.speed>7;
 if(drifting){c.drift+=dt;c.score+=dt*c.speed*c.slip*12;}else{c.drift=0;}
 c.best=Math.max(c.best,Math.floor(c.score));
 return c;
}
