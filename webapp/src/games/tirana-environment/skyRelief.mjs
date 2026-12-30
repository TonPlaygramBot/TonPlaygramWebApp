// Atlas rows run from zenith to horizon. The sun's heading rotates all
// four exposures together. The procedural sky owns both celestial discs.
export const radianceGLSL=`
  uniform sampler2D skyRadiance;
  uniform vec4 skyMix;
  uniform float skyWeight;
  float skyRelief(vec3 d, vec3 sun) {
    vec2 s=normalize(sun.xz+vec2(1.e-6));
    vec2 q=vec2(dot(d.xz,s),dot(d.xz,vec2(-s.y,s.x)));
    float az=atan(q.y,q.x+.000001)*.159154943+.5;
    float el=acos(clamp(d.y,0.,1.))*.63661977;
    vec4 logs=texture2D(skyRadiance,vec2(az,el)).rgba;
    float value=exp2(dot(logs,skyMix)*12.-6.);
    return mix(1.,clamp(value,.36,2.2),skyWeight*smoothstep(.01,.19,d.y));
  }
`;
