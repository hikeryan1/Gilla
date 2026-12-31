// A MediaStream's currentTime can be stuck or rounded while the video
// continues playing. Detect actual image changes independently of that clock.
export function createVideoFrameGate(){
 return {pixels:null,counter:null,lastFreshAt:null,lastPixelAt:null,accepted:0,duplicates:0};
}
export function decodedFrameCounter(video){
 try{
  const n=video.getVideoPlaybackQuality?.()?.totalVideoFrames;
  if(Number.isFinite(n)&&n>0)return n;
 }catch{}
 return Number.isFinite(video.webkitDecodedFrameCount)?video.webkitDecodedFrameCount:null;
}
export function acceptVideoFrame(g,rgba,counter,now){
 // Uint32 equality examines every pixel, including a tiny distant controller.
 const pixels=new Uint32Array(rgba.buffer,rgba.byteOffset,rgba.byteLength/4);
 const old=g.pixels;
 let changed=!old||old.length!==pixels.length;
 if(!changed)for(let i=0;i<pixels.length;i++)if(old[i]!==pixels[i]){changed=true;break;}
 const decoded=Number.isFinite(counter)&&Number.isFinite(g.counter)&&counter>g.counter;
 if(Number.isFinite(counter))g.counter=counter;
 if(changed){if(old&&old.length===pixels.length)old.set(pixels);else g.pixels=pixels.slice();g.lastPixelAt=now;}
 if(!changed&&!decoded){g.duplicates++;return false;}
 g.lastFreshAt=now;g.accepted++;return true;
}
export function videoFrameHealth(g,now,startedAt,paused=false,muted=false){
 if(paused||muted)return 'paused';
 if(g.lastFreshAt===null)return now-startedAt>1600?'stalled':'starting';
 if(now-g.lastFreshAt>850)return 'stalled';
 if(g.lastPixelAt!==null&&now-g.lastPixelAt>1600)return 'unchanged';
 return 'live';
}
