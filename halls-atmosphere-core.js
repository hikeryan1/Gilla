// Deterministic original lighting and environmental audio parameters.
// A few isolated tubes dim slowly rather than flashing the entire screen.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const unit=(a,b,c=0)=>{let n=Math.imul(a+37,73856093)^Math.imul(b+99,19349663)^Math.imul(c+11,83492791);n=Math.imul(n^(n>>>16),0x45d9f3b);return ((n^(n>>>16))>>>0)/4294967296;};
export function hallFixture(f,i,side,level=0){
 const x=i%side,z=Math.floor(i/side),r=unit(x,z,level),patch=(level===0?x>=13&&x<17&&z>=6&&z<10:x>=5&&x<9&&z>=14&&z<18);
 const unstable=(level===0&&x===5&&z===15||r<.035||patch&&r<.16),dim=!unstable&&(f.dim||patch&&r<.65||r>.969);
 return {...f,id:level*side*side+i,state:unstable?'unstable':dim?'dim':'steady',seed:unit(x,z,level+11),strength:dim?.27:unstable?.78:patch?.64:.90+unit(x,z,level+21)*.10,axis:f.axis};
}
const smooth=x=>{x=clamp(x,0,1);return x*x*(3-2*x);};
export function tubeLevel(f,t,enabled=true){
 if(f.state!=='unstable'||!enabled)return f.strength;
 const period=9+f.seed*10,phase=((t+f.seed*period*3)%period+period)%period;
 // One soft dropout; brief uneven recovery, never a rapid strobe or blackout.
 const dip=smooth(phase/.65)*(1-smooth((phase-1.10)/.95));
 return f.strength*(1-.57*dip);
}
export function ambientLevels({distance=12,light=.8,active=true}={}){
 const near=clamp(1-distance/12,0,1);
 return {master:active?.55:0,hum:.021+.024*near*clamp(light,0,1),buzz:.008+.018*near*(.55+Math.abs(1-light)),air:.045+.008*(1-near)};
}
