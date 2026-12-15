import {fixtureBase, fixtureContact, type PavingSource} from '../tirana-neighbourhood/raisedPaving';
import type {StreetModel} from './streetModels.mjs';

type Contact = {x:number; z:number};
const deckGap = .009;

// These are local mesh offsets, not new geographic positions. A shelter's
// deck and an exposed sign post have different origins in streetModels.
export function stopMount(model:StreetModel, paving:PavingSource) {
  const sin=Math.sin(model.yaw), cos=Math.cos(model.yaw);
  const contact=(x:number,z:number):Contact=>({
    x:model.x+x*cos+z*sin,
    z:model.z-x*sin+z*cos
  });
  const deck=model.parts.find(p=>p.transitFinish==='deck');
  if(deck){
    const [x,y,z]=deck.p, [w,h,d]=deck.s;
    const offset=y+h/2-deckGap;
    // Keep the rigid deck level across a lowered crossing. A corner outside
    // the streamed walk must not prevent its other contacts from lowering.
    const probes=[contact(x,z)];
    for(const side of [-1,1])for(const end of [-1,1]){
      probes.push(contact(x+side*w/2,z+end*d/2));
    }
    return (base:number)=>{
      const fallback=base+offset;
      let highest=-Infinity;
      for(const p of probes){
        const surface=fixtureContact(paving,p.x,p.z,fallback);
        if(surface!==undefined)highest=Math.max(highest,surface);
      }
      return highest===-Infinity ? base : highest-offset;
    };
  }

  const posts=model.parts.filter(p=>p.shape==='cylinder');
  const [sign,...legs]=posts;
  if(!sign)return;
  const pole=contact(sign.p[0],sign.p[2]), offset=sign.p[1]-sign.s[1]/2;
  // Cache the original tops. Each bench support can land on a different
  // triangle or tile, but its upper joint must never detach from the slats.
  const feet=legs.map(p=>({...contact(p.p[0],p.p[2]),part:p,top:p.p[1]+p.s[1]/2}));
  return (base:number)=>{
    const surface=fixtureBase(paving,pole.x,pole.z,base+offset);
    const height=surface-offset;
    for(const foot of feet){
      const bottom=fixtureBase(paving,foot.x,foot.z,surface)-height;
      foot.part.p[1]=(foot.top+bottom)/2;
      foot.part.s[1]=foot.top-bottom;
    }
    return height;
  };
}
