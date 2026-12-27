import {yardGatePlan,DISTANT_IRON} from './yardGatePlan.mjs';

type Box = (x:number,y:number,z:number,w:number,h:number,d:number,yaw:number,color:number,roll?:number)=>void;

// One family of finishes per house, shared by its frontage and returns.
// Limewash, stone, coping, ironwork, a second enamel and the letterbox.
const finishes = [
  [0xe2c59c,0xa48a70,0xb35a38,0x333b3a,0x50615b,0x973a30],
  [0xd6d2be,0x968d7d,0x945139,0x214640,0x40675b,0x3e665f],
  [0xe2b397,0x94715d,0xa94930,0x46352f,0x7d5141,0xa44831],
  [0xddd9cd,0x9d9a91,0x887468,0x303743,0x485768,0x455974],
  [0xcfbd99,0x8a8272,0xa56246,0x3b302b,0x72584a,0x476250],
  [0xf1dcbd,0xaaa08c,0x9a5641,0x293a45,0x4a626f,0x91372b]
] as const;
const brass = 0xc39759, shade = 0x262828;

/** Authored finishes for inferred house yards, never a source of geometry
 * for collision. Coordinates are local to the edge until the final callback.
 * Positive depth goes into the yard. Rotation order is YXZ. */
export function paintYard(row:readonly number[], near:boolean, box:Box):void {
  const [ax,az,bx,bz,height,style,gate,seed] = row;
  const length = Math.hypot(bx-ax,bz-az);
  if (!(length>=.7 && height>=.8 && gate>=0 && (gate===0 || gate>=1.4 && length-gate>=1.4)) ||
      !Number.isFinite(length+height+seed) || !Number.isInteger(style) || style<0 || style>3) return;

  const yaw = Math.atan2(az-bz,bx-ax), ux = (bx-ax)/length, uz = (bz-az)/length;
  const hash = Math.imul(seed^(seed>>>16),0x45d9f3b)>>>0;
  const [stucco,stone,tile,iron,enamel,mail] = finishes[(hash>>>8)%finishes.length];
  const wall = style===1, lattice = style===2, slats = style===3;
  const wicket = gate ? yardGatePlan(length,gate,seed)?.wicket : undefined;
  const cap = slats ? iron : lattice ? stone : tile;
  const base = wall ? height-.153 : height*(slats ? .21 : lattice ? .52 : .35);
  const top = height-(wall ? .095 : slats ? .067 : .141);

  function put(x:number,y:number,z:number,w:number,h:number,d:number,color:number,roll=0,turn=0) {
    box(ax+ux*x-uz*z,y,az+uz*x+ux*z,w,h,d,yaw+turn,color,roll);
  }
  function post(x:number,entry:boolean,end=false) {
    const w = entry ? .249 : .215;
    // Adjoining returns share their end point. The former 26.5 mm
    // setback on either end left daylight through shallow bends below
    // the coping. Broaden only the end shaft inside its existing cap.
    const shaft = end ? .258 : w;
    if (!near) {
      put(x,height/2,0,shaft,height,.243,stucco);
      return;
    }
    const h = height-.065;
    put(x,h/2,0,shaft,h,.244,stucco);
    put(x,h+.0325,0,w+.05,.065,.303,cap);
    if (wall || slats) put(x,.093,0,end ? .264 : w+.02,.186,.269,stone);
    if (wall) {
      // Fired-brick banding around the plastered pier.
      put(x,h-.105,0,end ? .264 : w+.013,.071,.264,tile);
      if (!gate) put(x,h-.198,0,end ? .264 : w+.013,.053,.264,tile);
    }
  }
  function plaster(start:number,end:number,side:number) {
    const x = (start+end)/2, w = end-start;
    put(x,.081,0,w,.162,.224,stone);
    put(x,base-.063,0,w,.064,.222,stone);
    if (w<1.1) return;
    // Let one side of the entrance carry the vine and the other the exposed
    // brick, swapping the arrangement from house to house.
    const garden = hash&8 ? 1 : -1;
    if (side!==garden) {
      const patch = start+w*(.26+(hash%7)*.04);
      const brick = Math.min(.247,w*.145);
      for (let i=-1;i<=1;i++) {
        put(patch+brick*i,.239,-.103,brick-.014,.092,.022,i ? tile : 0xb86c4c);
      }
      for (let i=0;i<2;i++) {
        put(patch+brick*(i-.5),.347,-.104,brick-.014,.092,.024,i ? 0xab6547 : tile);
      }
    }
    if (side===-garden) return;
    // Bougainvillea tucked over the coping. Each hanging shoot is angled
    // and the flower clusters sit on the outside face of its foliage.
    const vine = start+.63*w;
    const span = Math.min(.89,w*.43);
    put(vine,top-.013,-.063,span,.104,.145,0x3c512d);
    for (let i=-2;i<=2;i++) {
      const drop = .117+.03*((hash>>>((i+2)*3))&7);
      const leaf = vine+i*span*.18;
      const depth = i%2 ? -.132 : -.116;
      put(leaf,top-drop*.34,depth,span*.237,drop,.051,i%2 ? 0x537031 : 0x6b823d,i%2 ? -.55 : .43);
      if (Math.abs(i)===1) put(leaf,top-drop*.35,-.156,.087,.085,.03,
        i===-1 ? 0xb1265b : 0xe15b7a,Math.PI/4);
    }
  }
  function bars(start:number,end:number) {
    const w = end-start;
    if (w<.1) return;
    const n = Math.max(1,Math.round(w/.28));
    const center = Math.floor(n/2);
    // A welded lower stringer and alternating collars break up long runs.
    const collar = n>=5 && !!(hash&64);
    if (collar) put((start+end)/2,base+.22*(top-base),0,w,.033,.05,enamel);
    for (let i=0;i<n;i++) {
      const x = start+(i+.5)*w/n;
      const crest = i===center || !gate && w>2.45 && Math.abs(i-center)===3;
      const tip = top+.059+(crest ? .039 : 0);
      put(x,(base+tip)/2,0,.038,tip-base,.035,iron);
      if (collar && i===center) put(x,base+.22*(top-base),0,.09,.09,.066,brass,Math.PI/4);
      if (crest) {
        // Raised sleeve on the entrance bay. Long return runs use
        // the lighter stamped rings on each picket instead.
        if (gate) put(x,top-.058,0,.061,.044,.056,enamel);
        put(x,tip,0,.055,.055,.058,hash&1 ? brass : enamel,Math.PI/4);
      }
    }
  }
  function diamonds(start:number,end:number) {
    const w = end-start, h = top-base;
    const count = Math.max(1,Math.round(w/.748));
    for (let i=0;i<count;i++) {
      const x = start+w*(i+.5)/count, width = w/count;
      const roll = Math.atan2(h,width);
      // Offset the two crossing bars in depth so both faces read cleanly.
      for (const sign of [-1,1])
        put(x,(top+base)/2,.015*sign,Math.hypot(width,h),.036,.032,iron,roll*sign);
      put(x,(top+base)/2,-.032,.088,.088,.047,hash&2 ? enamel : brass,Math.PI/4);
    }
  }
  function section(start:number,end:number,gateSide:number) {
    const simple = !near && gateSide!==0;
    const setback = simple ? .014 : .134;
    const left = start+(gateSide<0 ? .151 : setback);
    const right = end-(gateSide>0 ? .151 : setback);
    const x = (left+right)/2, width = right-left;
    // Carry the same base, cap line and main posts through the LOD change.
    put(x,base/2,0,width,base,.194,stucco);
    if (wall) put(x,(base+top)/2,0,width,top-base,.254,tile);
    else if (slats && !near) put(x,(top+base)/2,0,width,top-base,.054,enamel);
    else if (simple) {
      // Use the same single proxy as the old top rail but extend it
      // down to the plinth so the distant material can retain the grille.
      const tangent=top+.0265;
      put(x,(base+tangent)/2,0,width,tangent-base,lattice ? DISTANT_IRON.lattice : DISTANT_IRON.bars,iron);
    } else put(x,top,0,width,near ? .053 : .078,.071,iron);
    // Keep the two leaves visible in the existing nine-instance far
    // budget. At distance the outer piers merge into their wall panels,
    // and the pedestrian door includes its own pair of jambs.
    if (!simple || (gateSide<0 && wicket?.side!==1)) post(left,gateSide<0,gateSide>=0);
    if (!simple || (gateSide>0 && wicket?.side!==-1)) post(right,gateSide>0,gateSide<=0);
    if (!near) {
      if (!gateSide && !wall && !slats) {
        put(x,base,0,width,.065,.227,cap);
        for (const u of [-.2,.2]) put(x+width*u,(base+top)/2,0,.099,top-base,.12,iron);
      }
      return;
    }
    if (wall) plaster(left,right,gateSide);
    else {
      put(x,base,0,width,.059,.23,cap);
      if (slats) {
        // Narrow shadow gaps between the powder-coated horizontal blades.
        const n = Math.max(3,Math.round((top-base)/.17));
        const step = (top-base)/n;
        for(let i=0;i<n;i++)
          put(x,base+step*(i+.5),0,width,step*.77,.053,i%3 ? enamel : iron);
      }
    }
    const bays = Math.max(1,Math.ceil(width/(wall ? 4.35 : 3.14)));
    for (let i=0;i<bays;i++) {
      const a = left+i*width/bays, b = left+(i+1)*width/bays;
      if (i) post(a,false);
      if (style===0) bars(a+.103,b-.103);
      if (lattice) diamonds(a,b);
    }
  }
  function leaf(edge:number,sign:number) {
    // Half-folded gate, hinged into the post. Keep the two panels entirely
    // outside the player's central opening, even for a narrow entrance.
    const run = Math.max(0,gate/2-.79), inset = .721;
    const turn = -Math.atan2(inset,sign*run), width = Math.hypot(run,inset);
    const high = top+.011, low = .079, middle = low+.31*high;
    // Reserve 70 cm per side even on narrower custom apertures. The
    // raised lever projects 123.5 mm out of the plane at its widest.
    const pivot=Math.min(.0025,gate/2-run-.7-.124*inset/width);
    // The stile clears the masonry. Only the hinge barrel overlaps
    // the jamb. Offset the hardware towards the pavement on both leaves.
    function plate(u:number,y:number,w:number,h:number,d:number,color:number,roll=0,out=0) {
      const along=pivot+(run*u+inset*out)/width;
      const depth=.063+(inset*u-run*out)/width;
      put(edge+sign*along,y,depth,w,h,d,color,roll,turn);
    }
    const x = width/2;
    if (!near) {
      // The detailed hinge straps disappear here. Extend the hinge
      // end into its support, including the shallower wicket jamb.
      const depth=wall || slats ? .061 : lattice ? DISTANT_IRON.cross : DISTANT_IRON.pickets;
      plate(x-.034,(high+low)/2,width+.068,high-low,depth,enamel);
      return;
    }
    plate(x,high,width,.065,.067,iron);
    plate(x,(middle+low)/2,width,middle-low,.049,enamel);
    plate(width-.035,(low+high)/2,.069,high-low,.077,iron);
    plate(x,middle,width,.058,.061,iron);
    plate(.032,(low+high)/2,.064,high-low,.074,iron);
    // A pair of projecting hinge barrels and an inset kick plate.
    for (const y of [low+.11,high-.104]) plate(.022,y,.054,.111,.103,shade);
    plate(x,(middle+low)/2,width-.19,(middle-low)*.59,.057,iron);
    const rise=high-middle, mid=(high+middle)/2;
    if (wall) {
      plate(x,mid,width-.09,rise,.043,enamel);
      for (const f of [.28,.72]) plate(width*f,mid,.041,rise,.059,iron);
      plate(x,mid,.12,.12,.069,brass,Math.PI/4);
    } else if (slats) {
      const bands=Math.max(3,Math.round(rise/.148));
      for(let i=0;i<bands;i++)
        plate(x,middle+rise*(i+.5)/bands,width-.08,rise*.84/bands,.045,i%3 ? enamel : iron);
    } else if (lattice) {
      const reach = width-.063;
      for (const s of [-1,1])
        plate(reach/2,mid,Math.hypot(reach,rise),.041,s===1 ? .04 : .051,iron,
          s*Math.atan2(rise,reach));
      plate(reach/2,mid,.124,.124,.069,hash&2 ? enamel : brass,Math.PI/4);
    } else {
      for (let i=1;i<=5;i++) plate(i*width/6,mid,.031,rise,.037,iron);
      plate(x,high-rise*.21,width-.09,.037,.043,iron);
      plate(x,high-rise*.21,.086,.086,.055,brass,Math.PI/4);
    }
    // Separate lock case, spindle and return lever. Even on the shorter
    // leaves the lever turns towards the hinge, away from the walkway.
    const lock=width-.052, grip=Math.min(.998,high-.112);
    plate(lock,grip-.032,.079,.156,.095,shade);
    plate(lock,grip,.035,.038,.071,brass,0,.073);
    plate(lock-.054,grip,.145,.031,.029,brass,0,.109);
  }

  function pedestrianDoor() {
    if (!wicket) return;
    const {inner,center:x,side,width:w,pitch}=wicket;
    const floor=.055, high=top+.009;
    if (!near) {
      put(x,high/2,0,pitch+.249,high,.09,iron);
      return;
    }
    post(inner,true);
    // Inset the closed wicket in the boundary itself. Its sill and
    // handle stay inside the old wall strip. No extra street paving.
    put(x,floor/2,0,w,floor,.243,stone);
    const band=wall ? high*.76 : high*.413;
    put(x,(band+floor)/2,0,w,band-floor,.05,enamel);
    put(x,(band+floor)/2,0,w-.201,(band-floor)*.68,.058,iron);
    for (const s of [-1,1]) put(x+s*(w/2-.032),(floor+high)/2,0,.064,high-floor,.071,iron);
    for (const h of [floor+.019,band,high]) put(x,h,0,w,.053,.062,iron);
    // Different iron profiles share their enamel with the driveway.
    const rise=high-band, mid=(high+band)/2;
    if (slats) {
      const n=Math.max(3,Math.round(rise/.148));
      for(let i=0;i<n;i++) put(x,band+rise*(i+.5)/n,0,w-.08,rise*.84/n,.043,i%3 ? enamel : iron);
    } else if (lattice) {
      const span=w-.11;
      for(const sign of [-1,1]) put(x,mid,.015*sign,Math.hypot(span,rise),.034,.033,
        iron,sign*Math.atan2(rise,span));
      put(x,mid,-.038,.12,.12,.036,brass,Math.PI/4);
    } else {
      for(let i=-2;i<=2;i++) put(x+i*w/6,mid,0,.03,rise,.035,iron);
      if (!wall) put(x,high-rise*.21,0,w-.08,.037,.044,iron);
    }
    // Folded diamond or lozenge in relief on the lower iron panel.
    // Eight connected facets share the panel depth, even on short doors.
    const cy=(band+floor)/2, radiusX=(w-.201)*.4, radiusY=(band-floor)*.25;
    const bevel=hash&4 ? .42 : .71;
    for (const sx of [-1,1]) for (const sy of [-1,1]) {
      const cornerX=radiusX*sx*bevel, cornerY=radiusY*sy*bevel;
      for (const [ex,ey] of [[sx*radiusX,0],[0,sy*radiusY]])
        put(x+(ex+cornerX)/2,cy+(ey+cornerY)/2,-.034,
          Math.hypot(ex-cornerX,ey-cornerY)+.009,.018,.018,enamel,
          Math.atan2(ey-cornerY,ex-cornerX));
    }
    put(x,cy,-.034,.064,.064,.021,brass,Math.PI/4);
    const lock=x-side*(w/2-.064), grip=high*.68;
    put(lock,grip,-.04,.099,.19,.049,shade);
    // The old lever sat flush against the case. Seat the spindle into
    // both castings and leave a finger gap without widening the wall.
    put(lock,grip+.022,-.091,.033,.037,.072,brass);
    put(lock+side*.047,grip+.022,-.13,.137,.032,.028,brass);
    for(const y of [floor+.11,high-.104])put(x+side*w/2,y,-.038,.053,.106,.071,iron);
  }

  if (!gate) return section(0,length,0);
  const a = (length-gate)/2, b = a+gate;
  section(0,a-(wicket?.side===-1 ? wicket.pitch : 0),1);
  section(b+(wicket?.side===1 ? wicket.pitch : 0),length,-1);
  pedestrianDoor();
  // Only this shallow paving crosses the opening. The leaves clear it.
  const count = near ? Math.max(2,Math.round(gate/.83)) : 1;
  const slab = gate/count;
  for (let i=0;i<count;i++)
    put(a+(i+.5)*slab,.029,.341,slab-.013,.058,.956,i%2 ? 0xbeb5a7 : 0xcac3b6);
  leaf(a,1);
  leaf(b,-1);
  if (!near) return;

  // Flush channel drain in the existing threshold. No paving is extended
  // onto a public path and no upright crosses the opening.
  const grille=gate-.18;
  put(length/2,.058,-.061,grille,.012,.122,shade);
  for (const edge of [-1,1])
    put(length/2,.064,-.061+edge*.051,grille,.012,.018,iron);
  // Four pressed grates. Reserve three physical seams in the same
  // footprint and spend the remaining instances on the gate hardware.
  for (let i=1;i<4;i++)
    put(length/2+grille*(i/4-.5),.064,-.061,.035,.011,.101,iron);

  const postA = a-.151, postB = b+.151;
  const boxX = hash&1 ? postA : postB;
  const bellX = hash&1 ? postB : postA;
  const entry = Math.min(1.064,height*.613,height-.374);
  put(boxX,entry,-.142,.208,.226,.052,mail);
  put(boxX,entry+.064,-.17,.158,.027,.016,shade);
  put(boxX,entry-.035,-.169,.092,.043,.016,0xece2ce);
  put(bellX,entry,-.138,.098,.174,.039,iron);
  put(bellX,entry-.04,-.159,.036,.036,.014,brass);
  // A pair of warm glass porch lights under small metal hoods.
  for (const x of [postA,postB]) {
    put(x,height-.161,-.142,.106,.142,.06,0xffe5a2);
    put(x,height-.094,-.142,.159,.044,.071,iron);
    put(x,height-.237,-.142,.136,.022,.068,iron);
  }
}
