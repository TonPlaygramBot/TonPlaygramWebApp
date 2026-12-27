import * as THREE from 'three';

// Sports-only material view. No geometry, collision, source texture ownership,
// global shader chunk mutation, or unrelated city mode state.
type WinterKind = 'road'|'paving'|'roof'|'park'|'foliage'|'leafCards'|'grassBlades'|'distanceCard';
type WinterMaterial=THREE.MeshStandardMaterial|THREE.MeshBasicMaterial;
type Clone = {source:WinterMaterial; material:WinterMaterial; kind:WinterKind; version:number; refs:number};
type Bound = {mesh:THREE.Mesh; original:THREE.Material|THREE.Material[]; installed:THREE.Material|THREE.Material[]; clones:Clone[]; seen:number};
const ROAD_GROUP='Tirana:streamed-road-cells';
const TREE_GROUP='Tirana:mature-boulevard-and-square-trees';
const strength:Record<WinterKind,number>={road:.86,paving:.94,roof:.90,park:.96,foliage:.84,leafCards:.90,grassBlades:.90,distanceCard:.86};

export function winterKind(mesh:THREE.Mesh,material:THREE.Material):WinterKind|null {
  const m=material as THREE.MeshStandardMaterial;
  if((material as THREE.MeshBasicMaterial).isMeshBasicMaterial&&
    /^Tirana:source-(broadleaf|upright|column)-distance$/.test(mesh.name)&&m.alphaTest>0&&
    (mesh as THREE.InstancedMesh).isInstancedMesh)return 'distanceCard';
  if(!m.isMeshStandardMaterial||m.transparent||m.opacity!==1||m.userData?.environmentWindow||
      (m as THREE.MeshPhysicalMaterial).transmission>0||/glass|window|water|river bed|channel slope/i.test(mesh.name+' '+m.name))return null;
  if(m.userData?.environmentRoad)return 'road';
  if(mesh.parent?.name==='Tirana:mapped-park-ground-and-stone-paving'){
    if(mesh.name==='Tirana:clipped-park-surfaces'||mesh.name==='Tirana:Skenderbej-mapped-green-islands')return 'park';
    if(mesh.name==='Tirana:Skenderbej-square-stone')return 'paving';
  }
  if(mesh.parent?.name==='Tirana:3D park grass and groundcover'&&
      m.customProgramCacheKey()==='tirana-park-blades-v1'&&(mesh as THREE.InstancedMesh).isInstancedMesh)return 'grassBlades';
  if((mesh as THREE.InstancedMesh).isInstancedMesh&&
    ['Tirana:imported-close-canopy','Tirana:Kiln-plane-upright-3D'].includes(mesh.parent?.name||'')&&/leaves$/i.test(m.name))return 'leafCards';
  if((mesh as THREE.InstancedMesh).isInstancedMesh&&mesh.parent?.name===TREE_GROUP&&
    /^Tirana · (upright|spreading) leaf sprays$/.test(mesh.name)&&m.alphaTest>0)return 'leafCards';
  if(mesh.name==='Tirana:hedge-leaves'&&mesh.parent?.name==='Tirana:Muhamet-Gjollesha-median')return 'leafCards';
  if(m.name==='Tirana PBR:concrete_pavement')return 'paving';
  if(m.name==='Tirana PBR:grass_path_2')return 'park';
  if(m.name==='Tirana PBR:rough_concrete')return 'roof';
  // Exact legacy shared road material may be unnamed. Restrict to road group.
  for(let p=mesh.parent;p;p=p.parent)if(p.name===ROAD_GROUP&&m.userData?.environmentSurface)return 'paving';
  // Source procedural tree instances are direct children. Exclude imported
  // trunk/foliage assets and other instances, not generic green material guesses.
  if(mesh.parent?.name===TREE_GROUP&&(mesh as THREE.InstancedMesh).isInstancedMesh){
    if(m.alphaTest>=.24&&m.alphaTest<=.45&&m.side===THREE.DoubleSide&&!!m.map)return 'leafCards';
    if(!m.map&&m.flatShading&&m.color.getHex()===0x526945)return 'foliage';
  }
  return null;
}

function installWinter(source:WinterMaterial,clone:WinterMaterial,kind:WinterKind,snow:THREE.MeshStandardMaterial){
  clone.onBeforeCompile=(shader,renderer)=>{
    source.onBeforeCompile.call(source,shader,renderer);
    const vertexAnchor='#include <project_vertex>',lightAnchor=kind==='distanceCard'?'#include <aomap_fragment>':'#include <lights_physical_fragment>';
    if(!snow.map||!snow.normalMap||!snow.roughnessMap||
       !shader.vertexShader.includes(vertexAnchor)||!shader.fragmentShader.includes(lightAnchor))return;
    // Existing authored road weathering may already use several samplers.
    // Low-capability renderer keeps one snow color sampler and the old
    // perturbed normal, preserving basic coverage without 3 extra samplers.
    const rich=kind!=='distanceCard'&&renderer.capabilities.maxTextures>=16;
    shader.uniforms.tpgWinterColor={value:snow.map};
    if(rich){shader.uniforms.tpgWinterNormal={value:snow.normalMap};shader.uniforms.tpgWinterRough={value:snow.roughnessMap};}
    shader.vertexShader='varying vec3 tpgWinterPosition;\n'+shader.vertexShader.replace(vertexAnchor,vertexAnchor+`
      vec4 tpgWinterWorld=vec4(transformed,1.);
      #ifdef USE_BATCHING
        tpgWinterWorld=batchingMatrix*tpgWinterWorld;
      #endif
      #ifdef USE_INSTANCING
        tpgWinterWorld=instanceMatrix*tpgWinterWorld;
      #endif
      tpgWinterPosition=(modelMatrix*tpgWinterWorld).xyz;`);
    if(kind==='distanceCard'){
      // The source billboard mixes separately decoded leaf and trunk pixels.
      // Freeze only green leaf chroma, keeping brown bark and alpha/depth.
      shader.fragmentShader='varying vec3 tpgWinterPosition; uniform sampler2D tpgWinterColor;\n'+shader.fragmentShader.replace(lightAnchor,`
      vec3 tpgColdSource=diffuseColor.rgb;
      float tpgColdLeaf=smoothstep(.035,.17,(tpgColdSource.g-max(tpgColdSource.r,tpgColdSource.b))/max(.025,max(tpgColdSource.r,max(tpgColdSource.g,tpgColdSource.b))));
      float tpgColdValue=dot(tpgColdSource,vec3(.2126,.7152,.0722));
      vec3 tpgColdSnow=texture2D(tpgWinterColor,tpgWinterPosition.xz*.5).rgb*mix(.42,.95,smoothstep(.04,.38,tpgColdValue));
      diffuseColor.rgb=mix(tpgColdSource,tpgColdSnow,tpgColdLeaf*.86);
      `+lightAnchor);return;
    }
    shader.fragmentShader=`varying vec3 tpgWinterPosition;
      uniform sampler2D tpgWinterColor;
      ${rich?'uniform sampler2D tpgWinterNormal,tpgWinterRough;':''}
      `+shader.fragmentShader.replace(lightAnchor,`
      // Derive world geometric normal from transformed/instanced surface,
      // independent of source hooks which may inline normal_fragment_begin.
      vec3 tpgWinterFace=cross(dFdx(tpgWinterPosition),dFdy(tpgWinterPosition));
      float tpgWinterUp=tpgWinterFace.y/max(length(tpgWinterFace),1e-8);
      #ifdef DOUBLE_SIDED
        if(!gl_FrontFacing)tpgWinterUp=-tpgWinterUp;
      #endif
      float tpgWinterCover=${kind==='leafCards'?'(.64+.30*smoothstep(.08,.88,tpgWinterUp))':kind==='foliage'?'(.32+.62*smoothstep(.08,.88,tpgWinterUp))':kind==='grassBlades'?'.90':'smoothstep(.56,.94,tpgWinterUp)'}*${strength[kind].toFixed(2)};
      vec2 tpgWinterUV=tpgWinterPosition.xz*.5;
      // Snow02 is SRGB texture; GPU sampling yields linear color. Existing
      // wall/light/color/alpha and procedural weather shader remain intact.
      vec3 tpgSnowColor=texture2D(tpgWinterColor,tpgWinterUV).rgb;
      ${kind==='leafCards'||kind==='foliage'||kind==='grassBlades'?'tpgSnowColor*=mix(.48,1.,smoothstep(.04,.36,dot(diffuseColor.rgb,vec3(.2126,.7152,.0722))));':''}
      ${kind==='leafCards'?`// Thin hoarfrost on exposed leaf surfaces, including upright/grazing cards.
      // Preserve source alpha, texture luminance and shaded gaps; subdued green
      // remains below the frost. Bark and all non-leaf materials are untouched.
      float tpgFrostLuma=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
      vec3 tpgFrostBase=tpgFrostLuma*vec3(.94,.985,1.035);
      diffuseColor.rgb=mix(diffuseColor.rgb,tpgFrostBase,.74);`:''}
      diffuseColor.rgb=mix(diffuseColor.rgb,tpgSnowColor,tpgWinterCover);
      roughnessFactor=mix(roughnessFactor,${rich?'texture2D(tpgWinterRough,tpgWinterUV).g':'.92'},tpgWinterCover);
      metalnessFactor=mix(metalnessFactor,0.,tpgWinterCover);
      ${rich?`vec3 tpgSnowNormal=texture2D(tpgWinterNormal,tpgWinterUV).xyz*2.-1.;
      vec3 tpgSnowWorldNormal=normalize(vec3(tpgSnowNormal.x*.28,max(tpgSnowNormal.z,.25),tpgSnowNormal.y*.28));
      vec3 tpgSnowViewNormal=normalize(mat3(viewMatrix)*tpgSnowWorldNormal);
      normal=normalize(mix(normal,tpgSnowViewNormal,tpgWinterCover*.55));`:''}
      `+lightAnchor);
  };
  clone.customProgramCacheKey=()=>`snow-sled-city-finish-v5:${kind}:${source.customProgramCacheKey()}`;
}

/** Apply only after genuine snow maps have settled. Incremental breadth-first
 * scene pass and reference cleanup, bounded work per update, no shared mutation. */
export class SnowCityFinish {
  private disposed=false;
  private clones=new Map<WinterMaterial,Map<WinterKind,Clone>>();
  private bindings=new Map<THREE.Mesh,Bound>();
  private stack:{node:THREE.Object3D;next:number}[]=[];
  private priorityStack:{node:THREE.Object3D;next:number}[]=[];
  private priorityIndex=0;
  private priorityCycles=0;
  private priorityPause=0;
  private retiredSweep?:Iterator<[THREE.Mesh,Bound]>;
  private epoch=0;
  private sweep?:Iterator<[THREE.Mesh,Bound]>;
  constructor(private root:THREE.Object3D,private snow:THREE.MeshStandardMaterial,private priorityRoots:readonly THREE.Object3D[]=[]){
    if(!snow.map||!snow.normalMap||!snow.roughnessMap)throw new Error('SnowCityFinish requires settled photo snow maps');
  }
  private acquire(source:WinterMaterial,kind:WinterKind){
    let kinds=this.clones.get(source);if(!kinds)this.clones.set(source,kinds=new Map());
    let c=kinds.get(kind);
    if(!c){
      const material=source.clone();installWinter(source,material,kind,this.snow);
      c={source,material,kind,version:source.version,refs:0};kinds.set(kind,c);
    }
    c.refs++;return c;
  }
  private release(c:Clone){
    if(--c.refs>0)return;
    this.clones.get(c.source)?.delete(c.kind);
    if(this.clones.get(c.source)?.size===0)this.clones.delete(c.source);
    c.material.dispose(); // never dispose source textures/material
  }
  private unbind(mesh:THREE.Mesh,b:Bound){
    if(mesh.material===b.installed)mesh.material=b.original;
    this.bindings.delete(mesh);b.clones.forEach(c=>this.release(c));
  }
  private visit(node:THREE.Object3D){
    const mesh=node as THREE.Mesh;if(!mesh.isMesh||(mesh as THREE.SkinnedMesh).isSkinnedMesh||!this.attached(mesh))return;
    const old=this.bindings.get(mesh);
    if(old){
      if(mesh.material===old.installed){old.seen=this.epoch;return;}
      this.unbind(mesh,old);
    }
    const original=mesh.material,materials=Array.isArray(original)?original:[original],clones:Clone[]=[];
    const next=materials.map(m=>{
      const kind=winterKind(mesh,m);if(!kind)return m;
      const c=this.acquire(m as WinterMaterial,kind);clones.push(c);return c.material;
    });
    if(!clones.length)return;
    const installed=Array.isArray(original)?next:next[0];
    mesh.material=installed;this.bindings.set(mesh,{mesh,original,installed,clones,seen:this.epoch});
  }
  private attached(node:THREE.Object3D){
    for(let p:THREE.Object3D|null=node;p;p=p.parent)if(p===this.root)return true;
    return false;
  }
  // Explicit existing scene owners are searched first; the global city can
  // contain tens of thousands of building meshes before its visible park/tree
  // roots. Each scan step is bounded, and removed streamed nodes are restored.
  private scanPriority(limit:number){
    if(!this.priorityRoots.length)return 0;
    if(this.priorityPause>0){this.priorityPause--;return 0;}
    let used=0;
    while(used<limit){
      if(!this.priorityStack.length){
        if(this.priorityIndex>=this.priorityRoots.length){
          this.priorityIndex=0;this.priorityCycles++;this.priorityPause=1;break;
        }
        const node=this.priorityRoots[this.priorityIndex++];used++;
        if(this.attached(node))this.priorityStack.push({node,next:-1});
        continue;
      }
      const cursor=this.priorityStack[this.priorityStack.length-1];used++;
      if(cursor.next===-1){this.visit(cursor.node);cursor.next=0;continue;}
      if(cursor.next<cursor.node.children.length)this.priorityStack.push({node:cursor.node.children[cursor.next++],next:-1});
      else this.priorityStack.pop();
    }
    return used;
  }
  update(budget=512){
    if(this.disposed)return;
    let steps=Math.max(1,Math.min(4096,Math.floor(budget)||512));
    // Original deferred finishes may update texture slots asynchronously.
    // Copy only when source version changes; re-install original hook wrapper.
    for(const kinds of this.clones.values())for(const c of kinds.values()){
      c.material.color.copy(c.source.color); // billboard sky shade changes without material version
      if(c.version!==c.source.version){
      c.material.copy(c.source as never);installWinter(c.source,c.material,c.kind,this.snow);
      c.material.needsUpdate=true;c.version=c.source.version;
      }
    }
    // Streaming cleanup cannot wait for another pass through the entire city.
    const cleanup=Math.floor(steps*.08);
    for(let i=0;i<cleanup;i++){
      if(!this.retiredSweep)this.retiredSweep=this.bindings.entries();
      const item=this.retiredSweep.next();
      if(item.done){this.retiredSweep=undefined;break;}
      const [mesh,b]=item.value;
      if(!this.attached(mesh)||mesh.material!==b.installed)this.unbind(mesh,b);
      steps--;
    }
    steps-=this.scanPriority(Math.floor(steps*.78));
    while(steps-->0){
      if(this.sweep){
        const item=this.sweep.next();
        if(item.done){this.sweep=undefined;break;}
        const [mesh,b]=item.value;if(b.seen!==this.epoch&&!this.attached(mesh))this.unbind(mesh,b);
        continue;
      }
      if(!this.stack.length){this.epoch++;this.stack.push({node:this.root,next:-1});}
      const cursor=this.stack[this.stack.length-1];
      if(cursor.next===-1){this.visit(cursor.node);cursor.next=0;continue;}
      if(cursor.next<cursor.node.children.length){
        this.stack.push({node:cursor.node.children[cursor.next++],next:-1});
      }else{
        this.stack.pop();if(!this.stack.length)this.sweep=this.bindings.entries();
      }
    }
  }
  stats(){return {bindings:this.bindings.size,materials:[...this.clones.values()].reduce((n,k)=>n+k.size,0),epoch:this.epoch,priorityCycles:this.priorityCycles};}
  dispose(){
    if(this.disposed)return;this.disposed=true;
    for(const [mesh,b]of this.bindings)this.unbind(mesh,b);
    this.stack=[];this.priorityStack=[];this.sweep=undefined;this.retiredSweep=undefined;
  }
}
