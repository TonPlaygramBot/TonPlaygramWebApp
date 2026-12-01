import {BRIDGE,BRIDGE_ENTRY,bridgeDeckSections,tabakeveBridgeHeight} from '../../tirana-tabakeve/quarterCore.mjs';

export const TABAKEVE_MAP_PLACE=Object.freeze({
 id:'landmark:tabakeve-footbridge',name:'Ura e Tabakëve',x:BRIDGE.x,z:BRIDGE.z,
});
const cos=Math.cos(BRIDGE.yaw),sin=Math.sin(BRIDGE.yaw);
const sections=bridgeDeckSections();
const entry=BRIDGE.length/2+BRIDGE_ENTRY;
const project=({x,z})=>[(x-BRIDGE.x)*cos+(z-BRIDGE.z)*sin,-(x-BRIDGE.x)*sin+(z-BRIDGE.z)*cos];
const withDeck=(p)=>{
 const deckY=tabakeveBridgeHeight(p.x,p.z);
 return deckY===undefined?p:{...p,deckY};
};

/** Lift only an existing, nearly centreline-matched foot route onto the
 * renderer's own piecewise deck profile. Never synthesize paths to a bridge
 * from a nearby road, or lift transverse/under-bridge line segments. */
export function bridgeNavigationPolyline(points){
 if(points.length<2)return points;
 let result=null;
 for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i];
  if(Math.abs(a.x-BRIDGE.x)>16||Math.abs(a.z-BRIDGE.z)>16||
     Math.abs(b.x-BRIDGE.x)>16||Math.abs(b.z-BRIDGE.z)>16){
   result?.push(b);continue;
  }
  const [u0,v0]=project(a),[u1,v1]=project(b),du=u1-u0;
  if(Math.max(Math.abs(u0),Math.abs(u1))>entry+.02||
     Math.max(Math.abs(v0),Math.abs(v1))>.17||Math.abs(du)<.02||
     Math.abs(v1-v0)>Math.abs(du)*.08){
   result?.push(b);continue;
  }
  if(!result)result=points.slice(0,i);
  result[result.length-1]=withDeck(a);
  const reverse=du<0;
  for(let j=0;j<sections.length;j++){
   const t=(sections[reverse?sections.length-1-j:j]-u0)/du;
   if(t>1e-7&&t<1-1e-7)
    result.push(withDeck({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t}));
  }
  result.push(withDeck(b));
 }
 return result??points;
}
