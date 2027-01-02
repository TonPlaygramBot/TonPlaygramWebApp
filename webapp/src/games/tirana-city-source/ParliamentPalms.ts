import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
/** Two fan palms beside the public entrance, based on city-parliament.jpg.
 * Authored dimensions; static material batches, no per-frame leaf objects. */
export function parliamentPalms(careerDetail=false){
 if(careerDetail)return entranceGarden();
 const root=new T.Group();root.name='Parliament entrance fan palms';
 const parts:T.BufferGeometry[][]=[[],[],[]];
 for(const [x,height] of [[-12,3.6],[12,4.8]]){
  const trunk=new T.CylinderGeometry(.12,.19,height-.6,9).translate(x,(height-.6)/2+.6,1.5);parts[0].push(trunk.toNonIndexed());trunk.dispose();
  const planter=new T.BoxGeometry(1.8,.65,1.6).translate(x,.325,1.5);parts[2].push(planter.toNonIndexed());planter.dispose();
  const positions:number[]=[];
  for(let leaf=0;leaf<14;leaf++){
   const angle=leaf*2.399,r=1.1+(leaf%3)*.22;
   const start=new T.Vector3(x,height-.15,1.5),hub=new T.Vector3(x+Math.cos(angle)*r*.55,height+(leaf%3)*.2,1.5+Math.sin(angle)*r*.55);
   const right=new T.Vector3(-Math.sin(angle),0,Math.cos(angle));
   for(let finger=0;finger<11;finger++){
    const spread=(finger-5)/5;
    const tip=hub.clone().add(new T.Vector3(Math.cos(angle)*r*.6,-.25-Math.abs(spread)*.12,Math.sin(angle)*r*.6)).addScaledVector(right,spread*.65);
    const shoulder=hub.clone().addScaledVector(right,spread*.29);
    positions.push(...start.toArray(),...shoulder.clone().addScaledVector(right,-.06).toArray(),...tip.toArray(),...start.toArray(),...tip.toArray(),...shoulder.clone().addScaledVector(right,.06).toArray());
   }
  }
  const leaves=new T.BufferGeometry();leaves.setAttribute('position',new T.Float32BufferAttribute(positions,3));leaves.computeVertexNormals();leaves.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(positions.length/3*2),2));parts[1].push(leaves);
 }
 const materials=[new T.MeshStandardMaterial({color:0x776047,roughness:1}),new T.MeshStandardMaterial({color:0x496640,roughness:.95,side:T.DoubleSide}),new T.MeshStandardMaterial({color:0x9a7465,roughness:.94})];
 parts.forEach((geometries,i)=>{const mesh=new T.Mesh(mergeGeometries(geometries,false)!,materials[i]);geometries.forEach(g=>g.dispose());mesh.castShadow=true;mesh.receiveShadow=true;root.add(mesh);});
 root.traverse(o=>{o.updateMatrix();o.matrixAutoUpdate=false;});return root;
}

// Kj1595, 26 Dec 2017, city-parliament.jpg. The west planter has the smaller
// palm and both have low flowering ground cover. Keep the authored footprints
// and the open stair width. All colours are baked into one indexed batch.
function entranceGarden() {
  const group = new T.Group();
  group.name = 'Parliament entrance fan palms';
  const positions:number[] = [], colours:number[] = [], indices:number[] = [];
  const tint = new T.Color();
  function vertex(x:number, y:number, z:number, colour:number, light=1) {
    tint.setHex(colour).multiplyScalar(light);
    colours.push(tint.r, tint.g, tint.b);
    return positions.push(x,y,z)/3-1;
  }
  function connect(a:number[], b:number[]) {
    for (let i=0; i<a.length; i++) {
      const j=(i+1)%a.length;
      indices.push(a[i],b[i],b[j], a[i],b[j],a[j]);
    }
  }
  function palm(x:number, height:number, phase:number) {
    const z=1.5, size=x<0 ? .86 : 1;
    const box=(w:number,h:number,d:number,c:number,k=1)=>[
      vertex(x-w,h,z-d,c,k),vertex(x+w,h,z-d,c,k),
      vertex(x+w,h,z+d,c,k),vertex(x-w,h,z+d,c,k)
    ];
    const lip=box(.9,.65,.8,0xb47f69), inner=box(.808,.65,.708,0xc69980);
    connect(box(.88,0,.78,0x89574b,.65),lip);
    connect(lip,inner);
    const soil=box(.808,.585,.708,0x38291d);
    connect(inner,soil);
    indices.push(soil[0],soil[2],soil[1],soil[0],soil[3],soil[2]);

    // Bark nodes grow wider and darker just below the old leaf bases.
    const ring=(y:number,r:number,c:number)=>Array.from({length:9},(_,i)=>{
      const a=i*Math.PI*2/9+phase;
      return vertex(x+Math.cos(a)*r,y,z+Math.sin(a)*r,c,.78+.2*Math.sin(4*a));
    });
    let prev=ring(.58,.185,0x493225);
    for(const [y,r,c] of [[1,.155,0x795436],[height-.62,.122,0x79523c],
      [height-.48,.18,0x4b3628],[height-.23,.2,0x8d6941],[height,.11,0x52422b]]){
      const next=ring(y,r,c);
      connect(prev,next);
      prev=next;
    }
    // Golden-angle fans. New leaves point up while the longest older ones
    // bend down from a raised rib. Separate tips leave gaps against the sky.
    for(let i=0;i<16;i++){
      const a=i*2.39996+phase, u=Math.cos(a), v=Math.sin(a);
      const local=(r:number,h:number,side:number,c:number,l=1)=>
        vertex(x+(u*r-v*side)*size,height+h*size,z+(v*r+u*side)*size,c,l);
      const level=i<6 ? 0 : i<12 ? 1 : 2;
      const base=[.53,.47,.28][level], rise=[-.2,.11,.32][level]+.125*Math.sin(i*4+phase);
      const green=[0x536134,0x61823b,0x86a94c][level], light=.88+.18*Math.cos(3*a);
      const rib=local(base,rise,0,green,light);
      const rootL=local(.02,-.27,-.052,0x6b6a31),rootR=local(.02,-.27,.052,0x987b48);
      const edgeL=local(base,rise,-.025,green),edgeR=local(base,rise,.025,green);
      indices.push(rootL,edgeL,rootR,rootR,edgeL,edgeR,
        local(.03,-.19,0,0xa49a5b),rib,local(.03,-.31,0,0x4c421f));
      const width=[.49,.53,.41][level], curl=[-.71,-.15,.45][level];
      const teeth=9;
      let last=0;
      for(let j=0;j<=teeth;j++){
        const f=j*2/teeth-1;
        const joint=local(base+.28-.1*f*f,rise+.14+.19*curl-.13*f*f+(j%2)*.045,
          width*f*.66,green,light*(j%2?1.18:.79));
        if(j){
          const t=f-1/teeth;
          const tip=local(base+.75-.36*t*t+.06*Math.sin(i+j*4),rise+curl-.19*t*t+.07*Math.sin(j+phase),
            width*t*1.35,green,light*(level===0 ? .68 : 1.15));
          indices.push(rib,last,joint,last,tip,joint);
        }
        last=joint;
      }
    }
    for(let i=0;i<13;i++){
      const a=i*Math.PI*2/13+phase;
      const cx=x+Math.cos(a)*.61,cz=z+Math.sin(a)*.49;
      const h=.84+.09*Math.cos(i*7+phase);
      const stem=vertex(cx,.595,cz,0x202a14);
      for(let j=0;j<6;j++){
        const t=a+j*Math.PI/3, u=Math.cos(t),v=Math.sin(t);
        const tip=vertex(cx+.255*u,h-.06*Math.sin(t),cz+.245*v,0x54733e);
        indices.push(stem,vertex(cx+.1*v,h-.035,cz-.1*u,0x37502e),tip);
      }
      const petal=i%3===1?0xf6e8dc:0xc69ccd;
      for(let j=0;j<3;j++){
        const u=cx+.095*Math.cos(j*2+a),v=cz+.085*Math.sin(j*2+a);
        const y=h+.04*Math.cos(i+j),r=.038;
        const mid=vertex(u,y,v,0x804973);
        indices.push(stem,mid,vertex(u+.02,y,v+.02,0x516835),
          mid,vertex(u-r,y+r,v,petal),vertex(u+r,y+r,v,petal),
          mid,vertex(u,y+r,v-r,petal),vertex(u,y+r,v+r,petal));
      }
    }
  }
  palm(-12,3.6,.41);
  palm(12,4.8,1.9);
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colours,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  const mesh=new T.Mesh(geometry,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.94}));
  mesh.castShadow=mesh.receiveShadow=true;
  mesh.updateMatrix();
  group.add(mesh);
  group.matrixAutoUpdate=mesh.matrixAutoUpdate=false;
  return group;
}
