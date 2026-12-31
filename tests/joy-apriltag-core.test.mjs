import test from 'node:test';
import assert from 'node:assert/strict';
import {TAGS,createAprilScanner,quadProjector,tagDetections} from '../joy-apriltag-core.js';
const W=400,H=300;
function scene(){const a=new Uint8ClampedArray(W*H*4);for(let i=0;i<W*H;i++)a.set([151,96,78,255],i*4);return a;}
function put(a,rows,q,{black=18,white=235,shadow=0}={}){
 // Invert the image-to-square homography, then render each bit on the sensor.
 const transform=quadProjector([{x:0,y:0},{x:1,y:0},{x:1,y:1},{x:0,y:1}]);assert.ok(transform);
 const forward=quadProjector(q);
 const {a:m00,b:m01,c:m02,e:m10,f:m11,j:m12,g:m20,h:m21}=forward;
 function inverse(x,y){
  const A=m00-x*m20,B=m01-x*m21,C=m10-y*m20,D=m11-y*m21;
  const d=A*D-B*C,E=x-m02,F=y-m12;
  return {u:(E*D-B*F)/d,v:(A*F-E*C)/d};
 }
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const {u,v}=inverse(x+.5,y+.5);if(u<0||u>=1||v<0||v>=1)continue;
  let z=rows[Math.floor(v*8)][Math.floor(u*8)]==='1'?white:black;
  z=Math.max(0,Math.min(255,z+shadow*(u-.5)));
  a.set([z,z,z,255],(y*W+x)*4);
 }
}
const square=(x,y,s)=>[{x,y},{x:x+s,y},{x:x+s,y:y+s},{x,y:y+s}];
const scan=createAprilScanner(W,H);
test('exact official tag IDs track independently even crossing screen sides',()=>{
 const a=scene();put(a,TAGS.right.rows,square(50,100,40));put(a,TAGS.left.rows,square(260,80,56));
 const {left,right}=tagDetections(scan(a));assert.equal(left.tagId,0);assert.equal(right.tagId,1);assert.ok(left.x>right.x);
});
test('rotated and perspective-distorted tags decode and yield corner angles',()=>{
 const a=scene();
 put(a,TAGS.left.rows,[{x:105,y:65},{x:152,y:91},{x:129,y:135},{x:75,y:103}],{shadow:40});
 put(a,TAGS.right.rows,[{x:325,y:150},{x:307,y:202},{x:256,y:180},{x:267,y:137}],{black:40,white:195,shadow:-35});
 const {left,right}=tagDetections(scan(a));assert.ok(left&&right);assert.ok(left.roll>.25&&left.roll<1);assert.ok(right.roll>1.4&&right.roll<2.5);
});
test('small tags at a distance remain identifiable',()=>{
 const a=scene();put(a,TAGS.left.rows,square(100,100,24));put(a,TAGS.right.rows,square(240,180,24));
 const {left,right}=tagDetections(scan(a));assert.ok(left&&right);
});
test('red furniture and ordinary black and white objects do not generate a detection',()=>{
 const a=scene();put(a,['11111111','10000001','10000001','10000001','10000001','10000001','10000001','11111111'],square(80,60,72));
 assert.deepEqual(scan(a),[]);
});
test('duplicate tags and cropped tags do not drive a hand',()=>{
 const a=scene();put(a,TAGS.left.rows,square(40,40,48));put(a,TAGS.left.rows,square(180,150,48));put(a,TAGS.right.rows,square(380,60,48));
 assert.deepEqual(scan(a),[]);
});
test('altered payload rejected rather than guessing the controller',()=>{
 const a=scene(),r=[...TAGS.right.rows];r[3]=r[3].slice(0,3)+(r[3][3]==='1'?'0':'1')+r[3].slice(4);
 put(a,r,square(160,90,64));assert.deepEqual(scan(a),[]);
});
test('larger apparent tag produces nearer estimated distance',()=>{
 const a=scene(),b=scene();put(a,TAGS.left.rows,square(150,100,32));put(b,TAGS.left.rows,square(150,100,64));
 assert.ok(scan(a)[0].depthMeters>scan(b)[0].depthMeters*1.7);
});
