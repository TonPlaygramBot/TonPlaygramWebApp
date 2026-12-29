import {BufferAttribute,BufferGeometry,Matrix4,Mesh,Vector3} from 'three';

type Panel={original:BufferGeometry;copy:BufferGeometry;vehicle:string};
const maxVertices=48000;
// Impact-only copy-on-write. No changes to the GLB cache, another instance,
// tyres, skinning, or collision geometry. Keep a bounded set of active panels.
export class PanelDents {
  private panels=new Map<Mesh,Panel>();
  release(mesh:Mesh,p:Panel){
    if(mesh.geometry===p.copy)mesh.geometry=p.original;
    p.copy.dispose();
    this.panels.delete(mesh);
  }
  clean(find:(id:string)=>unknown){
    for(const [mesh,p] of this.panels){
      const root=find(p.vehicle);
      let node:Mesh['parent']=mesh;
      while(node&&node!==root)node=node.parent;
      if(!node||mesh.geometry!==p.copy)this.release(mesh,p);
    }
  }
  clear(){for(const [mesh,p] of this.panels)this.release(mesh,p);}
  dent(mesh:Mesh,vehicle:string,point:Vector3,normal:Vector3,depth:number){
    if(!(depth>0&&depth<=.2)||!mesh.matrixWorld.determinant()||'isInstancedMesh' in mesh)return false;
    const g=mesh.geometry, source=g.getAttribute('position');
    if(!(source instanceof BufferAttribute)||!(source.array instanceof Float32Array)||source.count>maxVertices||g.morphAttributes.position?.length)return false;
    let panel=this.panels.get(mesh);
    if(!panel&&this.panels.size>=6)return false;
    const toLocal=new Matrix4().copy(mesh.matrixWorld).invert();
    const q=new Vector3(),radius=.36+depth*1.7;
    const base=(panel?.original??g).getAttribute('position');
    let changed=false;
    for(let i=0;i<source.count;i++){
      q.fromBufferAttribute(source,i).applyMatrix4(mesh.matrixWorld).sub(point);
      const axial=q.dot(normal);
      if(Math.abs(axial)>.26)continue;
      const radial=(q.lengthSq()-axial*axial)/(radius*radius);
      if(radial>=1)continue;
      // Smooth at the edge. Compute in metres even for a scaled, rotated parent.
      const pressure=depth*(1-radial)**2*(1-(axial/.26)**2);
      q.add(point).addScaledVector(normal,-pressure);
      if(q.distanceToSquared(rest.fromBufferAttribute(base,i).applyMatrix4(mesh.matrixWorld))>.21**2)continue;
      if(!panel){
        panel={original:g,copy:g.clone(),vehicle};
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
