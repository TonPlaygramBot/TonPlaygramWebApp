import * as T from 'three';
import {bindStreetSky,streetSkyKey} from '../tirana-neighbourhood/streetSky';
import type {StreetGlassWeather} from '../tirana-neighbourhood/upperFacade';
import {nearbyIndex} from '../tirana-street-life/streetModels.mjs';
import type {CanopyTree} from '../tirana-street-life/canopyRegistry.mjs';
import {LANA_PLANTS,LANA_VERGE,LANA_TRUNK_LEVELS} from './lanaBankData.mjs';
import {promenadeSeat,riverLantern,bankPatch} from './lanaBankModels';

type Viewer={x:number;z:number};
type Feature=Viewer&{yaw:number;y:number;seed:number};
type Veto=(x:number,z:number,pad:number)=>boolean;
const index=(items:Feature[],cellSize:number)=>nearbyIndex(items,cellSize);
const benchRange=122,lampRange=186;

type BankTree=CanopyTree&{baseOffset?:number};
const roots=new Map(LANA_TRUNK_LEVELS);
export function seatBankTrees(trees:readonly CanopyTree[]):BankTree[]{
  const out:BankTree[]=[];
  for(const tree of trees){
    const baseOffset=roots.get(tree.id);
    if(baseOffset!==null)out.push(baseOffset===undefined?tree:{...tree,baseOffset});
  }
  return out;
}

export const LANA_TREES:BankTree[]=LANA_VERGE.filter(([k])=>k==='tree').map(([,x,z,,id],i)=>{
  const seed=(i*797+831)%4831;
  return {id:id||'lana-verge/'+i,x,z,seed,baseOffset:-.065,shape:seed%3?'upright':'umbrella',height:7.6+seed%8*.52,
    crown:4.56+seed%5*.41,zone:'lana-verge',accuracy:id?'mapped':'inferred bank planting',speciesAccuracy:'generic-canopy'};
});

function makePool(weather?:StreetGlassWeather){
  const painted=new T.MeshStandardMaterial({vertexColors:true,roughness:.77});
  const leaves=new T.MeshStandardMaterial({vertexColors:true,roughness:.94,side:T.DoubleSide});
  // Fade the last band on the GPU between spatial-index refreshes. The
  // local patch follows the bank slope. Collapse around the planted root
  // without translating instances or sampling the terrain a second time.
  const vergeBand={value:new T.Vector2(76,112)};
  leaves.onBeforeCompile=shader=>{
    shader.uniforms.lanaVergeBand=vergeBand;
    shader.vertexShader='uniform vec2 lanaVergeBand;\n'+shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      #ifdef USE_INSTANCING
        vec2 bankDelta=(modelMatrix*instanceMatrix[3]).xz-cameraPosition.xz;
        float bankLOD=1.-smoothstep(lanaVergeBand.x,lanaVergeBand.y,length(bankDelta));
        transformed*=bankLOD;
      #endif
    `);
    if(weather && streetSkyKey(weather)){
      bindStreetSky(shader,weather);
      shader.uniforms.lanaWeather=weather;
      // Backlit tips only. Retain the darker authored bases and avoid a
      // per-fragment scattering pass, second sun or second terrain lift.
      shader.vertexShader='uniform vec3 paneSun; uniform vec2 lanaWeather;\n'+
        shader.vertexShader.replace('transformed*=bankLOD;', `
          transformed*=bankLOD;
          #ifdef USE_COLOR
            if(lanaVergeBand.y>60. && bankLOD>.01){
              vec3 eyeToPlant=vec3(bankDelta.x,-cameraPosition.y,bankDelta.y);
              vec3 sight=eyeToPlant*inversesqrt(max(.01,dot(eyeToPlant,eyeToPlant)));
              float through=smoothstep(.12,.89,dot(sight,paneSun));
              float tip=smoothstep(.01,.36,position.y+position.z*(1.625/4.2));
              float daylight=smoothstep(.015,.19,paneSun.y)*(1.-lanaWeather.y)*(1.-.78*lanaWeather.x);
              vColor.rgb*=1.+vec3(.78,.46,.10)*tip*through*daylight*bankLOD;
            }
          #endif
        `);
    }
  };
  leaves.customProgramCacheKey=()=>'lana-bank-band-v1'+streetSkyKey(weather);
  const lamp=new T.MeshStandardMaterial({color:0xfff2d6,emissive:0xffd296,emissiveIntensity:0,roughness:.35});
  const batch=(name:string,geo:T.BufferGeometry,material:T.MeshStandardMaterial,n:number)=>{
    const mesh=new T.InstancedMesh(geo,material,n);
    mesh.name=name;mesh.count=0;mesh.visible=false;mesh.frustumCulled=false;mesh.receiveShadow=true;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    return mesh;
  };
  const seats=batch('Lana · timber and steel benches',promenadeSeat(),painted,10);
  const lamps=batch('Lana · riverside lamps',riverLantern(),painted,14);
  const lenses=batch('Lana · opal glass',new T.CylinderGeometry(.201,.105,.34,12).translate(0,4.278,0),lamp,14);
  const shrubs=batch('Lana · broadleaf shrubs',bankPatch(true),leaves,36);
  const grass=batch('Lana · meadow clumps',bankPatch(false),leaves,60);
  seats.castShadow=lamps.castShadow=true;
  const matrix=new T.Matrix4(),scale=new T.Vector3(),tint=new T.Color();

  // The index returns the same immutable features in distance order. Crossing
  // between two fixtures can change their order without changing the geometry.
  function stream(meshes:T.InstancedMesh[],planting=false){
    const active=new Set<Feature>();
    return (rows:Feature[])=>{
      if(rows.length===active.size&&rows.every(row=>active.has(row)))return;
      active.clear();
      for(let i=0;i<rows.length;i++){
        const row=rows[i],seed=row.seed;
        active.add(row);
        matrix.makeRotationY(row.yaw);
        if(planting){
          // Scale only along the tangent and height of the planted slope.
          matrix.scale(scale.set(.65+(seed%13)*.04,.86+(seed%7)*.039,1));
          tint.setRGB(.87+(seed%15)*.021,.83+(seed%11)*.032,.76+(seed%9)*.036);
        }
        matrix.setPosition(row.x,row.y,row.z);
        for(const mesh of meshes){
          mesh.setMatrixAt(i,matrix);
          if(planting)mesh.setColorAt(i,tint);
        }
      }
      for(const mesh of meshes){
        mesh.count=rows.length;
        mesh.visible=mesh.count>0;
        if(!mesh.visible)continue;
        for(const attribute of [mesh.instanceMatrix,mesh.instanceColor]){
          if(!attribute)continue;
          attribute.clearUpdateRanges();
          attribute.addUpdateRange(0,mesh.count*attribute.itemSize);
          attribute.needsUpdate=true;
        }
      }
    };
  }
  const setBenches=stream([seats]),setLamps=stream([lamps,lenses]);
  const setShrubs=stream([shrubs],true),setGrass=stream([grass],true);
  const bushes:Feature[]=[],clumps:Feature[]=[];
  function update(benches:Feature[],lanterns:Feature[],plants:Feature[],battery:boolean){
    if(battery)vergeBand.value.set(32,49);else vergeBand.value.set(76,112);
    setBenches(benches);
    setLamps(lanterns);
    bushes.length=clumps.length=0;
    for(const plant of plants){
      // A shrub never changes species when the near ring fills.
      if(plant.seed%5<2){
        if(bushes.length<(battery?15:36))bushes.push(plant);
      }else if(clumps.length<(battery?31:60))clumps.push(plant);
    }
    setShrubs(bushes);
    setGrass(clumps);
  }
  return {update,lamp,materials:[painted,leaves,lamp],meshes:[seats,lamps,lenses,grass,shrubs]};
}

export class LanaBanks {
  readonly group=new T.Group();
  private readonly seats:ReturnType<typeof index>;
  private readonly lamps:ReturnType<typeof index>;
  private readonly plantings:ReturnType<typeof index>;
  private pool?:ReturnType<typeof makePool>;
  private viewerX=Infinity;
  private viewerZ=Infinity;
  private last=-Infinity;
  private previous?:boolean;
  private dead=false;

  constructor(blocked?:Veto, private readonly weather?:StreetGlassWeather){
    this.group.name='Tirana · banks of the Lana';
    this.group.visible=false;
    // Widely spaced benches and lamps only need a 3×3 search. The much
    // denser planting strip retains its fine bins.
    const furniture=(kind:string,range:number)=>index(LANA_VERGE.filter(([k,x,z])=>k===kind&&!blocked?.(x,z,1.4))
      .map(([,x,z,yaw])=>({x,z,yaw,y:0,seed:0})),range);
    this.seats=furniture('bench',benchRange);this.lamps=furniture('lamp',lampRange);
    this.plantings=index(LANA_PLANTS.filter(([x,z])=>!blocked?.(x,z,1.72)).map(([x,z,y,yaw,seed])=>({x,z,y,yaw,seed})),48);
  }
  update(time:number,p?:Viewer,battery=false,night=0){
    if(this.dead||!p)return;
    if(!Number.isSafeInteger(Math.floor(p.x))||!Number.isSafeInteger(Math.floor(p.z))){
      this.previous=undefined;this.group.visible=false;return;
    }
    const intensity=Math.min(1,Math.max(0,night))*3.6;
    if(this.pool)this.pool.lamp.emissiveIntensity=intensity;
    if(this.previous===battery&&time>=this.last){
      const moved=(p.x-this.viewerX)**2+(p.z-this.viewerZ)**2;
      // Keep the normal cadence during continuous movement. A jump between
      // viewpoints must switch banks even when the simulation clock is paused.
      if(moved===0||(time-this.last<.23&&moved<12*12))return;
    }
    this.viewerX=p.x;this.viewerZ=p.z;
    this.previous=battery;this.last=time;
    const seats=this.seats(p,battery?58:benchRange,battery?5:10),lamps=this.lamps(p,battery?100:lampRange,battery?7:14);
    const plants=this.plantings(p,battery?61:124,battery?46:96);
    this.group.visible=!!(seats.length+lamps.length+plants.length);
    if(!this.pool){
      if(!this.group.visible)return;
      this.pool=makePool(this.weather);
      this.pool.lamp.emissiveIntensity=intensity;
      this.group.add(...this.pool.meshes);
    }
    this.pool.update(seats,lamps,plants,battery);
  }
  retire(){this.dead=true;this.group.visible=false;}
  dispose(){
    this.retire();this.group.removeFromParent();this.group.clear();
    if(this.pool){
      for(const m of this.pool.meshes){m.dispose();m.geometry.dispose();}
      for(const m of this.pool.materials)m.dispose();
      this.pool=undefined;
    }
  }
}
