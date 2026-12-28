// The same projected storey grid drives the close glass and the plaster behind
// it. The colour treatment preserves the existing district grain and lighting.
export const upperWallReliefGLSL = `
// Cut stone base in running bond, upper drip mould, pale jambs and a
// shaded underside. Work in the projected grid so the relief stops exactly
// at the first slab on both short and tall blocks.
// Integrate the physical mortar width over a pixel footprint when it is
// too fine to resolve. The old smoothstep paints a dark halo even as the
// width tends to zero. Keep exact old strokes at resolved distances.
float ordinaryMortarStrip(float p,float radius,float aa) {
  float resolved=trimStrip(p,radius,aa);
  if(aa<=radius)return resolved;
  // Integrate the existing cubic easing across the symmetric strip.
  // Keep its smooth spatial profile, but normalize the total coverage
  // to the physical width instead of broadening tiny joints at distance.
  float ratio=radius/max(aa,.0001);
  float t=.5*(1.-ratio);
  float integral=2.*(.5-t+t*t*t*(1.-.5*t));
  return resolved*clamp(ratio/max(integral,.0001),0.,1.);
}
vec3 streetWallRelief(vec3 plaster,vec2 bay,vec2 pane,vec2 aa,float seed,bool ordinaryMortar) {
  vec2 cell=fract(bay)-.5;
  float skirt=.20+.024*mod(seed,4.);
  float base=1.-smoothstep(skirt-aa.y,skirt+aa.y,bay.y);
  vec2 bond=vec2(4.,3./skirt);
  vec2 block=bay*bond;
  block.x+=.5*mod(floor(block.y),2.);
  vec2 seam=.5-abs(fract(block)-.5);
  vec2 jointAA=aa*bond;
  float mortar=ordinaryMortar ?
    max(ordinaryMortarStrip(seam.x,.009,jointAA.x),ordinaryMortarStrip(seam.y,.035,jointAA.y)) :
    max(trimStrip(seam.x,.009,jointAA.x),trimStrip(seam.y,.035,jointAA.y));
  float grain=mod(floor(block.x)*3.+floor(block.y)*7.+seed,11.);
  vec3 stone=mix(vec3(.51,.59,.6),vec3(.73,.61,.49),step(2.,mod(seed,4.)));
  vec3 wall=plaster*mix(vec3(1.),stone*(.72+.039*grain-.37*mortar),base);
  float lip=trimStrip(bay.y-skirt,.016,aa.y);
  float shadow=trimStrip(bay.y-skirt+.025,.012,aa.y);
  float cap=trimStrip(bay.y-.946,.033,aa.y);
  vec2 outer=abs(cell)-pane;
  float rim=max(outer.x,outer.y);
  float edge=max(aa.x,aa.y);
  float jamb=trimStrip(rim-.038,.034,edge);
  float ledge=trimStrip(cell.y+pane.y+.05,.025,aa.y)*trimStrip(cell.x,pane.x+.09,aa.x);
  wall=mix(wall,plaster*1.29,max(max(jamb,ledge),max(lip,cap)));
  wall*=1.-.27*shadow-.19*trimStrip(rim-.081,.008,edge)-.27*trimStrip(bay.y-.897,.016,aa.y);
  return wall;
}
vec3 upperWallRelief(vec3 plaster,vec2 bay,float y,float floors,vec2 pane,vec2 aa,float seed) {
  vec2 cell = fract(bay)-.5;
  vec2 outside = abs(cell)-pane;
  vec2 seam = .5-abs(cell);
  float style = mod(seed,4.);
  float offset = floor(seed*.25);
  float stack = mod(floor(bay.x)+offset,3.);
  float course = trimStrip(seam.y,.029,aa.y);
  float underside = trimStrip(cell.y-.453,.017,aa.y);
  // Alternating full-height strips, infill between columns, terracotta
  // spandrels, and paired bays framed in painted cement.
  vec3 accent;
  float panel;
  if (style < .5) {
    accent=vec3(.85,.345,.222);
    panel=trimStrip(cell.x,.393,aa.x)*(1.-step(.5,stack));
  } else if (style < 1.5) {
    accent=vec3(.265,.478,.56);
    panel=trimStrip(cell.x,.405,aa.x)*(1.-course)*step(.5,stack);
  } else if (style < 2.5) {
    accent=vec3(.91,.545,.214);
    panel=trimStrip(seam.y,.169,aa.y)*trimStrip(cell.x,.431,aa.x);
  } else {
    accent=vec3(.39,.50,.436);
    // Join neighbouring bays, closing both ends of each pair.
    float side=mod(floor(bay.x)+offset,2.)-.5;
    panel=trimStrip(cell.x+side*.113,.4435,aa.x)*trimStrip(cell.y,.37,aa.y);
  }
  // Retain the local panel pattern and vary how the coloured infill is
  // built. Red stretcher bond, blue ceramic, ochre perforated friezes
  // and sage panels each follow the projected window and floor pitch.
  float detail=1.-smoothstep(.009,.036,max(aa.x,aa.y));
  vec3 wall=plaster*mix(vec3(1.),accent,panel);
  if(panel>0. && detail>0.){
    vec2 repeatCount=style<.5 ? vec2(11.,17.) :
                     style<1.5 ? vec2(9.,7.) :
                     style<2.5 ? vec2(12.,10.) : vec2(4.,3.);
    vec2 tile=bay*repeatCount;
    if(style<.5)tile.x+=.5*mod(floor(tile.y),2.);
    vec2 pos=fract(tile)-.5;
    vec2 fuzz=max(aa*repeatCount,vec2(.005));
    vec2 gap=smoothstep(.479-fuzz,.479+fuzz,abs(pos));
    float joint=max(gap.x,gap.y);
    float grain=fract(dot(floor(tile),vec2(.637,.279))+.39*seed);
    vec3 fired=wall*(.86+.27*grain-.29*joint);
    if(style<.5)fired+=plaster*.25*joint;
    if(style>1.5 && style<2.5){
      // A narrow band of diamond-shaped reliefs above the slab.
      float edge=abs(pos.x)+abs(pos.y);
      float width=max(fuzz.x,fuzz.y);
      float channel=trimStrip(edge-.338,.065,width);
      float shadow=1.-smoothstep(.267-width,.267+width,edge);
      fired*=1.+channel*(.13+.58*pos.y)-.52*shadow;
    }
    wall=mix(wall,fired,panel*detail);
  }
  // A pale reveal around the glass, shadow under the head and projecting
  // sill. Keep these outside the existing pane, including on narrow edges.
  float rim=max(outside.x,outside.y);
  float pixel=max(aa.x,aa.y);
  float moulding=trimStrip(rim-.032,.031,pixel);
  wall=mix(wall,plaster*1.23,moulding*.9);
  float jamb=trimStrip(rim-.071,.008,pixel);
  float sill=trimStrip(cell.y+pane.y+.056,.019,aa.y)
    *(1.-smoothstep(.065,.092+aa.x,outside.x));
  // Rain streaks drain from the outer corners of projecting sills.
  // The wash fades before it reaches the head of the next window.
  float trail=trimStrip(outside.x-.064,.012,aa.x)+.38*trimStrip(outside.x-.023,.006,aa.x);
  float below=1.-smoothstep(-pane.y-.12,-pane.y-.05,cell.y);
  float runoff=trail*below*smoothstep(.026,.174,cell.y+.5);
  wall*=1.-.22*jamb+.26*sill-.24*runoff*detail;
  // Slab edges and top cornice. Height is the local wall fraction, so
  // identical profiles stay aligned on sloping terrain and oblique faces.
  float top=(1.-y)*floors;
  float cap=trimStrip(top-.063,.041,aa.y);
  float ledge=trimStrip(top-.133,.021,aa.y);
  wall=mix(wall,plaster*1.19,max(cap,course*.84));
  wall*=1.-.34*underside-.35*ledge-.20*(1.-smoothstep(.10,.28,top));
  return wall;
}
`;

// Separate anonymous-office finish: neutral panel edges and banded spandrels
// follow existing projected bays. No surface displacement, new texture reads,
// room/infrastructure inference or changed apertures; the earlier residential
// program remains unchanged, including its coating-macro out parameter.
export const officeUpperReliefGLSL = `
float officeJoint(float p,float radius,float aa) {
  return trimStrip(p,radius,aa)*min(1.,radius/max(aa,.0001));
}
vec3 officeUpperRelief(vec3 substrate,vec2 bay,vec2 pane,vec2 aa,float seed) {
  vec2 cell=fract(bay)-.5;
  vec2 outside=abs(cell)-pane;
  float clearance=max(outside.x,outside.y);
  float away=smoothstep(.004,.034,clearance);
  float detail=1.-smoothstep(.013,.058,max(aa.x,aa.y));
  // Retain the licensed concrete substrate/colour. Broad spandrel bands and
  // side piers share a restrained grey tone, rather than residential pigments.
  float spandrel=trimStrip(.5-abs(cell.y),.100,aa.y)*away;
  float pier=trimStrip(.5-abs(cell.x),.058,aa.x)*away;
  vec3 cooler=mix(vec3(.86,.91,.93),vec3(.91,.93,.92),step(8.,seed));
  vec3 wall=substrate*mix(vec3(1.),cooler,spandrel*.90+pier*.20*(1.-spandrel));
  // Narrow clean joints stay outside the original apertures. Their coverage
  // integrates through a pixel so bands do not thicken into dark moire.
  float floorJoint=officeJoint(.5-abs(cell.y)-.072,.006,aa.y);
  float panelJoint=officeJoint(.5-abs(cell.x)-.019,.004,aa.x);
  float headJoint=trimStrip(outside.y-.034,.012,aa.y)*(1.-smoothstep(.012,.058,outside.x));
  float jamb=trimStrip(clearance-.025,.017,max(aa.x,aa.y));
  float sill=trimStrip(cell.y+pane.y+.045,.014,aa.y)*(1.-smoothstep(.035,.070,outside.x));
  float shadow=trimStrip(cell.y+pane.y+.073,.012,aa.y)*(1.-smoothstep(.04,.075,outside.x));
  wall*=1.-detail*away*(.27*max(floorJoint,panelJoint)+.17*headJoint+.19*shadow);
  wall=mix(wall,substrate*1.15,detail*away*max(jamb*.67,sill*.85));
  return mix(substrate,wall,away);
}

// The central and streamed renderers share this projection. Recover the
// sun's travel in bay units per metre of wall depth using both screen
// gradients so opposite windings and different floor pitches agree.
float projectedTrimShade(vec3 toward,vec3 q0,vec3 q1,vec2 bay,vec2 pane,vec2 dx,vec2 dy,vec3 profile) {
  vec3 plane=cross(q0,q1);
  float area=length(plane);
  vec3 outward=plane/max(area,1e-10);
  float facing=dot(outward,toward);
  vec2 projection=vec2(dot(cross(toward,q1),outward),
                       dot(cross(q0,toward),outward));
  vec2 reach=(dx*projection.x+dy*projection.y)/max(area*max(.22,facing),1e-10);
  vec2 cell=fract(bay)-.5;
  vec2 blur=abs(dx)+abs(dy)+.004;
  float below=-cell.y-pane.y-profile.x;
  // Intersect the ray with the underside of the projecting stone
  // sill. Clip both ends of the ledge and soften its outer edge.
  float reachY=clamp(.17*reach.y,0.,.20);
  float side=cell.x+reach.x*max(0.,below)/max(reach.y,.01);
  float endFade=1.-smoothstep(.047-blur.x,.067+blur.x,abs(side)-pane.x-profile.y);
  float sillShadow=endFade*smoothstep(-blur.y,blur.y,below)
    *(1.-smoothstep(reachY-blur.y,reachY+blur.y,below));
  float courseGap=profile.z-cell.y;
  float courseShadow=smoothstep(-blur.y,blur.y,courseGap)
    *(1.-smoothstep(.38*reachY-blur.y,.38*reachY+blur.y,courseGap));
  float strength=smoothstep(.04,.32,facing)*smoothstep(.004,.038,reachY)
    *(1.-smoothstep(.012,.034,max(blur.x,blur.y)))*(1.-smoothstep(32.,64.,length(vViewPosition)));
  return strength*max(.91*sillShadow,.73*courseShadow);
}
// The original centre and upper-panel callers keep their exact profiles.
float projectedTrimShade(vec3 toward,vec3 q0,vec3 q1,vec2 bay,vec2 pane,vec2 dx,vec2 dy,bool panel) {
  vec3 profile=panel ? vec3(.064,0.,.423) : vec3(.075,.022,.47);
  return projectedTrimShade(toward,q0,q1,bay,pane,dx,dy,profile);
}
`;

// Only the simulated shallow profiles of the existing anonymous upper wall.
// Heights are metres, never offsets to vertices, openings or collision bounds.
export const ordinaryUpperWallHeightGLSL = `
float ordinaryUpperProfile(float offset,float radius,float aa) {
  // Rounded bevel instead of differentiating the one-pixel painted edge.
  float bevel=max(radius*.80,aa);
  return trimStrip(offset,radius,bevel)*min(1.,radius/max(aa,.001));
}
float ordinaryUpperWallHeight(vec2 bay,float y,float floors,vec2 pane,vec2 aa) {
  vec2 cell=fract(bay)-.5;
  vec2 outside=abs(cell)-pane;
  float rim=max(outside.x,outside.y);
  float pixel=max(aa.x,aa.y);
  float moulding=ordinaryUpperProfile(rim-.032,.031,pixel);
  float sill=ordinaryUpperProfile(cell.y+pane.y+.056,.019,aa.y)
    *(1.-smoothstep(.065,.092+aa.x,outside.x));
  float course=ordinaryUpperProfile(.5-abs(cell.y),.029,aa.y);
  float cap=ordinaryUpperProfile((1.-y)*floors-.063,.041,aa.y);
  // The slab and surround already exist in upperWallRelief's albedo.
  // Below one pixel their metric profile fades rather than broadens.
  return max(.020*moulding,max(.038*sill,max(.029*course,.034*cap)));
}
`;

// Match the existing streetWallRelief / lowRiseRelief cuts. The surface
// gradient is evaluated once with all other finishes in facadePhotomaterials.
export const ordinaryStreetHeightGLSL = `
// Three stone courses in staggered bond. Round the edge inside each
// block, preserving the mortar and the height of the coping above it.
float streetTrimHeight(vec2 bay,vec2 pane,vec2 aa,float seed) {
  vec2 cell=fract(bay)-.5;
  vec2 outer=abs(cell)-pane;
  float pixel=max(aa.x,aa.y);
  float jamb=ordinaryUpperProfile(max(outer.x,outer.y)-.038,.034,pixel);
  float ledge=ordinaryUpperProfile(cell.y+pane.y+.05,.025,aa.y)
    *(1.-smoothstep(.073,.090+aa.x,outer.x));
  float course=ordinaryUpperProfile(bay.y-.946,.033,aa.y);
  float trim=max(.018*jamb,max(.036*ledge,.024*course));
  float skirt=.20+.024*mod(seed,4.);
  if(bay.y<skirt+.04) {
    trim=max(trim,.022*ordinaryUpperProfile(bay.y-skirt,.016,aa.y));
    vec2 repeatCount=vec2(4.,3./skirt);
    vec2 footprint=aa*repeatCount;
    float resolved=1.-smoothstep(.05,.15,max(footprint.x,footprint.y));
    if(resolved>0. && bay.y<skirt-.016){
      vec2 block=bay*repeatCount;
      block.x+=.5*mod(floor(block.y),2.);
      vec2 seam=.5-abs(fract(block)-.5);
      vec2 shoulder=smoothstep(vec2(.006,.022),vec2(.023,.094)+footprint,seam);
      float face=shoulder.x*shoulder.y*(1.-smoothstep(skirt-.04,skirt-.016,bay.y));
      float grain=mod(floor(block.x)*3.+floor(block.y)*7.+seed,11.);
      trim=max(trim,(.008+.0005*grain)*face*resolved);
    }
  }
  return trim;
}

// The two existing pairs of shutter styles use painted strips. Form a
// raised frame around each leaf and a shallow, sloping louvre in every
// slat. Fold away fine edges before they are smaller than one pixel.
float streetShutterHeight(vec2 bay,vec2 pane,vec2 aa,float seed) {
  if(mod(seed,4.)>=1.5) return 0.;
  vec2 outside=abs(fract(bay)-.5)-pane;
  float end=min(.17,.438-pane.x);
  float border=min(min(outside.x-.051,end-outside.x),-outside.y);
  float pixel=max(aa.x,aa.y);
  if(border<0. || pixel>.024) return 0.;
  float leaf=smoothstep(0.,.008+pixel,border);
  float inset=smoothstep(.016,.027+pixel,border);
  float phase=fract((fract(bay.y)-.5+pane.y)*56.);
  float slat=(phase-.5)*(1.-smoothstep(.004,.009,aa.y));
  return leaf*mix(.031,.021+.009*slat,inset)*(1.-smoothstep(.009,.024,pixel));
}
`;

// A pair of open painted shutters beside an existing upper pane. The two
// blades fit in the solid pier, leaving clearance for the neighbouring bay.
// The relief goes through the host's bounded surface-gradient normal pass.
export const careerShuttersGLSL=`
void careerShutters(vec2 bay,vec2 pane,vec2 aa,float seed,float weight,
                    inout vec3 plaster,inout float depth){
 float width=min(pane.x,.389-pane.x);
 float pixel=max(aa.x,aa.y);
 float visibility=weight*(1.-smoothstep(.009,.032,pixel))
                        *(1.-smoothstep(30.,86.,length(vViewPosition)));
 if(width<.085||visibility<.001)return;
 // Retain open piers between selected vertical stacks.
 float style=mod(seed,5.);
 float stack=mod(floor(bay.x)+floor(seed*.25),4.);
 if(style>3.5||stack>2.5)return;
 vec2 cell=fract(bay)-.5;
 vec2 halfSize=vec2(.5*width,pane.y);
 vec2 p=vec2(abs(cell.x)-pane.x-.069-halfSize.x,cell.y);
 vec2 margin=halfSize-abs(p);
 float edge=min(margin.x,margin.y);
 float leaf=smoothstep(-pixel,pixel,edge);
 float contact=smoothstep(-.024-pixel,.001+pixel,edge);
 if(contact<.001)return;
 float rail=min(abs(p.y),edge);
 float inset=smoothstep(.009-pixel,.017+pixel,rail);
 float period=2.*pane.y/20.;
 float slat=fract((p.y+pane.y)/period);
 float fine=1.-smoothstep(.16,.65,aa.y/period);
 float lip=smoothstep(.04,.28,slat)*(1.-smoothstep(.8,1.,slat));
 vec3 paint=style<1.5?vec3(.087,.154,.131):style<2.5?vec3(.245,.157,.102):vec3(.19,.233,.249);
 float faded=fract(dot(floor(bay),vec2(.341,.725))+.183*seed);
 vec3 color=paint*(.81+.32*faded)*mix(1.,.72+fine*(lip-.68)*.85,inset);
 color*=.61+.39*smoothstep(.0,.012+pixel,edge);
 plaster=mix(plaster,mix(plaster*(1.-.42*contact),color,leaf),visibility);
 depth=max(depth,visibility*leaf*mix(.047,.031+.007*fine*slat,inset));
}
`;
