const illustrated = new WeakSet();
const outputStage = '#include <opaque_fragment>';
// Close-range linework reuses the original atlas; never texture a new likeness.
const faceLinework = `
      #ifdef USE_MAP
        vec2 tpgAtlasDx=dFdx(vMapUv), tpgAtlasDy=dFdy(vMapUv);
        float tpgTexelsPerPixel=max(length(tpgAtlasDx),length(tpgAtlasDy))*2048.0;
        float tpgVisibility=1.0-smoothstep(1.9,4.0,tpgTexelsPerPixel);
        if(tpgVisibility>.01){
          vec2 tpgOffset=vec2(1.45/2048.0,1.17/2048.0);
          vec3 tpgA=textureGrad(map,vMapUv-tpgOffset,tpgAtlasDx,tpgAtlasDy).rgb;
          vec3 tpgB=textureGrad(map,vMapUv+tpgOffset,tpgAtlasDx,tpgAtlasDy).rgb;
          vec3 tpgC=textureGrad(map,vMapUv+vec2(-tpgOffset.x,tpgOffset.y),tpgAtlasDx,tpgAtlasDy).rgb;
          vec3 tpgD=textureGrad(map,vMapUv+vec2(tpgOffset.x,-tpgOffset.y),tpgAtlasDx,tpgAtlasDy).rgb;
          float tpgAvg=dot((tpgA+tpgB+tpgC+tpgD)*.25,tpgLuma);
          float tpgResidual=tpgAlbedo-tpgAvg;
          // Reject extreme atlas seams rather than painting borders along UV islands.
          float tpgDetail=(1.0-smoothstep(.095,.19,abs(tpgResidual)))*tpgVisibility;
          tpgBase*=clamp(1.0+tpgResidual*.92*tpgDetail/max(tpgAlbedo,.12),.80,1.20);
        }
      #endif
`;
const STYLE = Object.freeze({
  'Turi multi-view head': Object.freeze({strength: '0.85', rim: '0.044', head:true}),
  model: Object.freeze({strength: '0.79', rim: '0.045'}),
});

/** Add procedural painted light bands to Turi's already-owned PBR materials.
 * This edits outgoing lighting only. The authored face, beard and clothing
 * atlases, UVs, bones, animation clips and texture filtering stay in use. */
export function illustrateTuriMaterial(material) {
  const style=Object.hasOwn(STYLE,material.name)?STYLE[material.name]:undefined;
  if (!style || !material.isMeshStandardMaterial || material.transparent || illustrated.has(material)) return false;
  illustrated.add(material);
  const priorCompile=material.onBeforeCompile;
  const priorKey=material.customProgramCacheKey();
  material.onBeforeCompile=function (shader, renderer) {
    priorCompile.call(this, shader, renderer);
    shader.fragmentShader=shader.fragmentShader.replace(outputStage,`
      {
        const vec3 tpgLuma = vec3(.2126,.7152,.0722);
        float tpgAlbedo = dot(diffuseColor.rgb,tpgLuma);
        vec3 tpgBase = diffuseColor.rgb;
        ${style.head?faceLinework:''}
        float tpgLight = clamp(dot(max(outgoingLight,vec3(0.0)),tpgLuma)
                          / max(tpgAlbedo,.052),0.0,3.0);
        float tpgEdge=clamp(fwidth(tpgLight)*1.4,.035,.13);
        float tpgMid=smoothstep(.59-tpgEdge,.59+tpgEdge,tpgLight);
        float tpgHigh=smoothstep(1.22-tpgEdge,1.22+tpgEdge,tpgLight);
        float tpgPainted=.31+.54*tpgMid+.43*tpgHigh+.24*max(0.0,tpgLight-1.38);
        vec3 tpgTint=mix(vec3(.85,.88,1.04),vec3(1.12,1.045,.94),tpgMid*.64+tpgHigh*.36);
        ${style.head?`// Color-grade shadowed hair, brows and beard without masking their authored shape.
        float tpgDarkDetail=1.0-smoothstep(.045,.19,tpgAlbedo);
        tpgTint*=mix(vec3(1.055,1.018,.95),vec3(.83,.98,1.18),tpgDarkDetail);`:''}
        vec3 tpgLit=tpgBase*tpgPainted*tpgTint;
        float tpgEnergetic=smoothstep(.03,.56,tpgLight);
        float tpgSkinEdge=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.0,1.0),2.);
        tpgLit*=1.+tpgSkinEdge*${style.rim};
        // Keep the original world brightness at night and give PBR texture
        // detail room to read through the stylization in brighter scenes.
        outgoingLight=mix(outgoingLight,tpgLit,${style.strength}*tpgEnergetic);
      }
      ${outputStage}`);
  };
  material.customProgramCacheKey=()=>`${priorKey}|tpg-turi-illustrated-v2:${material.name}`;
  material.needsUpdate=true;
  return true;
}
