// Game-only registrations, not imported or verified against any real registry.
// Keep the high-frequency traffic IDs in a dedicated, collision-free range.
// The remaining game IDs use a bounded probe with an independent namespace.
const LETTERS='ABCDEFGHJKLMNPQRSTUVWXYZ';
const SPACE=LETTERS.length**4*1000;
const TRAFFIC_SPACE=1_000_000;
export function appearanceHash(id) {
 let n=2166136261;
 for(const c of String(id)){n^=c.codePointAt(0);n=Math.imul(n,16777619);}
 return n>>>0;
}
function plateText(i) {
 const digits=String(i%1000).padStart(3,'0');
 let k=Math.floor(i/1000),letters='';
 for(let j=0;j<4;j++){letters=LETTERS[k%LETTERS.length]+letters;k=Math.floor(k/LETTERS.length);}
 return letters.slice(0,2)+' '+digits+' '+letters.slice(2);
}
export class CivilianPlateRegistry {
 constructor(){this.ids=new Map();this.used=new Set();}
 plateFor(id) {
  id=String(id);
  if(this.ids.has(id))return this.ids.get(id);
  const match=/^traffic-(0|[1-9][0-9]*)$/.exec(id),traffic=match?Number(match[1]):-1;
  let slot;
  if(Number.isSafeInteger(traffic)&&traffic>=0&&traffic<TRAFFIC_SPACE)
   slot=(traffic*7919+127931)%TRAFFIC_SPACE;
  else {
   const size=SPACE-TRAFFIC_SPACE;
   slot=TRAFFIC_SPACE+appearanceHash(id)%size;
   while(this.used.has(slot)){
    slot=TRAFFIC_SPACE+(slot-TRAFFIC_SPACE+1)%size;
   }
  }
  this.used.add(slot);
  const plate=plateText(slot);
  this.ids.set(id,plate);
  return plate;
 }
 clear(){this.ids.clear();this.used.clear();}
}
// Weighted, model-appropriate example paint finishes. These are original
// game colors, not a claim of measured Albanian registration frequency.
const neutral=['#e4e4e3','#191c21','#b1b5b8','#666a70','#252b31','#ecebea','#92989c','#333a4a'];
export const PAINT_PROFILES=Object.freeze({
 'passenger-van':{materials:['Van paint'],colors:[...neutral,'#245361','#334274','#7b3833']},
 'cargo-van':{materials:['Van paint'],colors:['#eeeae0','#e9eeec','#c0c6c6','#9ca4ac','#285660','#a84c23']},
 audi:{materials:['a8texture12__prim_env_4_spec','a8texture12__sec_env_4_spec'],colors:[...neutral,'#20354d','#665747','#275066','#752d38','#304c42','#abb5bb']},
 ford:{materials:['Car_Paint'],colors:[...neutral,'#33516d','#ae362e','#d0a172','#1f5291','#417260','#9c4730','#87a5b1']},
 bmw:{materials:['Car_Paint'],colors:[...neutral,'#154d8a','#a62b2c']},
 range:{materials:['Car_Paint'],colors:[...neutral,'#29383b','#3d5047','#735e47']},
 jaguar:{materials:['Body','Body_blue'],colors:[...neutral,'#174037','#20334c','#96332e','#23627e','#5e2635','#a39886','#36553d']},
 landrover:{materials:['Pintura'],colors:['#465748','#a7aeaa','#e7e6df','#24292d','#3d4a49','#a69b82']},
 ferrari:{materials:['Body_Color'],colors:['#cf241e','#cf241e','#d6b228','#e6e4df','#26292c','#17427b']},
 // The actual source depicts a one-off black model. Preserve its appearance.
});
export function civilianPaint(assetId,id) {
 const profile=PAINT_PROFILES[assetId];
 if(!profile)return undefined;
 // Keep explicitly parked showroom exemplars in their authored finish.
 if(String(id).startsWith('collection-'))return undefined;
 return {materials:profile.materials,color:profile.colors[appearanceHash(id+'|paint|'+assetId)%profile.colors.length]};
}
// Native +X nose coordinates measured on the existing embedded Draco meshes.
// [signed X, Y, half-width center Z, width, height]. Both faces use the
// same fictional identifier when both mounts are supported. Benz and Fiat use their authored plate bounds
// (rather than a second unrelated bumper location). No runtime mesh raycasts.
export const PLATE_MOUNTS=Object.freeze({
 // +X sockets immediately outside the original coachwork's stamped plates.
 'passenger-van':[[2.502,.558,0,.50,.128],[-2.481,.767,0,.50,.128]],
 'cargo-van':[[2.502,.558,0,.50,.128],[-2.481,.767,0,.50,.128]],
 benz:[[2.6103,.435,0,.52,.11],[-2.4863,.821,0,.52,.11]],
 audi:[[2.5911,.47,0,.52,.11],[-2.590,.56,0,.52,.11]],
 ford:[[1.9583,.52,0,.52,.11],[-2.0342,.62,0,.52,.11]],
 bmw:[[2.1220,.27,0,.52,.11],[-2.3365,.49,0,.52,.11]],
 range:[[2.4322,.69,0,.52,.11],[-2.4408,.90,0,.52,.11]],
 fiat:[[1.8861,.3866,0,.526,.128],[-1.7924,.7953,0,.52,.11]],
 jaguar:[[2.3430,.57,0,.52,.11],[-2.3060,.90,0,.52,.11]],
 ferrari:[[2.2707,.47,0,.52,.11],[-2.2596,.51,0,.52,.11]],
 // The centre-front Bugatti grille cannot support a flat, full-size plate
 // without a floating 20 cm stand-off. Use the measured rear registration only.
 bugatti:[[-2.1780,.56,0,.52,.11]],
 landrover:[[2.5119,.65,0,.52,.11],[-2.2660,.64,0,.52,.11]],
 'golf-gti':[[2.1383,.57,0,.52,.11],[-2.0654,.74,0,.52,.11]],
});
