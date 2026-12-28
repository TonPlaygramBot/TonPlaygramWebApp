import * as T from 'three';

const limit=8;
type Patch={
  cuts:T.Vector4[];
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

  add(mesh:T.Mesh,slot:number,point:T.Vector3,radius:number) {
    const material=Array.isArray(mesh.material)?mesh.material[slot]:mesh.material;
    if(!(material instanceof T.MeshStandardMaterial || material instanceof T.MeshBasicMaterial))return;
    let patch=this.patches.get(material);
    if (!patch) {
      const cuts=Array.from({length:limit},()=>new T.Vector4(0,0,0,0));
      const previous=material.onBeforeCompile,key=material.customProgramCacheKey,base=key.call(material);
      const compile:T.Material['onBeforeCompile']=(shader,renderer)=>{
        previous.call(material,shader,renderer);
        shader.uniforms.tiranaBrokenPanes={value:cuts};
        shader.vertexShader='varying vec3 paneContactWorld;\n'+shader.vertexShader.replace('#include <project_vertex>',`
          #include <project_vertex>
          vec4 panePoint=vec4(transformed,1.);
          #ifdef USE_INSTANCING
            panePoint=instanceMatrix*panePoint;
          #endif
          paneContactWorld=(modelMatrix*panePoint).xyz;`);
        shader.fragmentShader=`varying vec3 paneContactWorld; uniform vec4 tiranaBrokenPanes[${limit}];\n`+
          shader.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          for (int i=0;i<${limit};i++) {
            vec4 cut=tiranaBrokenPanes[i];
            if (cut.w<=0.) break;
            vec3 delta=paneContactWorld-cut.xyz;
            float jagged=sin(dot(delta,vec3(74.,93.,-67.)))*sin(dot(delta,vec3(-85.,56.,91.)));
            float r=length(delta)/cut.w+.16*jagged;
            if (r<1.) discard;
            if (r<1.09) diffuseColor.rgb+=vec3(.36,.48,.54);
          }`);
      };
      material.onBeforeCompile=compile;
      material.customProgramCacheKey=()=>base+'-broken-pane-v1';
      material.needsUpdate=true;
      patch={cuts,count:0,release(){
        for(const cut of cuts)cut.w=0;
        if(material.onBeforeCompile!==compile)return;
        material.onBeforeCompile=previous;
        material.customProgramCacheKey=key;
        material.needsUpdate=true;
      }};
      this.patches.set(material,patch);
    }
    if(patch.count<limit)patch.cuts[patch.count++].set(point.x,point.y,point.z,radius);
  }

  end() {
    for(const [material,patch] of this.patches) {
      if(!patch.count){patch.release();this.patches.delete(material);}
      else if(patch.count<limit)patch.cuts[patch.count].w=0;
    }
  }
  reset() {this.begin();this.end();}
}
