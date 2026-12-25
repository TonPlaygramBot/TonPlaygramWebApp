/**
 * A wall-local finish for the single-tier shells. U follows the original edge,
 * including its actual number of bays. Y is the interpolated footing-to-eave
 * ratio, independent of terrain altitude and camera direction. All strokes
 * soften with the existing aperture derivatives, with no texture fetches.
 */
export const lowRiseReliefGLSL = `
float trimStrip(float p, float radius, float aa) {
  return 1. - smoothstep(radius-aa,radius+aa,abs(p));
}
vec3 lowRiseRelief(vec3 plaster,vec2 bay,float y,vec2 pane,vec2 aa,float seed) {
  float style = mod(seed,4.);
  float age = seed/15.;
  float ax = aa.x, ay = aa.y * 1.7;
  vec2 cell = fract(bay)-.5;
  float dx = abs(cell.x)-pane.x;
  float dy = abs(cell.y)-pane.y;
  float seam = .5-abs(cell.x);
  // Sun-faded limewash on the long panels, contrasting end piers.
  vec3 paint = style < .5 ? vec3(.56,.33,.24) :
               style < 1.5 ? vec3(.31,.46,.42) :
               style < 2.5 ? vec3(.48,.51,.56) : vec3(.65,.52,.32);
  // Preserve the local substrate and tint its finish. Use the other two
  // seed bits for neighbouring buildings with the same shutters.
  float tone = floor(seed*.25);
  vec3 wash = tone < .5 ? vec3(.82,1.01,.93) :
              tone < 1.5 ? vec3(1.04,.74,.59) :
              tone < 2.5 ? vec3(1.08,.86,.55) : vec3(.79,.88,1.09);
  vec3 wall = plaster*wash;
  float pier = trimStrip(seam,.039,ax);
  float joint = trimStrip(seam-.043,.004,ax);
  // A pale alternating quoin wraps each pier. Horizontal joints on the
  // returns soften in the same derivative space as the plinth.
  float row = y*8.;
  float shortBlock = mod(floor(row),2.);
  float edge = trimStrip(seam,.073-.018*shortBlock,ax);
  float cut = trimStrip(fract(row+.5)-.5,.022,ay*8.);
  float dressed = edge*(1.-smoothstep(.007,.032,ay));
  wall = mix(wall,plaster*mix(vec3(1.19),paint*1.75,step(1.5,style)),max(pier,dressed*.76));
  wall *= 1.-.18*joint-.28*cut*dressed;
  // Vertical rain wash below each ledge, faded above the stone base.
  float drip = trimStrip(dx-.049,.015,ax)+.42*trimStrip(dx-.012,.007,ax);
  wall *= 1.-.19*drip*(1.-smoothstep(-.128,-.016,cell.y+pane.y))*smoothstep(.09,.23,y);

  // Recessed stone skirt. Offset the two courses and finish with a drip cap.
  float cap = .135 + .016*style;
  if(y < cap+.04) {
    float course = y/cap;
    float shift = step(.5,course);
    float tile = bay.x*5. + .5*shift;
    float grout = max(trimStrip(fract(tile+.5)-.5,.016,ax*5.),trimStrip(y-cap*.5,.003,ay));
    float block = fract(floor(tile)*.439+shift*.29+age);
    vec3 stone = plaster*vec3(.84,.82,.79)*(.67+.29*block-.23*grout);
    wall = mix(stone,wall,smoothstep(cap-ay,cap+ay,y));
    wall *= 1.+.26*trimStrip(y-cap,.009,ay)-.38*trimStrip(y-cap+.014,.005,ay);
  }
  // Rendered lintel and projecting sill. Their end returns stop outside glass.
  float jamb = trimStrip(dx-.021,.019,ax);
  float frame = max(jamb*(1.-smoothstep(.026,.039+aa.y,dy)),
    trimStrip(dy-.016,.014,aa.y)*(1.-smoothstep(.036,.049+ax,dx)));
  wall = mix(wall,plaster*1.22,frame);
  float hood = trimStrip(cell.y-pane.y-.018,.022,aa.y)*(1.-smoothstep(.05,.09+ax,dx));
  wall *= 1.-.18*hood;
  float under = trimStrip(cell.y+pane.y+.043,.011,aa.y)*(1.-smoothstep(.047,.075+ax,dx));
  wall *= 1.-.32*under;
  if(style < 1.5) {
    // Pairs of shutter leaves set to the sides of some openings.
    float end = min(.17,.438-pane.x);
    float leaf = trimStrip(dx-(.051+end)*.5,(end-.051)*.5,ax)
               * (1.-smoothstep(-aa.y,aa.y,dy));
    float slat = (fract((cell.y+pane.y)*56.)-.5)*(1.-smoothstep(.004,.017,aa.y));
    float rail = max(trimStrip(dx-.063,.009,ax),trimStrip(dx-end+.013,.009,ax));
    rail = max(rail,trimStrip(dy+.016,.012,aa.y));
    vec3 colour = paint*(.48+.27*age+slat*.31+.24*rail);
    wall = mix(wall,colour*(.73+.31*plaster),leaf);
  }
  // Shadow is strongest immediately beneath the head, not on the roof.
  wall *= 1.-.37*smoothstep(.872,.986,y);
  wall *= 1.+.26*trimStrip(y-.933,.012,ay)-.17*trimStrip(y-.913,.007,ay);
  return wall;
}
// Bounded render-only relief for existing, ordinary single-storey trims.
// Height is in scene metres. Use original window grid and plinth cap,
// never offset the shell, room, opening, roof or collision geometry.
float ordinaryLowRiseBand(float p, float radius, float aa) {
  float pixel=max(aa,.001);
  return trimStrip(p,radius,pixel)*min(1.,radius/pixel);
}
float ordinaryLowRiseHeight(vec2 bay,float y,vec2 pane,vec2 aa,float seed) {
  vec2 cell=fract(bay)-.5;
  float dx=abs(cell.x)-pane.x,dy=abs(cell.y)-pane.y;
  float ax=aa.x,ay=aa.y*1.7;
  float style=mod(seed,4.);
  // Same painted surround, piers and ground skirt as lowRiseRelief.
  float jamb=ordinaryLowRiseBand(dx-.021,.019,ax)*(1.-smoothstep(.026,.039+aa.y,dy));
  float head=ordinaryLowRiseBand(dy-.016,.014,aa.y)*(1.-smoothstep(.036,.049+ax,dx));
  float surround=max(jamb,head);
  float sill=ordinaryLowRiseBand(cell.y+pane.y+.028,.024,aa.y)*(1.-smoothstep(.045,.075+ax,dx));
  float pier=ordinaryLowRiseBand(.5-abs(cell.x),.039,ax);
  float cap=ordinaryLowRiseBand(y-(.135+.016*style),.009,ay);
  float skirt=.135+.016*style;
  float stoneRelief=0.;
  if(y>0. && y<skirt) {
    float shift=step(.5,y/skirt);
    float tile=bay.x*5.+.5*shift;
    float verticalFootprint=ax*5.;
    float verticalJoint=1.-smoothstep(max(0.,.016-verticalFootprint),.016+verticalFootprint,abs(fract(tile+.5)-.5));
    float horizontalJoint=1.-smoothstep(max(0.,.003-ay),.003+ay,abs(y-skirt*.5));
    float recessed=max(verticalJoint,horizontalJoint);
    float detail=(1.-smoothstep(.006,.030,ax*5.))*(1.-smoothstep(.002,.012,ay));
    float edgeFade=smoothstep(0.,.022,y)*(1.-smoothstep(skirt-.014,skirt,y));
    float block=fract(floor(tile)*.439+shift*.29+seed/15.);
    stoneRelief=(.008+.006*block)*(1.-recessed)*detail*edgeFade;
  }
  float relief=max(stoneRelief,max(.012*surround,max(.025*sill,max(.009*pier,.017*cap))));
  return relief;
}

`;
