import * as T from 'three';

/** Original palette. Names/gates in other renderers remain shared, but not this style. */
export const CARTOON_WALLS=[0xecd6b0,0xe2c591,0xdca996,0xa0b7b7,0xe8d3a8,0xb9be99,0xc1aeb1,0xd1d8ba] as const;

export function cartoonBuildingColour(id:string,roof=false){
  let hash=2166136261;
  for(let i=0;i<id.length;i++)hash=Math.imul(hash^id.charCodeAt(i),16777619);
  const color=new T.Color(CARTOON_WALLS[(hash>>>0)%CARTOON_WALLS.length]);
  return roof?color.multiplyScalar(.78):color;
}

/** Local reusable templates; no image, model, or texture URL. Static templates
 * reuse geometry on cloned props and retain the existing instanced placement. */
export function cartoonFurniture(){
  const root=new T.Group();
  root.name='Tirana cartoon street furniture';
  const form=(name:string)=>{
    const object=new T.Group();object.name=name;root.add(object);return object;
  };
  const matte=(color:number)=>new T.MeshStandardMaterial({color,roughness:.92,flatShading:true});
  const pole=matte(0x425778),plank=matte(0xcf855d),blue=matte(0x416cab);
  const binColor=matte(0x49968e),leaf=matte(0x67b963),leafLight=matte(0x8dd06b);
  leaf.flatShading=false;leafLight.flatShading=false;
  const bark=matte(0xa67957),cream=matte(0xf7e8c4),red=matte(0xef6d62);
  const box=(to:T.Group,m:T.Material,w:number,h:number,d:number,x:number,y:number,z:number)=>{
    const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),m);mesh.position.set(x,y,z);to.add(mesh);return mesh;
  };
  const tube=(to:T.Group,m:T.Material,wide:number,base:number,h:number,x:number,y:number,z:number,sides=8)=>{
    const mesh=new T.Mesh(new T.CylinderGeometry(wide,base,h,sides),m);mesh.position.set(x,y,z);to.add(mesh);
  };
  const tree=form('tree');
  tube(tree,bark,.11,.2,2.82,0,1.41,0,6);
  const crownGeo=new T.SphereGeometry(1,8,6);
  for(const [x,y,z,w,h,d] of [[0,3.12,0,1.12,1.14,1.09],[-.62,2.82,.1,.65,.72,.66],[.55,2.99,-.18,.69,.76,.68]]){
    const crown=new T.Mesh(crownGeo,x>0?leafLight:leaf);
    crown.position.set(x,y,z);crown.scale.set(w,h,d);tree.add(crown);
  }
  const bench=form('park_bench');
  for(const x of [-.66,.66]){
    box(bench,pole,.12,.43,.47,x,.215,0);
    box(bench,pole,.12,.38,.08,x,.61,-.22);
  }
  box(bench,plank,1.68,.1,.52,0,.44,0);
  box(bench,plank,1.68,.18,.09,0,.69,-.2);
  const basket=form('litter_bin');
  tube(basket,binColor,.275,.22,.68,0,.34,0);
  tube(basket,pole,.29,.29,.07,0,.72,0);
  tube(basket,binColor,.19,.27,.13,0,.8,0);
  const street=form('street_sign');
  tube(street,pole,.035,.055,2.34,0,1.17,0);
  box(street,blue,1.8,.42,.095,0,2.38,0);
  const road=form('road_sign');
  tube(road,pole,.036,.055,2.13,0,1.065,0);
  box(road,red,.48,.48,.072,0,1.93,0).rotation.z=Math.PI/4;
  box(road,cream,.24,.035,.01,0,1.93,.041);
  const signal=form('traffic_light');
  tube(signal,pole,.06,.08,2.83,0,1.415,0);
  box(signal,pole,.24,.63,.21,0,2.78,0);
  box(signal,red,.13,.13,.03,0,2.96,.11);
  box(signal,cream,.13,.13,.03,0,2.78,.11);
  box(signal,leafLight,.13,.13,.03,0,2.6,.11);
  return root;
}


/** Low-amplitude generated pigment. No image files, screen-space pass or
 * change to mesh depth: windows, doorways and labels keep their detail. */
export function paintedPigment(material:T.MeshStandardMaterial, amount:number){
 const before=material.onBeforeCompile;
 material.onBeforeCompile=(shader,renderer)=>{
  before.call(material,shader,renderer);
  shader.vertexShader='varying vec3 vTiranaPigment;\n'+shader.vertexShader.replace('#include <begin_vertex>',
   '#include <begin_vertex>\nvTiranaPigment=(modelMatrix*vec4(position,1.0)).xyz;');
  shader.fragmentShader=`
   varying vec3 vTiranaPigment;
   float tiranaPigmentHash(vec2 p){
     vec3 q=fract(vec3(p.xyx)*.1031);
     q+=dot(q,q.yzx+33.33);
     return fract((q.x+q.y)*q.z);
   }
   float tiranaPigmentNoise(vec2 p){
     vec2 i=floor(p), f=fract(p), u=f*f*(3.0-2.0*f);
     return mix(mix(tiranaPigmentHash(i),tiranaPigmentHash(i+vec2(1,0)),u.x),
                mix(tiranaPigmentHash(i+vec2(0,1)),tiranaPigmentHash(i+vec2(1,1)),u.x),u.y);
   }
  `+shader.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   vec3 pTirana = vTiranaPigment;
   vec2 brush=vec2(pTirana.x+pTirana.z*.76,pTirana.y+pTirana.z*.61);
   float pigment = tiranaPigmentNoise(brush*6.0)*2.0-1.0;
   float wash = tiranaPigmentNoise(brush*.64)*2.0-1.0;
   diffuseColor.rgb *= 1.0 + (pigment*.5+wash*.5)*${amount.toFixed(3)};
  `);
 };
 const key=material.customProgramCacheKey.bind(material);
 const signature=key();
 material.customProgramCacheKey=()=>signature+':tirana-wash-v1:'+amount;
}
