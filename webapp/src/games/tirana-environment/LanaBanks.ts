import * as T from 'three';
import {CITY_GRID,cityHeightField} from '../tirana-east/cityTerrain.mjs';
import {bindStreetSky,streetSkyKey} from '../tirana-neighbourhood/streetSky';
import type {StreetGlassWeather} from '../tirana-neighbourhood/upperFacade';
import {nearbyIndex} from '../tirana-street-life/streetModels.mjs';
import {LANA_PLANTS,LANA_VERGE} from './lanaBankData.mjs';
import {promenadeSeat,riverLantern,bankPatch} from './lanaBankModels';

type Viewer={x:number;z:number};
type Feature=Viewer&{yaw:number;y:number;seed:number;bounds?:T.Sphere};
type Veto=(x:number,z:number,pad:number)=>boolean;
const index=(items:Feature[],cellSize:number)=>nearbyIndex(items,cellSize);
const benchRange=122,lampRange=186;

export {seatBankTrees,LANA_TREES} from './lanaBankTrees.mjs';

// CityRelief lifts each vertex after instancing. Its triangle interpolation
// stays between the extrema of the grid nodes covering the patch, even as
// the shader shrinks its blades towards the root. Cache this once per site.
function patchBounds(row:Feature,radius:number){
  const {x,z,nx,nz,step}=CITY_GRID,field=cityHeightField();
  const x0=T.MathUtils.clamp(Math.floor((row.x-radius-x)/step),0,nx-1);
  const x1=T.MathUtils.clamp(Math.ceil((row.x+radius-x)/step),0,nx-1);
  const z0=T.MathUtils.clamp(Math.floor((row.z-radius-z)/step),0,nz-1);
  const z1=T.MathUtils.clamp(Math.ceil((row.z+radius-z)/step),0,nz-1);
  let low=Infinity,high=-Infinity;
  for(let j=z0;j<=z1;j++)for(let i=x0;i<=x1;i++){
    const h=field[j*nx+i];
    low=Math.min(low,h);
    high=Math.max(high,h);
  }
  return new T.Sphere(new T.Vector3(row.x,row.y+(low+high)/2,row.z),radius+(high-low)/2);
}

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
  const detailed=!!streetSkyKey(weather);
  const shrubs=batch('Lana · broadleaf shrubs',bankPatch(true,detailed),leaves,36);
  const grass=batch('Lana · meadow clumps',bankPatch(false,detailed),leaves,60);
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
  // Only the leaves have no shadow pass. Filter after the usual species
  // caps so turning never changes which patches are eligible to appear.
  const visible:Feature[]=[];
  let lastView=-1;
  function select(rows:Feature[],frustum:T.Frustum,x:number,z:number,apply:(rows:Feature[])=>void){
    visible.length=0;
    const farSq=(vergeBand.value.y+.02)**2;
    for(const row of rows){
      if((row.x-x)**2+(row.z-z)**2>farSq)continue;
      // Bounds include the maximum tangent / height scale and float roundoff.
      if(frustum.intersectsSphere(row.bounds??=patchBounds(row,2.6)))visible.push(row);
    }
    apply(visible);
  }
  function selectPlantView(frustum:T.Frustum,x:number,z:number,revision:number){
    if(revision===lastView)return;
    lastView=revision;
    select(bushes,frustum,x,z,setShrubs);
    select(clumps,frustum,x,z,setGrass);
  }
  function update(benches:Feature[],lanterns:Feature[],plants:Feature[],battery:boolean,deferPlants:boolean){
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
    lastView=-1;
    if(!deferPlants){setShrubs(bushes);setGrass(clumps);}
  }
  return {update,selectPlantView,lamp,materials:[painted,leaves,lamp],meshes:[seats,lamps,lenses,grass,shrubs]};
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
  private deferPlants=false;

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
    this.pool.update(seats,lamps,plants,battery,this.deferPlants);
  }
  // Career selects again after the camera settles, including stationary pans.
  usePlantView(){
    this.deferPlants=true;
    return this;
  }
  selectPlantView(frustum:T.Frustum,x:number,z:number,revision:number){
    if(this.group.visible)this.pool?.selectPlantView(frustum,x,z,revision);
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
