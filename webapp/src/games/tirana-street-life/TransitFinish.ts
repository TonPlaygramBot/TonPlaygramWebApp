import * as T from 'three';
import {transitSeatWoodScan} from './transitSeatWoodScan';

// Tags are explicit. A shop fitting with the same dimensions as a seat must
// never inherit wood grain or platform markings. Use the existing box draw.
export const finish = { plain:0, deck:1, bed:2, slat:3, bin:4, foot:5, lamp:6 } as const;
export function transitFinish(mesh:T.InstancedMesh, base:T.MeshStandardMaterial, {shelterLamps=false} = {}) {
  const tags=new T.InstancedBufferAttribute(new Uint8Array(mesh.instanceMatrix.count),1);
  tags.setUsage(T.DynamicDrawUsage);
  mesh.geometry.setAttribute('transitFinish',tags);
  const material=base.clone();
  mesh.material=material;
  const seatScan=transitSeatWoodScan();
  // Both owning layers already dispose their cloned TransitFinish material.
  const retireSeatScan=()=>{seatScan.dispose();material.removeEventListener('dispose',retireSeatScan);};
  material.addEventListener('dispose',retireSeatScan);
  if(shelterLamps){
    material.emissive.set('#ffe2b4');
    material.emissiveIntensity=0;
    material.userData.environmentLight='street';
    material.userData.nightIntensity=.88;
  }
  material.customProgramCacheKey=()=> shelterLamps?'tirana-transit-lit-boxes-seat-scan-v1':'tirana-transit-boxes-seat-scan-v1';
  material.onBeforeCompile=shader=>{
    shader.uniforms.transitSeatScan={value:seatScan};
    const varyings='varying vec3 vUnit; varying vec3 vExtent; varying float vFinish; varying float vGrainSeed;\n';
    shader.vertexShader=varyings+'attribute float transitFinish;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',`
      #include <begin_vertex>
      vUnit=position;
      vExtent=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
      vFinish=transitFinish;
      // Per-instance phase avoids identical texture starts across the slats.
      vGrainSeed=fract(dot(instanceMatrix[3].xyz,vec3(.183,.729,.371)));
    `);
    shader.fragmentShader='uniform sampler2D transitSeatScan;\n'+varyings+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float scannedSeatRoughness=0.;
      float scannedSeatDetail=0.;
      if(vFinish>.5) {
        vec3 m=vUnit*vExtent;
        vec3 aa=max(fwidth(m),vec3(.0003));
        float pixel=max(aa.x,max(aa.y,aa.z));
        float detail=1.-smoothstep(.009,.042,pixel);
        if(vFinish<2.5) {
          bool deck=vFinish<1.5;
          bool top=vUnit.y>.4999;
          // Align pairs of flags with the physical expansion joints.
          vec2 grid=vec2(vUnit.x*(deck?8.:5.),(top?vUnit.z:vUnit.y)*(deck && top?5.:3.));
          vec2 key=floor(grid);
          vec2 edge=abs(fract(grid)-.5);
          float joint=smoothstep(.48-pixel,.50,max(edge.x,edge.y))*detail;
          float tone=fract(dot(fract(key*vec2(.413,.357)),vec2(3.17,4.23)));
          float fleck=fract(52.982*fract(dot(floor((m.xz+m.y)*270.),vec2(.0671,.00584))));
          diffuseColor.rgb*=.98+tone*.13+(fleck-.5)*.26*(1.-smoothstep(.002,.008,pixel))-.38*joint;
          if(top && deck) {
            float lip=vExtent.z*.5-m.z;
            float stripe=(1.-smoothstep(.108,.114+pixel,abs(lip-.163)))*smoothstep(.03,.06,lip);
            vec2 stud=fract(vec2(m.x,lip-.163)/.054+.5)-.5;
            float rim=1.-smoothstep(.19,.26+pixel*4.,length(stud));
            float shine=(.17-.56*stud.y)*rim*detail;
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.66,.418,.119)*(.86+shine-.18*joint),stripe);
            // Soft foot shadows under the supports, in local metres.
            vec2 delta=vec2(abs(m.x)-(vExtent.x>3.6?1.75:1.64),abs(m.z)-.55);
            diffuseColor.rgb*=.68+.32*smoothstep(.03,.29,length(delta));
          } else if(!top) diffuseColor.rgb*=.82+vUnit.y*.29;
        } else if(vFinish<3.5) {
          float front=abs(vUnit.z)>.4999 ? 1. : 0.;
          float t=mix(m.z,m.y,front);
          // Measured source grain is vertical (V); map physical slat length
          // into that axis, across-grain into U. Fade at the original pixel LOD.
          vec2 wood=vec2(0.);
          if(detail>0.)wood=texture2D(transitSeatScan,vec2(t,m.x)/.6+vec2(vGrainSeed,vGrainSeed*.71)).rg-.5;
          float grain=wood.r*.55;
          scannedSeatRoughness=detail*wood.g*.24;
          scannedSeatDetail=detail;
          float bevel=smoothstep(.43,.5,abs(mix(vUnit.z,vUnit.y,front)));
          diffuseColor.rgb*=1.+detail*(grain+.23*bevel);
          float bolt=length(vec2(abs(m.x)-(vExtent.x>2.?.94:.612),t));
          float head=(1.-smoothstep(.007,.01+pixel,bolt))*detail;
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.27,.253,.223)*(.8+23.*t),head);
        } else if(vFinish<4.5) {
          vec2 hole=fract(vec2(m.x+m.z,m.y)/.036)-.5;
          float slot=1.-smoothstep(.188,.28+pixel*3.,length(hole));
          diffuseColor.rgb*=1.-.68*detail*slot*step(abs(m.y),.29);
        } else if(vFinish<5.5) {
          // The plate extends below the pavement. Reference its upper face
          // so the folded edge and anchor nuts stay fixed on sloping curbs.
          float depth=.5*vExtent.y-m.y;
          float seam=1.-smoothstep(.001,.004+pixel,abs(depth-.025));
          diffuseColor.rgb*=1.-.48*detail*seam;
          if(vUnit.y>.4999){
            vec2 q=abs(m.xz)-vec2(.091,.085);
            float nut=1.-smoothstep(.006,.008+pixel,length(q));
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.46,.47),nut*detail);
          }
        }
      }
    `);
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        if(scannedSeatDetail>0.)roughnessFactor=clamp(roughnessFactor+scannedSeatRoughness,.04,1.);`)
      .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
        metalnessFactor*=1.-scannedSeatDetail;`);
    // Only the two physical diffusers at explicitly lit stops can emit.
    // Keep frames, benches, litter bins and sign posts dark on this draw.
    if(shelterLamps)shader.fragmentShader=shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      totalEmissiveRadiance *= step(5.5,vFinish);
    `);
  };
  return {tags,material};
}
