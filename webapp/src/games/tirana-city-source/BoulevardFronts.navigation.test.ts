// @vitest-environment jsdom
import * as T from 'three';
import {it,expect,vi} from 'vitest';
import {WORLD} from '../tiranastreets/shared/world.mjs';
import {facadeEdges} from './sourceCore.mjs';
import {BUSINESS_SIGNS} from './businessSignRegistry.mjs';
import {ROGNER_RED} from './RognerRoof';
import {automaticBusinessPanel,exteriorFrontage} from './entranceCore.mjs';
import {ReferenceFacades} from './ReferenceFacades';
import {BASHKIA_BRASS,BASHKIA_DECORATIVE_IRON} from './BashkiaFront';
import {landmarkBuildings} from './landmarkCatalog.mjs';

it('aligns the limestone frieze, curved hotel windows and assembly pediment to the retained buildings',()=>{
  const ids=new Set(['384505310','256162012','249185545']);
  const buildings=landmarkBuildings(WORLD).filter(b=>ids.has(b.id));
  const before=JSON.stringify(buildings);
  const edges=(id:string)=>facadeEdges(buildings.find(b=>b.id===id)!.p);
  const layer=new ReferenceFacades(WORLD,ids);
  try{
    const count=(id:string,predicate:(x:number,y:number,z:number)=>boolean)=>{
      const site=layer.group.children.find(p=>p.userData.osmWay===id)!;
      let n=0;
      site.traverse(o=>{
        if(!(o instanceof T.Mesh))return;
        const p=o.geometry.getAttribute('position');
        for(let i=0;i<p.count;i++){
          const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
          if(!Number.isFinite(x+y+z))throw Error('Invalid facade vertex on '+id);
          if(predicate(x,y,z))n++;
        }
      });
      return n;
    };
    const prime=exteriorFrontage(edges('384505310'))!;
    const panel=prime.length*.70+11;
    const relief=count('384505310',(x,y,z)=>{
      const dx=x-prime.a[0],dz=z-prime.a[1];
      return y>6.8 && y<14.2 && Math.abs(dx*prime.ux+dz*prime.uz-panel)<2.85 &&
        dx*prime.nx+dz*prime.nz>.548;
    });
    expect(relief).toBeGreaterThan(500);
    const joints=count('384505310',(x,y,z)=>{
      const dx=x-prime.a[0],dz=z-prime.a[1];
      const depth=dx*prime.nx+dz*prime.nz;
      return y<14.4 && depth>.012 && depth<.015;
    });
    expect(joints).toBeGreaterThan(1900);

    const canopy=count('384505310',(x,y,z)=>{
      const dx=x-prime.a[0],dz=z-prime.a[1];
      return y>4.9 && y<5.8 && dx*prime.nx+dz*prime.nz>4.4;
    });
    expect(canopy).toBeGreaterThan(140);
    // The actual projecting corner, between five short segments of the
    // north-west arc, is well north of the widest part of the crescent.
    const panes=count('249185545',(x,y,z)=>y>4.4 && y<15.1 &&
      Math.abs(Math.hypot(x-177.63,z-723.96)-2.205)<.0002);
    expect(panes).toBeGreaterThan(500);
    const arms=layer.group.getObjectByName('KUVENDI I REPUBLIKËS SË SHQIPËRISË') as T.Mesh;
    const colors=arms.geometry.getAttribute('color'),vertices=arms.geometry.getAttribute('position');
    const shield=new T.Box3(),letters=new T.Box3();
    for(let i=0;i<vertices.count;i++){
      const v=new T.Vector3().fromBufferAttribute(vertices,i);
      if(colors.getX(i)>.35&&colors.getY(i)<.04)shield.expandByPoint(v);
      if(v.y>12 && colors.getX(i)>.7)letters.expandByPoint(v);
    }
    expect(shield.min.y).toBeGreaterThan(7.6);
    expect(shield.max.y-shield.min.y).toBeGreaterThan(3);
    expect(shield.max.x-shield.min.x).toBeLessThan(2.5);
    expect(letters.max.x-letters.min.x).toBeCloseTo(17.46,2);
    expect(letters.max.z-letters.min.z).toBeGreaterThan(.08);
    const cornice=layer.group.getObjectByName('Kuvendi · pediment and window surrounds') as T.Mesh;
    const entrance=cornice.parent!;
    expect(entrance.name).toBe('Kuvendi: public plenary entrance');
    // The doorway is the original OSM node between two collinear edges.
    // The full Blender group faces the driveway, including the one shield.
    const marker=buildings.find(b=>b.id==='256162012')!.p.find(([x,z])=>x===376.93&&z===162.5)!;
    const normal=entrance.getWorldDirection(new T.Vector3());
    const driveway=new T.Vector3(382.97-marker[0],0,160.22-marker[1]).normalize();
    expect(normal.dot(driveway)).toBeGreaterThan(.999);
    expect(entrance.position.x-normal.x*.1).toBeCloseTo(marker[0],3);
    expect(entrance.position.z-normal.z*.1).toBeCloseTo(marker[1],3);
    expect(entrance.scale.x*23).toBeCloseTo(15.15,1);
    expect(arms.parent).toBe(entrance);
    expect(layer.group.getObjectsByProperty('name',entrance.name)).toHaveLength(1);
    expect(layer.group.getObjectsByProperty('name',arms.name)).toHaveLength(1);
    // The merged automatic windows are in city space. Neither half of
    // the entrance wall should contribute generic panes behind the door.
    expect(count('256162012',(x,y,z)=>{
      const dx=x-marker[0],dz=z-marker[1],depth=dx*normal.x+dz*normal.z;
      return y>1&&y<9&&Math.abs(dx*normal.z-dz*normal.x)<6&&depth>.1&&depth<.55;
    })).toBe(0);
    cornice.geometry.computeBoundingBox();
    const box=cornice.geometry.boundingBox!;
    expect(box.max.y).toBeGreaterThan(14);
    expect(box.max.z).toBeLessThan(1);
    expect(box.max.x-box.min.x).toBeLessThan(23.47);
    expect(cornice.geometry.index!.count/3).toBeLessThan(1900);
    const timber=cornice.geometry.attributes.position;
    let inlays=0;
    for(let i=0;i<timber.count;i++)if(timber.getZ(i)>.84&&timber.getY(i)<6.3)inlays++;
    expect(inlays).toBeGreaterThan(130);
    const dispose=vi.spyOn(cornice.geometry,'dispose');
    layer.dispose();layer.dispose();
    expect(dispose).toHaveBeenCalledOnce();
    expect(JSON.stringify(buildings)).toBe(before);
  }finally{
    layer.dispose();
  }
});

it('keeps Bashkia’s curved portal separate from the ten shuttered bays and batches the full shell',()=>{
  const source=WORLD.buildings.find(b=>b.id==='175108137')!;
  const before=JSON.stringify(source);
  const front=facadeEdges(source.p).sort((a,b)=>b.length-a.length)[0];
  expect(front.nx).toBeLessThan(-.96);
  const layer=new ReferenceFacades(WORLD,new Set([source.id]));
  try{
    const building=layer.group.children.find(g=>g.userData.osmWay===source.id)!;
    const bays=new Set<number>(),ornaments=new Set<number>();
    let triangles=0,calls=0,corner=0;
    building.traverse(child=>{
      if(!(child instanceof T.Mesh))return;
      calls++;
      const {position,normal}=child.geometry.attributes;
      expect(position.count).toBe(normal.count);
      triangles+=position.count/3;
      const color=child.material.color.getHex();
      for(let i=0;i<position.count;i++){
        const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
        if(!Number.isFinite(x+y+z)||y<-.001||y>source.h+.001)throw Error('Vertex outside the mapped City Hall height');
        const outward=(x-front.x)*front.nx+(z-front.z)*front.nz;
        const distance=(x-front.a[0])*front.ux+(z-front.a[1])*front.uz;
        if(color===0xb79043 && y<4 && Math.hypot(x-39.1,z+12.8)<2)corner++;
        if(distance<0||distance>front.length||outward<.1||outward>.46)continue;
        if(color===0xb79043&&y>7.8)ornaments.add(Math.round(10*distance/front.length));
        if(color===0x536945&&y>1.75&&y<4.02)bays.add(Math.floor(10*distance/front.length));
      }
    });
    // The projecting plinth used to clip the right door leaf where two
    // arcs meet. Both leaves should be visible at the plinth’s height.
    building.updateMatrixWorld(true);
    const view=new T.Vector3(.679,0,.736).normalize();
    for(const side of [-1,1]){
      const eye=new T.Vector3(39.1-side*.68*view.z,1.58,-12.8+side*.68*view.x)
        .addScaledVector(view,-3);
      const first=new T.Raycaster(eye,view).intersectObject(building,true)[0];
      expect([BASHKIA_DECORATIVE_IRON,0x826555]).toContain((first.object as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>).material.color.getHex());
    }
    expect(bays.size).toBe(10);
    expect(ornaments.size).toBe(9);
    expect(corner).toBeGreaterThan(240);
    // One dedicated matte iron batch, with no additional triangles.
    expect(calls).toBeLessThanOrEqual(9);
    expect(triangles).toBeLessThan(10000);
    expect(JSON.stringify(source)).toBe(before);
  }finally{layer.dispose();}
});


it('separates the two roof words and the mapped lobby canopy, keeping a clear view of the glazed entrance',()=>{
  const ids=new Set(['249185545','692292410']);
  const hotel=WORLD.buildings.find(b=>b.id==='249185545')!;
  const canopy=WORLD.buildings.find(b=>b.id==='692292410')!;
  const before=JSON.stringify([hotel,canopy]);
  const layer=new ReferenceFacades(WORLD,ids);
  try{
    layer.group.updateMatrixWorld(true);
    const group=(id:string)=>layer.group.children.find(g=>g.userData.osmWay===id)!;
    const letters=(id:string)=>(group(id).children.find(o=>o instanceof T.Mesh&&o.material.color.getHex()===ROGNER_RED) as T.Mesh).geometry.getAttribute('position');
    const roof=letters(hotel.id),entry=letters(canopy.id);
    const words=[new T.Box3(),new T.Box3()];
    for(let i=0;i<roof.count;i++){
      const p=new T.Vector3().fromBufferAttribute(roof,i);
      words[Number(p.z>724)].expandByPoint(p);
    }
    for(const word of words){
      expect(word.min.y).toBeGreaterThan(hotel.h);
      expect(word.max.y-word.min.y).toBeGreaterThan(1);
    }
    expect(words[0].max.z).toBeLessThan(722.4);
    expect(words[1].min.z).toBeGreaterThan(725);
    const front=facadeEdges(canopy.p).find(e=>e.nx<-.95 && e.length>7)!;
    const mounted=new T.Box3().setFromBufferAttribute(entry as T.BufferAttribute);
    expect(mounted.min.y).toBeGreaterThan(4.15);
    expect(mounted.max.y).toBeLessThan(5);
    expect(new T.Box3().setFromObject(group(canopy.id)).max.y).toBeLessThan(5);
    const eye=new T.Vector3(front.x+front.nx*4,1.55,front.z+front.nz*4);
    const view=new T.Vector3(-front.nx,0,-front.nz);
    const ray=new T.Raycaster(eye,view);
    expect(ray.intersectObject(group(canopy.id),true)).toHaveLength(0);
    const hit=ray.intersectObject(group(hotel.id),true)[0];
    expect(hit.distance).toBeGreaterThan(8);
    expect(hit.distance).toBeLessThan(11);
    const panels=BUSINESS_SIGNS.filter(site=>!automaticBusinessPanel(site));
    expect(panels).toHaveLength(5);
    expect(panels.every(s=>s.name==='Rogner Hotel')).toBe(true);
    expect(JSON.stringify([hotel,canopy])).toBe(before);
  }finally{layer.dispose();}
});

it('seats the west windows behind the shutters and reuses the civic sky in Career only',()=>{
  const id='175108137',ids=new Set([id]);
  const source=WORLD.buildings.find(b=>b.id===id)!;
  const front=facadeEdges(source.p).sort((a,b)=>b.length-a.length)[0];
  const weather={value:new T.Vector2()};
  const standard=new ReferenceFacades(WORLD,ids,{civicWeather:weather});
  const career=new ReferenceFacades(WORLD,ids,{careerDetail:true,civicWeather:weather});
  const parts=(layer:ReferenceFacades)=>layer.group.children[0].children as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>[];
  try {
    const meshes=parts(career),stock=parts(standard);
    expect(meshes.length).toBe(stock.length);
    const count=(layer:typeof meshes)=>layer.reduce((sum,m)=>sum+m.geometry.attributes.position.count/3,0);
    expect(count(meshes)).toBeLessThan(count(stock));
    expect(meshes.some(m=>m.material.name==='Career:brick'&&m.material.bumpMap)).toBe(true);
    const name='Tirana:civic:recessed-glass';
    expect(stock.some(m=>m.material.name===name)).toBe(false);
    const pane=meshes.find(m=>m.material.name===name)!;
    const uv=pane.geometry.attributes.uv.array;
    expect(uv.length).toBeGreaterThan(28*12);
    for(let i=0;i<uv.length;i+=12)
      expect([...uv.slice(i,i+12)]).toEqual([0,0,1,0,1,1,1,1,0,1,0,0]);
    const louvre=meshes.find(m=>m.material.color.getHex()===0x536945)!;
    const painted=meshes.filter(m=>m.material.vertexColors);
    expect(painted).toHaveLength(2);
    for(const part of painted){
      const {position,uv,color}=part.geometry.attributes;
      expect(color.array).toBeInstanceOf(Uint8Array);
      expect(color.normalized).toBe(true);
      expect(color.count).toBe(position.count);
      expect(uv).toBeUndefined();
      expect(stock.find(m=>m.material.color.equals(part.material.color))!.material.vertexColors).toBe(false);
    }
    const {normal:blades,color:tint}=louvre.geometry.attributes;
    let angled=0;
    for(let i=0;i<blades.count;i+=6){
      if(blades.getY(i)<=.2 || blades.getY(i)>=.8)continue;
      // Lower edge exposed, upper edge shaded. The two triangles meet
      // without a lighting seam at either end of the diagonal.
      const light=tint.getY(i),dark=tint.getY(i+2);
      if(light<=dark || light!==tint.getY(i+5) || dark!==tint.getY(i+3))throw Error('Blade edge mismatch');
      angled++;
    }
    expect(angled).toBeGreaterThan(500);
    const brass=(group:typeof meshes)=>group.find(m=>m.material.color.getHex()===BASHKIA_BRASS)!;
    expect(brass(meshes).material.metalness).toBeGreaterThan(brass(stock).material.metalness);
    // Four of the existing black fan sectors per door rosette turn brass.
    const brassTriangles=(group:typeof meshes)=>brass(group).geometry.attributes.position.count/3;
    expect(brassTriangles(meshes)-brassTriangles(stock)).toBe(4*10);
    const normal=new T.Vector3(front.nx,0,front.nz);
    const right=new T.Vector3(front.nz,0,-front.nx);
    const eye=new T.Vector3(front.x,2.96,front.z).addScaledVector(right,-.35*front.length);
    const probe=(u:number,y:number,step=0)=>{
      const origin=eye.clone().addScaledVector(right,u).addScaledVector(normal,.5);
      origin.y=y;
      const dir=normal.clone().negate().addScaledVector(right,step).normalize();
      return new T.Raycaster(origin,dir).intersectObject(career.group,true)[0];
    };
    const glass=probe(.24,2.96);
    expect(glass.object).toBe(pane);
    expect(glass.distance).toBeCloseTo(.399,3);
    // From the left, sight lines graze the right inner jamb.
    const jamb=probe(.24,2.96,.95);
    expect(jamb.face!.normal.dot(right)).toBeCloseTo(-1);
    expect((probe(.117,.54).object as typeof pane).material.color.getHex()).toBe(BASHKIA_DECORATIVE_IRON);
    const dispose=vi.spyOn(pane.material,'dispose');
    career.dispose();career.dispose();
    expect(dispose).toHaveBeenCalledOnce();
  } finally {standard.dispose();career.dispose();}
},30000);
