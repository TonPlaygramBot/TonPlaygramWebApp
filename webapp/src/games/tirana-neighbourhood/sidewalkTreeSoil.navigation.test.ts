import {BufferGeometry,Float32BufferAttribute,Group,Mesh,MeshStandardMaterial} from 'three';
import {expect,it} from 'vitest';
import type {Road} from '../tirana-environment/roadSurfaceCore.mjs';
import {isTreeSoilPavement,minimumTreeSoilHalf,SidewalkTreeSoil,TREE_PAVER_COURSE,TREE_PAVER_FIT_VERSION,type TreePaverFitCache} from './sidewalkTreeSoil';
import {treeSoilIntersectsPark,treeSoilOnPairedMedian,makeTreeSoilVeto} from '../tiranastreets-november/treeSoilSites';

const slab=(a:number,b:number,c:number,d:number)=>{
 const g=new BufferGeometry(),points=[a,b,a,d,c,b,c,b,a,d,c,d];
 g.setAttribute('position',new Float32BufferAttribute(points.flatMap((v,i)=>i%2?[]:[v,.155+v*.003+points[i+1]*.001,points[i+1]]),3));
 return g;
};
const mount=(layer:SidewalkTreeSoil,id:string,group:Group,rect:[number,number,number,number])=>{
 const job=layer.collector(id),surface=slab(...rect);
 for(const _ of job.capture(surface,rect)){}
 layer.commit(id,group,job.fragments);surface.dispose();
};
const span=(m:Mesh,axis:0|2)=>{
 const p=m.geometry.getAttribute('position'),values=Array.from({length:p.count},(_,i)=>axis===0?p.getX(i):p.getZ(i));
 return Math.max(...values)-Math.min(...values);
};
const road={a:[0,0],b:[45,0],w:6.2,name:'fixture'} as Road;

it('distinguishes attached and explicitly paved sidewalks from other surface donors',()=>{
 expect(isTreeSoilPavement(road,true,16,false)).toBe(true);
 expect(isTreeSoilPavement({...road,walk:true,tags:{footway:'sidewalk',surface:'paving_stones'}},false,28,false)).toBe(true);
 expect(isTreeSoilPavement({...road,walk:true,tags:{footway:'sidewalk'}},false,16,false)).toBe(true);
 expect(isTreeSoilPavement(road,false,16,false)).toBe(false);
 const mapped={...road,tags:{'sidewalk':'right','sidewalk:right:surface':'paving_stones'}};
 expect(isTreeSoilPavement(mapped,false,28,false,true)).toBe(true);
 expect(isTreeSoilPavement(mapped,false,28,false,false)).toBe(false);
 expect(isTreeSoilPavement({...mapped,tags:{...mapped.tags,sidewalk:'separate'}},false,28,false,true)).toBe(false);
 expect(isTreeSoilPavement(road,true,29,true)).toBe(false);
 expect(isTreeSoilPavement({...road,walk:true,tags:{footway:'crossing'}},false,28,false)).toBe(false);
 expect(isTreeSoilPavement({...road,walk:true,tags:{footway:'sidewalk',surface:'dirt'}},false,20,false)).toBe(false);
 expect(isTreeSoilPavement({...road,walk:true,tags:{footway:'sidewalk',layer:'1'}},false,28,false)).toBe(false);
 expect(isTreeSoilPavement({...road,bridge:true},true,16,false)).toBe(false);
 expect(isTreeSoilPavement({...road,cycle:true},true,16,false)).toBe(false);
});
it('fits shrinking complete squares on three widths with unchanged donor Y',()=>{
 const widths=[1.44,1.19,.89],squares=[.98,.84,.56];
 widths.forEach((w,i)=>{
  const g=new Group(),layer=new SidewalkTreeSoil([{id:'inside',x:12,z:12+w/2},{id:'off',x:20,z:11.91}]);
  mount(layer,'0:0',g,[8,12,24,12+w]);const mesh=g.children[0] as Mesh;
  expect(layer.info('0:0')).toEqual({beds:1,rejected:{'pending-neighbour':0,'park-crossing-or-island':0,'no-whole-square':1,'no-visible-root-clearance':0,'adjacent-tree-clearance':0}});
  expect(span(mesh,0)).toBeCloseTo(squares[i],5);expect(span(mesh,2)).toBeCloseTo(squares[i],5);
  const p=mesh.geometry.getAttribute('position');
  for(let j=0;j<p.count;j++)expect(p.getY(j)).toBeCloseTo(.155+p.getX(j)*.003+p.getZ(j)*.001,5);
  expect(mesh.material).toHaveProperty('polygonOffset',true);
  layer.dispose();expect(g.children).toHaveLength(0);
 });
});
it('leaves root-width failures unpainted rather than rendering a hidden soil speck',()=>{
 expect(minimumTreeSoilHalf(5)).toBeCloseTo(.38075,5);
 const g=new Group(),layer=new SidewalkTreeSoil([{id:'mature',x:12,z:12.45,crown:5}]);
 mount(layer,'0:0',g,[8,12,24,12.9]);
 expect(layer.info('0:0')?.rejected['no-visible-root-clearance']).toBe(1);
 expect(g.children).toHaveLength(0);
 layer.dispose();
});
it('keeps one flush matching paver course around a soil core, with no joint or curb spill',()=>{
 const a=new Group(),layer=new SidewalkTreeSoil([{id:'one',x:12,z:12}]);
 layer.setRimMaterial(()=>new MeshStandardMaterial());
 mount(layer,'0:0',a,[8,11,24,13]);
 const soil=a.children.find(m=>m.userData.treeSoilCenters) as Mesh;
 const rim=a.children.find(m=>m.userData.treeSoilRim) as Mesh;
 expect(layer.coverage()).toEqual({centers:1,beds:1});
 expect(span(soil,0)).toBeCloseTo(.98,5);
 expect(span(rim,0)).toBeCloseTo(.98+2*TREE_PAVER_COURSE,5);
 expect(span(rim,2)).toBeCloseTo(.98+2*TREE_PAVER_COURSE,5);
 const p=rim.geometry.getAttribute('position'),v=rim.geometry.getAttribute('treeBrickUv');
 const donorUV=rim.geometry.getAttribute('uv');
 let rimArea=0;
 for(let j=0;j<p.count;j++){
  expect(p.getY(j)).toBeCloseTo(.155+p.getX(j)*.003+p.getZ(j)*.001,5);
  expect(v.getY(j)).toBeGreaterThanOrEqual(-1e-5);expect(v.getY(j)).toBeLessThanOrEqual(1.00001);
  expect(donorUV.getX(j)).toBeCloseTo(p.getX(j)/3,5);
  expect(Math.max(Math.abs(p.getX(j)-12),Math.abs(p.getZ(j)-12))).toBeGreaterThanOrEqual(.48999);
  if(j%3===0)rimArea+=Math.abs((p.getX(j+1)-p.getX(j))*(p.getZ(j+2)-p.getZ(j))-(p.getX(j+2)-p.getX(j))*(p.getZ(j+1)-p.getZ(j)))/2;
 }
 expect(rimArea).toBeCloseTo((.98+2*TREE_PAVER_COURSE)**2-.98**2,5);
 layer.dispose();expect(a.children.length).toBe(0);
});
it('matches both seam cells, deduplicates owners and restores the same mesh after eviction',()=>{
 const a=new Group(),b=new Group(),layer=new SidewalkTreeSoil([
  {id:'one',x:239.93,z:12.4},{id:'two',x:239.94,z:12.43},{id:'one',x:240.02,z:12.36},
 ]);
 const left:[number,number,number,number]=[238,11.7,240,13.2],right:[number,number,number,number]=[240,11.7,242,13.2];
 mount(layer,'0:0',a,left);expect(a.children.length).toBe(0);
 expect(layer.info('0:0')!.rejected['pending-neighbour']).toBe(1);
 mount(layer,'1:0',b,right);expect(a.children.length).toBe(1);expect(b.children.length).toBe(0);
 const mesh=a.children[0] as Mesh,before=Array.from(mesh.geometry.getAttribute('position').array);
 expect(mesh.userData.treeSoilBeds).toBe(1);expect(span(mesh,0)).toBeCloseTo(.98,4);expect(span(mesh,2)).toBeCloseTo(.98,4);
 layer.setVisible('1:0',false);expect(a.children.length).toBe(0);
 layer.setVisible('1:0',true);expect(a.children.length).toBe(1);
 layer.evict('1:0');expect(a.children.length).toBe(0);
 mount(layer,'1:0',b,right);expect(Array.from((a.children[0] as Mesh).geometry.getAttribute('position').array)).toEqual(before);
 layer.dispose();expect(a.children.length).toBe(0);expect(b.children.length).toBe(0);
});
it('rejects a crossing landscape edge, paired-lane median and explicit green-space tree',()=>{
 const veto=makeTreeSoilVeto();
 expect(veto({id:'known',x:7,z:7,zone:'kavaje-verified-median'},.49)).toBe(true);
 expect(treeSoilIntersectsPark([[.03,-1],[.06,-1],[.06,1],[.03,1]],0,0,.5)).toBe(true);
 expect(treeSoilIntersectsPark([[.6,-1],[.7,-1],[.7,1],[.6,1]],0,0,.5)).toBe(false);
 const north={...road,a:[0,-5],b:[45,-5],oneway:true} as Road,
  south={...road,a:[45,5],b:[0,5],oneway:true} as Road;
 expect(treeSoilOnPairedMedian([north,south],21,0)).toBe(true);
 expect(treeSoilOnPairedMedian([north,south],21,9)).toBe(false);
 const g=new Group(),layer=new SidewalkTreeSoil([{id:'park-edge',x:3,z:15}],()=>true);
 mount(layer,'0:0',g,[2,14,4,16]);
 expect(g.children.length).toBe(0);expect(layer.info('0:0')!.rejected['park-crossing-or-island']).toBe(1);
 layer.dispose();
});

it('fits a single-course bed rotated with a diagonal walk, without moving the tree',()=>{
 const a=new Group(),angle=.65,x=12,z=12;
 const layer=new SidewalkTreeSoil([{id:'diagonal',x,z}]);
 layer.setRimMaterial(()=>new MeshStandardMaterial());
 const donor=slab(-2,-.45,2,.45),p=donor.getAttribute('position'),c=Math.cos(angle),s=Math.sin(angle);
 for(let j=0;j<p.count;j++){
  const u=p.getX(j),v=p.getZ(j);
  p.setXYZ(j,x+u*c-v*s,p.getY(j),z+u*s+v*c);
 }
 const job=layer.collector('0:0');
 for(const _ of job.capture(donor,[9,9,15,15],angle)){}
 layer.commit('0:0',a,job.fragments);
 const found=a.children.find(m=>m.userData.treeSoilCenters)!.userData.treeSoilCenters[0];
 expect(found).toMatchObject({id:'diagonal',x,z,half:.28,offsetX:0,offsetZ:0});
 expect(found.angle).toBeCloseTo(angle,6);
 expect(a.children.filter(m=>m.userData.treeSoilRim)).toHaveLength(1);
 layer.dispose();donor.dispose();
});
it('can offset the square from a fixed broad trunk while preserving root clearance',()=>{
 const x=12,z=12,a=new Group(),layer=new SidewalkTreeSoil([{id:'offset',x,z,crown:5}]);
 mount(layer,'0:0',a,[9,z-.65,15,z+.53]);
 const found=a.children[0]!.userData.treeSoilCenters[0];
 expect(found).toMatchObject({id:'offset',x,z,half:.42,angle:0});
 expect(found.offsetZ).toBeLessThan(-.035);
 expect(found.half-Math.abs(found.offsetZ)).toBeGreaterThanOrEqual(minimumTreeSoilHalf(5)-1e-9);
 expect(found.offsetZ+found.outer).toBeLessThan(.53);
 layer.dispose();
});
it('keeps adjacent tree rims apart on the same wide sidewalk',()=>{
 const a=new Group(),layer=new SidewalkTreeSoil([{id:'one',x:12,z:12},{id:'two',x:13,z:12}]);
 mount(layer,'0:0',a,[9,11,15,13]);
 const [first,second]=a.children[0]!.userData.treeSoilCenters;
 expect(first.outer+second.outer).toBeLessThan(.99);
 expect(layer.coverage()).toEqual({centers:2,beds:2});
 layer.dispose();
});

it('reuses the verified footprint byte-for-byte through live owner eviction and re-entry',()=>{
 const seed={id:'one',x:12,z:12,crown:3};
 const reference=new SidewalkTreeSoil([seed]),a=new Group();
 reference.setRimMaterial(()=>new MeshStandardMaterial());
 mount(reference,'0:0',a,[8,11,24,13]);
 const {x,z,angle,half,offsetX,offsetZ}=a.children.find(n=>n.userData.treeSoilCenters)!.userData.treeSoilCenters[0];
 const cache:TreePaverFitCache={version:TREE_PAVER_FIT_VERSION,rows:[[seed.id,x,z,half,offsetX,offsetZ,angle]]};
 const b=new Group(),cached=new SidewalkTreeSoil([seed],()=>false,cache);
 cached.setRimMaterial(()=>new MeshStandardMaterial());
 const buffers=(g:Group)=>g.children.map(n=>{
  const mesh=n as Mesh;
  return Object.entries(mesh.geometry.attributes).map(([k,v])=>[k,Array.from(v.array)]);
 });
 mount(cached,'0:0',b,[8,11,24,13]);
 expect(buffers(b)).toEqual(buffers(a));
 cached.evict('0:0');expect(b.children).toHaveLength(0);
 mount(cached,'0:0',b,[8,11,24,13]);expect(buffers(b)).toEqual(buffers(a));
 cached.dispose();reference.dispose();
});
it('does not search or paint if the version, root, clearance, or current pavement no longer matches',()=>{
 const seed={id:'one',x:12,z:12,crown:4};
 const cache:TreePaverFitCache={version:TREE_PAVER_FIT_VERSION,rows:[[seed.id,12,12,.49,0,0,0]]};
 const attempts=[new SidewalkTreeSoil([seed],()=>false,{...cache,version:'unknown'}),
  new SidewalkTreeSoil([{...seed,x:12.02}],()=>false,cache),
  new SidewalkTreeSoil([{...seed,crown:9}],()=>false,cache),
  new SidewalkTreeSoil([seed],()=>false,cache)];
 for(const a of attempts){const g=new Group();mount(a,'0:0',g,[8,11.47,24,12.53]);expect(g.children).toHaveLength(0);a.dispose();}
 const kept=new SidewalkTreeSoil([seed],()=>false,cache),g=new Group();mount(kept,'0:0',g,[8,11,24,13]);expect(g.children).toHaveLength(1);
 kept.dispose();
});

it('recovers a previously missed quantized soil width without reducing the course or root clearance',()=>{
 const id='tight-audit',x=12,z=12,crown=4.8;
 const seed={id,x,z,crown},a=new Group(),b=new Group();
 const empty:TreePaverFitCache={version:TREE_PAVER_FIT_VERSION,rows:[]};
 const original=new SidewalkTreeSoil([seed]);
 const audit=new SidewalkTreeSoil([seed],()=>false,empty,()=>true);
 mount(original,'0:0',a,[8,11.48,24,12.52]);
 expect(a.children).toHaveLength(0);
 mount(audit,'0:0',b,[8,11.48,24,12.52]);
 const row=b.children[0]!.userData.treeSoilCenters[0];
 expect(row).toMatchObject({id,x,z,half:.369,offsetX:0,offsetZ:0});
 expect(row.outer-row.half).toBeCloseTo(TREE_PAVER_COURSE,7);
 expect(row.half).toBeGreaterThanOrEqual(minimumTreeSoilHalf(crown));
 expect(audit.recoveryInfo('0:0')).toEqual(expect.arrayContaining([expect.objectContaining({id,result:'recovered'})]));
 const production=new SidewalkTreeSoil([seed],()=>false,{...empty,rows:[[id,x,z,row.half,0,0,0]]}),g=new Group();
 mount(production,'0:0',g,[8,11.48,24,12.52]);
 expect(g.children[0]!.userData.treeSoilCenters[0]).toEqual(row);
 original.dispose();audit.dispose();production.dispose();
});
it('proves a no-fit when a full protected-edge disk crosses a genuine donor gap',()=>{
 const id='cut-audit',x=12,z=12,crown=4.8,a=new Group();
 const audit=new SidewalkTreeSoil([{id,x,z,crown}],()=>false,{version:TREE_PAVER_FIT_VERSION,rows:[]},()=>true);
 mount(audit,'0:0',a,[8,11.495,24,12.505]);
 expect(a.children).toHaveLength(0);
 const [why]=audit.recoveryInfo('0:0');
 expect(why).toEqual(expect.objectContaining({id,result:'proven-width',attempts:0}));
 expect(why.available).toBeCloseTo(.505,5);
 expect(why.requiredRadius).toBeCloseTo(minimumTreeSoilHalf(crown)+TREE_PAVER_COURSE,5);
 audit.dispose();
});

it('permits a larger core only on an actually wide donor during the opt-in audit',()=>{
 const id='broad-root',x=12,z=12,crown=8,seed={id,x,z,crown};
 const cache:TreePaverFitCache={version:TREE_PAVER_FIT_VERSION,rows:[]};
 const defaultScan=new SidewalkTreeSoil([seed],()=>false,cache,()=>true),baseline=new Group();
 mount(defaultScan,'0:0',baseline,[8,11.22,24,12.78]);
 expect(baseline.children).toHaveLength(0);
 expect(defaultScan.recoveryInfo('0:0')[0]?.result).toBe('proven-root');
 const wide=new SidewalkTreeSoil([seed],()=>false,cache,()=>'wide'),proof=new Group();
 mount(wide,'0:0',proof,[8,11.22,24,12.78]);
 const p=proof.children[0]?.userData.treeSoilCenters[0];
 expect(p).toMatchObject({id,x,z,half:.568,offsetX:0,offsetZ:0});
 expect(p.outer-p.half).toBeCloseTo(TREE_PAVER_COURSE,7);
 wide.dispose();defaultScan.dispose();
});
