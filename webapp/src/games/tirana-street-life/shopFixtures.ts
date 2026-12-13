// Dimensions are in metres in the shop's existing room. Fixtures and stock
// are evaluated only on the projected glass. No lights, geometry or textures.
export const shopFixtures = /* glsl */ `
  // A timber-lined recess for the fitted display. The backdrop is deeper
  // than the object, so a passing view reveals a different part of the wall.
  vec3 displayStage(vec2 pos, vec2 span, float style, float flip) {
    // A grazing ray can land a fraction of a texel either side of zero.
    // Keep both sides of the join in the same rib before taking fract().
    pos.x=clamp(pos.x,.008,span.x-.008);
    float margin=min(pos.x,span.x-pos.x);
    vec3 plaster=mix(vec3(.24,.235,.175),vec3(.096,.155,.146),flip);
    if(style==5.)plaster=vec3(.073,.09,.11);
    vec3 wall=plaster*(.68+.39*pos.y);
    float panel=fract(pos.x*2.5);
    if(margin<.184 || pos.y<.74) {
      float rib=fract(margin*19.);
      wall=mix(vec3(.043,.029,.023),vec3(.29,.144,.078),smoothstep(.08,.34,rib));
      wall*=.85+.14*rib;
    }else if(min(panel,1.-panel)<.006)wall*=.64;
    if(abs(pos.y-.74)<.012)wall=vec3(.61,.42,.18);
    wall*=.6+.4*smoothstep(.0,.19,margin);
    if(pos.y<.22){
      wall=vec3(.22,.193,.149)*(.42+.52*smoothstep(.12,.7,margin));
      if(panel<.012)wall*=.4;
    }
    return wall;
  }

  // Three tilted trays in a glazed deli, fish or dairy case. Separate
  // bands for the front louvres, stainless frame, labels and strip light.
  vec3 chilledCase(vec2 uv, float kind, float flip) {
    float x=uv.x, y=uv.y;
    bool fish=kind==11.;
    bool dairy=kind==12.;
    vec3 trim=fish ? vec3(.023,.21,.29) : dairy ? vec3(.077,.26,.16) : vec3(.34,.04,.019);
    float brushed=.32+.54*abs(fract(x*2.5-.22*y)-.5)+.17*step(.89,fract(y*23.));
    vec3 metal=vec3(.77,.81,.80)*brushed;
    float edge=min(x,1.-x);
    if(edge<.008||y>.991||y<.025)return vec3(.028,.036,.046);
    if(edge<.024||y>.967||y<.052)return metal;
    if(y<.29){
      if(y>.26||y<.06)return mix(metal,trim,.38);
      if(y<.15&&x>.062&&x<.88)
        return mix(vec3(.026,.035,.041),metal,.5*smoothstep(.5,.95,fract(x*55.)));
      if(x>.935&&y<.11)return vec3(.1,.73,.37);
      return trim*(.28+2.5*y)*(1.-.19*step(.97,fract(x*9.)));
    }
    if(y>.948)return vec3(1.31,1.4,1.38);
    if(y>.924)return metal*.37;
    vec2 row=vec2(x*(fish?3.:4.),(y-.29)*4.72);
    vec2 cell=fract(row);
    if(cell.y<.14){
      if(abs(cell.x-.5)<.175&&cell.y>.014&&cell.y<.13) {
        if(cell.y>.085)return trim;
        if(cell.y>.035&&cell.y<.071&&abs(cell.x-.5)<.105)return vec3(.11,.09,.07);
        return vec3(.99,.89,.65);
      }
      return mix(vec3(.039,.051,.064),metal,cell.y*6.);
    }
    vec3 stock=vec3(.073,.096,.11);
    float seed=mod(floor(row.x)+floor(row.y)*2.+flip,3.);
    if(fish){
      float ice=fract(dot(floor(row*vec2(23.,13.)),vec2(.37,.69)));
      if(cell.y<.42+.08*ice)stock=vec3(.45,.61,.66)*(.76+.45*ice);
      vec2 v=vec2(cell.x-.42,cell.y-.50);
      v.y-=v.x*(.47-.12*seed);
      if(abs(v.y)<.228*(1.-6.61*v.x*v.x)||(v.x>.275&&v.x<.532&&abs(v.y)<.98*(v.x-.27))){
        stock=mix(vec3(.71,.77,.74),vec3(.024,.12,.19),smoothstep(-.17,.16,v.y));
        stock*=.82+.35*ice;
        if(abs(v.y-.026)<.021)stock+=vec3(.24,.22,.14);
        if(abs(v.x+.18-.15*abs(v.y))<.012)stock*=.55;
        if(length(v-vec2(-.246,.061))<.053)stock=vec3(.015);
      }
    }else if(dairy){
      vec2 jar=vec2(fract(cell.x*2.)-.5,cell.y);
      jar.y*=1.+seed*.085;
      float shoulder=.25*smoothstep(.68,.87,jar.y);
      if(abs(jar.x)<.413-shoulder&&jar.y<.94){
        stock=vec3(.74,.78,.71);
        if(jar.y>.84||(jar.y>.27&&jar.y<.61)){
          stock=seed<1.?trim:seed<2.?vec3(.15,.225,.47):vec3(.6,.21,.056);
          if(length((jar-vec2(0.,.43))*vec2(.63,1.))<.103)stock=vec3(.95,.83,.51);
        }
        stock*=.98-.49*abs(jar.x-.11);
        if(abs(jar.x-.19)<.043)stock+=vec3(.14);
      }
    }else{
      vec2 tray=abs(cell-vec2(.5,.52));
      float radius=length(max(vec2(0.),tray-vec2(.31,.20)));
      if(radius<.117){
        stock=vec3(.56,.45,.38);
        if(radius<.07) {
          float ripple=fract((cell.x+cell.y*.34+.026*sin(x*42.))*6.);
          stock=mix(vec3(.25,.025,.015),vec3(.64,.21,.17),seed*.31+.18*ripple);
          if(ripple>.858)stock+=vec3(.17,.11,.08);
        }
        if(abs(cell.x-.68)<.104&&tray.y<.128)stock=vec3(.95,.9,.69);
        if(abs(cell.x-.68)<.078&&tray.y<.034)stock=trim;
      }
    }
    float rim=smoothstep(.019,.06,edge);
    float light=.56+.44*smoothstep(.12,.85,cell.y);
    return stock*light*rim+vec3(.14,.19,.24)*smoothstep(.31,.49,abs(fract(1.85*x-.27*y)-.5));
  }

  // A slatted blind in a plane just inside the glazing. Its cords, lower
  // rail and slats move behind a satin band printed on the outer surface.
  vec3 serviceWindow(vec3 room, vec2 glass, vec2 blind, float profile, float flip, float reach) {
    vec3 accent=profile==1.?vec3(.054,.31,.32):profile==2.?vec3(.12,.18,.26):vec3(.48,.31,.17);
    float drop=(profile==1.?.85:.51)+flip*.17;
    if(blind.y<drop && reach>.055){
      float slat=fract((drop-blind.y)/.064);
      vec3 paint=mix(vec3(.9,.861,.76),accent,.14);
      vec3 shade=paint*(.49+.57*slat);
      if(fract(blind.x*1.36)<.021)shade*=.49;
      if(drop-blind.y<.032)shade=accent;
      room=mix(room,shade,mix(.19,1.,smoothstep(.08,.22,slat)));
    }
    float dist=abs(glass.y-(profile==1.?1.05:1.11));
    float size=profile==1.?.39:profile==2.?.19:.095;
    if(dist<size){
      vec3 frost=vec3(.8,.865,.84);
      if(dist>size-.025)frost=accent;
      else if(profile==2.&&abs(fract(glass.x*.94+glass.y*.55)-.5)<.075)frost*=.57;
      else if(profile==1.){
        vec2 v=vec2(fract(glass.x*1.35)-.5,glass.y-1.05);
        if(abs(length(v*vec2(.74,1.))-.129)<.009 || abs(v.y-.052*sin(v.x*12.))<.011)
          frost=mix(accent,frost,.3);
      }
      room=mix(room,frost,profile==1.?.74:.62);
    }else if(abs(dist-size-.049)<.012)room=mix(room,vec3(.85,.87,.91),.77);
    return room;
  }

  // Spotlights on an aluminium channel. The cones shade the projected
  // artwork, with warmer light under the evening business light schedule.
  vec3 displayRail(vec3 room, vec2 pos, float width, float lit, bool cool) {
    float count=clamp(floor(width/.91+.5),2.,7.);
    vec2 q=vec2((fract(pos.x*count/width)-.5)*width/count,pos.y);
    vec3 bulb=cool?vec3(.8,.93,1.):vec3(1.,.79,.52);
    float below=q.y-.138;
    if(below>.0){
      float cone=1.-smoothstep(.0,.08+.42*below,abs(q.x));
      room+=cone*(1.-smoothstep(.0,1.32,below))*bulb*(.077+.18*lit);
    }
    if(q.y<.03)room=vec3(.038,.042,.041);
    if(abs(q.x)<.046&&q.y<.14)room=vec3(.048,.057,.06)+.073*(q.x+.05)*10.;
    if(abs(q.x)<.058&&abs(below)<.009)room=bulb*(1.25+lit);
    return room;
  }
`;
