import {assemblyCornice} from './AssemblyCornice';
import {parliamentPalms} from './ParliamentPalms';
import * as T from 'three';
import {FontLoader} from 'three/examples/jsm/loaders/FontLoader.js';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import TYPEFACE from './institutionTypeface.json';
import DATA from '../tirana-landmark-rebuild/parliament-entry.mjs';
import {blenderGroup} from '../tirana-landmark-rebuild/geometry';
import {eagleSilhouette} from './EagleSilhouette';
import type {FacadeEdge} from './sourceCore.mjs';
import {disposeWeaponResources} from '../tiranastreets/weaponModelResources';

const inscription='KUVENDI I REPUBLIKËS SË SHQIPËRISË';

// city-parliament.jpg shows a vertical red shield. The blue oval of
// the institutional logo depicts the entire building, including the
// shield itself. Model the actual relief with a pale rim and raised eagle.
function assemblyInsignia(){
  const parts:T.BufferGeometry[]=[];
  const add=(g:T.BufferGeometry,color:number)=>{
    if(g.index){
      const source=g;
      g=source.toNonIndexed();source.dispose();
    }
    const c=new T.Color(color),n=g.getAttribute('position').count;
    const tint=new T.BufferAttribute(new Float32Array(n*3),3);
    for(let i=0;i<n;i++)tint.setXYZ(i,c.r,c.g,c.b);
    g.setAttribute('color',tint);
    parts.push(g);
  };
  function shield(inset:number,z:number,color:number){
    const w=1.19-inset,top=11.17-inset,base=7.72+inset,s=new T.Shape();
    s.moveTo(-w,top);s.lineTo(w,top);s.lineTo(w,base+.84);
    s.quadraticCurveTo(w,base+.18,0,base);s.quadraticCurveTo(-w,base+.18,-w,base+.84);
    s.closePath();
    add(new T.ExtrudeGeometry(s,{depth:.105,bevelEnabled:false,curveSegments:6}).translate(0,0,z),color);
  }
  add(new T.BoxGeometry(5.75,4.54,.108).translate(0,9.44,.312),0xd4d5c7);
  shield(0,.37,0xe3c381);shield(.072,.472,0xbd1c28);
  add(eagleSilhouette(1.84,2.02,.071).translate(0,9.38,.575),0x211f2a);
  add(new T.BoxGeometry(20.94,.638,.086).translate(0,12.27,.404),0x849198);
  const font=new FontLoader().parse(TYPEFACE);
  const text=new T.ExtrudeGeometry(font.generateShapes(inscription,1),{depth:.093,bevelEnabled:false,curveSegments:2});
  text.computeBoundingBox();
  const size=text.boundingBox!.getSize(new T.Vector3());
  add(text.center().scale(17.46/size.x,.504/size.y,1).translate(0,12.27,.489),0xe9c990);
  const geometry=mergeGeometries(parts,false)!;
  parts.forEach(g=>g.dispose());
  const mesh=new T.Mesh(geometry,new T.MeshStandardMaterial({vertexColors:true,roughness:.62}));
  mesh.name=inscription;mesh.castShadow=mesh.receiveShadow=true;
  return mesh;
}

export class ParliamentEntrance {
  readonly group=blenderGroup(DATA);
  constructor(front:FacadeEdge, careerDetail=false){
    this.group.name='Kuvendi: public plenary entrance';
    this.group.add(parliamentPalms(careerDetail),assemblyCornice(),assemblyInsignia());
    this.group.position.set((front.a[0]+front.b[0])/2+front.nx*.1,0,(front.a[1]+front.b[1])/2+front.nz*.1);
    this.group.rotation.y=Math.atan2(front.nx,front.nz);this.group.scale.x=Math.min(1,front.length/23);
  }
  dispose(){this.group.removeFromParent();disposeWeaponResources([this.group]);this.group.clear();}
}
