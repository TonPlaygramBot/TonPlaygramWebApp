import * as T from 'three';

const limit=8;
type Patch={
  cuts:T.Vector4[];
  fronts:T.Vector4[];
  count:number;
  release:()=>void;
};

// Break only the struck glazing. A storefront or vehicle can share both
// geometry and material with its neighbours, so use small world-space holes
// on the confirmed material instead of hiding a mesh or editing its vertices.
export class GlassBreaks {
  private patches=new Map<T.Material,Patch>();

  begin() {
    for(const patch of this.patches.values()) patch.count=0;
  }

  add(mesh:T.Mesh,slot:number,point:T.Vector3,radius:number,face?:T.Vector3,spread=0) {
    const material=Array.isArray(mesh.material)?mesh.material[slot]:mesh.material;
    if(!(material instanceof T.MeshStandardMaterial || material instanceof T.MeshBasicMaterial))return;
    let patch=this.patches.get(material);
    if (!patch) {
      const cuts=Array.from({length:limit},()=>new T.Vector4(0,0,0,0));
      const fronts=Array.from({length:limit},()=>new T.Vector4(0,0,0,0));
      const previous=material.onBeforeCompile,key=material.customProgramCacheKey,base=key.call(material);
      const compile:T.Material['onBeforeCompile']=(shader,renderer)=>{
        previous.call(material,shader,renderer);
        shader.uniforms.tiranaBrokenPanes={value:cuts};
        shader.uniforms.tiranaCrackFronts={value:fronts};
        shader.vertexShader='varying vec3 paneContactWorld;\n'+shader.vertexShader.replace('#include <project_vertex>',`
          #include <project_vertex>
          vec4 panePoint=vec4(transformed,1.);
          #ifdef USE_INSTANCING
            panePoint=instanceMatrix*panePoint;
          #endif
          paneContactWorld=(modelMatrix*panePoint).xyz;`);
        shader.fragmentShader=`varying vec3 paneContactWorld; uniform vec4 tiranaBrokenPanes[${limit}],tiranaCrackFronts[${limit}];\n`+
          shader.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          for (int i=0;i<${limit};i++) {
            vec4 cut=tiranaBrokenPanes[i];
            if (cut.w<=0.) break;
            vec3 delta=paneContactWorld-cut.xyz;
            vec4 front=tiranaCrackFronts[i];
            if(front.w>0.){
              // Only the original pane carries the fracture. The cone of
              // splinters follows its normal when the vehicle turns.
              float d2=dot(delta,delta);
              if(d2>front.w*front.w) continue;
              float axial=dot(delta,front.xyz);
              if(abs(axial)>.035) continue;
              vec3 axis=abs(front.y)<.95?vec3(0.,1.,0.):vec3(0.,0.,1.);
              vec3 side=normalize(cross(front.xyz,axis));
              vec2 uv=vec2(dot(delta,side),dot(delta,cross(side,front.xyz)));
              float d=length(uv);
              float a=atan(uv.y,uv.x+.00001);
              float chip=cut.w*(1.+.18*sin(9.*a)+.09*cos(19.*a));
              if(d<chip) discard;
              float t=d/front.w;
              float wave=a*5.+.52*sin(a*3.)+.18*sin(t*28.+a*7.);
              float branch=abs(sin(wave))*d;
              float ring=abs(fract(t*4.+.12*sin(a*7.)+.045*sin(a*21.))-.5);
              float split=1.-smoothstep(.001,.006,branch);
              float web=(1.-smoothstep(.01,.052,ring))*(.45+.35*cos(a*3.+t*8.));
              float glint=max(max(split,web)*(1.-smoothstep(.52,1.,t)),
                1.-smoothstep(0.,.007,d-chip));
              diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.68,.82,.87),glint*.87);
              diffuseColor.a=max(diffuseColor.a,glint*.9);
              continue;
            }
            if(dot(delta,delta)>cut.w*cut.w*1.65) continue;
            float jagged=sin(dot(delta,vec3(74.,93.,-67.)))*sin(dot(delta,vec3(-85.,56.,91.)));
            float r=length(delta)/cut.w+.16*jagged;
            if (r<1.) discard;
            if (r<1.09) diffuseColor.rgb+=vec3(.36,.48,.54);
          }`);
      };
      material.onBeforeCompile=compile;
      material.customProgramCacheKey=()=>base+'-broken-pane-v2';
      material.needsUpdate=true;
      patch={cuts,fronts,count:0,release(){
        for(const cut of cuts)cut.w=0;
        if(material.onBeforeCompile!==compile)return;
        material.onBeforeCompile=previous;
        material.customProgramCacheKey=key;
        material.needsUpdate=true;
      }};
      this.patches.set(material,patch);
    }
    if(patch.count>=limit)return false;
    const i=patch.count++;
    patch.cuts[i].set(point.x,point.y,point.z,radius);
    patch.fronts[i].set(face?.x??0,face?.y??0,face?.z??0,face?spread:0);
    return true;
  }

  end() {
    for(const [material,patch] of this.patches) {
      if(!patch.count){patch.release();this.patches.delete(material);}
      else if(patch.count<limit)patch.cuts[patch.count].w=0;
    }
  }
  reset() {this.begin();this.end();}
}
