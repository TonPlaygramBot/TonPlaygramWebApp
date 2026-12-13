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
  vec3 wall = plaster;
  float pier = trimStrip(seam,.039,ax);
  float joint = trimStrip(seam-.043,.004,ax);
  wall *= mix(vec3(1.),mix(vec3(1.24),paint*1.56,step(1.5,style)),pier);
  wall *= 1.-.23*joint;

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
  wall *= 1.+.24*frame;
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
`;
