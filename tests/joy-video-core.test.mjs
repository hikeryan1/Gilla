import test from 'node:test';
import assert from 'node:assert/strict';
import {createVideoFrameGate,decodedFrameCounter,acceptVideoFrame,videoFrameHealth} from '../joy-video-core.js';
const img=(i=0)=>{const a=new Uint8ClampedArray(320*240*4);a[1000]=i;return a;};
test('camera accepts changed actual pixels even if decoder counter and media clock never advance',()=>{
 const g=createVideoFrameGate();
 for(let i=0;i<10;i++)assert.equal(acceptVideoFrame(g,img(i),0,i*33),true);
 assert.equal(g.accepted,10);assert.equal(videoFrameHealth(g,350,0),'live');
});
test('unchanged stale picture does not become repeated movement samples',()=>{
 const g=createVideoFrameGate();
 assert.equal(acceptVideoFrame(g,img(),0,0),true);
 for(let i=1;i<=40;i++)assert.equal(acceptVideoFrame(g,img(),0,i*33),false);
 assert.equal(g.accepted,1);assert.equal(g.duplicates,40);
 assert.equal(videoFrameHealth(g,1400,0),'stalled');
 assert.equal(acceptVideoFrame(g,img(2),0,1450),true);
 assert.equal(videoFrameHealth(g,1450,0),'live');
});
test('legitimate stationary decoded frames can still confirm a stationary hand',()=>{
 const g=createVideoFrameGate();
 assert.ok(acceptVideoFrame(g,img(),20,0));
 assert.ok(acceptVideoFrame(g,img(),21,33));
 assert.ok(acceptVideoFrame(g,img(),22,66));
 assert.equal(acceptVideoFrame(g,img(),22,70),false);
 assert.equal(g.accepted,3);
});
test('detect a change in a one-pixel area no matter where it appears',()=>{
 const g=createVideoFrameGate(),a=img();acceptVideoFrame(g,a,null,0);
 a[a.length-4]=1;assert.ok(acceptVideoFrame(g,a,null,33));
});
test('camera health distinguishes startup, playback pause and image unchanged',()=>{
 const g=createVideoFrameGate();assert.equal(videoFrameHealth(g,100,0),'starting');
 assert.equal(videoFrameHealth(g,1700,0),'stalled');
 assert.equal(videoFrameHealth(g,100,0,true),'paused');assert.equal(videoFrameHealth(g,100,0,false,true),'paused');
 acceptVideoFrame(g,img(),1,0);acceptVideoFrame(g,img(),2,1700);
 assert.equal(videoFrameHealth(g,1800,0),'unchanged');
});
test('decoded counter gracefully falls back on Safari or unsupported browsers',()=>{
 assert.equal(decodedFrameCounter({getVideoPlaybackQuality:()=>({totalVideoFrames:16})}),16);
 assert.equal(decodedFrameCounter({getVideoPlaybackQuality:()=>({totalVideoFrames:0}),webkitDecodedFrameCount:7}),7);
 assert.equal(decodedFrameCounter({getVideoPlaybackQuality:()=>{throw Error('unsupported')},webkitDecodedFrameCount:8}),8);
 assert.equal(decodedFrameCounter({}),null);
});
