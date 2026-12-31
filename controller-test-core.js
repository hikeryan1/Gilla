// The browser is the authority on controller mappings. No assumed Joy-Con
// button indices or axis pairs are used for the identification step.
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
export function readGamepads(list){
 return Array.from(list||[]).flatMap((g,i)=>{
  if(!g||g.connected===false)return [];
  const index=Number.isInteger(g.index)?g.index:i,id=String(g.id||'Unnamed controller');
  return [{key:index+'|'+id,index,id,mapping:String(g.mapping||''),timestamp:Number(g.timestamp)||0,
   buttons:Array.from(g.buttons||[],b=>({pressed:!!b?.pressed||typeof b==='number'&&b>.5,value:clamp(Number(b?.value??b)||0,0,1)})),
   axes:Array.from(g.axes||[],a=>clamp(Number(a)||0,-1,1))}];
 });
}
const down=b=>!!b?.pressed||b?.value>=.65;
export function inputChanges(previous,current){
 const prior=new Map(previous.map(g=>[g.key,g])),presses=[],axisChanges=[];
 for(const g of current){
  const old=prior.get(g.key);
  // New/reconnected devices are baseline samples, not presses.
  if(!old)continue;
  g.buttons.forEach((b,i)=>{if(down(b)&&!down(old.buttons[i]))presses.push({key:g.key,index:g.index,id:g.id,button:i,value:b.value});});
  g.axes.forEach((a,i)=>{const a0=old.axes[i]||0;if(Math.abs(a)>=.55&&(Math.abs(a0)<.4||a*a0<0))axisChanges.push({key:g.key,index:g.index,id:g.id,axis:i,value:a});});
 }
 return {presses,axisChanges};
}
export function identify(assignments,side,event){
 if(!['left','right'].includes(side)||!event||!Number.isInteger(event.button))return assignments;
 return {...assignments,[side]:{key:event.key,index:event.index,id:event.id,button:event.button}};
}
export function checkPair(assignments,current){
 const {left,right}=assignments,keys=new Set(current.map(g=>g.key));
 if(!left||!right)return {kind:'incomplete',text:'Identify both triggers to check the connection.'};
 if(!keys.has(left.key)||!keys.has(right.key))return {kind:'disconnected',text:'An identified controller is disconnected. Reconnect and retest.'};
 if(left.key!==right.key)return {kind:'separate',text:'Success: the browser sees two independent controller devices.'};
 if(left.button!==right.button)return {kind:'combined',text:'One browser device exposes two different trigger inputs. Both can be mapped.'};
 return {kind:'same',text:'Both tests detected the same input. Retry with the other controller.'};
}
export function updateActivity(history,devices){
 const next={...history};
 for(const d of devices){
  const h=next[d.key]||{buttons:[],min:[],max:[]};
  const buttons=new Set(h.buttons);d.buttons.forEach((b,i)=>{if(down(b))buttons.add(i)});
  next[d.key]={buttons:[...buttons].sort((a,b)=>a-b),min:d.axes.map((a,i)=>Math.min(a,h.min[i]??0)),max:d.axes.map((a,i)=>Math.max(a,h.max[i]??0))};
 }
 return next;
}
export function formatReport(devices,assignments,history){
 const label=(side)=>assignments[side]?('device '+assignments[side].index+', button '+assignments[side].button+' ('+assignments[side].id+')'):'not identified';
 return ['Gilla controller compatibility report','Detected devices: '+devices.length,'Left ZL: '+label('left'),'Right ZR: '+label('right'),checkPair(assignments,devices).text,
  ...devices.flatMap(d=>{const h=history[d.key]||{buttons:[],min:[],max:[]};return [
   '', 'Device '+d.index+': '+d.id, 'Mapping: '+(d.mapping||'raw / non-standard'), 'Buttons: '+d.buttons.length+' · axes: '+d.axes.length,
   'Buttons observed: '+(h.buttons.join(', ')||'none'), 'Axis ranges: '+(d.axes.map((a,i)=>'A'+i+' ['+(h.min[i]??a).toFixed(2)+', '+(h.max[i]??a).toFixed(2)+']').join(' · ')||'none')
  ];})].join('\n');
}
