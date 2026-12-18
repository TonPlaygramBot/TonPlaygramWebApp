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
 const balcony=(u,y,w,color,depth=.51)=>{
  add(u,y-1.40,depth*.5,w,.16,depth,color);
  add(u,y-1.06,depth-.04,w,.60,.09,color);
  parts[parts.length-1].recess=.16;
  add(u,y-.57,depth,.065+w,.06,.06,dark);
  for(const side of [-1,1])add(u+side*(w/2-.06),y-.66,depth,.045,.22,.05,dark);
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
 // The Hiqmet Buzi frame includes the ground floor. All shops stay clear.
 const bottom=id==='1300707929' ? .024 : 3.24;
 const skinHeight=h-.04-bottom;
 parts.push({u:length/2,y:bottom+skinHeight/2,z:.04,w:length-.018,h:skinHeight,d:.084,color:wall});
 switch(id){
  case '480743939':{ // Selim Brahja. The grey gable sits above a green wraparound balcony.
   const side=start===3,rail=0x443d36;
   if(side){
    // Only the first stretch of the return is visible behind the wall.
    // Keep the procedural openings on this face.
    parts.length=0;
   }else{
    for(const f of [.23,.50,.78])pane(length*f,4.67,1.55,2.30,0x805b49);
   }
   // Meet outside the corner of the footprint. Keep the joint on the
   // front slab and finish the return against it to avoid coplanar faces.
   const left=side?length-7:-.65,right=side?length+.65:length-.02;
   const run=right-left,mid=(left+right)/2;
   if(side){
    add(length-3.5,3.31,.241,7,.188,.654,wall);
    parts[0].keepPanes=1;
   }else add(mid-.025,3.31,.25,run+.05,.19,.671,wall);
   add(mid,3.59,.501,run,.39,.137,wall);
   add(mid,4.28,.532,run,.064,.063,rail);
   const count=Math.ceil(run/.235);
   for(let i=0;i<=count;i++){
    if(side&&i===count)continue;
    const u=left+.025+(run-.05)*i/count;
    add(u,4.015,.53,i%6===0?.053:.022,.51,.045,rail);
   }
   // Only the two ends have perpendicular returns to the wall.
   const end=side?left+.04:right-.04;
   add(end,4.28,.252,.055,.064,.60,rail);
   add(end,3.59,.253,.11,.39,.59,wall);
   break;
  }
  case '730235648':{ // Kristo Nakuçi, recessed lights under the shallow tiled edge.
   const oak=0x655445;
   upper(y=>{
    for(const f of [.115,.29,.46,.635])pane(f*length,y,1.74,1.81,oak,shade);
    pane(.824*length,y,6.30,1.8,oak,glass);
    awning(.824*length,y,7.1,0x50685d);
    band(y-1.32,.065,.19,.15,0xb6a589);
   });
   band(h-.39,.095,.12,.22,0x8a735c);
   cap(0x884e3a);
   break;
  }
  case '1170399860':{ // Jolanda Koçi. Brick panels meet concrete returns.
   const long=start===5, grey=0xcbc9be;
   if(long)add(length*.5,h/2+1.6,.04,length*.36,h-3.28,.068,0xac6a4e);
   else{
    add(length*.29,h/2,.04,length*.57,h-6.54,.068,0xb17053);
    band(h-3.22,.20,.18,.44,grey);
   }
   upper((y,i)=>{
    if(long){
     for(const f of [.19,.79]){
      pane(length*f,y,5.58,2.45,dark,shade);
      balcony(length*f,y,6.68,grey);
     }
     for(const f of [.067,.415,.512,.61,.929])pane(length*f,y,1.04,2.39,light,glass);
    }else{
     const a=length*.113,b=length*.77;
     if(i!==6){
      pane(a,y,4.06,2.49,dark,shade);
      balcony(a,y,4.68,0xb67557);
      pane(length*.424,y+.42,1.52,1.14,light,i===4?0xd8d0ba:glass);
     }
     for(const f of [.29,.531])pane(length*f,y,1.47,2.58,light,glass);
     pane(b,y,6.95,2.4,dark,shade);
     balcony(b,y,8.3,grey,.56);
     band(y-1.45,.08,.088,.13,0x967667);
    }
   });
   cap(grey);
   break;
  }
  case '1178662349':{ // Artan Lenja. Pale stair core to the right of the horizontal bands.
   const cream=0xe6e2d7;
   add(.823*length,h/2+1.6,.084,.35*length,h-3.32,.145,cream);
   upper((y,i)=>{
    add(.326*length,y-1.06,.06,.648*length,.98,.102,0x68463e);
    for(const f of [.088,.303,.518]){
     pane(length*f,y+.28,1.91,1.5,cream,glass);
     if(f!==.088||i===2)add(length*f,y+.77,.245,1.85,.54,.05,cream);
    }
    add(.648*length,y-.03,.18,.085,3.12,.15,0xb5afa3);
    add(.947*length,y-.98,.277,.102*length,.35,.48,cream);
   });
   cap(0x68463e);
   break;
  }
  case '1177347031':{ // Sulejman Delvina. Warm stucco side with the stack at the outer corner.
   upper((y,i)=>{
    const u=.156*length;
    pane(u,y,6.48,2.47,light,glass);
    balcony(u,y,7.34,0xe4ddce,.56);
    add(.337*length,y,.075,.64,3.04,.13,0xc49978);
    for(const f of [.464,.68,.876]){
     pane(length*f,y,2.01,1.98,light,i===1&&f===.68?0xc4afa2:glass);
    }
    if(i===3){
     add(.68*length,y+.4,.33,2.26,.06,.65,0xba6245);
     parts[parts.length-1].tilt=.58;
    }
    if(i===3)add(u,y-1.02,.608,5.05,.58,.04,0x436e99);
   });
   cap(0x82594b);
   break;
  }
  case '1280989534':{ // Ali Demi. Dark-framed windows wrap the peach corner.
   const peach=0xca8969,rose=0xc98c83;
   const a=start===0;
   const anchor=(a?.857:.134)*length;
   add(anchor,h/2+1.6,.052,.262*length,h-3.32,.086,peach);
   upper((y,i)=>{
    for(const u of [anchor-.06*length,anchor+.06*length])pane(u,y,2.41,2.09,dark,glass);
    const u=(a?.378:.55)*length;
    const enclosed=i===1||i===4;
    pane(u,y,7.4,enclosed?2.57:2.33,dark,shade);
    if(!enclosed)balcony(u,y,8.27,rose);
    pane(length*(a?.59:.338),y,1.63,2.08,dark,glass);
    pane(length*(a?.127:.817),y,2.34,2.18,dark,glass);
    if(i%2===0&&i<8){
     const x=length*(a?.68:.75);
     condenser(x,y-.58,i===2);
    }
   });
   cap(0xb08279);
   break;
  }
  case '449530204':{ // Zhan d’Ark. Glazed mezzanine under six yellow balcony pairs.
   const golden=0xc6ac76,stone=0x928169;
   upper((y,i)=>{
    if(i===1){
     band(y,.093,2.66,.15,0x353536);
     for(let k=0;k<6;k++){
      const u=(k+.5)*length/6;
      pane(u,y,length/6-.20,2.40,dark,glass,.17);
     }
     return;
    }
    for(const f of [.27,.731]){
     const u=length*f;
     pane(u,y,5.12,2.18,light,(i===3&&f===.731)?0xd8cbb0:glass);
     if(i===3&&f===.731)continue;
     balcony(u,y,5.65,golden);
    }
    for(const f of [.075,.47,.916]){
     const u=length*f;
     add(u,y,.085,1.69,1.74,.10,light);
     add(u,y,.15,1.54,1.59,.06,i===2?0xd3ccb6:glass);
     if(i!==2)glazing(u,y);
    }
    band(y-1.42,.05,.075,.11,stone);
    if(i===3||i===5||i===6){
     add(.57*length,y-.51,.17,.87,.6,.38,light);
     add(.57*length,y-.51,.37,.53,.42,.03,0x737171);
    }
   });
   cap(stone);
   break;
  }
  case '730225965':{ // Dibrës. The mural on the separate end wall is not part of the finish.
   add(.272*length,h/2+1.56,.035,.022*length,h-3.3,.062,0xc6bba5);
   upper((y,i)=>{
    for(let n=0;n<4;n++){
     const u=(n+.5)*length/4;
     for(let k=-1;k<=1;k++){
      const centre=u+k*length/13;
      const w=k<0?2.58:3.1;
      const shutter=(k===1&&i>2)||(k===0&&i===3);
      // Closed blinds cover the whole frame. Draw just the outer surface.
      if(shutter)add(centre,y,.14,w,1.66,.055,0xd7d6ce);
      else{
       add(centre,y,.085,w,1.66,.085,light);
       add(centre,y,.14,w-.21,1.48,.055,glass);
       parts[parts.length-1].recess=.45;
       glazing(centre,y);
       add(centre,y,.19,.084,1.47,.05,light);
      }
     }
     if(i===2||i===4||i===5)add(u+(i===2?-1:1)*length/26,y-.4,.062,1.44,2.34,.096,0x936e5b);
    }
    band(y-1.35,.025,.09,.072,0xc6bba5);
   });
   cap(light);
   break;
  }
  case '295122366':{ // Bajram Curri. Brick lintels, roller blinds and narrow loggias.
   const brick=0x834938;
   upper((y,i)=>{
    // Shallow masonry joints sit behind the projecting window trim.
    for(let j=-5;j<6;j++)band(y+j*.26,.011,.028,.025,j%2?0xac745a:0x925b48);
    band(y+.95,.05,.115,.11,brick);
    band(y-1.1,.05,.09,.11,brick);
    for(let n=0;n<14;n++){
     const u=(n+.5)*length/14;
     if(n===4||n===10){
      pane(u,y,3.25,2.6,brick,shade);
      balcony(u,y,3.42,0x9a725d);
      for(let j=-3;j<=3;j++)add(u+j*.405,y-.665,.50,.039,.28,.045,dark);
     }else{
      pane(u,y,1.69,1.88,0xbf8c75,i===1&&n%3===0?0xd0cabf:glass);
      if(n%3===i)add(u,y+.64,.24,1.65,.61,.065,light);
     }
    }
   });
   cap(0x604b43);
   break;
  }
  case '419299141':{ // Fadil Deliu. Paired projecting stacks, blue-grey inner walls.
   band(h-.74,.055,1.34,.09,0xd2d4ce);
   upper((y,i)=>{
    band(y-1.38,.085,.22,.21,light);
    for(const u of [length*.29,length*.72]){
     add(u,y,.06,6.84,2.90,.095,0x758f93);
     pane(u,y,5.42,2.42,light,shade);
     balcony(u,y,6.60,0xe2e0db);
    }
    for(const f of [.066,.50,.943])pane(f*length,y,1.69,1.5,light,i<4?0xd6c9ad:glass);
    if(i===2)awning(length*.29,y,6.36,0xd9c9b3);
    if(i===3||i===4)for(const u of (i===4?[.78,.82]:[.40])){
     add(length*u,y-.93,.57,.8,.56,.14,light);
     add(length*u,y-.93,.645,.45,.4,.018,0x777876);
    }
   });
   cap(0x4a5455);
   break;
  }
  case '1313105632':{ // Sotir Caci. Consecutive planes around the bend.
   const buff=start===17||start===19;
   if(buff)add(length/2,3.23+skinHeight/2,.033,length-.03,skinHeight,.055,0xd4a772);
   const count=Math.round(length/4.6),step=length/count;
   upper((y,i)=>{
    for(let n=0;n<count;n++){
     const u=(n+.5)*step;
     if(buff||(n===1&&start!==20)||(n===0&&start===0)){
      pane(u,y,step*.77,2.45,0x593f3b,shade);
      balcony(u,y,step*.86,buff?0xd6a97b:0xc08c6c);
     }else{
      pane(u,y,step*.59,1.87,dark,i===2&&n===0?0xc8bfa9:glass);
     }
    }
    if(i%2===0)band(y-1.4,.075,.19,.19,0xd5bda6);
   });
   cap(0xe3d3b8);
   break;
  }
  case '1313105638':{ // Muhamed Deliu. Orange return, light and charcoal fabric.
   const u=length*.75;
   add(u,3.24+skinHeight/2,.05,.44*length,skinHeight,.08,0xc27b4b);
   upper((y,i)=>{
    for(const f of [.128,.391])pane(length*f,y,f<.2?1.16:1.6,f<.2?.98:1.83,light,i===3?glass:0x9a9c96);
    pane(u,y,5.18,2.47,light,shade);
    balcony(u,y,7.97,0xd4ccba);
    if(i<3)awning(u,y,7.7,i===1?0xcac1ad:0x393c40);
   });
   cap(light);
   break;
  }
  case '1115503303':{ // The side with stacked balconies and the pink face meet at a corner.
   upper(y=>{
    if(start===3){
     for(const f of [.2,.5,.8])pane(length*f,y,2.36,2.3,0xbaa58b,glass);
     balcony(length/2,y,length-.18,0xcab8a4,.58);
     for(const f of [.22,.44,.66,.88])add(length*f,y-.67,.58,.039,.25,.05,dark);
    }else{
     for(const dy of [-1.2,-.71,.8])band(y+dy,.025,.07,.076,0xe0baaa);
     for(const f of [.24,.72])pane(length*f,y,1.96,1.79,light,glass);
    }
   });
   cap(0x594c47);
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
      awning(u,y+.10,Math.min(step*.86,3.9),greenCanvas?0x626e4c:0xb4a489);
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
   for(const f of [.09,.501,.938])
    add(f*length,3.25+skinHeight/2,.051,length*.102,skinHeight,.092,clay);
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
     add(u,y+.84-drop,.247,2.4,.052,.034,0x8b8479);
    }
   });
   cap(sandstone);
   break;
  }
  case '1185063314':{ // Don Bosko: the red rounded corner stack is separate from the other bays.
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
  case '1256330706':{ // Ali Demi. Recess, pale core, dark ribbon windows, blind return.
   const red=0x914c43;
   const height=h-3.3;
   add(.647*length,3.2+height/2,.04,.285*length,height,.07,red);
   add(.925*length,h*.44,.085,.108*length,h*.60,.15,0x494b50);
   upper((y,i)=>{
    pane(.116*length,y,.127*length,2.46,dark,0x535456);
    pane(.29*length,y,.202*length,2.45,dark,shade);
    balcony(.29*length,y,.216*length,light);
    pane(.445*length,y,1.76,1.68,light,i===1?shade:glass);
    add(.647*length,y,.09,.285*length,1.66,.10,shade);
    for(const f of [.55,.647,.746])add(length*f,y,.16,1.58,1.53,.06,glass);
   });
   cap(light);
   break;
  }
  case '1176708948':{ // Lord Bajroni. Only the centre strip has narrow lights.
   const w=.27*length;
   for(const side of [-1,1]){
    const u=length*(.5+side*.36);
    add(u,h-3.32,.26,w,6.33,.53,0xd3a362);
    add(u,h-6.46,.26,w,.13,.56,0x84634a);
   }
   upper((y,i)=>{
    for(const f of [.412,.586])pane(f*length,y,.72,1.58,light,i%2?glass:shade);
   });
   cap(0x795943);
   break;
  }
  case '478500683':{ // Pharmacy bend at Fresku. A stepped lip suggests the rounded rail.
   upper((y,i)=>{
    for(const f of [.82,.50,.18]){
     const u=f*length, w=length*.26;
     pane(u,y,w-.25,2.26,light,f===.82?0x687878:shade);
     for(const sign of [-1,1])add(u+sign*w*.31,y,.22,.08,2.2,.055,light);
     balcony(u,y,w,light,.40);
     if(f===.82){
      for(const j of [-1,0,1])add(u+j*w*.313,y-.94,j===0?.55:.47,w*.317,.84,.12,i===1?0x55a66d:0x82ad7e);
     }else if(f===.50&&i===1)add(u,y-.95,.47,w*.96,.72,.1,0xa75c51);
    }
   });
   cap(0x524e48);
   break;
  }
  case '1313244486':{ // Facing the pharmacy, the dark vertical stair bay is on the left.
   add(length*.248,h/2+1.6,.05,length*.16,h-3.2,.07,0xc0b5a0);
   upper(y=>{
    pane(length*.248,y,length*.122,2.82,0xa9a398,shade);
    for(const f of [.08,.44,.61,.815])pane(length*f,y,1.85,f===.08?1.54:2.24);
    balcony(length*.676,y,length*.636,0xd9c6ae);
    add(length*.676,y-.77,.535,length*.636,.045,.06,dark);
   });
   cap(light);
   break;
  }
  case '478500680':{
   upper(y=>{
    pane(length*.49,y,1.93);
    for(const f of [.208,.786]){
     const u=length*f,w=length*.307;
     add(u,y,.048,w,2.65,.08,0xc77c74);
     pane(u,y,w*.68,2.07,dark,shade,.15);
     balcony(u,y,w,0xe2d2b8);
     add(u,y+1.12,.28,w,.12,.54,light);
    }
   });
   cap(light);
   break;
  }
  case '1226927901':{
   upper((y,i)=>{
    for(const f of [.24,.79]){
     const u=f*length,w=length*.32;
     pane(u,y,w*.86,2.43,i===1?light:dark,i===1?0xaaa8a0:glass);
     balcony(u,y,w,wall);
     if(f===.24&&i===3)for(const j of [-1,1])add(u+j*w*.235,y,.24,.07,2.28,.08,dark);
    }
   });
   cap(0x786754);
   break;
  }
  case '1307361237':{
   const u=length*.22,w=length*.416;
   upper((y,i)=>{
    if(i===1){
     pane(u,y,1.84,2.09,light,0xb8b5ad);
    }else{
     add(u,y-.07,.08,w,3.18,.15,0xab6e52);
     pane(u,y,w*.76,2,dark,i===2?glass:shade,.21);
     balcony(u,y,w*.84,i===3?0xd7c5a1:0xb77a5a);
    }
    pane(length*.54,y,2.5,1.72,light,i===3?0x4d81a3:glass);
    for(const f of [.725,.898])pane(length*f,y,2.3,1.8,light,i===1?0xc7bbad:0x986450);
   });
   cap(light);
   break;
  }
  case '1300707929':{ // The two pale surrounds start at grade.
   const clay=0x985243;
   band(h*.47,.045,h*.92,.08,clay);
   band(h-.66,.12,1.26,.25,light);
   for(const f of [.115,.632])for(let i=0;i<3;i++)
    pane(length*f,rows[i].y,1.96,2.13,dark,0x48545f,.19);
   for(const f of [.317,.826]){
    const u=length*f,w=.243*length;
    for(const sign of [-1,1])add(u+sign*(w/2-.25),3.15,.27,.5,6.3,.53,light);
    add(u,6.1,.27,w,.47,.53,light);
    for(let i=0;i<3;i++){
     const y=rows[i].y;
     pane(u,y,w-.99,2.33,dark,shade,.21);
     if(i===0)continue;
     balcony(u,y,w-1,dark);
     const drop=i===1?1.12:.23;
     add(u,y+.98-drop/2,.56,w-1.1,drop,.13,0xd2ba93);
    }
   }
   for(const y of [3.18,6.22]){
    add(.13*length,y,.14,.22*length,.67,.08,0x4b4a49);
    add(.574*length,y,.14,.234*length,.67,.08,0x4b4a49);
   }
   break;
  }
  case '1184338118':{
   upper(y=>{
    band(y+1.24,.09,.125,.18,light);
    const pitch=length/6;
    for(let j=0;j<6;j++){
     const u=pitch*(j+.5);
     pane(u-pitch*.21,y,2.04,1.72,light,shade);
     pane(u+pitch*.18,y,2.65,1.72,light,glass);
    }
   });
   cap(dark);
   break;
  }
  case '1290356267':{
   const bay=length/4;
   upper((y,i)=>{
    for(let j=0;j<4;j++){
     const u=bay*(j+.5);
     pane(u,y,bay*.83,2.27,dark,j===1||i===2?shade:0x70828b);
     for(const sign of [-1,1])add(u+sign*bay*.22,y,.22,.065,2.17,.05,dark);
     add(u,y-1.32,.20,bay-.06,.43,.42,j===1?0x8a4641:wall);
     if(j===1)balcony(u,y,bay*.85,0xa75d52);
    }
   });
   cap(0x874a40);
   break;
  }
  case '1172625943':{
   upper((y,i)=>{
    for(const f of [.21,.5,.79])pane(length*f,y,1.65,1.92);
    if(i===2)for(const f of [.35,.65]){
     add(length*f,y-.68,.195,.90,.57,.39,light);
     add(length*f,y-.68,.40,.59,.38,.035,0x757777);
    }
   });
   cap(0x88765e);
   break;
  }
  default: return [];
 }
 return parts;
}
