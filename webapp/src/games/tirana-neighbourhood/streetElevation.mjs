// Visual approximations of the street-facing upper storeys only. Edge indices
// are bound to the checked footprints. See docs/tirana-reviewed-street-fronts.md,
// docs/tirana-reviewed-corner-port.md, docs/tirana-west-lake-fronts.md
// and docs/tirana-corridor-fronts.md.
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
 const shutter=(u,y,w,drop,color)=>{
  add(u,y+.83-drop/2,.224,w,drop,.038,color);
  parts[parts.length-1].surface=2;
  add(u,y+.83-drop,.247,w,.052,.034,0x8b8479);
 };
 const terrace=(u,y,w,slab,rail,open=false)=>{
  add(u,y-1.39,.31,w,.15,.63,slab);
  if(!open)add(u,y-1.11,.55,w,.43,.12,slab);
  for(const dy of open?[-1.20,-1.00,-.80,-.59]:[-.84,-.59])add(u,y+dy,.55,w,.044,.05,rail);
  const sections=Math.ceil(w/1.38);
  for(let j=0;j<=sections;j++)
   add(u+(j/sections-.5)*(w-.08),y-(open?.95:.74),.55,.04,open?.76:.35,.05,rail);
 };

 // Keep the low-detail projection visible until this whole cell is ready.
 // The backing then covers baked windows including the ones between bays.
 // Preserve all existing street-level entrances.
 const bottom=3.24;
 const skinHeight=h-.04-bottom;
 parts.push({u:length/2,y:bottom+skinHeight/2,z:.04,w:length-.018,h:skinHeight,d:.084,color:wall});
 switch(id){
  case '1184338118':{ // Bajram Curri. Violet plaster and continuous pale string courses.
   const bays=16,step=length/bays;
   upper((y,i)=>{
    band(y-1.31,.12,.13,.23,light);
    for(let j=0;j<bays;j++){
     const u=(j+.5)*step,wide=j%4===0||j%4===3;
     pane(u,y,wide?2.59:1.67,1.88,light,glass);
     if(!wide&&((i===2&&j%4===1)||(i===3&&j%4===2)))shutter(u,y,1.51,i===2?.75:1.43,0xc4beb6);
     if(!wide&&i===2&&j%4===1)condenser(u,y-1.10,false);
    }
   });
   cap(0x685650);
   break;
  }
  case '1539134582':{ // Delvina. The short return beside the blue balcony sign.
   upper((y,i)=>{
    const left=.36*length,right=.77*length;
    pane(left,y,1.68);
    pane(right,y,i===3?3.31:1.85,1.86);
    if(i===3){
     shutter(left,y,1.52,1.13,0xa76040);
     awning(right,y+.16,3.75,0xd9cdb7);
    }
    if(i===4){
     shutter(left,y,1.52,.65,0x506155);
     shutter(right,y,1.69,.67,0x506155);
     condenser(right-.43,y-1.10,true);
    }
    if(i===5)for(const u of [left,right]){
     add(u,y-.78,.28,1.89,.23,.25,0x835e4a);
     add(u,y-.59,.28,1.79,.16,.19,0x697351);
    }
   });
   cap(0x85776d);
   break;
  }
  case '380042288':{ // AMF. Single vertical stack and pale projecting corner panel.
   const frame=0xbebdb7;
   upper(y=>pane(.45*length,y,1.68,2.05,frame,shade));
   add(.83*length,bottom+skinHeight/2,.115,.324*length,skinHeight,.21,frame);
   add(.83*length,bottom+skinHeight/2,.23,.292*length,skinHeight-.43,.04,light);
   cap(light);
   break;
  }
  case '480743939':{ // Selim Brahja. The iron rail continues around the corner.
   const y=rows[1].y,gable=start===0;
   for(const f of gable?[.23,.49,.75]:[.31,.61])
    pane(f*length,y,gable?1.78:2.12,2.19,0x695447,shade);
   terrace(length/2,y,length-.08,wall,0x493e38);
   band(h-.13,.30,.21,.6,0x6c6f6e);
   break;
  }
  case '1267688573':{ // Ali Demi. Plain brick return with a slim window stack.
   parts[0].surface=1;
   upper(y=>{
    pane(.28*length,y,1.51,1.68,0xbdb4a8);
    pane(.64*length,y,1.55,1.72,0xc6bdb1);
   });
   cap(0x79665a);
   break;
  }
  case '449530204':{ // Zhan d’Ark. The edge runs from the gap back towards the bridge.
   const ochre=0xcaad78;
   upper((y,i)=>{
    if(i===1){
     const step=length/6;
     for(let j=0;j<6;j++)pane((j+.5)*step,y,step-.04,2.25,dark,glass);
     band(y+1.22,.30,.15,.55,dark);
     return;
    }
    for(const f of [.31,.77]){
     const u=f*length,w=length*.286;
     if(i===6||(i===4&&f<.5)){
      pane(u,y,w-.56,2.23,ochre,shade);
      terrace(u,y,w,ochre,0x625d51);
     }else pane(u,y,w,1.79,0xd5cdbf,glass);
     if(i===5&&f<.5)awning(u,y+.18,w,0x97846e);
    }
    pane(length*.081,y,1.04,1.38);
    if(i===3||i===5||i===7)condenser(length*.139,y-.42,false);
   });
   break;
  }
  case '1307773703':{ // Dafinave. The two blue terraces step out below the cream top floor.
   const cream=0xe0d3ba,blue=0x739eb7,wood=0x634f43;
   upper((y,i)=>{
    if(i===3)band(y-.08,.05,3,.099,cream);
    for(const f of [.31,.55,.79]){
     if(i===1&&f>.7)continue;
     pane(length*f,y,1.92,2.07,wood,f===.55?glass:shade);
     if(i===2&&f!==.55)shutter(length*f,y,1.76,.95,0x997a5f);
    }
    const span=i===1?.70:.98;
    terrace(length*span/2+.06,y,length*span,i===3?light:blue,i===3?dark:light);
    if(i===2){
     for(const f of [.42,.69])condenser(length*f,y+.81,false);
     band(y+1.27,.29,.12,.58,0x905746);
    }
   });
   band(h-.13,.32,.19,.65,0x844c3e);
   break;
  }
  case '1232994921':{ // Shtjefen Gjecovi. Pale tiles, narrow lights and recessed balconies.
   const joint=0xaa9383,brick=0x9d604a;
   add(.035*length,bottom+skinHeight/2,.045,.069*length,skinHeight,.084,brick);
   for(let j=1;j<8;j++)add(length*j/8,bottom+skinHeight/2,.019,.033,skinHeight,.045,joint);
   upper((y,i)=>{
    for(const dy of [-1.27,.33])band(y+dy,.02,.035,.048,joint);
    pane(length*.135,y,1.38,2.22,joint,shade);
    for(const dy of [-1.05,-.86,-.67])add(length*.135,y+dy,.27,1.52,.044,.05,light);
    for(const f of [.25,.43,.565,.685,.89]){
     const w=f===.43||f===.565?1.02:1.94;
     pane(length*f,y,w,1.88,0xd7caba,glass);
     if(i===2&&(f===.25||f===.685||f===.89))shutter(length*f,y,w-.16,f===.685?.81:1.46,0xbcb5a8);
    }
   });
   break;
  }
  case '1317722127':{ // Pjetër Budi. Paired balconies and green piers on the street wall.
   const red=0xa35041;
   for(const f of [.21,.405,.663,.904]){
    const u=f*length,w=.151*length;
    add(u,bottom+skinHeight/2,.05,w,skinHeight,.096,red);
    parts[parts.length-1].surface=1;
    upper((y,i)=>{
     pane(u,y,w*.7,2.09,light,shade);
     terrace(u,y,w+.18,light,0x66645e,true);
     if(i===1&&f===.21)awning(u,y+.08,w+.11,0xd2c0ac);
    });
   }
   upper((y,i)=>{
    for(const f of [.056,.535,.784])pane(length*f,y,1.73,1.62);
    if(i===1)shutter(length*.535,y,1.57,1.40,0xd9d4c8);
    if(i===1||i===2)condenser(length*.727,y-.21,false);
   });
   break;
  }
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
  // Paired views in docs/tirana-corridor-fronts.md. Dimensions below
  // describe the visible rhythm on one retained face per building.
  case '173614256':{ // Asllan Rusi. Recessed upper strip under projecting ribs.
   const pitch=length/32;
   band(3.48,.18,.42,.38,0xd1d0c4);
   for(let j=0;j<32;j++){
    const u=(j+.5)*pitch;
    add(u,4.91,.052,pitch-.18,2.38,.06,0x495962);
    glazing(u,4.91);
    add(u,4.92,.31,.18,2.79,.64,wall);
    add(u,6.24,.51,.23,.26,1.12,0x9f9e95);
   }
   cap(0x777c7e);
   break;
  }
  case '463111206':{ // Spitali i Traumës, low wing adjoining the gate.
   const y=rows[1].y;
   for(const f of [.19,.5,.81]){
    const u=length*f;
    pane(u,y,2.08,1.52,0xccc9bf);
    add(u,y-.62,.22,1.91,.21,.06,dark);
   }
   cap(0x918e86);
   break;
  }
  case '454115131':{ // Casa Italia. Broad display grid and charcoal spandrels.
   const pitch=length/5;
   upper(y=>{
    band(y-1.25,.13,.59,.15,0x333d44);
    for(let j=0;j<5;j++){
     const u=(j+.5)*pitch;
     pane(u,y+.1,pitch-.27,2.17,0xd3cfc5);
    }
   });
   for(let j=1;j<5;j++)add(j*pitch,h/2+1.6,.21,.32,h-3.34,.38,0xd5cfc0);
   cap(0x4c5b5c);
   break;
  }
  case '289794187':{ // Terminal Center: the metal shade at the glass end.
   upper(y=>{
    for(let j=0;j<8;j++)pane((j+.5)*length/8,y,length/8-.11,2.57,0x7e8e91);
    for(const dy of [-1.36,-1.19,-1.02])band(y+dy,.29,.068,.51,0x9d9e91);
   });
   for(let j=1;j<8;j++)add(j*length/8,h/2+1.6,.34,.12,h-3.34,.58,0xc6c6bd);
   cap(0xa19e93);
   break;
  }
  case '1175780292':{ // Warm apartment block beyond the tyre shop.
   for(const f of [.31,.66])add(f*length,h/2+1.6,.026,length*.18,h-3.36,.052,0x804a41);
   upper(y=>{
    for(const f of [.055,.109,.265,.312,.36,.61,.66,.71,.94])pane(f*length,y,1.27,1.81,0xd0b19a);
    for(const f of [.187,.49,.822]){
     const u=f*length;
     pane(u,y,3.94,2.36);
     add(u,y-1.09,.37,4.2,.72,.64,0xd7c6ab);
     add(u,y-.67,.62,4.23,.07,.12,0x675f58);
    }
   });
   cap(0x874f40);
   break;
  }
  case '1313225222':{ // The retained facets trace the curved clinic at the junction.
   upper((y,i)=>{
    const open=i===3||i===5;
    if(open){
     pane(length/2,y,length-.32,2.57,wall,shade);
     terrace(length/2,y,length-.08,wall,i===5?light:wall,i===5);
     if(i===3&&start>=3)shutter(length*.62,y,1.14,1.61,light);
    }else{
     const n=Math.ceil(length/1.32),step=(length-.2)/n;
     for(let j=0;j<n;j++)pane(.1+(j+.5)*step,y,step-.018,i===1?2.65:1.91,light);
     if(i===2&&start===4)awning(length/2,y,length-.39,0xd9d2c3);
    }
    band(y-1.39,.17,.2,.35,wall);
   });
   cap(0x81776b);
   break;
  }
  case '1115505114':{ // Brick-red base and shaded top on the Muhamed Deliu return.
   const red=0xa55b53,trim=0xeee6d9;
   upper((y,i)=>{
    if(i===1||i===5)band(y-.064,.016,3.12,.03,red);
    if(i===5){
     for(let j=0;j<6;j++)pane((j+.5)*length/6,y+.21,length/6-.12,1.91,red,shade);
    }else if(start===0){
     pane(length*.41,y,1.12,1.78,trim);
     pane(length*.55,y,1.94,1.78,trim);
     if(i===1)pane(length*.78,y,2.36,1.87,trim);
     else shutter(length*.55,y,1.77,i===2?.79:1.12,0xb5ab9a);
     if(i===3)condenser(length*.55,y-.99,true);
    }else{
     for(const f of [.13,.85]){
      const x=f*length;
      pane(x,y,3.3,2.19,trim,shade);
      terrace(x,y,3.91,trim,0x767475);
      if(i===2)awning(x,y,3.44,f<.5?0xdacbad:0x829482);
     }
     for(const f of [.42,.61])pane(length*f,y,1.69,1.89,trim);
    }
   });
   cap(0x675451);
   break;
  }
  case '725886387':{ // Recessed parking levels stay unlit, including after dark.
   const n=5,step=length/n;
   upper(y=>{
    for(let j=0;j<n;j++){
     const u=(j+.5)*step;
     add(u,y+.15,.09,step-.45,2.4,.17,0x343637);
     add(u,y-.99,.15,step,.17,.25,wall);
     add(u,y-.22,.17,step,.14,.28,light);
     for(let k=0;k<14;k++)add(u+((k+.5)/14-.5)*(step-.45),y-.61,.165,.13,.71,.16,wall);
    }
    band(y-1.3,.18,.45,.36,wall);
   });
   band(h-.31,.24,.26,.51,light);
   cap(wall);
   break;
  }
  case '725694958':{ // The awning stacks turn onto the short chamfer at the bend.
   const chamfer=start===5;
   upper((y,i)=>{
    const centers=chamfer?[.5]:[.19,.52,.825];
    for(const f of centers){
     const x=length*f,w=chamfer?3.71:3.93;
     pane(x,y,w,2.23,light,shade);
     if(i!==1&&!(chamfer&&i===3))terrace(x,y,w+.25,wall,0x777477);
     if(i===2||i===4)awning(x,y+.14,w,i===4&&chamfer?0xac8270:0x827e78);
     if(i===1||i===4)condenser(x+w/2+.56,y-.83,false);
    }
    if(!chamfer)for(const f of [.368,.685])pane(length*f,y,1.2,1.78);
    band(y-1.39,.053,.084,.09,0xedd6cc);
   });
   cap(wall);
   break;
  }
  case '1313105622':{ // Cream corner. The enclosed balcony breaks the stack.
   const face=start===5,ivory=0xe6dfd3;
   upper((y,i)=>{
    if(face){
     for(const f of [.31,.47,.61]){
      const x=f*length;
      pane(x,y,1.8,1.83,ivory);
      if(f===.61&&i<5)shutter(x,y,1.65,i===1?1.7:.99,0xcabfae);
      if(f===.47&&i<5)terrace(x,y,2.46,ivory,ivory,true);
     }
    }else{
     pane(length*.385,y,1.92,1.69,ivory);
     pane(length*.75,y,1.82,1.68,ivory);
     if(i===2||i===4)condenser(length*.51,y-.25,i===2);
    }
    const x=length*(face?.9:.152),w=4.11;
    pane(x,y,w,2.36,ivory,shade);
    terrace(x,y,w+.21,ivory,0x958f81);
    if(i===3&&!face)awning(x,y+.12,w,0x4e6253);
   });
   band(h-.21,.29,.37,.58,wall);
   break;
  }
  case '725919733':{ // Off-white panels, inset salmon reveals and stepped upper balconies.
   const salmon=0xd99587,concrete=0x868986;
   band(h-3.2,.015,6.32,.028,salmon);
   for(const j of [2,6]){
    const x=(j+.5)*length/9;
    add(x,bottom+4.76,.023,3.4,9.52,.04,salmon);
    for(const side of [-1,1])add(x+side*1.63,bottom+4.76,.18,.15,9.52,.36,concrete);
   }
   upper((y,i)=>{
    if(i<4)for(const dy of [-1.14,-.31,.52,1.35])band(y+dy,.012,.028,.022,0xc7c3be);
    for(let j=0;j<9;j++){
     const x=(j+.5)*length/9;
     pane(x,y,2.22,1.87,i<4?light:salmon);
     if(i<4&&(j===1||j===4||j===7))condenser(x+1.53,y-.54,i===1);
     if(i===5&&j%2===0){
      terrace(x,y,3.48,0xb3b1aa,concrete);
      add(x,y+1.32,.32,3.68,.13,.66,concrete);
     }
    }
   });
   break;
  }
  case '1313105632':{ // Pale stair-step trim on red, with green shutters and yellow slabs.
   const gold=0xedc487,green=0x354847,n=start===16?4:start===20?3:2;
   if(start===18)band(bottom+skinHeight/2,.018,skinHeight,.03,gold);
   upper((y,i)=>{
    if(i%2===0)band(y-1.41,.105,.14,.2,light);
    for(let j=0;j<n;j++){
     const x=(j+.5)*length/n;
     pane(x,y,2.14,2.1,dark);
     if((start===20&&j===1)||(start===16&&j===2)||(start===18&&j===0)){
      terrace(x,y,2.92,start===20?gold:wall,green,true);
      if(i===3)awning(x,y,2.87,0xb6ab88);
     }else if((i+j+start)%3!==0)shutter(x,y,1.99,i===1?.94:1.87,green);
    }
   });
   break;
  }
  case '1312988322':{ // Solid tiled return. Keep the street-level entrances untouched.
   if(start===0){
    const joint=0xb97a60;
    for(let i=1;i<14;i++)add(length*i/14,bottom+skinHeight/2,.016,.035,skinHeight,.024,joint);
    upper(y=>band(y-1.31,.019,.053,.025,joint));
    break;
   }
   // The pale section swaps sides above the projecting clay frame.
   upper((y,i)=>{
    const high=i>=6, split=length*.5;
    const u=high?split/2:(length+split)/2;
    add(u,y-.064,.022,split,3.12,.04,0xe1d6c7);
    for(let j=0;j<10;j++){
     const x=(j+.5)*length/10;
     const clay=high?x>split:x<split;
     const z=high&&clay?.34:.09;
     if(z>.1)add(x,y-.064,.165,length/10,3.12,.31,wall);
     pane(x,y,clay?2.85:2.16,clay?2.63:2.24,clay?0x864f40:light,clay?shade:glass,z);
     if(clay)add(x,y-.79,z+.15,2.79,.085,.068,0x393839);
    }
   });
   break;
  }
  case '1175486093':{ // Flush Juliet balconies and vertical dark frames on the side lane.
   const metal=0x424344,n=start===0?6:5;
   upper((y,i)=>{
    if(i===4)band(y-.06,.02,3.18,.033,0x904e3e);
    for(let j=0;j<n;j++){
     const x=(j+.5)*length/n,w=j%3===0?2.63:1.65;
     pane(x,y,w,2.34,metal);
     if((j+i+start)%4===1)shutter(x,y,w-.11,i===1?1.74:.93,0x747678);
     for(const dy of [-1.10,-.34])add(x,y+dy,.31,w+.05,.054,.057,metal);
     for(let k=0;k<4;k++)add(x+(k/3-.5)*w,y-.72,.31,.039,.76,.047,metal);
     if(j%3===1&&i<4)condenser(x+1.35,y+.31,i===1);
    }
   });
   break;
  }
  case '713118668':{ // Peach balconies and a tall first-floor ribbon of glazing.
   const frame=0x363737;
   upper((y,i)=>{
    if(i===1){
     for(let j=0;j<5;j++)pane((j+.5)*length/5,y,length/5-.06,2.54,frame);
     band(y-1.37,.135,.25,.24,0xe3d3bf);
    }else{
     for(const f of [.27,.73])pane(f*length,y,3.11,2.41,frame,shade);
     terrace(length/2,y,length-.16,wall,frame,true);
     if(i===3&&start===9)awning(length*.34,y,3.11,0xdcc7a7);
    }
   });
   break;
  }
  case '713118669':{ // Narrow projecting bays above the market.
   const frame=0x4e3b35;
   upper((y,i)=>{
    if(i===1){
     for(let j=0;j<2;j++)pane((j+.5)*length/2,y,length/2-.06,2.74,frame);
    }else{
     pane(length/2,y,length-.67,2.34,frame);
     if(start===11||start===15)terrace(length/2,y,length-.15,wall,frame,true);
    }
   });
   break;
  }
  case '1222377840':{ // Laprakë. Grey panelled end and recessed rails on the cream return.
   const panel=0x85858a, metal=0x33363a;
   add(.20*length,bottom+skinHeight/2,.03,.399*length,skinHeight,.055,panel);
   upper((y,i)=>{
    for(const f of [.046,.139,.198,.282,.354])pane(f*length,y,1.91,2.02,metal);
    for(const f of [.447,.599,.651,.848,.932])pane(f*length,y,f===.932?2.42:1.27,2.06,metal);
    for(const f of [.522,.756]){
     pane(f*length,y,3.1,2.42,wall,shade);
     terrace(f*length,y,3.04,wall,metal,true);
    }
    if(i===1)shutter(.932*length,y,2.31,1.58,0x737476);
   });
   break;
  }
  case '1222377843':{ // White balcony ribbons over dark Laprakë cladding.
   upper((y,i)=>{
    for(let j=0;j<4;j++){
     const pitch=length/4,u=(j+.5)*pitch;
     pane(u,y,4.26,2.32,0x41494f);
     pane(u-pitch*.34,y,1.83,1.97,0x383e45);
     const inset=(i+j)%2;
     add(u,y-.88,.43,4.46,.82,.095,0x82969d);
     add(u,y-.44,.43,4.54,.065,.12,dark);
     add(u,y-1.24,.31,pitch-.02,.57,.62,0xe1e2df);
     add(u+(inset?1:-1)*pitch*.364,y-.70,.31,pitch*.267,.56,.62,0xe1e2df);
    }
   });
   cap(light);
   break;
  }
  case '1290356267':{ // End by the Komuna e Parisit underpass.
   const cream=0xd8ceb8;
   upper((y,i)=>{
    for(const f of [.23,.62]){
     const u=f*length;
     pane(u,y,4.5,2.14,0x736659);
     terrace(u,y,5.51,cream,0x4a4542);
     if(f===.23&&i>1)shutter(u,y,4.24,1.35,0xc9bda5);
    }
    pane(.90*length,y,1.85);
   });
   cap(0x8c867e);
   break;
  }
  case '1177347031':{ // Ochre residential bays over the enclosed glass tier.
   upper((y,i)=>{
    if(i===1){
     for(let j=0;j<5;j++)pane((j+.5)*length/5,y,length/5-.13,2.63,dark);
     return;
    }
    for(const f of [.13,.82]){
     pane(f*length,y,3.1,2.28,light);
     terrace(f*length,y,3.64,light,0x393736,true);
    }
    for(const f of [.37,.54])pane(f*length,y,1.88,1.72,0xb58a73);
   });
   cap(light);
   break;
  }
  case '479939690':{ // Sauk. Three grouped panels above the blue glazing.
   for(const f of [.175,.5,.825]){
    const u=f*length;
    pane(u,rows[1].y,5.56,1.68,0x686e70);
    add(u,rows[2].y,.14,4.73,1.72,.16,0xe0ded4);
    for(const j of [-1,0,1])add(u+j*1.49,rows[2].y,.26,1.42,1.47,.10,0xe8c355);
   }
   band(6.32,.21,.16,.45,0x454e54);
   cap(0x4f5a60);
   break;
  }
  default: return [];
 }
 return parts;
}
