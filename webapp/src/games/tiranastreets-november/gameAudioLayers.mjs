// Generic game Foley from the existing CC0 city bank, not reference weapon acoustics.
const shot = {cue:'action-pop',level:.67,cutoff:11500,duration:.28};
const emptyMetal = {cue:'contact-metal',level:.13,offset:.12,rate:1.32,cutoff:6300,duration:.16};
const vehicle = {cue:'contact-metal',level:.34,rate:.91,cutoff:8200,duration:.31};
const panel = {cue:'action-pop',level:.15,rate:.76,cutoff:1550,offset:.042,duration:.17};
const concrete = {cue:'action-pop',level:.24,rate:.79,cutoff:2700,duration:.16};
const grit = {cue:'motion-cloth',level:.14,rate:1.12,cutoff:4900,offset:.055,duration:.24};
const prop = {cue:'action-pop',level:.20,rate:1.05,cutoff:3900,duration:.13};
const ground = {cue:'action-pop',level:.16,rate:.91,cutoff:1250,duration:.13};
const scuff = {cue:'motion-cloth',level:.12,rate:.78,cutoff:1800,offset:.026,duration:.18};
const glass = {cue:'contact-glass',level:.56,cutoff:9700,duration:.48};
const shards = {cue:'contact-metal',level:.11,rate:1.27,cutoff:7800,offset:.13,duration:.25};
const blast = {cue:'action-boom',level:.77,rate:.88,cutoff:9400};
const genericDebris = {cue:'contact-metal',level:.17,rate:.78,offset:.20,cutoff:2900,duration:.33};
const vehicleDebris = {...genericDebris,level:.25,rate:.89,cutoff:5400};
export function gameAudioLayers(kind, hitKind, ownMetal = false) {
  switch(kind) {
    case 'shot': return ownMetal ? [shot,emptyMetal] : [shot];
    case 'hit':
      if(hitKind==='vehicle') return [vehicle,panel];
      if(hitKind==='building') return [concrete,grit];
      if(hitKind==='prop') return [prop];
      if(hitKind==='ground') return [ground,scuff];
      return [];
    case 'fracture': return [glass,shards];
    case 'blast':
    case 'explosion': return [blast,genericDebris];
    case 'vehicle-explosion': return [blast,vehicleDebris];
    default: return [];
  }
}
