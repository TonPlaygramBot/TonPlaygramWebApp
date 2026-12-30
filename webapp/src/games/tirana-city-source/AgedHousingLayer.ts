import {reviewedSamiLana} from '../tiranastreets-november/samiLanaFinish';
import {STREET_LIFE} from '../tirana-street-life/registry.mjs';
import {ADDITIONAL_COMMERCIAL_FRONTAGES} from '../tirana-street-life/additionalCommercialFrontages.mjs';
import {storefrontOpenings} from '../tirana-street-life/shopWindows.mjs';
import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {facadeEdges} from './sourceCore.mjs';
import {AGED_HOUSING} from './housingRegistry.mjs';
import {allowsFacadeAirConditioner} from './shopfrontClimate.mjs';
import {housingSeed} from './housingCore.mjs';
import {apartmentDoors} from './housingEntranceSites';
import {apartmentEntrance,apartmentGrille} from './housingEntrance';
import {HousingMetal} from './housingMetal';
import {westSites} from './housingWestSites';
import {westFinishes} from './housingWestBays';
import {fitTextiles} from './housingTextiles';
import {roomGlass} from '../tirana-city-completion/homeWindows';
import {districtFacadeCharacter} from '../tirana-neighbourhood/districtFacadeCharacter.mjs';
import {facadeFinish,paneCode} from '../tirana-neighbourhood/upperFacade';
import {ECONOMY_RESIDENCE_IDS} from '../tiranastreets/street-career/cityEconomyDefinitions.mjs';

/** Shared source-frame details. At most 24 nearby buildings / 36 cached models.
 * Geometry is merged by material; there is no draw call per AC or window. */
export class AgedHousingLayer {
  readonly group=new T.Group();
  private cache=new Map<string,T.Group>();
  private last=-Infinity;
  private dead=false;
  private materials:T.MeshStandardMaterial[];
  private clothClock:ReturnType<typeof fitTextiles>;
  private textures=new Set<T.Texture>();
  readonly overlapsShop:ReturnType<typeof storefrontOpenings>;
  constructor(private buildings=AGED_HOUSING,loadTextures=true,private blocked?:(x:number,z:number,pad:number)=>boolean,private readonly samiLanaFinish=false){
    this.overlapsShop=storefrontOpenings([...STREET_LIFE.storefronts,...ADDITIONAL_COMMERCIAL_FRONTAGES],blocked);
    this.buildings=buildings.filter(b=>!ECONOMY_RESIDENCE_IDS.has(String(b.id)));
    this.group.name='Tirana:aged-apartment-details';
    this.group.userData={buildings:buildings.length,classification:'Date-tagged or explicitly estimated typology',assetErrors:[]};
    const plaster=new T.MeshStandardMaterial({color:0xffffff,roughness:.96,vertexColors:true});
    // Analytic chipped-plaster / exposed-brick finish layered over the existing
    // CC0 plaster map. This is an authored material, never a site photograph.
    plaster.onBeforeCompile=shader=>{
      shader.vertexShader='attribute vec4 housingWash; varying vec4 vHousingWash; varying vec2 housingUV;\n'+shader.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\nhousingUV=uv;vHousingWash=housingWash;');
      shader.fragmentShader='varying vec4 vHousingWash; varying vec2 housingUV;\nfloat housingHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}\nfloat housingNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(housingHash(i),housingHash(i+vec2(1,0)),f.x),mix(housingHash(i+vec2(0,1)),housingHash(i+vec2(1,1)),f.x),f.y);}\n'+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
        vec2 brickUV=housingUV*vec2(12.0,26.0);brickUV.x+=mod(floor(brickUV.y),2.0)*.5;
        vec2 bf=fract(brickUV);float mortar=1.0-smoothstep(.025,.075,min(bf.x,bf.y));
        vec3 brick=mix(vec3(.39,.19,.11)*(0.8+0.3*housingHash(floor(brickUV))),vec3(.53,.49,.40),mortar);
        float grit=housingNoise(housingUV*23.0);
        float wear=housingNoise(housingUV*2.3)+.27*grit;
        float exposed=smoothstep(.97,1.025,wear);
        float lip=smoothstep(.909,.97,wear)-exposed;
        vec2 panel=floor(housingUV*vec2(1.0,1.25));float repair=housingHash(panel);
        vec3 repairedPlaster=repair>.78?vec3(.77,.73,.65):repair>.64?vec3(.94,.86,.72):vec3(1.);
        float streak=pow(max(0.,sin(housingUV.x*14.)),18.)*smoothstep(.12,.8,fract(housingUV.y*1.25))*.13;
        diffuseColor.rgb*=repairedPlaster*(1.-streak-.25*lip);
        diffuseColor.rgb=mix(diffuseColor.rgb*(.83+.17*grit),brick,exposed);
        // A tint per stack, a painted sash band and a weathered drip edge
        // beneath the sill. Fade thin lines when the camera pulls back.
        float fy=4.*housingUV.y;
        float pixel=fwidth(fy);
        if(vHousingWash.r>0. && fy>3.48) {
          float course=mod(fy-3.45,3.2);
          float u=vHousingWash.a${this.samiLanaFinish?' > 9000. ? vHousingWash.a - 10000. : vHousingWash.a':''};
          float strip=1.-smoothstep(.12,.17,abs(course-.24));
          float seam=1.-smoothstep(.009,.033,abs(course-.08));
          float stack=1.-smoothstep(.21,.28,abs(fract(u)-.5));
          float grime=stack*(1.-smoothstep(.05,.60,abs(course-.66)))*(.08+.17*grit);
          float detail=1.-smoothstep(.04,.22,pixel);
          float bayWash=step(.58,housingHash(vec2(floor(u),2.)));
          vec3 colour=mix(vec3(1.),vHousingWash.rgb,.16+.38*bayWash+.35*strip);
          diffuseColor.rgb*=colour*(1.-grime-seam*.29*detail);
          ${this.samiLanaFinish?`if(vHousingWash.a>9000.){
            float upper=smoothstep(4.25,4.52,fy)*(1.-smoothstep(8.35,8.65,fy));
            float soffit=1.-smoothstep(.07,.16,abs(fy-4.87));
            vec3 pale=diffuseColor.rgb*vec3(1.20,1.24,1.29)*(1.-.34*soffit);
            diffuseColor.rgb=mix(diffuseColor.rgb,pale,upper);
          }`:''}
        }
      `);
    };
    plaster.customProgramCacheKey=()=> 'tirana-aged-plaster-v5'+(this.samiLanaFinish?':sami-upper-v1':'');
    this.materials=[plaster,new T.MeshStandardMaterial({color:0xe0dacc,roughness:.88}),new T.MeshStandardMaterial({color:0x314851,roughness:.35,metalness:.15}),new T.MeshStandardMaterial({vertexColors:true,roughness:.55,metalness:.55}),new T.MeshStandardMaterial({color:0x292d2c,roughness:.83})];
    roomGlass(this.materials[2],'housing');
    this.clothClock=fitTextiles(this.materials[3]);
    if(loadTextures)for(const [file,key] of [['plastered_wall_02-diff.jpg','map'],['plastered_wall_02-nor_gl.jpg','normalMap']] as const){
      new T.TextureLoader().load('/assets/tirana-streets/materials/'+file,t=>{
        if(this.dead){t.dispose();return;}t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=2;
        if(key==='map')t.colorSpace=T.SRGBColorSpace;
        this.textures.add(t);plaster[key]=t;plaster.normalScale.set(.2,.2);plaster.needsUpdate=true;
      },undefined,()=>this.group.userData.assetErrors.push(file));
    }
  }
  private build(b:any){
    const group=new T.Group(),parts:T.BufferGeometry[][]=this.materials.map(()=>[]);
    const metal=new HousingMetal();
    const rows:{y:number;windows:number;units:number}[]=[];
    group.name='Housing:'+b.id;group.userData={rows,era:b.era,tanks:b.tanks.length,windows:0,airConditioners:0,entrances:0,grilles:0};
    const door=apartmentDoors.get(String(b.id));
    const west=westSites.get(String(b.id));
    const wash=west?new T.Color(westFinishes[west.style].wash):null;
    const tintMetal = new T.Color();
    const add=(m:number,g:T.BufferGeometry,color=0x9ba2a0)=>{
      if(g.index){const old=g;g=g.toNonIndexed();old.dispose();}
      if(m===3){
        // Pack the existing steel and enamel into the same draw call.
        tintMetal.setHex(color);
        const attr=new T.BufferAttribute(new Uint8Array(g.getAttribute('position').count*3),3,true);
        for(let i=0;i<attr.count;i++)attr.setXYZ(i,tintMetal.r,tintMetal.g,tintMetal.b);
        g.setAttribute('color',attr);
      }
      parts[m].push(g);
    };
    const box=(m:number,x:number,y:number,z:number,w:number,h:number,d:number,yaw=0,color?:number,room=0)=>{
      const geometry=new T.BoxGeometry(w,h,d);
      if(m===2){
        // Only the outward front of residential glazing gets an interior.
        // Set this before yaw, while the local normal is still +Z.
        const normal=geometry.getAttribute('normal'),codes=new Uint8Array(normal.count);
        if(room)for(let i=0;i<codes.length;i++)if(normal.getZ(i)>.9)codes[i]=room;
        geometry.setAttribute('cityBay',new T.BufferAttribute(codes,1));
      }
      add(m,geometry.rotateY(yaw).translate(x,y,z),color);
    };
    const seed=housingSeed(b.id);
    const finish=facadeFinish(b,districtFacadeCharacter(b)??{id:'city-apartment'});
    // Photo-informed faded ochre, cream, rose and grey. Exact facade colours
    // remain estimated unless the mapped building supplies a colour tag.
    const palette=[0xc5b69e,0xd3c7af,0xc5b5a9,0xbcb8aa,0xd8c3ad,0xd0bbb0];
    const tint=new T.Color(b.tags?.['building:colour']||palette[seed%palette.length]);
    for(const [edgeIndex,e] of facadeEdges(b.p).entries()){
      const yaw=Math.atan2(e.nx,e.nz);
      // Panoramax, 4 March 2026. Only the existing game edge above Ozone.
      // Keep the side walls, existing shops and five-storey estimate intact.
      const petro=b.id==='1210708943'&&b.h===16&&edgeIndex===1&&
        e.a[0]===1049.71&&e.a[1]===159.34&&e.b[0]===1021.65&&e.b[1]===162.16;
      const style=west?.edges.includes(edgeIndex)&&!this.blocked?.(e.x,e.z,1.35)?west.style:null;
      const wall=(m:number,u:number,y:number,w:number,h:number,d:number,offset:number,color?:number)=>box(m,e.a[0]+e.ux*u+e.nx*offset,y,e.a[1]+e.uz*u+e.nz*offset,w,h,d,yaw,color);
      const glass=(u:number,y:number,w:number,h:number,d:number,offset:number,room:number)=>
        box(2,e.a[0]+e.ux*u+e.nx*offset,y,e.a[1]+e.uz*u+e.nz*offset,w,h,d,yaw,undefined,room);
      const g=new T.PlaneGeometry(e.length,b.h,petro?8:1).rotateY(yaw).translate(e.a[0]+e.ux*e.length/2+e.nx*.045,b.h/2,e.a[1]+e.uz*e.length/2+e.nz*.045);
      // Keep plaster grain in metres and the colour wash in bay units.
      // Zero attributes leave every unselected wall on the original shader.
      const finishUV=new T.BufferAttribute(new Float32Array(g.getAttribute('uv').count*4),4);
      if(style&&wash){
        const count=Math.floor(e.length/3.4);
        const reviewed=this.samiLanaFinish&&String(b.id)==='256328728'&&edgeIndex===1&&reviewedSamiLana(b);
        for(let i=0;i<finishUV.count;i++)
          finishUV.setXYZW(i,wash.r,wash.g,wash.b,g.getAttribute('uv').getX(i)*count+edgeIndex*47+(reviewed?10000:0));
      }
      g.setAttribute('housingWash',finishUV);
      // On this south-facing wall UVs run from the ochre stair wing
      // towards the short grey return east of the shop.
      const uv=g.getAttribute('uv'),colors=new Float32Array(uv.count*3);
      const ochre=petro?new T.Color(0xffcf98):tint,grey=petro?new T.Color(0xd7d6d2):tint;
      for(let i=0;i<uv.count;i++){
        (uv.getX(i)<.625?ochre:grey).toArray(colors,i*3);
        uv.setXY(i,uv.getX(i)*e.length/4+seed%29,uv.getY(i)*b.h/4);
      }
      g.setAttribute('color',new T.BufferAttribute(colors,3));
      add(0,g);
      wall(1,e.length/2,b.h+.12,e.length,.24,.3,.06);
      if(e.length<3)continue;
      const columns=Math.floor(e.length/3.4),pitch=e.length/columns;
      if(petro){
        for(const j of [3,4,6,7])wall(1,j*pitch,9.58,.22,12.34,.18,.1);
        // Stair landing glazing spans storeys. Its mullions interrupt
        // reflections but the landing is not an occupied apartment.
        const centre=5.5*pitch;
        wall(1,centre,9.54,2.48,12.18,.12,.11);
        glass(centre,9.54,2.21,11.94,.055,.19,0);
        wall(1,centre,9.54,.075,12,.055,.23);
        for(let k=1;k<8;k++)wall(1,centre,3.57+k*1.49,2.23,.065,.055,.23);
      }
      const atShop=(u:number,width:number)=>this.overlapsShop(b.id,e.a[0]+e.ux*u,e.a[1]+e.uz*u,e.nx,e.nz,width);
      for(let row=0,y=1.85;y<b.h-1;row++,y+=3.2)for(let j=0;j<columns;j++){
        const u=(j+.5)*pitch,w=Math.min(1.3,pitch-.7);
        // Keep the original upper rows. On the ground floor a sill or an
        // offset air conditioner can project into a tenant in the next bay.
        if(petro&&row>0&&j===5)continue;
        if(row===0&&atShop(u,w+.42))continue;
        if(row===0&&door?.edge===edgeIndex&&!this.blocked?.(e.a[0]+e.ux*u+e.nx*.38,e.a[1]+e.uz*u+e.nz*.38,1.38)){
          if(j===door.column&&!atShop(u,2.46)){
            apartmentEntrance(wall,u,seed);
            group.userData.entrances++;
            continue;
          }
          if(door.grilles.includes(j)){
            apartmentGrille(wall,u,y,seed);
            group.userData.grilles++;
          }
        }
        const balcony=petro?j===3&&row===4:j%3===1&&row>0;
        const enclosed=balcony&&(seed+j+row)%3===0;
        const residential=row>0&&allowsFacadeAirConditioner(b,y-1.1);
        const room=residential?paneCode(finish,j+edgeIndex*5,row):0;
        wall(1,u,y,w+.22,1.8,.09,.10);
        glass(u,y,w,1.56,.05,.18,enclosed?0:room);
        wall(1,u,y,.065,1.56,.05,.23);wall(1,u,y-.91,w+.42,.12,.42,.22);
        rows[row]??={y,windows:0,units:0};
        rows[row].windows++;
        group.userData.windows++;
        // Deterministic coverage on residential levels, never retail tiers.
        const hasUnit=petro?j===3&&(row===1||row===3):(seed+edgeIndex*7+row*11+j)%20!==0;
        if(hasUnit&&allowsFacadeAirConditioner(b,y-.93)){
          const acU=Math.min(e.length-.5,u+w/2+.47),acY=y-.6;
          if(row===0&&atShop(acU,.72))continue;
          wall(1,acU,acY,.72,.48,.38,.29);
          const x=e.a[0]+e.ux*acU+e.nx*.49-e.nz*.094,z=e.a[1]+e.uz*acU+e.nz*.49+e.nx*.094;
          add(4,new T.CircleGeometry(.176,12).rotateY(yaw).translate(x,acY,z));
          metal.grille(e,acU,acY,seed+j+row);
          wall(3,acU,acY-.3,.62,.045,.45,.28);group.userData.airConditioners++;rows[row].units++;
        }
        const dress=residential&&style&&!this.blocked?.(e.a[0]+e.ux*u,e.a[1]+e.uz*u,1.35);
        if(dress&&!balcony)metal.westBay(e,u,y,style,seed,edgeIndex,j,row,false);
        if(balcony){
          wall(1,u,y-1.1,w+.65,.13,1,.53);
          if(enclosed){
            glass(u,y-.16,w+.55,1.72,.035,1.015,room);
            for(const k of [-1,0,1])wall(1,u+k*(w+.55)/3,y-.16,.045,1.72,.06,1.05);
          }else if((seed+row)%4===0)wall(1,u,y+.78,w+.65,.08,1.05,.55);
          if(residential){
            metal.balcony(e,u,y-1.035,w+.65,seed+edgeIndex*7+Math.floor(j/3),enclosed);
            if(!enclosed){
              const textile=metal.openBalcony(e,u,y-1.035,seed,edgeIndex,j,row);
              if(dress&&!textile&&(seed+row)%4!==0)
                metal.westBay(e,u,y-1.035,style,seed,edgeIndex,j,row,true);
            }
          }else{
            wall(4,u,y-.56,w+.65,.05,.06,1);
            for(let rail=-2;rail<=2;rail++)wall(4,u+rail*.3,y-.8,.035,.5,.04,1);
          }
        }
      }
    }
    group.userData.balconyRails=metal.balconies;
    group.userData.textiles=metal.textiles;
    group.userData.west=metal.west;
    if(metal.balconies||group.userData.airConditioners||metal.west.triangles)parts[3].push(metal.geometry());
    // Keep source coordinates beside the merged draw, including the same
    // support height. Only streamed, visible groups can be hit in Career.
    const tankBase=b.h+.22;
    group.userData.roofTanks=b.tanks;
    group.userData.tankBase=tankBase;
    for(const [i,t] of b.tanks.entries()){
      const m=t.black?4:3,y=tankBase+t.height/2;
      box(3,t.x,b.h+.11,t.z,1.45,.22,1.45);
      add(m,new T.CylinderGeometry(t.radius,t.radius,t.height,12).translate(t.x,y,t.z));
      for(const h of [-.35,.35])add(m,new T.TorusGeometry(t.radius+.015,.035,4,12).rotateX(Math.PI/2).translate(t.x,y+h,t.z));
      add(4,new T.CylinderGeometry(.23,.23,.12,10).translate(t.x,y+t.height/2+.06,t.z));
      box(3,t.x+.69,b.h+.36,t.z,.09,.65,.09);
    }
    parts.forEach((gs,i)=>{if(!gs.length)return;const g=mergeGeometries(gs,false);gs.forEach(x=>x.dispose());if(!g)throw Error('Housing geometry merge failed');const mesh=new T.Mesh(g,this.materials[i]);mesh.castShadow=i!==0;mesh.receiveShadow=true;group.add(mesh);});
    return group;
  }
  update(seconds:number,viewer?:{x:number;z:number},battery=false){
    if(this.dead||!viewer)return;
    this.clothClock(seconds,battery);
    if(seconds>=this.last&&seconds-this.last<.08)return;this.last=seconds;
    const radius=battery?150:260,limit=battery?12:24;
    const near=this.buildings.map(b=>({b,d:Math.hypot(b.x-viewer.x,b.z-viewer.z)})).filter(v=>v.d<radius).sort((a,b)=>a.d-b.d).slice(0,limit);
    const active=new Set(near.map(v=>String(v.b.id)));this.cache.forEach(g=>g.visible=false);
    let built=0;
    for(const {b} of near){let g=this.cache.get(String(b.id));if(!g){if(built++>=1)continue;g=this.build(b);this.cache.set(String(b.id),g);this.group.add(g);}g.visible=true;}
    for(const [id,g] of this.cache){if(this.cache.size<=36)break;if(active.has(id))continue;this.disposeGeometry(g);this.cache.delete(id);}
  }
  private disposeGeometry(g:T.Group){g.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose();});g.removeFromParent();}
  dispose(){if(this.dead)return;this.dead=true;this.cache.forEach(g=>this.disposeGeometry(g));this.cache.clear();this.materials.forEach(m=>m.dispose());this.textures.forEach(t=>t.dispose());this.group.removeFromParent();}
}
