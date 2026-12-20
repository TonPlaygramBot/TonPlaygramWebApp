// Visual approximations of the street-facing upper storeys only. Edge indices
// are bound to the checked footprints. See docs/tirana-street-elevations.md.
// All parts share the existing cell trim batch. No additional textures.
export function streetElevation(building, length, rows, start) {
 const parts=[];
 const {id,h,reviewedWall:wall}=building;
 const light=0xe6dfd3, dark=0x3f4040, glass=0x52616a, shade=0x393b3e;
 const add=(u,y,z,w,height,d,color)=>parts.push({u,y,z:z+.095,w,h:height,d,color});
 const band=(y,z,height,d,color)=>add(length/2,y,z,length-.04,height,d,color);
 // A stable key per physical opening. A closed shutter stays opaque.
 const glazing=(u,y,profile=3)=>{
  const key=(Number(id)+start*17+Math.round(u*31)+Math.round(y/3.2)*13)&31;
  parts[parts.length-1].bay=profile*32+key;
 };
 const pane=(u,y,w,height=1.8,trim=light,color=glass,z=.09)=>{
  add(u,y,z,w,height,.10,trim);
  add(u,y,z+.07,w-.17,height-.17,.06,color);
  parts[parts.length-1].recess=.48;
  if(color===glass||color===shade)glazing(u,y);
  if(w>1.25)add(u,y,z+.12,.07,height-.14,.05,trim);
  if(w>3.1)add(u,y+height*.27,z+.13,w-.15,.055,.055,trim);
  if(height<2.20)add(u,y-height/2,z+.10,w+.09,.085,.19,trim);
 };
 // The outer hem hangs below the attachment along the wall normal.
 const awning=(u,y,w,color)=>{
  const tilt=1.31;
  parts.push({u,y:y+.3,z:.48,w,h:.05,d:1.8,color,tilt,recess:.27});
  for(const x of [-1,0,1])parts.push({u:u+x*(w/2-.055),y:y+.3,z:.49,w:.046,h:.065,d:1.81,color:light,tilt});
  add(u,y-.6,.605,w,.12,.06,color);
 };
 // Preserve the reviewed outdoor-unit mounts and the existing cell batch.
 // Only the nearest row gets a separate lower bracket, within the detail cap.
 const condenser=(u,y,bracket)=>{
  add(u,y,.202,.83,.51,.32,0xd4d0c4);
  add(u-.078,y,.366,.51,.362,.028,0x676b69);
  if(bracket)add(u,y-.285,.183,.58,.059,.24,0x5a5b57);
 };
 const railBalcony=(u,y,w,slab,rail,round=false)=>{
  add(u,y-1.392,.268,w,.157,.54,slab);
  const z=round?.49:.5;
  for(let k=0;k<3;k++){
   const x=u+(k-1)*w/3,depth=z-(round&&k!==1?.107:0);
   for(const dy of [-1.20,-1.00,-.80,-.60])add(x,y+dy,depth,w/3-.01,.042,.048,rail);
   // Feet of the railing stay behind the slab lip.
   add(x,y-.985,depth,.047,.76,.053,rail);
  }
  for(const side of [-1,1])add(u+side*(w/2-.042),y-.926,.32,.044,.77,.051,rail);
 };
 const cap=(color)=>band(h-.10,.15,.16,.34,color);
 const upper=fn=>rows.forEach(({y},i)=>{if(i>0)fn(y,i);});

 // Keep the low-detail projection visible until this whole cell is ready.
 // The backing then covers baked windows including the ones between bays.
 // Preserve all existing street-level entrances.
 const bottom=3.24;
 const skinHeight=h-.04-bottom;
 parts.push({u:length/2,y:bottom+skinHeight/2,z:.04,w:length-.018,h:skinHeight,d:.084,color:wall});
 switch(id){
  case '1176728866':
  case '1176728867':{ // Dritan Hoxha. Narrow white ribs run down both street ends.
   const west=id==='1176728867',bays=west?10:9,step=length/bays;
   for(let j=0;j<=bays;j++){
    const u=.095+(length-.19)*j/bays;
    add(u,bottom+skinHeight/2,.20,.17,skinHeight,.39,light);
   }
   upper((y,i)=>{
    band(y-1.44,.17,.16,.35,light);
    for(let j=0;j<bays;j++){
     // Alternate solid infill and deep glazing on the bank end.
     if(west&&(j===0||j===bays-1||(j+i)%3===0))continue;
     pane((j+.5)*step,y,step-.53,2.46,wall,west?shade:glass);
    }
   });
   cap(light);
   break;
  }
  case '1303992485':{ // Studenti. White balcony aprons and shuttered centre windows.
   const ivory=0xe5ded3;
   upper((y,i)=>{
    for(const f of [.155,.843]){
     const u=length*f,w=length*.265;
     pane(u,y,w*.55,2.17,ivory,i===1&&f<.5?0xbfb5a6:shade);
     add(u,y-1.39,.328,w,.155,.66,ivory);
     add(u,y-.975,.588,w,.77,.13,ivory);
     add(u,y-.575,.588,w,.04,.15,0x835048);
     for(const side of [-1,1])add(u+side*(w/2-.05),y-.975,.266,.1,.77,.52,ivory);
    }
    pane(length*.38,y,2.06,1.65,ivory,i===2?0xbcb4a6:glass);
    pane(length*.608,y,1.93,1.65,ivory,glass);
   });
   cap(ivory);
   break;
  }
  case '1290434628':{ // Liqeni i Thatë. Pale stone piers framing deep horizontal openings.
   upper((y,i)=>{
    band(y-1.405,.17,.28,.35,wall);
    const width=length*.82;
    add(length*.53,y,.081,width,2.27,.145,0x705e51);
    for(const f of [.315,.67])
     pane(length*f,y,4.1,2.05,0x816e62,i===1?shade:glass,.18);
    for(const f of [.088,.966])add(length*f,y,.223,.77,2.81,.43,wall);
   });
   cap(wall);
   break;
  }
  case '1300707933':
  case '1300707934':
  case '1300707929':{ // The three separate blocks around the Hiqmet Buzi turn.
   const clay=0xa35b46,graphite=0x47484a;
   band((bottom+h-.52)/2,.04,h-.52-bottom,.076,clay);
   upper((y,i)=>{
    for(const f of [.124,.59]){
     add(length*f,y-1.21,.13,length*.222,.73,.09,graphite);
     pane(length*f,y,1.92,2.14,graphite,glass,.16);
    }
    for(const f of [.35,.835]){
     const u=length*f,w=.248*length;
     pane(u,y,w-.95,2.38,graphite,shade,.15);
     railBalcony(u,y,w-.83,graphite,graphite);
     if(i===1){
      for(const s of [-1,1])add(u+s*(w/2-.204),y-.033,.265,.406,3.08,.55,light);
      add(u,y+1.28,.265,w,.47,.55,light);
     }
     const drop=i===1&&id!=='1300707933'?1.38:.22;
     add(u,y+1.03-drop/2,.57,w-.89,drop,.10,0xd3c2a6);
    }
   });
   cap(light);
   break;
  }
  case '732730001':{ // Sokrat Miho: brown-framed enclosure turning a white corner.
   const painted=0xd6d5ca, timber=0x83573f, concrete=0xb1afa5;
   const cornerAtStart=start===0;
   const first=cornerAtStart?.035:.30,last=cornerAtStart?.78:.965;
   const span=(last-first)*length, u=(first+last)*length/2;
   const y=rows[1].y;
   add(u,y-.55,.224,span,.75,.44,painted);
   add(u,y+.95,.213,span,.15,.43,painted);
   const count=start===0?4:5, step=span/count;
   for(let j=0;j<count;j++)
    pane(first*length+(j+.5)*step,y+.29,step-.032,1.42,timber,glass,.306);
   // Darker soffit and exposed slab above the sheltered top floor.
   band(h-.16,.268,.205,.52,painted);
   band(h-.282,.242,.047,.43,concrete);
   const topY=rows[2].y;
   for(const f of (cornerAtStart?[.34,.73]:[.27,.66]))
    pane(length*f,topY,Math.min(1.45,length*.21),1.62,timber,shade);
   if(!cornerAtStart)condenser(.85*length,topY-.59,false);
   break;
  }
  case '424832544':{ // Selitë: white bands, interrupted by projecting red balcony fronts.
   const white=0xdbd8d1, red=0xad645b, rail=0x747773;
   const long=start===11, count=long?8:4, step=length/count;
   upper((y,i)=>{
    band(y-1.392,.21,.16,.43,white);
    for(let j=0;j<count;j++){
     const u=(j+.5)*step;
     const outward=i===1?j%3!==1:(i+j)%4===0;
     pane(u,y+.07,step*.71,2.22,white,(i+j)%3===0?shade:glass);
     if(outward){
      const w=step*.86;
      add(u,y-1.392,.255,w,.157,.53,white);
      add(u,y-.985,.485,w,.68,.095,red);
      add(u,y-.625,.49,w,.062,.112,0x96564e);
     }else{
      const w=step*.91;
      for(const dy of [-1.20,-.99,-.79,-.59])add(u,y+dy,.389,w,.034,.045,rail);
      for(const side of [-1,0,1])add(u+side*w*.43,y-.985,.39,.037,.76,.045,rail);
     }
     const greenCanvas=long&&j===5&&(i===1||i===3);
     if(greenCanvas||long&&j===3&&i<=3||!long&&j===1&&i===1){
      const cloth=parts.length;
      awning(u,y+.10,Math.min(step*.86,3.9),greenCanvas?0x626e4c:0xb4a489);
      if(greenCanvas)parts[cloth].surface=4; // striped olive canvas, reference Feb 12
     }
     if(i===2||i===4){
      if(j===1||long&&j===6)condenser(u+step*.385,y+.47,false);
     }
    }
   });
   cap(white);
   break;
  }
  case '1268839477':{ // Todi Shkurti: brick pilasters and horizontal rails above the shop level.
   const clay=0x9f5042, stone=0xe2d7c2, metal=0x55585a;
   for(const f of [.09,.501,.938]){
    add(f*length,3.25+skinHeight/2,.051,length*.102,skinHeight,.092,clay);
    parts[parts.length-1].surface=1; // fired-clay relief
   }
   upper((y,i)=>{
    for(const f of [.274,.745]){
     const u=f*length, w=.315*length;
     pane(u,y+.035,w*.87,2.29,stone,glass);
     add(u,y+1.185,.12,w+.23,.085,.212,stone);
     railBalcony(u,y,w,stone,metal);
     if(i===1&&f===.274){
      // Enclosed ground-facing tier has distinct mullions beneath its rail.
      for(const j of [-1,1])add(u+j*w*.176,y+.05,.235,.053,2.12,.053,stone);
     }
     if(i===3&&f===.745)awning(u,y+.17,w*.86,0xb1a485);
    }
   });
   cap(0xa79e8d);
   break;
  }
  case '1210708944':{ // Petro Nini Luarasi: repeated shuttered openings on the beige street face.
   const sandstone=0xe0cfb1, recess=0xab9577, shutter=0xaba499;
   const count=6;
   upper((y,i)=>{
    band(y-1.31,.042,.145,.151,sandstone);
    for(let j=0;j<count;j++){
     const u=(j+.5)*length/count;
     add(u,y,.052,2.84,2.11,.098,recess);
     pane(u,y,2.59,1.93,sandstone,glass,.094);
     // Keep the openings distinct, including half-drawn and closed shutters.
     const drop=(i+j)%5===0?1.76:(j%3===1?1.08:.33);
     add(u,y+.84-drop/2,.224,2.39,drop,.038,shutter);
     parts[parts.length-1].surface=2; // horizontal shutter slats
     add(u,y+.84-drop,.247,2.4,.052,.034,0x8b8479);
    }
   });
   cap(sandstone);
   break;
  }
  case '1185063314':{ // Don Bosko: the red rounded corner stack is separate from the other bays.
   parts[0].surface=3; // Alternate tan brick infill, pale piers and grey slab lines.
   const cream=0xe2d4b8, red=0x82443e;
   upper((y,i)=>{
    const u=length*.775,w=length*.25;
    pane(u,y,w*.83,2.24,cream,shade);
    railBalcony(u,y,w,cream,red,true);
    for(const f of [.14,.33,.50])pane(length*f,y,1.93,1.78,cream,glass);
    if(i===1)awning(u,y+.16,w*.85,0xd8d5c5);
   });
   cap(cream);
   break;
  }
  default: return [];
 }
 return parts;
}
