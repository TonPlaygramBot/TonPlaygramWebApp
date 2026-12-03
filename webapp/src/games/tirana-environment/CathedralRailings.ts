import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {groundHeight} from '../tirana-east/terrainCore.mjs';
import {clearRoadSegment} from '../tiranastreets/shared/streetSafety.mjs';
import {ribbonExclusion} from '../tirana-street-detail/roadDetailCore.mjs';
import type {StreetDetailOptions} from '../tirana-street-detail/StreetDetailLayer';
import {
  CATHEDRAL_RAIL_RUNS, splitCathedralRailRun, type CathedralPanel, type CathedralRun
} from './cathedralRailingLayout.mjs';

type Site = {run: CathedralRun; panels: CathedralPanel[]; object?: T.Group};

function panelGeometry(panel: CathedralPanel, origin: [number,number], metal:T.BufferGeometry[], bases:T.BufferGeometry[],posts:Set<string>) {
  const {width:w,profile,start,end,center:[x,z]} = panel;
  const raised = profile !== 'scroll', base = raised ? .22 : .06;
  const height = profile === 'gold-picket' ? 1.23 : .86;
  const yaw = Math.atan2(start[1]-end[1],end[0]-start[0]);
  const y = groundHeight(x,z);
  const toSite = (g:T.BufferGeometry) => g.rotateY(yaw).translate(x-origin[0], y, z-origin[1]);
  const box=(into:T.BufferGeometry[],px:number,py:number,width:number,h:number,d:number)=>{
    into.push(toSite(new T.BoxGeometry(width,h,d).translate(px,py,0)));
  };
  if(raised)box(bases,0,base/2,w,base,.4);
  const top = base+height, lower = base+.10;
  for(const [point,px] of [[start,-w/2],[end,w/2]] as const){
    const key=point.join(',');
    if(!posts.has(key)){posts.add(key);box(metal,px,(top+base)/2,.055,top-base,.055);}
  }
  box(metal,0,lower,w,.036,.045);
  box(metal,0,top-(profile==='gold-picket'?.12:0),w,.040,.045);
  if(profile==='scroll'){
    // Original interlaced arc motif, without reusing Street View imagery.
    for(const s of [-1,1]){
      const curve=new T.QuadraticBezierCurve3(
        new T.Vector3(s*(w*.46),top-.08,0),
        new T.Vector3(s*(w*.08),top-.04,0),
        new T.Vector3(-s*(w*.38),lower+.05,0));
      metal.push(toSite(new T.TubeGeometry(curve,7,.012,4,false)));
    }
    for(const s of [-1,1]){
      const curve=new T.QuadraticBezierCurve3(
        new T.Vector3(s*w*.44,lower+.03,0),
        new T.Vector3(s*w*.21,top-.05,0),
        new T.Vector3(-s*w*.03,top-.07,0));
      metal.push(toSite(new T.TubeGeometry(curve,6,.012,4,false)));
    }
  }else{
    const n=Math.ceil(w/.16);
    for(let i=1;i<n;i++){
      const px=(i/n-.5)*w;
      box(metal,px,base+height/2,.019,height-.03,.019);
      if(profile==='gold-picket'){
        metal.push(toSite(new T.ConeGeometry(.026,.092,4).translate(px,top+.015,0)));
      }
    }
  }
}

function railBatch(root:T.Group,parts:T.BufferGeometry[],material:T.MeshStandardMaterial) {
  const geometry=mergeGeometries(parts);
  for(const part of parts)part.dispose();
  if(geometry){
    const mesh=new T.Mesh(geometry,material);mesh.receiveShadow=true;root.add(mesh);
  }else material.dispose();
}

function makeRun({run,panels}:Site) {
  const root=new T.Group(), metal:T.BufferGeometry[]=[], base:T.BufferGeometry[]=[];
  const posts=new Set<string>();
  for(const panel of panels)panelGeometry(panel,run.a,metal,base,posts);
  const gold=run.profile==='gold-picket';
  railBatch(root,metal,new T.MeshStandardMaterial({color:gold?0x83704d:0x242929,roughness:.69,metalness:.42}));
  if(base.length)railBatch(root,base,new T.MeshStandardMaterial({color:gold?0xb18b57:0xc4b395,roughness:.84}));
  root.name=run.id;
  root.position.set(run.a[0],0,run.a[1]);
  return root;
}

/** Decorative frontage only. Existing road, pedestrian and collision data are unchanged. */
export class CathedralRailings {
  readonly group=new T.Group();
  private sites:Site[];
  constructor(options:StreetDetailOptions={}){
    const exclude=options.track?ribbonExclusion(options.track):undefined;
    this.sites=CATHEDRAL_RAIL_RUNS.map(run=>({run,panels:splitCathedralRailRun(run,exclude,clearRoadSegment)}))
      .filter(site=>site.panels.length);
    this.group.name='Tirana:verified-cathedral-railings';
  }
  update(viewer:{x:number;z:number},battery=false){
    for(const site of this.sites){
      const [x,z]=site.run.a;
      const near=Math.hypot(x-viewer.x,z-viewer.z)<(battery?110:175);
      if(near&&!site.object){site.object=makeRun(site);this.group.add(site.object);}
      if(site.object)site.object.visible=near;
    }
  }
  dispose(){
    this.group.traverse(object=>{
      if(object instanceof T.Mesh){object.geometry.dispose();(object.material as T.Material).dispose();}
    });
    this.group.clear();this.group.removeFromParent();this.sites=[];
  }
}
