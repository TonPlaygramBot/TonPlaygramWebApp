import {BufferAttribute,BufferGeometry,Matrix4,Mesh,Vector3} from 'three';

type Panel={original:BufferGeometry;copy:BufferGeometry;vehicle:string};
const maxVertices=48000;

// GLTFLoader can expose positions and normals as interleaved or quantized
// accessors. Resolve just those channels on the first actual deformation.
// Reads through getXYZ respect normalized integer ranges and byte strides.
function editableCopy(source:BufferGeometry){
  const copy=source.clone();
  for(const key of ['position','normal']){
    const channel=source.getAttribute(key);
    if(!channel || (channel instanceof BufferAttribute && channel.array instanceof Float32Array))continue;
    const floats=new BufferAttribute(new Float32Array(channel.count*3),3);
    for(let i=0;i<channel.count;i++)floats.setXYZ(i,channel.getX(i),channel.getY(i),channel.getZ(i));
    copy.setAttribute(key,floats);
  }
  return copy;
}
// Impact-only copy-on-write. No changes to the GLB cache, another instance,
// tyres, skinning, or collision geometry. Keep a bounded set of active panels.
export class PanelDents {
  private panels=new Map<Mesh,Panel>();
  release(mesh:Mesh,p:Panel){
    if(mesh.geometry===p.copy)mesh.geometry=p.original;
    p.copy.dispose();
    this.panels.delete(mesh);
  }
  clean(find:(id:string)=>unknown,onRelease?:(mesh:Mesh)=>void){
    for(const [mesh,p] of this.panels){
      const root=find(p.vehicle);
      let node:Mesh['parent']=mesh;
      while(node&&node!==root)node=node.parent;
      if(!node || mesh.geometry!==p.copy){
        this.release(mesh,p);
        onRelease?.(mesh);
      }
    }
  }
  clear(){for(const [mesh,p] of this.panels)this.release(mesh,p);}
  dent(mesh:Mesh,vehicle:string,point:Vector3,normal:Vector3,depth:number){
    if(!(depth>0&&depth<=.28)||!mesh.matrixWorld.determinant()||
       'isInstancedMesh' in mesh||'isSkinnedMesh' in mesh)return false;
    const g=mesh.geometry, source=g.getAttribute('position');
    if(!source || source.itemSize!==3 || source.count>maxVertices || g.morphAttributes.position?.length)return false;
    let panel=this.panels.get(mesh);
    if(!panel&&this.panels.size>=6)return false;
    const toLocal=new Matrix4().copy(mesh.matrixWorld).invert();
    const q=new Vector3(),radius=.36+depth*1.7;
    const buckle=Math.max(0,Math.min(1,(depth-.065)/.15));
    const base=(panel?.original??g).getAttribute('position');
    let changed=false;
    for(let i=0;i<source.count;i++){
      q.fromBufferAttribute(source,i).applyMatrix4(mesh.matrixWorld).sub(point);
      const axial=q.dot(normal);
      if(Math.abs(axial)>.26)continue;
      const radial=(q.lengthSq()-axial*axial)/(radius*radius);
      if(radial>=1)continue;
      // Smooth at the edge. Compute in metres even for a scaled, rotated parent.
      // A hard crush folds the sheet across the direction of pressure.
      // Retain full depth at contact and a smooth falloff at the perimeter.
      const crease=q.y-axial*normal.y+.18*(q.x*normal.z-q.z*normal.x);
      const fold=buckle ? 1-.34*buckle*Math.sin(12*crease)**2 : 1;
      const pressure=depth*fold*(1-radial)**2*(1-(axial/.26)**2);
      q.add(point).addScaledVector(normal,-pressure);
      // Cap accumulated displacement continuously. Skipping the vertices
      // over budget would keep the centre proud of the surrounding metal.
      rest.fromBufferAttribute(base,i).applyMatrix4(mesh.matrixWorld);
      const offset=q.distanceToSquared(rest);
      if(offset>.29**2)q.lerp(rest,1-.29/Math.sqrt(offset));
      if(!panel){
        panel={original:g,copy:editableCopy(g),vehicle};
        this.panels.set(mesh,panel);
        mesh.geometry=panel.copy;
      }
      q.applyMatrix4(toLocal);
      panel.copy.getAttribute('position').setXYZ(i,q.x,q.y,q.z);
      changed=true;
    }
    if(!changed||!panel)return false;
    const copy=panel.copy;
    copy.getAttribute('position').needsUpdate=true;
    copy.computeVertexNormals();
    // Keep authored smoothing on the rest of a GLB that packs several
    // panels into a single draw. Include any earlier dents on this instance.
    const position=copy.getAttribute('position'),normals=copy.getAttribute('normal');
    const original=panel.original.getAttribute('normal');
    if(original)for(let i=0;i<source.count;i++){
      if(position.getX(i)===base.getX(i)&&position.getY(i)===base.getY(i)&&position.getZ(i)===base.getZ(i))
        normals.setXYZ(i,original.getX(i),original.getY(i),original.getZ(i));
    }
    copy.computeBoundingBox();copy.computeBoundingSphere();
    return true;
  }
}
const rest=new Vector3();
