const illustrated = new WeakSet();
const outputStage = '#include <opaque_fragment>';
const STYLE = Object.freeze({
  'Turi multi-view head': Object.freeze({strength: '0.64', rim: '0.025'}),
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
        float tpgLight = clamp(dot(max(outgoingLight,vec3(0.0)),tpgLuma)
                          / max(dot(diffuseColor.rgb,tpgLuma),.052),0.0,3.0);
        float tpgEdge=clamp(fwidth(tpgLight)*1.4,.035,.13);
        float tpgMid=smoothstep(.59-tpgEdge,.59+tpgEdge,tpgLight);
        float tpgHigh=smoothstep(1.22-tpgEdge,1.22+tpgEdge,tpgLight);
        float tpgPainted=.31+.54*tpgMid+.43*tpgHigh+.24*max(0.0,tpgLight-1.38);
        vec3 tpgTint=mix(vec3(.85,.88,1.04),vec3(1.12,1.045,.94),tpgMid*.64+tpgHigh*.36);
        vec3 tpgLit=diffuseColor.rgb*tpgPainted*tpgTint;
        float tpgEnergetic=smoothstep(.03,.56,tpgLight);
        float tpgSkinEdge=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.0,1.0),2.);
        tpgLit*=1.+tpgSkinEdge*${style.rim};
        // Keep the original world brightness at night and give PBR texture
        // detail room to read through the stylization in brighter scenes.
        outgoingLight=mix(outgoingLight,tpgLit,${style.strength}*tpgEnergetic);
      }
      ${outputStage}`);
  };
  material.customProgramCacheKey=()=>`${priorKey}|tpg-turi-illustrated-v1:${material.name}`;
  material.needsUpdate=true;
  return true;
}
