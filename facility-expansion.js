import {GRID,ROOM_DOORS,buildLayout,zoneKey,blocked,doorNearPlayer} from './facility-core.js?v=3';
const extras=[[7,4,8,4],[3,5,4,5],[6,5,7,5]];
const replace=(s,i,c)=>s.slice(0,i)+c+s.slice(i+1);
const g1=GRID.map((r,i)=>i===4?replace(r,8,'E'):i===5?r.slice(0,4)+'VVV'+r.slice(7):r);
const g2=[
 'MMMHHHH.SSS','MMMHLLL.SSS','HHHHLLLHHHH','WWWHLLLHTTT','WWWHHHHHETT',
 'WWWHVVVH.PP','HHHHCCCHHPP','AAAHCCCH.PP','AAAHHHHH...'
];
const g3=[
 'CCCHLLL.SSS','CCCHLLL.SSS','CCCHHHHHHHH','TTTHWWWHPPP','TTTHWWWHEPP',
 'HHHHVVVHMMM','AAAHHHHHMMM','AAAHRRRHMMM','...HRRRHHHH'
];
const d2=[
 [2,1,3,1],[1,1,1,2],[4,1,4,0],[6,2,7,2],[5,3,5,4],[4,2,3,2],
 [8,1,8,2],[10,1,10,2],[2,4,3,4],[1,3,1,2],[2,5,2,6],[8,3,8,2],[9,3,9,2],
 [4,6,3,6],[6,6,7,6],[5,7,5,8],[9,6,8,6],[2,7,3,7],[1,7,1,6],...extras
];
const d3=[
 [2,1,3,1],[2,2,3,2],[4,1,3,1],[5,1,5,2],[9,1,9,2],[2,3,3,3],[1,4,1,5],
 [4,3,4,2],[6,4,7,4],[8,3,8,2],[8,3,7,3],[8,5,7,5],[8,6,7,6],[9,7,9,8],
 [2,6,3,6],[1,6,1,5],[4,7,4,6],[6,7,7,7],...extras
];
export const LEVELS=[
 {id:1,code:'B01',name:'Research & containment',grid:g1,doors:[...ROOM_DOORS,...extras]},
 {id:2,code:'B02',name:'Engineering & logistics',grid:g2,doors:d2},
 {id:3,code:'B03',name:'Restricted archive',grid:g3,doors:d3}
];
const configurations={
 A:[['reception',3.1,1.0],['locker',2.2,.7],['bench',2.8,.65],['cart',.75,.95]],
 S:[['security',3.2,1.1],['rack',1.2,1.4],['desk',2.2,1.0],['cabinet',1.2,.7]],
 L:[['lab',3.0,1.1],['lab',2.8,1.2],['cabinet',1.5,.7],['cart',.75,.95]],
 C:[['pod',1.95,1.95],['pod',1.95,1.95],['terminal',.9,.85],['pod',1.95,1.95]],
 T:[['medical',1.0,2.5],['medical',1.0,2.5],['cart',.75,.95],['lab',2.8,.9]],
 M:[['workbench',3.0,1.1],['generator',2.5,1.4],['rack',1.1,1.6],['crate',1.2,1.1]],
 W:[['shelf',2.6,1.1],['shelf',2.6,1.1],['crate',1.2,1.1],['shelf',2.6,1.1]],
 P:[['generator',2.6,1.4],['rack',1.2,1.4],['generator',2.5,1.45],['terminal',.9,.85]],
 R:[['shelf',2.6,1.0],['desk',2.0,1.0],['cabinet',1.5,.8],['shelf',2.6,1.0]]
};
function secondaryProps(add,cells){
 for(const [zone,types] of Object.entries(configurations)){
  const tiles=cells.filter(c=>c.zone===zone);
  tiles.forEach((c,i)=>{
   // Keep central cross-aisles clear; equipment is set away from tile edges.
   if(i>=types.length+2)return;
   const [kind,w,d]=types[i%types.length];
   const j=i%2,xx=c.x+(w<1.9?(j?.85:-.85):0),zz=c.z+(d<1.65?(j?.9:-.9):0);
   add(kind,xx,zz,w,d);
  });
 }
}
export function createComplexFloor(id){
 const spec=LEVELS.find(l=>l.id===id)??LEVELS[0];
 const layout=buildLayout(spec.grid,spec.doors,spec.id===1?null:secondaryProps,spec.id);
 layout.spec=spec;layout.power={mode:'normal',clock:0,next:44+spec.id*7,remaining:0};
 layout.elevator={x:34,z:18,yaw:Math.PI/2};
 if(spec.id!==1)layout.spawn={...layout.elevator};
 for(const d of layout.doors){
  const isEntrance=spec.id===1&&Math.abs(d.x-12)<.01&&Math.abs(d.z-10)<.01;
  const open=d.vent||d.lift||isEntrance||d.id%3!==1;
  d.open=d.target=Number(open);
 }
 layout.interactables=[];
 for(const d of layout.doors)if(!d.vent)layout.interactables.push({kind:'door',x:d.x,z:d.z,d,id:'door'+d.id});
 layout.interactables.push({kind:'elevator',x:35.72,z:18,id:'lift',title:'Lift control'});
 const source=layout.props.filter(p=>['security','lab','reception','terminal','desk','workbench'].includes(p.kind));
 for(const [i,p] of source.entries()){
  const zone=zoneKey(layout,p.x,p.z);
  const faces=[{x:p.x,z:p.z+p.d/2+.025,dx:0,dz:1},{x:p.x,z:p.z-p.d/2-.025,dx:0,dz:-1},{x:p.x+p.w/2+.025,z:p.z,dx:1,dz:0},{x:p.x-p.w/2-.025,z:p.z,dx:-1,dz:0}];
  const face=faces.find(f=>!blocked(layout,f.x+f.dx*.72,f.z+f.dz*.72,.28,true))??faces[0];
  layout.interactables.push({kind:p.kind==='security'?'security':'terminal',x:face.x,z:face.z,id:'terminal'+i,title:p.kind==='security'?'Security surveillance':'Research terminal',zone});
 }
 // Mount a breaker on an accessible side of a power cell rather than in a machine.
 const powerCell=layout.cells.find(c=>c.zone==='P');
 if(powerCell){const x=powerCell.x,z=powerCell.z+.95;layout.interactables.push({kind:'breaker',id:'breaker',x,z:z+.13,title:'Power distribution',panelX:x,panelZ:z});
  layout.solids.push({x,z,w:.66,d:.38,minX:x-.33,maxX:x+.33,minZ:z-.19,maxZ:z+.19});
 }
 const zones=['A','H','L','C','S','P','R','M'];
 layout.cameras=zones.flatMap((zone,i)=>{
  const list=layout.cells.filter(c=>c.zone===zone);if(!list.length)return [];
  const c=list[Math.floor(list.length/2)];
  return [{name:'CAM '+String(i+1).padStart(2,'0'),zone,x:c.x-1.45,y:3.04,z:c.z-1.45,targetX:c.x+1.6,targetY:1.4,targetZ:c.z+1.6}];
 });
 return layout;
}
export function getInteraction(layout,p,maxDistance=2.45,filter=()=>true){
 const fx=-Math.sin(p.yaw),fz=-Math.cos(p.yaw);let best=null,score=Infinity;
 for(const i of layout.interactables){
  if(!filter(i))continue;
  const dx=i.x-p.x,dz=i.z-p.z,distance=Math.hypot(dx,dz);
  if(distance>maxDistance||distance<.04)continue;
  const dot=(dx*fx+dz*fz)/distance;
  if(dot<.40&&distance>.8)continue;
  if(i.kind==='elevator'&&zoneKey(layout,p.x,p.z)!=='E')continue;
  // Reject targets across a wall; stop before the object itself.
  let clear=true;
  for(let t=.18;t<distance-.38;t+=.16)if(blocked(layout,p.x+dx*t/distance,p.z+dz*t/distance,.045,true)){clear=false;break;}
  if(!clear)continue;
  const cost=distance*(1.25-dot*.25)+(i.kind==='door'?.12:0);
  if(cost<score){score=cost;best=i;}
 }
 return best;
}
export function interactionText(i){
 if(!i)return '';
 if(i.kind==='door')return i.d.target>.5?'Close bulkhead':'Open bulkhead';
 if(i.kind==='breaker')return 'Power controls';
 if(i.kind==='elevator')return 'Select sublevel';
 if(i.kind==='security')return 'View security cameras';
 return 'Read terminal';
}
export function stepPower(layout,dt){
 const p=layout.power;p.clock+=Math.max(0,dt);
 if(p.mode==='normal'&&p.clock>=p.next){p.mode='emergency';p.remaining=12;p.next=p.clock+83;}
 else if(p.mode==='emergency'&&p.remaining>0){p.remaining-=dt;if(p.remaining<=0){p.mode='normal';p.remaining=0;}}
 return p.mode;
}
export function togglePower(layout){
 const p=layout.power;p.mode=p.mode==='normal'?'emergency':'normal';p.remaining=0;p.next=p.clock+75;return p.mode;
}
export function atElevator(layout,p){return zoneKey(layout,p.x,p.z)==='E'&&!layout.doors.some(d=>d.lift&&doorNearPlayer(d,p));}
export const LOGS={
 A:['ARRIVAL LOG','All transfers to Sublevel 03 are suspended pending inspection. The lift remains on auxiliary power.'],
 S:['SECURITY SYSTEM','Live feeds restored on the local network. Review each camera before leaving the control room.'],
 L:['RESEARCH RECORD 014','The acoustic chamber registered a repeating signal after experiments were shut down. Source undetermined.'],
 C:['CONTAINMENT NOTICE','Chambers are vacant. Door sensors continue reporting brief signal interruptions during power cycling.'],
 T:['OBSERVATION NOTE','Several instruments drifted out of synchronization overnight. The facility clock is being checked.'],
 M:['MAINTENANCE REPORT','The crawl duct bypass connects both service corridors. Shut-off panels remain accessible from the power room.'],
 W:['SUPPLY MANIFEST','Spare filters, cable reels and backup power cells received. Delivery to the lower archive is delayed.'],
 P:['POWER EVENT','Main distribution is unstable. Emergency circuits remain independent. Restore normal service at the breaker panel.'],
 R:['RESTRICTED ARCHIVE','Record 01: the lowest level has been sealed for inspection. Unusual audio recordings remain in storage.']
};
