// Shared by city roads and closed asphalt circuits. The two renderers
// pass their own sampled grain and footprint fade, without another sampler.
export const STREET_MOTTLE_GLSL = `
// Three staggered triangular waves. No extra texture taps or trig.
float urbanMottle(vec2 p) {
 vec3 v=abs(fract(vec3(dot(p,vec2(.034,.011)),
                      dot(p,vec2(-.014,.083)),
                      dot(p,vec2(.132,-.061)))+vec3(.31,.47,.73))*2.0-1.0);
 v=v*v*(3.0-2.0*v);
 return dot(v,vec3(.54,.30,.16));
}
`;

export const ASPHALT_SHOULDER_GLSL = `
float tiranaAsphaltShoulder(vec2 point, vec2 worldDx, vec2 worldDy, float lateral,
                           vec2 lateralDelta, float grain, float weight, inout vec3 albedo) {
  float sediment = 0.;
  // Invert the screen-space derivatives of the interpolated strip.
  // Reciprocal world gradient gives its half-width in metres, even
  // on an oblique view. The signed coordinate handles reversed ways.
  float area = abs(worldDx.x*worldDy.y-worldDx.y*worldDy.x);
  float rate = length(lateralDelta.x*worldDy-lateralDelta.y*worldDx);
  float halfWidth = area/max(rate,1.e-12);
  float margin = (1.-abs(lateral))*halfWidth;
  if (rate > 1.e-12 && halfWidth > 1.1 && margin < .33) {
    // Accumulated fines lighten the verge. The contact line remains
    // darker, with exposed stones breaking up both transitions.
    float wash = urbanMottle(point*3.7);
    float scatter = urbanMottle(point*29.)-.5;
    float grit = clamp(grain-1.,-.52,.96);
    float edge = margin-.15*wash-.077*scatter-.035*grit;
    float contact = 1.-smoothstep(.004,.085,margin+.023*scatter);
    sediment = (1.-smoothstep(-.035,.093,edge))*(.42+.58*wash);
    vec3 silt = vec3(.81,.62,.40)*sediment*(1.+grit);
    albedo *= mix(vec3(1.),(1.+silt)*(1.-.67*contact),weight);
  }
  return sediment;
}
`;
