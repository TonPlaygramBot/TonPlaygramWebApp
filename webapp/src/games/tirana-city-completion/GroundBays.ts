import {FittingMap} from './FittingMap';
import {coveredTo,type PartyWalls} from '../tirana-neighbourhood/partyWalls.mjs';
import * as T from 'three';
import type {ShopOpening} from '../tirana-regional-detail/layout';
import {buildingGround} from '../tirana-east/terrainCore.mjs';
import {facadeEdges} from '../tirana-city-source/sourceCore.mjs';
import {windowRows} from '../tirana-neighbourhood/buildingAppearance';
import {cityFacadeCharacter} from '../tirana-neighbourhood/districtFacadeCharacter.mjs';
import {upperWallEligible,streetLevelFit} from '../tirana-neighbourhood/upperWallFinish';
import {facadeFinish,streetPaneCode} from '../tirana-neighbourhood/upperFacade';
import {regionalWindowBayDimensions,regionalWindowHeight} from '../tirana-neighbourhood/wallWindows.mjs';

type Point={x:number;z:number};
type Opening=Point & {y:number;yaw:number;width:number;height:number;style:number};
export type Ribbon=(x:number,z:number,pad:number)=>boolean;

/** Fixtures fit the existing merged panes. No new opening, even on a
 * narrow face with a paint-only window. Leave the actual entrance clear. */
export function streetOpenings(b:any,door?:Point,blocked?:Ribbon,overlapsShop?:ShopOpening,partyWalls?:PartyWalls) {
  const result:Opening[]=[];
  if(!upperWallEligible(b)||!streetLevelFit(b))return result;
  const rows=windowRows(b),profile=cityFacadeCharacter(b);
  const finish=facadeFinish(b,profile,rows[0]);
  if(rows.length<2||!(finish&16))return result;
  const height=regionalWindowHeight(rows[0].height,profile);
  const base=buildingGround(b),y=base+rows[0].y;
  for(const [index,e] of facadeEdges(b.p).entries()){
    // Do not attach a planter, shutter or guard to a hidden ground pane.
    if(coveredTo(partyWalls?.get(e.a),base)>=rows[0].y-rows[0].height/2-.02)continue;
    const {columns,glassWidth:width}=regionalWindowBayDimensions(e.length,profile);
    for(let j=0;j<columns;j++){
      const u=(j+.5)*e.length/columns;
      const x=e.a[0]+e.ux*u,z=e.a[1]+e.uz*u;
      // Most shutters on a wall match. A few flats have their own finish.
      const code=streetPaneCode(finish,j);
      const style=(finish+index+(code%4===0?1:0))%3;
      const half=(style===0?1.055:.625)*width;
      if(Math.min(u,e.length-u)<half+.08 || (door && Math.hypot(x-door.x,z-door.z)<1.53+half)
        || overlapsShop?.(b.id,x,z,e.nx,e.nz,2*half) || blocked?.(x,z,half+.27))continue;
      result.push({x,y,z,yaw:Math.atan2(e.nx,e.nz),style,width,height});
    }
  }
  return result;
}

type V=[number,number,number];
// X and Y are fractions of the original pane. Z is metres from the plaster.
// Build directly into a single geometry per design, with no hidden box backs.
function windowTrim(style:number) {
  const position:number[]=[],color:number[]=[],paint=new T.Color();
  function tri(a:V,b:V,c:V,hex:number,shade=1) {
    position.push(...a,...b,...c);
    paint.setHex(hex).multiplyScalar(shade);
    for(let i=0;i<3;i++)color.push(paint.r,paint.g,paint.b);
  }
  function quad(a:V,b:V,c:V,d:V,hex:number,shade=1) {
    tri(a,b,c,hex,shade);tri(a,c,d,hex,shade);
  }
  function ledge(x:number,y:number,w:number,h:number,z:number,d:number,hex:number) {
    const a:V=[x-w/2,y-h/2,z],b:V=[x+w/2,y-h/2,z],c:V=[b[0],y+h/2,z],f:V=[a[0],c[1],z];
    const A:V=[a[0],a[1],d],B:V=[b[0],b[1],d],C:V=[c[0],c[1],d],F:V=[f[0],f[1],d];
    quad(A,B,C,F,hex);quad(F,C,c,f,hex,1.08);quad(a,b,B,A,hex,.54);
    quad(a,A,F,f,hex,.79);quad(B,b,c,C,hex,.79);
  }
  ledge(0,-.54,1.24,.08,0,.21,0xc5b79e);
  ledge(0,.546,1.19,.092,0,.137,0xe2d5be);
  for(const s of [-1,1])ledge(.538*s,0,.076,1,0,.102,0xd1c4ab);
  if(style===0){
    // Painted slat leaves, pitched to catch a separate light at every fold.
    for(const s of [-1,1]){
      const x=s*.817;
      ledge(x,0,.455,.99,0,.056,0x365251);
      for(const sign of [-1,1]){
        ledge(x+.2*sign,0,.054,.99,.056,.094,0x547a73);
        ledge(x,sign*.461,.35,.068,.056,.094,0x547a73);
        // Flat metal strap on the outer stile. Only its front is exposed.
        const a=x-.163*s,b=sign*.362;
        quad([a-.063,b-.016,.102],[a+.063,b-.016,.102],
          [a+.063,b+.016,.102],[a-.063,b+.016,.102],0x333e41);
      }
      for(let i=0;i<14;i++){
        const y=-.425+i*.061;
        quad([x-.172,y,.088],[x+.172,y,.088],[x+.172,y+.053,.057],[x-.172,y+.053,.057],0x658c82);
      }
    }
  } else if(style===1){
    // Projecting terracotta trough, pressed rim, folded foliage and petals.
    ledge(0,-.441,.88,.118,.081,.239,0xb36547);
    ledge(0,-.381,.908,.036,.073,.255,0xdf906c);
    for(let i=0;i<7;i++){
      const x=(i-3)*.119,top=-.31+.035*Math.sin(i*1.6);
      for(const s of [-1,1]){
        const a:V=[x,-.372,.129],b:V=[x+s*.046,top,.179],c:V=[x+s*.028,top-.033,.235];
        tri(a,b,c,0x548043);tri(b,[x+s*.093,top-.05,.25],c,0x789143);
      }
      if(i%3===1)continue;
      const petal=i%2?0xc9343c:0xe36362;
      tri([x-.039,top,.184],[x+.022,top+.052,.197],[x+.036,top-.02,.21],petal);
      tri([x+.031,top+.031,.20],[x-.021,top+.059,.17],[x-.015,top-.018,.223],petal,1.26);
    }
  } else {
    // Enamel headbox and slim wrought-iron guard with diamond accents.
    ledge(0,.552,1.13,.076,.137,.193,0x888276);
    for(const y of [-.382,.108])ledge(0,y,1.121,.026,.107,.145,0x343c3b);
    for(let i=-3;i<=3;i++){
      const x=i*.153;
      ledge(x,-.137,.015,.478,.115,.135,0x404746);
      quad([x,-.193,.14],[x+.041,-.133,.14],[x,-.073,.14],[x-.041,-.133,.14],0x585448);
    }
    for(const s of [-1,1])ledge(s*.551,-.137,.022,.52,.102,.146,0x404746);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(position,3));
  g.setAttribute('color',new T.Float32BufferAttribute(color,3));
  g.computeVertexNormals();
  return g;
}

/** Reuse the completion layer's small active building list and update clock. */
export class GroundBays {
  private material=new T.MeshStandardMaterial({vertexColors:true,roughness:.79,side:T.DoubleSide});
  private pose=new T.Object3D();
  private batches:T.InstancedMesh[];
  private readonly timber?:FittingMap;
  private readonly painted?:T.MeshStandardMaterial;
  constructor(group:T.Group,careerDetail=false){
    if(careerDetail){
      const timber=this.timber=new FittingMap('timber');
      this.painted=this.material.clone();
      this.painted.customProgramCacheKey=()=>'career-timber-shutters-v1';
      this.painted.onBeforeCompile=shader=>{
        timber.bind(shader);
        shader.vertexShader='varying vec3 leafCoord;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
          // Exclude the stone sill, lintel, jambs and metal hinges.
          leafCoord=vec3(abs(position.x)-.817+.5,position.y+.5,
            float(abs(position.x)>.58 && abs(position.y)<.50 && position.z<.10));`);
        shader.fragmentShader='varying vec3 leafCoord;\n'+shader.fragmentShader
          .replace('#include <color_fragment>',`#include <color_fragment>
            float leafWeight=fittingStrength*step(.99,leafCoord.z)*(1.-smoothstep(13.,34.,length(vViewPosition)));
            vec4 patina=vec4(1.);
            if(leafWeight>0.){
              patina=texture2D(fittingMap,leafCoord.xy);
              float grain=dot(patina.rgb,vec3(.2126,.7152,.0722));
              diffuseColor.rgb*=mix(1.,clamp(.68+1.8*grain,.68,1.48),leafWeight);
            }`)
          .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
            roughnessFactor=mix(roughnessFactor,clamp(patina.a,.43,.95),leafWeight*.8);`);
      };
    }
    this.batches=['shutters','trough','iron'].map((name,i)=>{
      const m=new T.InstancedMesh(windowTrim(i),i===0&&this.painted?this.painted:this.material,24);
      m.name='Tirana:street-window-'+name;
      m.visible=m.frustumCulled=false;m.count=0;m.receiveShadow=true;
      m.instanceMatrix.setUsage(T.DynamicDrawUsage);
      group.add(m);
      return m;
    });
  }
  refreshFinish(battery:boolean){
    this.timber?.update(this.batches[0].count>0,battery);
  }
  update(openings:Opening[],eye:Point,battery:boolean){
    const distance=(p:Opening)=>(p.x-eye.x)**2+(p.z-eye.z)**2;
    const limit=battery?26**2:56**2;
    this.batches.forEach(m=>m.count=0);
    for(const p of openings.sort((a,b)=>distance(a)-distance(b))){
      if(distance(p)>limit)break;
      const m=this.batches[p.style];
      if(m.count>=(battery?7:m.instanceMatrix.count))continue;
      this.pose.position.set(p.x,p.y,p.z);
      this.pose.rotation.y=p.yaw;
      this.pose.scale.set(p.width,p.height,1);
      this.pose.updateMatrix();
      m.setMatrixAt(m.count++,this.pose.matrix);
    }
    this.refreshFinish(battery);
    for(const m of this.batches){
      m.visible=m.count>0;
      if(m.visible){
        m.instanceMatrix.clearUpdateRanges();
        m.instanceMatrix.addUpdateRange(0,m.count*16);
        m.instanceMatrix.needsUpdate=true;
      }
    }
  }
  dispose(){
    this.batches.forEach(m=>{m.removeFromParent();m.dispose();m.geometry.dispose();});
    this.timber?.dispose();this.painted?.dispose();
    this.material.dispose();
  }
}
