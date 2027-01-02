import * as T from 'three';

// The patrol, traffic, support and FNSH models use the same two-island eye texture. Its source UVs land
// on the pale margin of the atlas. Centre the irises in the existing lids.
export function alignOfficerEyes(model: T.Group) {
  const eyes = model.getObjectByName('Eyeballs');
  if (!(eyes instanceof T.SkinnedMesh)) return;
  const {position,uv} = eyes.geometry.attributes;
  if (!uv || uv.count!==1076 || position.count!==1076 || eyes.material.name!=='Brown eyes CC0') return;
  for (let i=0;i<position.count;i++) {
    const x = position.getX(i);
    const u = (x > 0 ? .705 : .29) + (x - Math.sign(x)*.032)/.048;
    const v = (x > 0 ? .298 : .71) - (position.getY(i)-1.7365)/.048;
    uv.setXY(i,u,v);
  }
}

// ID based, never tied to creation order or the index of a borrowed rig.
// Both the baked crowd and nearby clones transform the entire outfit (shield,
// hands, boots and headwear) around the same ground contact.
export function officerBuild(scale:T.Vector3,id:number|string){
  let n=0;
  if(typeof id==='string'){
    for(let i=0;i<id.length;i++)n=(Math.imul(n,31)+id.charCodeAt(i))|0;
  }else n=id;
  const mix=Math.imul(n^(n>>>16)^0x52a53,0x45d9f3b);
  const bits=Math.imul(mix^(mix>>>16),0x45d9f3b);
  const height=1+((bits&255)/255-.5)*.075;
  const frame=1+(((bits>>>8)&255)/255-.5)*.094;
  scale.set(frame,height,frame);
  return bits>>>30;
}

type Finish={geometry:T.BufferGeometry;material:T.MeshStandardMaterial};
const finishes=new WeakMap<T.BufferGeometry,Map<number,Finish>>();

// The four exposed heads share this MakeHuman CC0 bind surface. Verify
// measured cheek, jaw and nose landmarks before using metre-space falloffs.
// A different face keeps its authored shape, even with the same vertex count.
function knownHead(p:T.BufferAttribute){
  return p.array instanceof Float32Array&&p.count===33902
    &&Math.abs(p.getX(8284)-.04256)<.00001&&Math.abs(p.getY(8284)-1.647162)<.00001
    &&Math.abs(p.getZ(13229)-.18466)<.00001&&Math.abs(p.getX(33348)-.047809)<.00001;
}

// Full and reduced officer meshes share vertex order, only their triangle
// lists differ. Reuse one position buffer per bind surface and style, even
// when several officers change detail level together.
const shapes=new WeakMap<T.BufferAttribute,Map<number,T.BufferAttribute>>();
function headShape(p:T.BufferAttribute,style:number){
  let variants=shapes.get(p);
  if(!variants)shapes.set(p,variants=new Map());
  const existing=variants.get(style);
  if(existing)return existing;
  const positions=p.clone(),fade=T.MathUtils.smoothstep;
  const width=style===1 ? -.0026 : style===2 ? .0036 : .0016;
  const bridge=style===1 ? .0019 : style===2 ? -.0015 : .0026;
  const cheek=style===1 ? .0016 : style===2 ? .0023 : -.0018;
  for(let i=0;i<p.count;i++){
    const y=p.getY(i);
    if(y<1.607||y>1.719)continue;
    const x=Math.abs(p.getX(i)),z=p.getZ(i);
    if(x>.074||z<.086)continue;
    const side=fade(x,.025,.046)*(1-fade(x,.056,.074))*fade(z,.086,.116);
    const jaw=fade(y,1.607,1.64)*(1-fade(y,1.649,1.682));
    const upper=fade(y,1.659,1.691)*(1-fade(y,1.692,1.718));
    const nose=fade(y,1.685,1.696)*(1-fade(y,1.705,1.719))
      *(1-fade(x,.006,.018))*fade(z,.151,.17);
    positions.setX(i,p.getX(i)+Math.sign(p.getX(i))*side*(width*jaw+cheek*upper));
    positions.setZ(i,z+bridge*nose+cheek*upper*side*.5);
  }
  variants.set(style,positions);
  return positions;
}

// Tint the existing skin. No second skin, new images, moved lips or props.
function finish(base:T.BufferGeometry,skin:T.MeshStandardMaterial,style:number){
  const p=base.attributes.position;
  if(!style||!(p instanceof T.BufferAttribute)||!knownHead(p)||skin.name!=='MakeHuman CC0 skin')return;
  let styles=finishes.get(base);
  if(!styles){
    styles=new Map();
    finishes.set(base,styles);
    base.addEventListener('dispose',()=>{
      for(const item of styles!.values()){
        item.geometry.dispose();
        if(item.material!==skin)item.material.dispose();
      }
      styles!.clear();
    });
  }
  const cached=styles.get(style);
  if(cached)return cached;
  const colors=new Uint8Array(p.count*3);
  const prior=base.attributes.color;
  if(prior){
    // The protest uniform already has dark gloves on this buffer.
    if(!(prior.array instanceof Uint8Array)||!prior.normalized||prior.itemSize!==3)return;
    colors.set(prior.array);
  }else colors.fill(255);
  const fade=T.MathUtils.smoothstep;
  for(let i=0;i<p.count;i++){
    const y=p.getY(i);
    if(y<1.607||y>1.709)continue;
    const x=Math.abs(p.getX(i)),z=p.getZ(i);
    if(x>.076||z<.08)continue;
    const side=fade(x,.018,.069);
    const jaw=fade(z,.124-side*.044,.146-side*.043)*fade(y,1.607,1.622);
    const beard=1-fade(y,1.642+side*.045,1.653+side*.056);
    const curve=y+fade(x,.005,.025)*.004;
    const upperLip=fade(curve,1.67,1.675)*(1-fade(curve,1.678,1.685))*(1-fade(x,.017,.026));
    // The arched moustache must not tint the upper lip near its corners.
    // Feather the exclusion into both beard regions above and below it.
    const lip=(1-fade(x,.020,.024))*fade(y,1.652,1.655)*(1-fade(y,1.669,1.672));
    // Position-based flecks are continuous across UV seams.
    const fleck=Math.imul((Math.round(y*2000)<<12)^Math.round(x*2000)^Math.round(z*2000),0x45d9f3b);
    const amount=jaw*(1-lip)*Math.max(beard,upperLip*.92)*(.82+.18*fleck/2147483648);
    const weight=style===1 ? .36 : style===2 ? .73 : .52;
    const grey=style===3?amount*19:0;
    colors[i*3]=255*(1-weight*amount);
    colors[i*3+1]=255*(1-weight*.95*amount)+grey*.58;
    colors[i*3+2]=255*(1-weight*.91*amount)+grey;
  }
  // Preserve the authored seam normals, texture maps and skin weights.
  const geometry=new T.BufferGeometry();
  for(const [name,attr] of Object.entries(base.attributes))geometry.setAttribute(name,attr);
  geometry.setIndex(base.index);
  geometry.setAttribute('position',headShape(p,style));
  geometry.setAttribute('color',new T.BufferAttribute(colors,3,true));
  if(base.boundingBox)geometry.boundingBox=base.boundingBox.clone().expandByScalar(.004);
  if(base.boundingSphere){
    geometry.boundingSphere=base.boundingSphere.clone();
    geometry.boundingSphere.radius+=.004;
  }
  const material=skin.vertexColors?skin:skin.clone();
  material.vertexColors=true;
  const item={geometry,material};
  styles.set(style,item);
  return item;
}

export function careerOfficerIdentity(group:T.Group,openFace:boolean){
  const head=openFace?group.getObjectByName('Anatomical_head_and_hands'):undefined;
  const mesh=head instanceof T.SkinnedMesh&&head.material instanceof T.MeshStandardMaterial?head:undefined;
  let base:T.BufferGeometry|undefined;
  const source=mesh?.material;
  function clear(){
    if(mesh&&base&&source){
      mesh.geometry=base;
      mesh.material=source;
      base=undefined;
    }
  }
  return {
    // Restore the original index owner before a force LOD change.
    clear,
    assign(id:number|string){
      clear();
      const style=officerBuild(group.scale,id);
      if(!mesh||!(source instanceof T.MeshStandardMaterial))return;
      const look=finish(mesh.geometry,source,style);
      if(!look)return;
      base=mesh.geometry;
      mesh.geometry=look.geometry;
      mesh.material=look.material;
    }
  };
}
