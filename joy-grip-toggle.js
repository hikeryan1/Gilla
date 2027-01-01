// Independent virtual grip latches. A held face button is not a repeated
// press; a disconnect or pause releases the corresponding latch.
const sides=['left','right'];
export function createGripToggle(){return {closed:{left:false,right:false},previous:{left:false,right:false},available:{left:false,right:false}};}
export function resetGripToggle(s){Object.assign(s,createGripToggle());}
export function stepGripToggle(s,raw={},enabled=true,virtual={}){
 for(const k of sides){
  const a=!!raw.available?.[k],pressed=!!(a&&raw[k]);
  if(!enabled||!a)s.closed[k]=false;
  else if(pressed&&!s.previous[k]&&(s.available[k]||virtual.available?.[k]&&virtual[k]))s.closed[k]=!s.closed[k];
  s.previous[k]=pressed;s.available[k]=a;
 }
 return {...s.closed,available:{...s.available}};
}
