// Browser-exposed cameras only. A camera labelled "back" is not evidence
// that a particular optical lens is active.
const front=/front|facetime|selfie|user.facing/i;
const ultra=/ultra[\s_-]*wide|0[.,]5\s*[x×]|0[.,]5\s*zoom/i;
export const isUltraLabel=label=>ultra.test(label||'')&&!front.test(label||'');
export function rearChoices(devices=[]){
 return devices.filter(d=>d.kind==='videoinput'&&d.deviceId&&!front.test(d.label||''));
}
export function preferredRear(devices=[]){return rearChoices(devices).find(d=>isUltraLabel(d.label))??null;}
const close=s=>s?.getTracks?.().forEach(t=>t.stop());
async function list(media){try{return rearChoices(await media.enumerateDevices());}catch{return [];}}
export async function openRearCamera(media,selected='auto'){
 if(!media?.getUserMedia)throw new Error('Camera permission requires HTTPS.');
 const base={width:{ideal:1280},height:{ideal:720},frameRate:{ideal:30,max:60}};
 const open=id=>media.getUserMedia({audio:false,video:{...base,...(id?{deviceId:{exact:id}}:{facingMode:{exact:'environment'}})}});
 let stream,devices=[],fallback=false;
 try{
  if(selected&&selected!=='auto'){
   try{stream=await open(selected);}catch(e){if(e.name==='NotAllowedError')throw e;fallback=true;}
  }
  if(!stream)stream=await open();
  devices=await list(media);
  let current=stream.getVideoTracks()[0],settings=current.getSettings?.()||{};
  if(settings.facingMode==='user'||front.test(current.label||''))throw new Error('The browser selected a front camera. Choose a rear camera or use touch controls.');
  const widest=preferredRear(devices);
  if((selected==='auto'||fallback)&&widest&&widest.deviceId!==settings.deviceId&&!isUltraLabel(current.label)){
   close(stream);stream=null;
   try{stream=await open(widest.deviceId);}
   catch(e){if(e.name==='NotAllowedError')throw e;fallback=true;stream=await open();}
   current=stream.getVideoTracks()[0];settings=current.getSettings?.()||{};
  }
  if(settings.facingMode==='user'||front.test(current.label||''))throw new Error('A rear camera is not available.');
  const zoom=current.getCapabilities?.()?.zoom;
  if(Number.isFinite(zoom?.min))try{await current.applyConstraints({advanced:[{zoom:zoom.min}]});}catch{}
  settings=current.getSettings?.()||{};
  const selectedLabel=current.label||devices.find(d=>d.deviceId===settings.deviceId)?.label||'Rear camera';
  const confirmedUltra=isUltraLabel(selectedLabel)||Number.isFinite(settings.zoom)&&settings.zoom<.8;
  const atMinimum=Number.isFinite(zoom?.min)&&Number.isFinite(settings.zoom)&&Math.abs(settings.zoom-zoom.min)<.03;
  return {stream,devices,actualId:settings.deviceId||'',reportedZoom:settings.zoom,confirmedUltra,atMinimum,fallback,
   label:selectedLabel,status:confirmedUltra?'Ultra-wide reported':atMinimum?'Widest exposed zoom · lens unverified':'Rear camera · ultra-wide not exposed'};
 }catch(e){close(stream);throw e;}
}
