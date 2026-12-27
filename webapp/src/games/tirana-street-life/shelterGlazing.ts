import * as T from 'three';

/** Apply the shelter print directly to the existing panes. Central stops
 * share their glass draw with stores, so only that draw needs a selector. */
export function shelterGlazing(material:T.MeshStandardMaterial, mixed?:T.InstancedMesh) {
  const tags=mixed && new T.InstancedBufferAttribute(new Uint8Array(mixed.instanceMatrix.count),1);
  if(tags) mixed!.geometry.setAttribute('shelterGlass',tags.setUsage(T.DynamicDrawUsage));
  material.customProgramCacheKey=()=>mixed?'tirana-mixed-glass-v1':'tirana-bus-shelter-glass-v2';
  material.onBeforeCompile=shader=>{
    const io='varying vec4 vShelterPane;\n';
    shader.vertexShader=io+(mixed?'attribute float shelterGlass;\n':'')+shader.vertexShader.replace(
      '#include <begin_vertex>',`
      #include <begin_vertex>
      // Metres in the plane of each broad face keep the symbol round on
      // different widths of glass and keep the safety dots at one pitch.
      vec3 paneSize=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
      bool sidePane=paneSize.x<paneSize.z;
      float broadFace=abs(sidePane?normal.x:normal.z);
      vec2 extent=vec2(max(paneSize.x,paneSize.z),paneSize.y);
      vShelterPane=vec4((uv-.5)*extent,extent.x*.5,
        ${mixed?'shelterGlass':'1.'}*(broadFace>.5?(sidePane?2.:1.):-1.));
    `);
    shader.fragmentShader=io+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      if(vShelterPane.w>.5){
        vec2 p=vShelterPane.xy;
        vec2 footprint=fwidth(p);
        float pixel=max(.00025,max(footprint.x,footprint.y));
        float detail=1.-smoothstep(.013,.047,pixel);
        float edge=vShelterPane.z-abs(p.x);
        float seal=(1.-smoothstep(.009,.014+pixel,edge))*detail;
        vec2 dots=vec2(mod(p.x+.025,.05)-.025,min(abs(p.y+.51),abs(p.y-.06)));
        float frit=(1.-smoothstep(.011,.014+pixel,length(dots)))*detail;
        vec3 ivory=vec3(.91,.96,.89);
        vec3 marine=vec3(.012,.055,.106);
        diffuseColor.rgb=mix(diffuseColor.rgb,marine,.86*seal);
        diffuseColor.rgb=mix(diffuseColor.rgb,ivory,frit);
        diffuseColor.a=mix(diffuseColor.a,.9,max(frit,seal));

        // Two-sided enamel bus pictogram, clear of the rails and clamps.
        if(vShelterPane.w>1.5){
          vec2 q=vec2(abs(p.x),p.y-.445);
          float r=length(q);
          float aa=min(pixel,.05);
          float badge=(1.-smoothstep(.229-aa,.229+aa,r))*(1.-smoothstep(.055,.135,pixel));
          float ring=smoothstep(.206-aa,.206+aa,r);
          vec2 corner=max(abs(q)-vec2(.086,.096),0.);
          float body=length(corner)-.025;
          float wheel=max(abs(q.x-.074)-.02,abs(q.y+.121)-.022);
          float screen=max(abs(q.x-.049)-.044,abs(q.y-.023)-.052);
          float display=max(q.x-.053,abs(q.y-.098)-.008);
          float lamp=length(q-vec2(.076,-.079))-.015;
          float icon=max(min(body,wheel),-min(screen,min(display,lamp)));
          float white=max(ring,1.-smoothstep(-aa,aa,icon));
          diffuseColor.rgb=mix(diffuseColor.rgb,mix(marine,ivory,white),badge);
          diffuseColor.a=mix(diffuseColor.a,.98,badge);
        }
      }
    `);
    // The shared shop lighting must not turn the shelter walls into lamps.
    if(mixed)shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      if(vShelterPane.w!=0.)totalEmissiveRadiance=vec3(0.);
    `);
  };
  return tags;
}
