// Visual approximations of the street-facing upper storeys only. Edge indices
// are bound to the checked footprints. See docs/tirana-street-elevations.md.
// All parts share the existing cell trim batch. No additional textures.
export function streetElevation(building, length, rows) {
 const parts=[];
 const {id,h,reviewedWall:wall}=building;
 const light=0xe6dfd3, dark=0x3f4040, glass=0x52616a, shade=0x393b3e;
 const add=(u,y,z,w,height,d,color)=>parts.push({u,y,z:z+.095,w,h:height,d,color});
 const band=(y,z,height,d,color)=>add(length/2,y,z,length-.04,height,d,color);
 const pane=(u,y,w,height=1.8,trim=light,color=glass,z=.09)=>{
  add(u,y,z,w,height,.10,trim);
  add(u,y,z+.07,w-.17,height-.17,.06,color);
  if(w>1.25)add(u,y,z+.12,.07,height-.14,.05,trim);
  if(w>3.1)add(u,y+height*.27,z+.13,w-.15,.055,.055,trim);
  if(height<2.20)add(u,y-height/2,z+.10,w+.09,.085,.19,trim);
 };
 const balcony=(u,y,w,color,depth=.51)=>{
  add(u,y-1.40,depth*.5,w,.16,depth,color);
  add(u,y-1.06,depth-.04,w,.60,.09,color);
  add(u,y-.57,depth,.065+w,.06,.06,dark);
  for(const side of [-1,1])add(u+side*(w/2-.06),y-.66,depth,.045,.22,.05,dark);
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
