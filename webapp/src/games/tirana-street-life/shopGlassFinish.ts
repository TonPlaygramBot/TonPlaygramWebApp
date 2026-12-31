// The same opening dimensions feed both Blender inserts and street models.
// These are generic construction details, independent of tenancy/plate data.
export const storeGlassUniforms = /* glsl */ `
  uniform vec2 shopWeather;
  #ifdef TIRANA_REFLECT_SKY
    // Reuse the active atmosphere's colours, without sampling its cloud map.
    uniform vec3 paneTop, paneHorizon;
    uniform bool paneEconomy;
    #ifdef TIRANA_PANE_RAIN
      uniform float paneRain, paneTime;
    #endif
  #endif
`;

export const storeReflection = /* glsl */ `
  // The panes are vertical, so the reflected altitude is -eye.y in the
  // pane basis. Keep the room, opposite buildings and blinds independent.
  float cloud=clamp(shopWeather.x,0.,1.);
  float dark=clamp(shopWeather.y,0.,1.);
  float altitude=smoothstep(.0,.86,-eye.y);
  vec3 air=mix(vec3(.62,.67,.62),vec3(.17,.34,.48),altitude);
  air=mix(air,vec3(.27,.315,.34),cloud*.78);
  air=mix(air,vec3(.014,.027,.052),dark);
  #ifdef TIRANA_REFLECT_SKY
    air=mix(paneHorizon,paneTop,altitude);
  #endif
  vec3 pavement=vec3(.20,.18,.16)*(1.-.89*dark);
  vec3 reflected=mix(pavement,air,smoothstep(-.29,.13,-eye.y));
  float streak=(1.-smoothstep(.1,.15,band))*(1.-.75*cloud);
  sheen=reflected*(.095+sky*.17+fresnel*.43+.046*streak);
`;

export const storeBead = /* glsl */ `
  // Project a pressure bead and rubber gasket in metres. Do not light the
  // metal as part of the display, even with a fully open room at night.
  vec2 clearance=seal*vStoreSpan;
  float rim=min(clearance.x,clearance.y);
  vec2 pixel=fwidth(vMapUv)*vStoreSpan;
  float aa=max(.0004,.5*max(pixel.x,pixel.y));
  float closeSeal=1.-smoothstep(.005,.017,aa);
  #ifdef TIRANA_REFLECT_SKY
    if(paneEconomy)closeSeal=0.;
  #endif
  if(closeSeal>.0 && rim<.116) {
    float contact=1.-smoothstep(.028,.116,rim);
    float lip=1.-smoothstep(.028-aa,.028+aa,rim);
    float metal=1.-smoothstep(.019-aa,.019+aa,rim);
    float bevel=1.-smoothstep(.001,.003+aa,abs(rim-.015));
    float upward=step(clearance.y,clearance.x)*(1.-2.*step(.5,vMapUv.y));
    float roll=.8+.41*upward+.13*eye.x*(1.-2.*step(.5,vMapUv.x));
    vec3 frame=vec3(.14,.15,.15)*roll+bevel*(.25+.25*upward)*vec3(.79,.86,.91);
    vec3 rubber=vec3(.013,.016,.018);
    vec3 bead=mix(rubber,frame,metal);
    float cover=closeSeal*lip;
    float recess=1.-.46*contact*closeSeal;
    diffuseColor.rgb=mix(diffuseColor.rgb*recess,bead,cover);
    transmission*=recess*(1.-cover);
    // The narrow bevel catches a little of the adjacent room's glow.
    // A closed shutter contributes only its actual transmitted slots.
    sheen=mix(sheen,transmittedRoom*(.028+.36*bevel)*metal,cover);
  }
  #ifdef TIRANA_PANE_RAIN
  // Beads sit on the outside, independent of the room's parallax and blind.
  // Cull before the drop diameter falls below a pixel or touches the gasket.
  if (!paneEconomy && paneRain>.01 && aa<.004 && rim>.028) {
    float wet=paneRain*smoothstep(.028,.05,rim)*(1.-smoothstep(.0013,.004,aa));
    vec2 pane=vShopUV*vRoom.zw;
    vec2 grid=pane*vec2(19.,13.);
    vec3 seed=fract(vec3(floor(grid),roomID+.37)*vec3(.1031,.11369,.13787));
    seed+=dot(seed,seed.yzx+19.19);
    vec3 jitter=fract((seed.xxy+seed.yzz)*seed.zyx);
    vec2 bead=(fract(grid)-.14-.72*jitter.xy)/vec2(19.,13.);
    float radius=.0013+.0022*jitter.z;
    float drop=1.-smoothstep(radius-aa,radius+aa,length(bead));
    float glint=drop*clamp(.45-bead.y/(radius+aa),0.,1.);

    // A heavier drop leaves a thinning meniscus behind it. Each lane has
    // its own speed and phase on the existing city weather clock.
    float lane=pane.x*17.;
    float key=fract((floor(lane)+.43*roomID)*.618034);
    float x=(fract(lane)-.2-.6*fract(key*13.))/17.;
    float spacing=.42+.39*fract(key*31.);
    float y=spacing*fract(pane.y/spacing+key*17.+paneTime*(.18+.46*key))-.12;
    float trail=(1.-smoothstep(.0008,.002+aa,abs(x)))*smoothstep(-.004,.008,y)*(1.-smoothstep(.02,.19,y));
    float head=1.-smoothstep(.003-aa,.004+aa,length(vec2(x,.63*y)));
    float flow=smoothstep(.12,.82,key)*smoothstep(.08,.68,paneRain);
    float cover=wet*max(drop,flow*(head+.24*trail));
    float shine=wet*(glint+flow*(head*clamp(.56-82.*y,0.,1.)+.18*trail));
    transmission*=1.-.48*cover;
    diffuseColor.rgb*=1.-.36*cover;
    // Use the actual light passing through the shutter slots, so closed
    // metal slats cannot backlight the water with the hidden room.
    sheen+=shine*(1.55*air+(.92+3.16*lit)*transmittedRoom);
  }
  #endif
`;
