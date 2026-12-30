import {test} from 'node:test';
import assert from 'node:assert/strict';
import {roomCode,roomId,normalizeCode,validCode,packet,decode,PROTOCOL} from '../pair-core.js';
const points=n=>Array.from({length:n},(_,i)=>({x:i*.02,y:.4,z:-.07,visibility:.8}));
test('room codes are high entropy, normalize safely and reject invalid characters',()=>{
 const code=roomCode({getRandomValues:b=>{b.fill(31);return b;}});
 assert.equal(code,'999999');assert.ok(validCode(code));assert.equal(normalizeCode('abcd efgh-jklm'),'ABCDEFGHJKLM');assert.equal(roomId(code),'gilla-motion-v2-'+code);assert.throws(()=>roomId('000000'));
});
test('hand transport preserves full finger and world coordinates with capture age',()=>{
 const p=packet('hand',{timestamp:950,multiHandLandmarks:[points(21)],multiHandWorldLandmarks:[points(21)],multiHandedness:[{label:'Left',score:.9}]},1,1280,960,1000);
 const last={};const r=decode(p,last,8000);
 assert.equal(r.timestamp,7950);assert.equal(r.multiHandLandmarks[0].length,21);assert.equal(r.multiHandWorldLandmarks[0][3].x,.06);assert.equal(r.multiHandedness[0].label,'Left');assert.equal(last.hand,1);assert.equal(decode(p,last,8001),null);
});
test('pose is independent of hand sequence; empty detection is valid',()=>{
 const last={hand:100};const p=packet('pose',{timestamp:50,landmarks:points(33),world:points(33)},1,640,480,60);
 assert.equal(decode(p,last,200).landmarks.length,33);const empty=packet('pose',{timestamp:75,landmarks:[],world:[]},2,640,480,80);assert.deepEqual(decode(empty,last,210).landmarks,[]);
});
test('malformed, stale or oversized packets are rejected',()=>{
 const p=packet('hand',{timestamp:100,multiHandLandmarks:[points(21)]},1,640,480,120);
 for(const bad of [{...p,v:PROTOCOL+1},{...p,w:99999},{...p,age:451},{...p,hands:[{},{}]},{...p,hands:[{}, {}, {}]},{...p,seq:0},{...p,age:NaN}])assert.equal(decode(bad,{},1000),null);
});
test('empty hand results and world-missing results are safe',()=>{
 const p=packet('hand',{timestamp:10,multiHandLandmarks:[points(21)]},1,640,480,15);assert.deepEqual(decode(p,{},50).multiHandWorldLandmarks,[[]]);
 const empty=packet('hand',{timestamp:10,multiHandLandmarks:[]},2,640,480,15);assert.deepEqual(decode(empty,{},50).multiHandLandmarks,[]);
});
test('phone capture clock preserves motion intervals despite different network arrival delays',()=>{
 const last={};const msg=t=>packet('hand',{timestamp:t,multiHandLandmarks:[points(21)]},Math.round(t),640,480,t+30);
 const first=decode(msg(100),last,1000),second=decode(msg(133),last,1076),third=decode(msg(166),last,1078);
 assert.ok(Math.abs(second.timestamp-first.timestamp-33)<.1);
 assert.ok(Math.abs(third.timestamp-second.timestamp-33)<.1);
 assert.ok(second.latency>first.latency);
});
