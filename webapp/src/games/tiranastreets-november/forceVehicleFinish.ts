import * as T from 'three';

// Measurements on the original-v2 pack in its +X forward, metre frame.
// The two rear 112 transfers were exported flat, 50–200 mm outside
// the curved panels. Fit the existing letters once per template. Keep
// both the police insignia (same batch) and the wheel/door pivots intact.
function fitNumbers(root:T.Group,id:string,van:boolean){
  const navy=id==='fnsh_armored_van',sedan=id==='patrol_sedan';
  const badge=root.getObjectByName(navy?'Batch_Pearl_white_paint':'Batch_Deep_blue_enamel');
  if(!(badge instanceof T.Mesh))return;
  const g:T.BufferGeometry=badge.geometry,p=g.attributes.position;
  if(!p||p.count!==(navy?9065:van?958:id==='shqiponja_compact'?813:977))return;
  badge.updateWorldMatrix(true,false);
  const toPack=new T.Matrix4().copy(root.matrixWorld).invert().multiply(badge.matrixWorld);
  const toLocal=toPack.clone().invert(),v=new T.Vector3();
  for(let i=0;i<p.count;i++){
    v.fromBufferAttribute(p,i).applyMatrix4(toPack);
    const side=Math.sign(v.z);
    // Keep the small thickness of the raised strokes, including the back.
    if(van){
      if(v.x< -2.72||v.x> -2.42||v.y<1.24||v.y>1.38||Math.abs(Math.abs(v.z)-1.025)>.003)continue;
      v.y+=.08; // above the horizontal stripe
      v.z+=side*((side>0?.948:.963)-.11*(v.y-1.388)-1.025);
    }else{
      if(v.x< -1.73||v.x> -1.40||v.y<.93||v.y>1.02||Math.abs(Math.abs(v.z)-.87)>.003)continue;
      if(sedan)v.x+=.06; // clear the boot return
      const x=v.x+1.502;
      const skin=sedan?.835+.09*(v.x+1.66)-.55*(v.y-.97)
        :.715+(.28-.68*x)*x-.19*(v.y-.975)+(side>0?.004:.009);
      v.z+=side*(skin-.87);
    }
    v.applyMatrix4(toLocal);
    p.setXYZ(i,v.x,v.y,v.z);
  }
  p.needsUpdate=true;
  // Preserve the source bounds: they define the existing vehicle pivot.
}

export function finishCareerForceVehicle(root:T.Group,id:string){
  const van=id==='fnsh_armored_van'||id==='police_van';
  if(!van&&id!=='patrol_hatch'&&id!=='patrol_sedan'&&id!=='shqiponja_compact')return;
  fitNumbers(root,id,van);
  // Preserve the supplied UVs, maps, colours and response-light animation.
  // Dielectric windows and clear enamel pick up the existing city sky.
  root.traverse(o=>{
    if(!(o instanceof T.Mesh)||!(o.material instanceof T.MeshStandardMaterial))return;
    const m=o.material;
    if(m.name==='Smoked glass'){
      m.metalness=0;m.roughness=.19;
    }else if(m.name.startsWith('Baked police enamel')||m.name==='Deep blue enamel'||m.name==='Pearl white paint'){
      m.metalness=.14;m.roughness=.32;
    }else if(m.name==='Graphite'){
      m.metalness=.12;m.roughness=.51;
    }
  });
}
