// @vitest-environment node
import * as T from 'three';
import {expect,it,vi} from 'vitest';
import {GroundDetailLayer} from './GroundDetailLayer';

vi.mock('./riverGeometry',()=>({CHANNEL_RINGS:[]}));
vi.mock('./parkAprons',()=>({overParkApron:()=>false}));
vi.mock('./MappedCourts',()=>({
  MappedCourts:class {group=new T.Group();dispose(){}},
  overCourt:()=>false
}));

const square=(x:number)=>[[x,-50],[x+100,-50],[x+100,50],[x,50]];
const world={
  parks:[square(-50),square(160)],
  roads:[{a:[-200,0],b:[110,0],w:6}],
  buildings:[{p:[[10,10],[17,10],[17,18],[10,18]]}]
};

it('shares one turf draw across hosts and keeps clipped paths, buildings and the race route open',()=>{
  const textures=vi.spyOn(T.TextureLoader.prototype,'load').mockImplementation(()=>new T.Texture());
  const samples=new T.Raycaster();
  const track={points:[[-10,-80],[-10,75],[-90,75],[-90,-80]],width:8};
  try{
    for(const options of [{},{stableParkSurfaces:true},{track}]){
      const errors:string[]=[];
      const layer=new GroundDetailLayer(world,options,errors);
      try{
        const surfaces=layer.group.children.filter(o=>o.name==='Tirana:clipped-park-surfaces');
        expect(surfaces).toHaveLength(1);
        expect(errors).toEqual([]);
        const height=(x:number,z:number)=>{
          samples.set(new T.Vector3(x,10,z),new T.Vector3(0,-1,0));
          return samples.intersectObject(surfaces[0])[0]?.point.y;
        };
        expect(height(200,25)).toBeCloseTo(.061,4);
        expect(height(0,30)).toBeCloseTo(.061,4);
        expect(height(0,0)).toBeUndefined();
        expect(height(14,15)).toBeUndefined();
        if(options.track)expect(height(-10,24)).toBeUndefined();
        else expect(height(-10,24)).toBeCloseTo(.061,4);
      }finally{layer.dispose();}
    }
  }finally{textures.mockRestore();}
});

it('only the opted-in city park downloads the replacement lawn texture set',()=>{
 const loader=vi.spyOn(T.TextureLoader.prototype,'load').mockImplementation(()=>new T.Texture());
 try{
  for(const [options,expected] of [[{},'grass_path_2-'],[{parkFinish:'leafy-lawn'},'leafy-grass-']] as const){
   loader.mockClear();
   const layer=new GroundDetailLayer(world,options);
   try {
    const maps=loader.mock.calls.map(call=>String(call[0])).filter(url=>url.includes('leafy-grass-')||url.includes('grass_path_2-'));
    expect(maps).toHaveLength(3);
    expect(maps.every(url=>url.includes(expected))).toBeTruthy();
   }finally{layer.dispose();}
  }
 }finally{loader.mockRestore();}
});
