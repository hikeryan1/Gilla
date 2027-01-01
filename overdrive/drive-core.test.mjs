import test from 'node:test';import assert from 'node:assert/strict';
import {createCar,stepCar,resetCar,groundAt,RAMPS,ARENA,shiftGear} from './drive-core.mjs';
const tick=(c,input,seconds)=>{for(let i=0;i<seconds*120;i++)stepCar(c,input,1/120);};
test('throttle accelerates, brake slows, engine toggle prevents acceleration',()=>{let c=createCar();tick(c,{gas:1},3);assert(c.speed>18);let v=c.speed;tick(c,{brake:1},.5);assert(c.speed<v);c=createCar();c.engine=false;tick(c,{gas:1},2);assert.equal(c.speed,0);});
test('nitro faster and consumes boost; release recharges',()=>{let a=createCar(),b=createCar();tick(a,{gas:1},2);tick(b,{gas:1,boost:true},2);assert(b.speed>a.speed);assert(b.boost<100);let n=b.boost;tick(b,{},1);assert(b.boost>n);});
test('steering changes heading and handbrake causes drift',()=>{let c=createCar();tick(c,{gas:1},2);tick(c,{gas:1,steer:1,handbrake:true},1);assert(c.yaw>.4);assert(c.score>0);});
test('ramp launches and lands',()=>{let r=RAMPS[0],c=createCar();c.x=r.x;c.z=r.z+1;c.vz=-28;let air=false,land=false;for(let i=0;i<360;i++){stepCar(c,{gas:1});if(c.air)air=true;if(air&&!c.air)land=true;}assert(air);assert(land);assert(c.score>0);});
test('bounds, reset, gears',()=>{let c=createCar();c.x=ARENA.halfX-2;c.vx=40;stepCar(c);assert(c.x<=ARENA.halfX-2);shiftGear(c,99);assert.equal(c.gear,6);c.best=100;resetCar(c);assert.equal(c.best,100);assert.equal(c.speed,0);});
test('ramp geometry and collision surface match',()=>{let r=RAMPS[0];assert.equal(groundAt(r.x,r.z-r.len/2).height,r.h/2);assert.equal(groundAt(r.x+20,r.z-r.len/2).height,0);});
