// The same projected storey grid drives the close glass and the plaster behind
// it. Keep the ground storey free of added details. Colours modulate the
// existing district finish rather than replacing its grain, age and lighting.
export const upperWallReliefGLSL = `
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
  vec3 wall=plaster*mix(vec3(1.),accent,panel);
  // A pale reveal around the glass, shadow under the head and projecting
  // sill. Keep these outside the existing pane, including on narrow edges.
  float rim=max(outside.x,outside.y);
  float pixel=max(aa.x,aa.y);
  float moulding=trimStrip(rim-.032,.031,pixel);
  wall=mix(wall,plaster*1.23,moulding*.9);
  float jamb=trimStrip(rim-.071,.008,pixel);
  float sill=trimStrip(cell.y+pane.y+.056,.019,aa.y)
    *(1.-smoothstep(.065,.092+aa.x,outside.x));
  wall*=1.-.22*jamb+.26*sill;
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
