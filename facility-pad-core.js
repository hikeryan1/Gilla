import {CONTROLS,defaultBindings,matchingDevice,sameBinding,axisValue} from './joy-pad-core.js?v=3';
const active=CONTROLS.filter(c=>['leftX','leftY','rightX','rightY','push','climbLeft','climbRight','grabRight'].includes(c.name));
const faces=[
 {name:'crouch',side:'right',kind:'button',index:0,label:'B · Crouch'},
 {name:'interact',side:'right',kind:'button',index:1,label:'A · Interact'}
];
export const FACILITY_CONTROLS=[...active,...faces];
const applePair=d=>/joy-con\s*\(l\/r\).*extended gamepad/i.test(d.id);
const paired=d=>applePair(d)||d.mapping==='standard'&&d.axes.length>=4&&!/joy-con\s*\([lr]\)/i.test(d.id);
const button=(d,index)=>({kind:'button',index,id:d.id,key:d.key});
const otherFace=n=>n==='crouch'?'interact':'crouch';
const isFace=n=>n==='crouch'||n==='interact';
export function facilityBindings(devices,saved={}){
 const b=defaultBindings(devices,saved);
 // Explicit physical button mappings take precedence. On the paired Apple
 // Extended Gamepad, the player's test established A=0 and B=1. Other
 // standard Gamepads retain positional (bottom=0, right=1) mappings.
 for(const c of faces)if(saved[c.name]?.kind==='button'&&matchingDevice(devices,saved[c.name]))b[c.name]=saved[c.name];
 for(const c of faces){
  if(b[c.name])continue;
  for(const d of devices.filter(paired)){
   const preferred=applePair(d)?1-c.index:c.index;
   for(const index of [preferred,1-preferred]){
    const candidate=button(d,index);
    if(d.buttons[index]&&!sameBinding(b[otherFace(c.name)],candidate)){b[c.name]=candidate;break;}
   }
   if(b[c.name])break;
  }
 }
 return Object.fromEntries(FACILITY_CONTROLS.filter(c=>b[c.name]).map(c=>[c.name,b[c.name]]));
}
export function facilityValue(d,b){
 if(!d||!b)return 0;
 return b.kind==='axis'?axisValue(d.axes[b.index],b):Number(!!d.buttons[b.index]?.pressed||d.buttons[b.index]?.value>=.65);
}
export function mappingCandidates(bindings,name){
 const known={...bindings};delete known[name];if(isFace(name))delete known[otherFace(name)];return known;
}
export function applyFacilityBinding(saved,name,b,current){
 if(isFace(name)){
  const other=otherFace(name);if(sameBinding(b,current[other])){
   if(current[name]&&!sameBinding(current[name],b))saved[other]=current[name];else delete saved[other];
  }
 }
 saved[name]=b;return saved;
}
