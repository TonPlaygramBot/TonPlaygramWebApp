import {FittingMap} from './FittingMap';
import * as T from 'three';
import type {Mount,RoofEdge} from './rooflineLayout';

type V=[number,number,number];
type Profile=[height:number,projection:number,colour:number,finish?:number];
// UV.y selects coloured finish (0), clay (1), neutral trim (2), stone (3),
// neutral zinc (4), tinted zinc (5) or original straight round zinc run (6).
// Codes 4–6 retain their legacy colour rules.
// UV.x spans one unit of edge. Its final width comes from the instance matrix.
function geometry(design:'clay'|'cornice'|'pipe'|'shade'){
  const points:number[]=[],rgb:number[]=[],uv:number[]=[];
  const tint=new T.Color();
  function tri(a:V,b:V,c:V,colour:number,finish:number){
    tint.setHex(colour);
    for(const p of [a,b,c]){
      points.push(...p);rgb.push(tint.r,tint.g,tint.b);uv.push(p[0]+.5,finish);
    }
  }
  function sheet(a:V,b:V,c:V,d:V,colour:number,finish=0){
    tri(a,b,c,colour,finish);tri(c,d,a,colour,finish);
  }
  function sweep(from:number,to:number,profile:Profile[]){
    for(let i=1;i<profile.length;i++){
      const [y,z,colour,finish]=profile[i-1],[h,d]=profile[i];
      sheet([from,y,z],[to,y,z],[to,h,d],[from,h,d],colour,finish);
    }
  }
  if(design==='clay'||design==='cornice'){
    // The rear of the section meets the existing +.09 m concrete cap.
    // None of the new surfaces rises above its existing +.32 m top.
    const profile:Profile[]=design==='clay'
      ? [[.318,.089,0xffffff,1],[.241,.304,0xe6cabb,1],[.193,.312,0xb99a84,1],
         [.171,.299,0x726458,2],[.139,.117,0xdacbb2,2],[.058,.113,0x756a59,2],[.039,.09,0]]
      : [[.317,.089,0xfff9e9,3],[.308,.229,0xffffff,3],[.252,.229,0xb19479,2],
         [.233,.174,0xf4ebdc,3],[.177,.173,0xeddcc9,3],[.115,.117,0xb6a187,2],
         [.084,.118,0xd8ccbc,2],[.068,.174,0xc8b7a2,2],[.023,.174,0x776a5a,2],[.001,.09,0]];
    sweep(-.5,.5,profile);
    for(const x of [-.5,.5]){
      for(let i=1;i<profile.length;i++){
        const [y,z]=profile[i-1],[h,d]=profile[i];
        sheet([x,y,.083],[x,y,z],[x,h,d],[x,h,.083],0x918478,2);
      }
    }
    // Folded zinc channel with a rolled lip and darker bed.
    sweep(-.5,.5,[[.083,.1,0x787771,4],[.077,.19,0x424541,4],[.09,.256,0x878980,4],
      [.111,.261,0xb3b3a8,4],[.103,.274,0x737875,4],[.042,.269,0x595d5c,4],
      [-.009,.222,0x424744,4],[-.013,.142,0x404441,4],[.009,.096,0x363a36,4],[.029,.087,0]]);
  } else if(design==='pipe'){
    // The two bends meet the gutter and the foot of the wall. Three
    // stepped collars pin the vertical run to the facade.
    const rings=[
      [.042,.19,.075],[-.041,.19,.075],[-.057,.19,.055],[-.137,.19,.055],
      [-.227,.092,.055],[-.344,.092,.055],[-.344,.092,.069],[-.405,.092,.069],
      [-.405,.092,.055],[-2.792,.092,.055],[-2.792,.092,.069],[-2.855,.092,.069],
      [-2.855,.092,.055],[-2.956,.092,.055],[-3.006,.153,.055]
    ];
    const circle=rings.map(([y,z,r])=>Array.from({length:7},(_,i):V=>{
      const a=i*2*Math.PI/7;
      return [Math.cos(a)*r,y,z+Math.sin(a)*r];
    }));
    for(let j=1;j<circle.length;j++)for(let i=0;i<7;i++){
      const k=(i+1)%7,prev=circle[j-1],next=circle[j];
      // The cylindrical straight run already exists. Its authored rings
      // identify the faces eligible for interpolated radial shading only.
      const round=rings[j-1][1]===.092&&rings[j][1]===.092&&
        rings[j-1][2]===.055&&rings[j][2]===.055;
      sheet(prev[i],prev[k],next[k],next[i],j===1||j===7||j===11?0xc5c8c3:0xffffff,round?6:5);
    }
    for(const y of [-.375,-2.827]){
      sweep(-.026,.026,[[y+.023,.006,0x77796e,4],[y+.023,.069,0x484e49,4],[y-.023,.069,0]]);
    }
    const foot=circle[circle.length-1];
    for(let i=1;i<6;i++)tri(foot[0],foot[i],foot[i+1],0x1d1e19,2);
  } else {
    // Curved cloth panels, scalloped valance and the two folding arms.
    // The exposed lower edge stays above 2.45 m on the original wall.
    sweep(-.51,.51,[[.072,.01,0xeadcca,2],[.071,.118,0xaca598,2],
      [.012,.127,0x534c41,2],[-.02,.012,0]]);
    for(let i=0;i<11;i++){
      const a=i/11-.5,b=(i+1)/11-.5,mid=(a+b)*.5;
      const mode=i%2?2:0;
      sweep(a,b,[[.017,.079,0xfdf4e4,mode],[-.12,.452,0xe4e0d5,mode],
        [-.218,.8,0xe9dfc9,mode],[-.319,.8,0]]);
      const left:V=[a,-.319,.8],right:V=[b,-.319,.8];
      const l:V=[mid-.03,-.367,.799],m:V=[mid,-.384,.797],r:V=[mid+.03,-.367,.799];
      sheet(left,l,r,right,0xd6cfc1,mode);tri(l,m,r,0xf4eee2,mode);
    }
    for(const x of [-.45,.45]){
      sweep(x-.008,x+.008,[[-.306,.018,0x706f69,2],[-.224,.772,0x393c38,2],
        [-.248,.772,0x484945,2],[-.331,.018,0]]);
      sheet([x,-.307,.02],[x,-.308,.063],[x,-.103,.414],[x,-.08,.372],0x635b50,2);
    }
  }
  const geom=new T.BufferGeometry()
    .setAttribute('position',new T.Float32BufferAttribute(points,3))
    .setAttribute('color',new T.Float32BufferAttribute(rgb,3))
    .setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geom.computeVertexNormals();
  return geom;
}

function finish(pipe?:FittingMap){
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.78,side:T.DoubleSide});
  material.customProgramCacheKey=()=> pipe?'Tirana:career-zinc-v1':'Tirana:low-rise-roofline-v2';
  material.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>','#include <common>\nattribute float ordinaryRoofMaterial;\nvarying vec2 vRoofEdge;\nvarying float vRoofZinc;')
      .replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
        // Preserve the seven-sided outline and every hard collar or bend.
        // Only the straight round body gets smooth radial shading, and
        // only for the existing anonymous ordinary-roof gate.
        if(ordinaryRoofMaterial>.5 && uv.y>5.5)
          objectNormal=normalize(vec3(position.x,0.,position.z-.092));`)
      .replace('#include <color_vertex>',`#include <color_vertex>
        float oldFinish=uv.y>3.5?(uv.y>4.5?0.:2.):uv.y;
        #ifdef USE_INSTANCING_COLOR
          if(abs(oldFinish-2.)<.5)vColor.xyz=color.xyz;
        #endif
        vRoofEdge=vec2(uv.x*length(instanceMatrix[0].xyz),oldFinish);
        vRoofZinc=ordinaryRoofMaterial*step(3.5,uv.y);`);
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>','#include <common>\nvarying vec2 vRoofEdge;\nvarying float vRoofZinc;')
      .replace('#include <color_fragment>',`#include <color_fragment>
        float bay = vRoofEdge.x*(vRoofEdge.y>2.5?1.38:4.8);
        float pixel=max(fwidth(bay),.001);
        if(abs(vRoofEdge.y-1.)<.5 || vRoofEdge.y>2.5) {
          float lip=abs(fract(bay)-.5);
          float joint=smoothstep(.465-pixel,.465+pixel,lip);
          float tint=.92+.16*fract(floor(bay)*.613);
          if(vRoofEdge.y<1.5)tint*=1.15-1.62*lip*lip;
          diffuseColor.rgb *= mix(tint*(1.-.46*joint),1.,smoothstep(.12,.48,pixel));
        }
        float zinc=step(.5,vRoofZinc);`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        // Weathered zinc reflects the existing outdoor environment.
        // Clay, neutral plaster trim, cloth and legacy zinc are unchanged.
        roughnessFactor=mix(roughnessFactor,.50,zinc);`)
      .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
        metalnessFactor=mix(metalnessFactor,.46,zinc);`);
    if(pipe){
      pipe.bind(shader);
      shader.vertexShader='varying vec3 vPipe;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
        // World metres along the pipe. The original clamps, bends, caps and
        // roof tiles retain their own finishes, just like named landmarks.
        vPipe=vec3(.5+position.x*8.8,position.y*length(instanceMatrix[1].xyz)/.935,
           ordinaryRoofMaterial*step(5.5,uv.y));`);
      shader.fragmentShader='varying vec3 vPipe;\n'+shader.fragmentShader.replace('#include <metalnessmap_fragment>',`
        float useZinc=fittingStrength*vPipe.z*(1.-smoothstep(12.,34.,length(vViewPosition)));
        if(useZinc>0.){
          vec4 oxide=texture2D(fittingMap,vPipe.xy);
          diffuseColor.rgb*=mix(vec3(1.),clamp(oxide.rgb*1.9+.55,.55,1.35),useZinc);
          roughnessFactor=mix(roughnessFactor,clamp(oxide.a,.31,.87),useZinc);
        }
        #include <metalnessmap_fragment>`);
    }
  };
  return material;
}

const designs=['clay','cornice','pipe','shade'] as const;
const caps=[36,36,22,24],economy=[12,12,7,8];
export class Roofline {
  private readonly material:T.MeshStandardMaterial;
  private readonly pipe?:FittingMap;
  private zincVisible=false;
  private batches:T.InstancedMesh[];
  private pose=new T.Object3D();
  private tint=new T.Color();
  constructor(group:T.Group,careerDetail=false){
    if(careerDetail)this.pipe=new FittingMap('zinc');
    this.material=finish(this.pipe);
    this.batches=designs.map((name,i)=>{
      const m=new T.InstancedMesh(geometry(name),this.material,caps[i]);
      m.name='Tirana:roofline-'+name;
      m.instanceMatrix.setUsage(T.DynamicDrawUsage);
      m.geometry.setAttribute('ordinaryRoofMaterial',new T.InstancedBufferAttribute(new Uint8Array(caps[i]),1).setUsage(T.DynamicDrawUsage));
      m.setColorAt(0,this.tint);m.instanceColor?.setUsage(T.DynamicDrawUsage);
      m.visible=m.frustumCulled=false;m.receiveShadow=true;m.count=0;
      group.add(m);
      return m;
    });
  }
  refreshFinish(battery:boolean){
    this.pipe?.update(this.zincVisible,battery);
  }
  update(edges:RoofEdge[],viewer:{x:number;z:number},battery:boolean){
    const distance=(e:RoofEdge)=>(e.x-viewer.x)**2+(e.z-viewer.z)**2;
    const limit=battery?34**2:69**2;
    const max=battery?economy:caps;
    this.batches.forEach(m=>m.count=0);
    this.zincVisible=false;
    const include=(index:number,p:Mount,ordinary=false)=>{
      const m=this.batches[index];
      if(m.count>=max[index])return;
      if(index===2&&ordinary)this.zincVisible=true;
      this.pose.position.set(p.x,p.y,p.z);
      this.pose.scale.set(p.width,p.height,p.depth??1);
      this.pose.rotation.y=p.yaw;
      this.pose.updateMatrix();
      m.setColorAt(m.count,this.tint.setHex(p.tint));
      (m.geometry.getAttribute('ordinaryRoofMaterial') as T.InstancedBufferAttribute).setX(m.count,Number(ordinary));
      m.setMatrixAt(m.count++,this.pose.matrix);
    };
    for(const e of edges.sort((a,b)=>distance(a)-distance(b))){
      if(distance(e)>limit)break;
      if(this.batches[e.profile].count>=max[e.profile])continue;
      include(e.profile,e,e.ordinarySurface);
      if(e.pipe)include(2,e.pipe,e.ordinarySurface);
      for(const shade of e.shades)include(3,shade);
    }
    this.refreshFinish(battery);
    for(const m of this.batches){
      m.visible=m.count>0;
      if(!m.visible)continue;
      for(const a of [m.instanceMatrix,m.instanceColor,m.geometry.getAttribute('ordinaryRoofMaterial') as T.InstancedBufferAttribute])if(a){
        a.clearUpdateRanges();
        a.addUpdateRange(0,m.count*a.itemSize);
        a.needsUpdate=true;
      }
    }
  }
  dispose(){
    for(const m of this.batches){m.removeFromParent();m.dispose();m.geometry.dispose();}
    this.pipe?.dispose();this.material.dispose();
  }
}
