import {addBankCrossings} from './KavajeBankCrossing';
import {inheritScopedWallFinish} from './wallFinishLifecycle';
import {roadBandGeometry} from './RoadBandGeometry';
import {crossingKey,paintBatches,priorityTexture,signalPaint} from './PriorityStencils';
import {CentralCycleways} from './CentralCycleways';
import {GuideSigns} from './GuideSigns';
import {UrbanSigns} from './UrbanSigns';
import {JunctionNames} from './JunctionNames';
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {streetMapPng,streetTexturePng} from './streetTexturePng';
import {buildFinishGltf,finishSVG,bicycleSVG,surfaceUV} from './finishAssets.mjs';
import {cycleClearMount,ribbonExclusion,streetDetailProfile,type RoadDetails,type Decal,type Post} from './roadDetailCore.mjs';
export type StreetDetailOptions={careerDetail?:boolean;profile?:'fps'|'street'|'racing';textureSize?:1024|2048; stableParkSurfaces?:boolean; tabakeveArchFinish?:boolean; myslymCycleFinish?:boolean; useBasePaving?:boolean;track?:{points:readonly any[];width:number}};
type Nearby<A>=(viewer:{x:number;z:number},radius:number,limit:number)=>A[];
type Batch={kind:string;mesh:T.InstancedMesh;near?:Nearby<Decal>;caps?:T.InstancedBufferAttribute};
export function nearbyIndex<A extends {x:number;z:number}>(items:readonly A[]):Nearby<A>{
  // Preserve source order for ties. Cell coordinates are in Tirana's
  // local metre frame, with well under 65536 bins per axis.
  // One source index per marking. A separate distance buffer avoids
  // allocating and updating a wrapper object for every edge in the city.
  const bins=new Map<number,number[]>();
  const distances=new Float64Array(items.length);
  const hits:number[]=[];
  const key=(x:number,z:number)=>x*65536+z;
  items.forEach((item,order)=>{
    const cell=key(Math.floor(item.x/64),Math.floor(item.z/64));
    let rows=bins.get(cell);
    if(!rows)bins.set(cell,rows=[]);
    rows.push(order);
  });
  return(viewer,radius,limit)=>{
    hits.length=0;
    for(let x=Math.floor((viewer.x-radius)/64);x<=Math.floor((viewer.x+radius)/64);x++){
      for(let z=Math.floor((viewer.z-radius)/64);z<=Math.floor((viewer.z+radius)/64);z++){
        const rows=bins.get(key(x,z));
        if(!rows)continue;
        for(const index of rows){
          const item=items[index];
          const dx=item.x-viewer.x,dz=item.z-viewer.z,d=dx*dx+dz*dz;
          if(d<radius*radius){distances[index]=d;hits.push(index);}
        }
      }
    }
    hits.sort((a,b)=>distances[a]-distances[b]||a-b);
    if(hits.length>limit)hits.length=limit;
    return hits.map(i=>items[i]);
  };
}
// Select the complete crossing at its centre, including when a camera is
// right on a view-radius boundary or the battery budget runs out.
function nearbyRuns(items:readonly Decal[]):Nearby<Decal>{
  const runs=new Map<ReturnType<typeof crossingKey>,{x:number;z:number;bars:Decal[]}>();
  for(const p of items){
    const key=crossingKey(p);
    let run=runs.get(key);
    if(!run)runs.set(key,run={x:0,z:0,bars:[]});
    run.x+=p.x;run.z+=p.z;run.bars.push(p);
  }
  for(const r of runs.values()){r.x/=r.bars.length;r.z/=r.bars.length;}
  const near=nearbyIndex(Array.from(runs.values()));
  return (viewer,radius,limit)=>{
    const result:Decal[]=[];
    for(const r of near(viewer,radius,limit)){
      if(r.bars.length+result.length>limit)break;
      result.push(...r.bars);
    }
    return result;
  };
}
// Signal paint uses three separate materials. Select all three from the
// centre of the bed, preserving the existing draw and per-batch budgets.
function nearbySignals(paint:Map<string,Decal[]>){
  const runs=new Map<string|number|Decal,{x:number;z:number;parts:Decal[];bars:number}>();
  for(const kind of signalPaint)for(const p of paint.get(kind)??[]){
    const key=p.signal??p;
    let run=runs.get(key);
    if(!run)runs.set(key,run={x:p.x,z:p.z,parts:[],bars:0});
    run.parts.push(p);
    if(kind==='zebra')run.bars++;
  }
  const near=nearbyIndex(Array.from(runs.values()));
  const selected=new Map(signalPaint.map(kind=>[kind,[] as Decal[]]));
  return (viewer:{x:number;z:number},radius:number,limit:number)=>{
    for(const batch of selected.values())batch.length=0;
    const bars=selected.get('zebra')!;
    // One bed and one stop line per approach. Only the stripe batch
    // can reach its limit before the number of selected approaches.
    for(const run of near(viewer,radius,limit)){
      if(bars.length+run.bars>limit)break;
      for(const p of run.parts)selected.get(p.kind)!.push(p);
    }
    return selected;
  };
}
// Actual street metres, independent of batch slot, district, time and
// camera. Avoid a repeated eroded edge on every two-metre paint instance.
export function weatherPaint(material:T.MeshStandardMaterial,kind:string,careerDetail=false) {
  const dash=kind==='dash';
  const worn=careerDetail&&(dash||kind==='center'||kind==='edge');
  // Only joined shoulders have open ends. A pigment rim across their
  // mitres would reveal every instance boundary, especially on bends.
  const joined=kind==='edge';
  const bed=kind==='crossing-bed';
  const stripe=dash||joined||bed||kind==='zebra'||kind==='mapped-zebra'||kind==='center'||kind==='stop';
  const varyings='varying vec2 vPaintMetres;'+(stripe?' varying vec4 vPaintBounds;':'');
  material.customProgramCacheKey=()=> 'tirana-weathered-road-paint-v2-'+(dash?'dash':joined?'line':bed?'bed':stripe?'stripe':'detail')+(worn?'-career-v1':'');
  material.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>','#include <common>\n'+varyings)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
         ${dash?`vPaintMetres=position.xz;
         vPaintBounds=vec4(uv,.065,abs(uv.y));`:`vPaintMetres=(instanceMatrix*vec4(transformed,1.)).xz;
         ${stripe?`vec2 sizeMetres=vec2(length(instanceMatrix[0].xz),length(instanceMatrix[2].xz));
         vPaintBounds=vec4(position.xz*sizeMetres,.5*sizeMetres);`:''}`}`);
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>',`#include <common>
        ${varyings}
        // Interpolate a stable random field instead of darkening entire
        // square texels. No texture allocation or additional samples.
        float paintNoise(vec2 p){
          vec2 f=fract(p);
          f=f*f*(3.-2.*f);
          vec2 h=fract(mat2(.167,.821,-.713,.369)*floor(p));
          vec4 x=fract(h.x+vec4(0.,.167,-.713,-.546));
          vec4 y=fract(h.y+vec4(0.,.821,.369,1.19));
          vec4 n=fract((x*(y+.423)+y*(x+.423))*17.6);
          vec2 row=mix(n.xz,n.yw,f.x);
          return mix(row.x,row.y,f.y);
        }`)
      .replace('#include <color_fragment>',`#include <color_fragment>
        vec2 px=fwidth(vPaintMetres);
        float pixel=max(px.x,px.y);
        float wear=${bed?'0.':'.16'};
        if(pixel<.15){
          vec2 p=mat2(.8,.6,-.6,.8)*vPaintMetres;
          float stain=paintNoise(p*3.7)-.5;
          wear+=(.08+.34*stain)*(1.-smoothstep(.04,.15,pixel));
          if(pixel<.035){
            float grain=paintNoise(p*39.);
            float fine=1.-smoothstep(.004,.035,pixel);
            float chip=smoothstep(.68,.88,grain+.32*stain);
            ${stripe?`vec2 gap=vPaintBounds.zw-abs(vPaintBounds.xy);
            float rim=1.-smoothstep(0.,.019+pixel,${joined?'gap.x':'min(gap.x,gap.y)'});
            chip=max(chip,rim*smoothstep(.14,.6,grain+stain));`:''}
            ${worn?`// Broken flakes cluster in short, irregular scuffs. Mitres stay open.
            float rub=paintNoise(p*vec2(1.8,2.7));
            float scuff=smoothstep(.48,.78,rub+.44*stain);
            chip=max(chip,scuff*smoothstep(.26,.64,grain)*(.65+.35*rim));`:''}
            wear+=fine*(.58*chip+.21*(grain-.5));
          }
        }
        ${dash?'if(vPaintBounds.x<-.5)wear=0.;':''}
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.042,.044,.045),clamp(wear,0.,1.));`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        ${dash?'if(vPaintBounds.x>-.5)':''}roughnessFactor*=.82+.18*smoothstep(.1,.72,wear);`);
  };
}

// A pair of end slopes turns the shared unit plane into a trapezoid.
// This keeps the original batch and material and also works on subdivided
// planes. Only the three longitudinal marking batches need the attribute.
function joinPaint(mesh:T.InstancedMesh,material:T.MeshStandardMaterial){
  const caps=new T.InstancedBufferAttribute(new Float32Array(mesh.instanceMatrix.count*2),2);
  mesh.geometry.setAttribute('paintCaps',caps.setUsage(T.DynamicDrawUsage));
  const previous=material.onBeforeCompile,cache=material.customProgramCacheKey();
  material.customProgramCacheKey=()=>cache+'-joined-v1';
  material.onBeforeCompile=(shader,renderer)=>{
    previous.call(material,shader,renderer);
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>','#include <common>\nattribute vec2 paintCaps;')
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        transformed.z+=position.x*mix(paintCaps.x,paintCaps.y,position.z+.5);`);
  };
  return caps;
}

// Keep centimetre rounding even for negative coordinates. Two signed 26-bit
// components fit exactly in a JS number. Outliers retain the old string key.
const span=2**26;
function corner(x:number,z:number){
  const a=Math.round(x*100),b=Math.round(z*100);
  return Math.abs(a)<span/2 && Math.abs(b)<span/2 ? a*span+b : `${a},${b}`;
}
type Corner=ReturnType<typeof corner>;
export function shellCornerIndex(buildings:readonly {p:readonly (readonly number[])[]}[]){
  const keys=new Set<Corner>();
  for(const {p} of buildings)for(const point of p)keys.add(corner(point[0],point[1]));
  return keys;
}
function hasShellCorners(pos:T.BufferAttribute|T.InterleavedBufferAttribute,keys:Set<Corner>){
  let first:Corner|undefined,second:Corner|undefined;
  for(let i=0;i<pos.count;i++){
    const key=corner(pos.getX(i),pos.getZ(i));
    if(key===first||key===second||!keys.has(key))continue;
    if(first===undefined)first=key;
    else if(second===undefined)second=key;
    else return true;
  }
  return false;
}
function release(root:T.Object3D){const g=new Set<T.BufferGeometry>(),m=new Set<T.Material>(),t=new Set<T.Texture>();root.traverse(o=>{if(o instanceof T.InstancedMesh)o.dispose();if(o instanceof T.Mesh){g.add(o.geometry);for(const a of Array.isArray(o.material)?o.material:[o.material]){m.add(a);for(const v of Object.values(a))if(v instanceof T.Texture)t.add(v);}}});g.forEach(a=>a.dispose());m.forEach(a=>a.dispose());t.forEach(a=>a.dispose());}
function rasterize(svg:string):Promise<string>{
  return new Promise((resolve,reject)=>{const blob=new Blob([svg],{type:'image/svg+xml'}),url=URL.createObjectURL(blob),image=new Image();let done=false;
    const finish=(error?:unknown)=>{if(done)return;done=true;clearTimeout(timer);URL.revokeObjectURL(url);if(error)reject(error);};
    const timer=setTimeout(()=>finish(Error('Local material rasterisation timed out')),8000);
    image.onload=()=>{
      if(done)return;
      try {
        const canvas=document.createElement('canvas');
        canvas.width=image.naturalWidth;
        canvas.height=image.naturalHeight;
        const ctx=canvas.getContext('2d',{willReadFrequently:true});
        if(!ctx)throw Error('2D texture canvas unavailable');
        ctx.drawImage(image,0,0);
        // The canvas owns the pixels now. Release the SVG and its decode
        // timeout before a busy renderer can delay the encoder callback.
        finish();
        resolve(streetTexturePng(canvas));
      } catch (error) {finish(error);}
    };
    image.onerror=()=>finish(Error('Local texture could not decode'));image.src=url;
  });
}
/** Shared actual game layer. Uses original core-glTF PBR maps and geometry;
 * metre-UV upgrades target source-footprint shells only, never human meshes. */
export class StreetDetailLayer {
  readonly group=new T.Group();readonly ready:Promise<void>;
  private dead=false;private disposed=false;private last=-Infinity;
  private lastPaintX=Infinity;private lastPaintZ=Infinity;private lastPaintBattery?:boolean;
  private batches:Batch[]=[];private postMesh:T.InstancedMesh;private posts:readonly Post[];private nearPosts:Nearby<Post>;
  private dummy=new T.Object3D();private material?:T.MeshStandardMaterial;
  private sources:T.Group[]=[];private replacements=new Map<T.Material,T.MeshStandardMaterial>();
  private targets:{root:T.Object3D;excluded:readonly T.Object3D[]}[]=[];private upgraded=new WeakSet<T.Mesh>();
  private readonly corners:Set<Corner>;private profile:'fps'|'street'|'racing';
  private signs:(JunctionNames|UrbanSigns|GuideSigns)[]=[];
  private readonly signals:ReturnType<typeof nearbySignals>;
  private readonly cycling:CentralCycleways;
  private glyph?:T.Texture;
  private readonly finishAbort=new AbortController();
  constructor(world:any,details:RoadDetails,private errors:string[]=[],options:StreetDetailOptions={}){
    this.profile=options.profile||'street';this.group.name='Tirana:shared-road-markings-concrete-and-PBR';
    this.group.userData={accuracy:details.accuracy,cycleSections:details.cycles.length,textureSize:options.textureSize||2048};
    this.corners=shellCornerIndex(world.buildings||[]);
    const blockedByRace=options.track?ribbonExclusion(options.track):undefined;
    const crossingPaint:Decal[]=[];
    const offTrack=(x:number,z:number,pad:number)=>!blockedByRace||!blockedByRace(x,z,pad);
    // The three atlases use the same world frame and index. Reject an
    // entire mount when its widest part could reach a race barrier.
    const sites=<R extends readonly [string,number,number,...unknown[]]>(rows:readonly R[],pad:number,paired=false)=>
      rows.map(row=>cycleClearMount(row,details.sideTracks,paired)).filter(p=>offTrack(p.x,p.z,pad));
    const names=sites([...(details.junctionNames??[]),...(details.streetNames??[])],1.2);
    const guides=sites(details.guideSigns??[],1.5,true);
    const controls=sites(details.urbanSigns??[],1);
    if(names.length)this.signs.push(new JunctionNames(nearbyIndex(names)));
    if(guides.length)this.signs.push(new GuideSigns(nearbyIndex(guides)));
    if(controls.length)this.signs.push(new UrbanSigns(nearbyIndex(controls)));
    for(const signs of this.signs)this.group.add(signs.group);
    const paint=paintBatches(details.decals,streetDetailProfile(this.profile).skipPaint,blockedByRace);
    if(options.careerDetail && this.profile==='street' && !options.track)
      addBankCrossings(paint,world.roads ?? []);
    this.signals=nearbySignals(paint);
    // The original race ribbon, barrier and start-grid take priority. City props
    // never sit inside that driveable ribbon and do not alter race collision.
    this.posts=details.posts.filter(p=>offTrack(p.x,p.z,1));this.nearPosts=nearbyIndex(this.posts);
    const colors:Record<string,number>={'crossing-bed':0x813f39,'cycle-bed':0x56634a,'cycle-edge':0xe6e2cc,edge:0xf1efe7,center:0xf1efe7,zebra:0xf4f1e8,'mapped-zebra':0xf4f1e8,stop:0xf4f1e8,'stop-stencil':0xf4f1e8,'stop-wide':0xf4f1e8,'yield-stencil':0xf4f1e8,'road-bump':0xffffff,'rumble-strip':0xffffff,bicycle:0xffffff};
    for(const kind of Object.keys(colors)){
      const items=paint.get(kind);
      if(!items?.length)continue;
      const band=kind==='road-bump'||kind==='rumble-strip';
      const control=kind==='stop-stencil'||kind==='stop-wide'||kind==='yield-stencil';
      const map=control?priorityTexture(kind):null;
      if(control&&!map)continue;
      // Reuse the crossing batches to avoid a second scan of all city paint.
      if(kind==='crossing-bed'||kind==='mapped-zebra'||kind==='stop'||control||band)for(const p of items)crossingPaint.push(p);
      const material=new T.MeshStandardMaterial({color:colors[kind],vertexColors:band,map:map??null,roughness:.92,metalness:0,transparent:kind==='bicycle',alphaTest:control?.32:kind==='bicycle'?.1:0,depthWrite:kind!=='bicycle',polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
      if(control||band||kind==='crossing-bed'||kind==='zebra'||kind==='mapped-zebra'||kind==='stop'||kind==='edge'||kind==='center')weatherPaint(material,kind,options.careerDetail);
      // A shared plane spans the full width of the broadest crossing.
      // Retain short edge dashes as one quad and the same instance budget.
      let width=1,depth=1;
      for(const p of items){width=Math.max(width,p.w);depth=Math.max(depth,p.d);}
      const geometry=band?roadBandGeometry(kind==='road-bump'):
        new T.PlaneGeometry(1,1,Math.min(16,Math.ceil(width/6)),Math.min(16,Math.ceil(depth/6))).rotateX(-Math.PI/2);
      const mesh=new T.InstancedMesh(geometry,material,Math.min(1200,items.length));
      mesh.name=`Street paint:${kind}`;mesh.count=0;mesh.receiveShadow=true;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.frustumCulled=false;
      const caps=kind==='edge'||kind==='cycle-edge'||kind==='cycle-bed'?joinPaint(mesh,material):undefined;
      const near=signalPaint.includes(kind)?undefined:kind==='mapped-zebra'?nearbyRuns(items):nearbyIndex(items);
      this.batches.push({kind,mesh,caps,near});this.group.add(mesh);
    }
    this.cycling=new CentralCycleways(world,{...details,decals:crossingPaint},blockedByRace,streetDetailProfile(this.profile).roadY,options.myslymCycleFinish===true&&!options.track&&this.profile!=='racing');
    this.group.add(this.cycling.group);
    // Same physical envelope while asynchronous glTF material parsing completes.
    this.postMesh=new T.InstancedMesh(new T.CylinderGeometry(.135,.17,.78,16).translate(0,.39,0),new T.MeshStandardMaterial({color:0x9e9d92,roughness:.94}),Math.max(1,Math.min(256,this.posts.length)));
    this.postMesh.name='Concrete pedestrian posts';this.postMesh.count=0;this.postMesh.frustumCulled=false;this.postMesh.receiveShadow=true;this.group.add(this.postMesh);
    const size=options.textureSize||2048;
    const {signal}=this.finishAbort;
    const channels=['color','normal','orm'] as const;
    this.ready=Promise.all(channels.map(async key=>{
      const png=await streetMapPng(`${key}-${size}`,signal,()=>rasterize(finishSVG(key,size)));
      return [key,png] as const;
    }))
      .then(async maps=>{
        if(this.dead)return;
        const gltf=await new GLTFLoader().parseAsync(JSON.stringify(buildFinishGltf(Object.fromEntries(maps))), '');
        if(this.dead){release(gltf.scene);return;}
        this.sources.push(gltf.scene);
        // Plaster has no node instance; explicitly resolve the material dependency.
        const plaster=await gltf.parser.getDependency('material',0) as T.MeshStandardMaterial;
        if(this.dead){plaster.dispose();return;}
        this.material=plaster;
        for(const value of Object.values(plaster))if(value instanceof T.Texture)value.anisotropy=2;
        const model=gltf.scene.getObjectByName('concrete-post') as T.Mesh;
        if(model?.isMesh){this.postMesh.geometry.dispose();(this.postMesh.material as T.Material).dispose();this.postMesh.geometry=model.geometry;this.postMesh.material=model.material;}
        for(const target of this.targets)this.apply(target.root,target.excluded);
      }).catch(e=>{if(!this.dead)this.errors.push(`Street PBR finish: ${String(e)}`);});
    if(this.batches.some(b=>b.kind==='bicycle')){
      void streetMapPng('bicycle',signal,()=>rasterize(bicycleSVG())).then(png=>{
        if(this.dead)return;
        new T.TextureLoader().load(png,t=>{
          if(this.dead){t.dispose();return;}t.colorSpace=T.SRGBColorSpace;this.glyph=t;
          const batch=this.batches.find(b=>b.kind==='bicycle');if(batch){const m=batch.mesh.material as T.MeshStandardMaterial;m.map=t;m.needsUpdate=true;}
        },undefined,e=>{if(!this.dead)this.errors.push(`Cycle symbol: ${String(e)}`);});
      }).catch(e=>{if(!this.dead)this.errors.push(String(e));});
    }
  }
  bindBuildings(root:T.Object3D,excluded:readonly T.Object3D[]=[]){this.targets.push({root,excluded});if(this.material)this.apply(root,excluded);}
  private apply(root:T.Object3D,excluded:readonly T.Object3D[]){
    const material=this.material;if(!material||this.dead)return;
    const finishMesh=(o:T.Object3D)=>{
      if(!(o instanceof T.Mesh)||o instanceof T.InstancedMesh||o instanceof T.SkinnedMesh||this.upgraded.has(o)||Array.isArray(o.material))return;
      // Restrict replacement to original untextured architectural shells.
      const old=o.material;if(!(old instanceof T.MeshStandardMaterial)||old.map||old.transparent||old.metalness>.1||old.userData.tiranaSoloFacadeOwner===true)return;
      const geo=o.geometry,pos=geo.getAttribute('position'),normal=geo.getAttribute('normal');if(!pos||!normal||pos.count<24)return;
      geo.computeBoundingBox();const b=geo.boundingBox;if(!b||b.min.y<-.11||b.max.y-b.min.y<6||b.max.y>300)return;
      if(!hasShellCorners(pos,this.corners))return;
      const uv=new T.BufferAttribute(new Float32Array(pos.count*2),2);
      for(let i=0;i<pos.count;i++){const p=surfaceUV(pos.getX(i),pos.getY(i),pos.getZ(i),normal.getX(i),normal.getY(i),normal.getZ(i));uv.setXY(i,p[0],p[1]);}
      geo.setAttribute('uv',uv);
      let finish=this.replacements.get(old);if(!finish){finish=old.clone();finish.name=`Tirana glTF PBR / ${old.name||'mapped building'}`;finish.map=material.map;finish.normalMap=material.normalMap;finish.normalScale.copy(material.normalScale);finish.roughnessMap=material.roughnessMap;finish.roughness=1;finish.metalness=0;finish.aoMap=material.aoMap;finish.aoMapIntensity=.35;inheritScopedWallFinish(old,finish);finish.needsUpdate=true;this.replacements.set(old,finish);}
      o.material=finish;this.upgraded.add(o);o.userData.tiranaPbrFinish=true;
    };
    // Coordinates are relative to the binding root. An excluded or transformed
    // branch cannot match, so skip it once instead of walking up from each mesh.
    const identity=new T.Quaternion(),unit=new T.Vector3(1,1,1);
    const visit=(o:T.Object3D)=>{
      if(o!==root && (o===this.group||excluded.includes(o)||o.position.lengthSq()>1e-10||
        o.quaternion.angleTo(identity)>1e-8||o.scale.distanceTo(unit)>1e-8))return;
      finishMesh(o);
      for(let i=0;i<o.children.length;i++)visit(o.children[i]);
    };
    visit(root);
  }
  update(time:number,viewer?:{x:number;z:number},battery=false){
    if(this.dead||!viewer||![time,viewer.x,viewer.z].every(Number.isFinite))return;
    this.cycling.advance(battery);
    if(time>=this.last&&time-this.last<.25)return;
    this.last=time;
    this.cycling.select(viewer,battery);
    for(const signs of this.signs)signs.update(viewer,battery);
    // Static paint and post rows do not change with the clock or the camera's
    // rotation. Keep asynchronous cycling/sign work above, and retain the
    // bicycle symbol's visibility transition when its texture arrives.
    if(viewer.x===this.lastPaintX&&viewer.z===this.lastPaintZ&&battery===this.lastPaintBattery){
      const bicycle=this.batches.find(b=>b.kind==='bicycle');
      if(bicycle)bicycle.mesh.visible=bicycle.mesh.count>0&&!!this.glyph;
      return;
    }
    this.lastPaintX=viewer.x;this.lastPaintZ=viewer.z;this.lastPaintBattery=battery;
    const radius=battery?100:220,profile=streetDetailProfile(this.profile),base=profile.roadY;
    const limit=battery?400:1200,signals=this.signals(viewer,radius,limit);
    for(const b of this.batches){
      const visible=b.near?b.near(viewer,radius,Math.min(b.mesh.instanceMatrix.count,limit)):signals.get(b.kind)!;
      let n=0;
      const y=base+(b.kind==='road-bump'||b.kind==='rumble-strip' ? .002 :
        b.kind==='crossing-bed' ? .01 : b.kind==='cycle-bed' ? .011 : .016);
      for(const p of visible){
        this.dummy.position.set(p.x,y,p.z);this.dummy.rotation.set(0,p.yaw,0);
        this.dummy.scale.set(p.w,1,p.d);this.dummy.updateMatrix();
        b.caps?.setXY(n,(p.startSlope||0)*p.w/p.d,(p.endSlope||0)*p.w/p.d);
        b.mesh.setMatrixAt(n++,this.dummy.matrix);
      }
      b.mesh.count=n;b.mesh.instanceMatrix.needsUpdate=true;b.mesh.visible=n>0;
      if(b.caps)b.caps.needsUpdate=true;
      if(b.kind==='bicycle'&&!this.glyph)b.mesh.visible=false;
    }
    const posts=this.nearPosts(viewer,radius,Math.min(this.postMesh.instanceMatrix.count,battery?96:256));let n=0;
    for(const p of posts){this.dummy.position.set(p.x,profile.postY,p.z);this.dummy.rotation.set(0,0,0);this.dummy.scale.set(1,1,1);this.dummy.updateMatrix();this.postMesh.setMatrixAt(n++,this.dummy.matrix);}this.postMesh.count=n;this.postMesh.instanceMatrix.needsUpdate=true;
  }
  /** Used by the Racing Royal owner before its scene-resource traversal. */
  retire(){
    if(this.dead)return;
    this.cycling.dispose();
    for(const signs of this.signs)signs.dispose();
    this.signs.length=0;
    this.dead=true;this.targets=[];this.corners.clear();this.finishAbort.abort();
  }
  dispose(){if(this.disposed)return;this.disposed=true;this.retire();release(this.group);this.group.removeFromParent();for(const root of this.sources)release(root);this.material?.dispose();this.glyph?.dispose();for(const material of this.replacements.values())material.dispose();this.replacements.clear();}
}
