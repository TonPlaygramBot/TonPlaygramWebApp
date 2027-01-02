import * as T from 'three';
import {abdiMinistry} from './AbdiMinistry';
import {TORRE_DRIN_ID,torreDrinFront} from './TorreDrinFront';
import {officeFront} from './AbdiOffices';
import {SARAJET_ID,sarajetFront} from './SarajetFront';

type Shell={id:string;p:number[][];h:number;name?:string;neighbourhood?:boolean;special?:string};
type Builder=(b:Shell)=>T.Group|undefined;
const builders=new Map<string,Builder>([
  ['459085867',abdiMinistry],[TORRE_DRIN_ID,torreDrinFront],[SARAJET_ID,sarajetFront],
  ['469424837',officeFront],['469424838',officeFront],['404972895',officeFront],
  ['404972898',officeFront],['459085874',officeFront],
]);
type Entry={shell:Shell;build:Builder;x:number;z:number;distance:number;root?:T.Group;invalid?:boolean};

// These are details fitted to ordinary street walls, not replacement
// shells. The existing city always owns the windows, roof and collision.
export class AbdiToptaniFronts {
  private entries=new Map<string,Entry>();
  constructor(private readonly parent:T.Group){}
  register(shell:Shell){
    const build=builders.get(shell.id);
    if(!build||shell.special||shell.neighbourhood||this.entries.has(shell.id)||!shell.p.length)return;
    let x=0,z=0;
    for(const v of shell.p){x+=v[0];z+=v[1];}
    this.entries.set(shell.id,{build,shell,x:x/shell.p.length,z:z/shell.p.length,distance:Infinity});
  }
  update(view:{x:number;z:number},battery:boolean){
    const far=battery?110:184;
    let next:Entry|undefined;
    for(const item of this.entries.values()){
      if(item.invalid)continue;
      const d=item.distance=(view.x-item.x)**2+(view.z-item.z)**2;
      if(item.root){
        if(d>(far+72)**2)this.release(item);
        else item.root.visible=d<far*far;
      }else if(d<(far+28)**2 && (!next || d<next.distance))next=item;
    }
    // Spread setup over frames on first entering from either end.
    if(!next)return;
    const root=next.build(next.shell);
    if(!root){next.invalid=true;return;}
    root.visible=next.distance<far*far;
    root.userData.abdiToptaniWay=next.shell.id;
    this.parent.add(root);
    next.root=root;
  }
  private release(item:Entry){
    const root=item.root;
    if(!root)return;
    root.removeFromParent();
    const materials=new Set<T.Material>(),geometries=new Set<T.BufferGeometry>();
    root.traverse(o=>{
      if(!(o instanceof T.Mesh))return;
      if(o instanceof T.InstancedMesh)o.dispose();
      geometries.add(o.geometry);
      for(const m of Array.isArray(o.material)?o.material:[o.material])materials.add(m);
    });
    for(const g of geometries)g.dispose();
    for(const m of materials)m.dispose();
    item.root=undefined;
  }
  dispose(){
    for(const item of this.entries.values())this.release(item);
    this.entries.clear();
  }
}
