import {expect,it,vi} from 'vitest';
import {InstancedMesh,Matrix4,type BufferGeometry,type MeshStandardMaterial} from 'three';
import {groundHeight} from '../tirana-east/terrainCore.mjs';
import {STREET_LIFE} from './registry.mjs';
import {buildStreetModel} from './streetModels.mjs';
import {StreetLifeLayer} from './StreetLifeLayer';
import {CENTRAL_LINES} from './transitBoards.mjs';
import {platformDirectory} from './platformDirectory';
import {drawShelterPair} from './transitDiagram';

const fixtures=STREET_LIFE.stops.map(site=>{
  const node=Number(site.id.slice(5));
  const model=buildStreetModel(site,'stop');
  return {site,node,model,board:model.signs.find(s=>s.platform===node),refs:CENTRAL_LINES[node]};
});
const pairs=fixtures.filter(f=>f.site.shelter&&f.refs);

// Record the actual coordinates of text after canvas transforms. A text-only
// spy would miss the two pictures being printed on top of one another.
function recordInk(){
  type Frame={x:number;y:number;sx:number;sy:number};
  const frames:Frame[]=[],ink:{word:string;x:number;y:number}[]=[];
  let frame={x:0,y:0,sx:1,sy:1};
  const noop=()=>{};
  const ctx={
    save(){frames.push({...frame});},
    restore(){frame=frames.pop()!;},
    scale(x:number,y:number){frame.sx*=x;frame.sy*=y;},
    translate(x:number,y:number){frame.x+=frame.sx*x;frame.y+=frame.sy*y;},
    measureText(word:string){return {width:word.length*14};},
    fillText(word:string,x:number,y:number){
      ink.push({word,x:frame.x+frame.sx*x,y:frame.y+frame.sy*y});
    },
    fillRect:noop,beginPath:noop,rect:noop,clip:noop,moveTo:noop,lineTo:noop,
    arc:noop,fill:noop,stroke:noop
  } as unknown as CanvasRenderingContext2D;
  function words(x:number,y:number,w:number,h:number){
    return ink.filter(p=>p.x>=x&&p.x<x+w&&p.y>=y&&p.y<y+h).map(p=>p.word);
  }
  return {ctx,ink,frames,words};
}

function checkHalves(board:string[],diagram:string[],name:string,refs:string){
  expect(board).toContain('LINJAT');
  expect(board.filter(w=>/^(?:L\d+[A-Z]?|Q)$/.test(w)).sort()).toEqual(refs.split(' ').sort());
  expect(diagram).toEqual(['TIRANË   /   RRJETI URBAN','N ↑','Këtu  ·  '+name]);
  expect(board.some(w=>w.startsWith('Këtu'))).toBe(false);
}

it('mounts a diagram on the left only at the 29 central shelters with known services',()=>{
  expect(pairs).toHaveLength(29);
  for(const {site,model,board,refs} of fixtures){
    expect(model.signs.filter(s=>s.diagramX!==undefined)).toHaveLength(site.shelter&&refs?1:0);
    if(!site.shelter||!refs)continue;
    const [x,y,z]=board!.p;
    expect(x).toBeGreaterThan(0);
    expect(board!.diagramX).toBe(-x);
    for(const side of [-x,x]){
      const plate=model.parts.find(p=>p.p[0]===side&&p.p[1]===y&&p.p[2]<z&&p.s[0]>board!.s[0]);
      expect(plate).toBeDefined();
      expect(plate!.p[2]+plate!.s[2]/2).toBeLessThan(z);
      expect(Math.abs(side)+plate!.s[0]/2).toBeLessThan(1.75);
    }
  }
});

it('prints platform-specific lines and a separate labelled diagram inside a single 512 × 96 cell',()=>{
  for(const {node,site,board,refs} of pairs){
    const stop=platformDirectory().byNode.get(node)!;
    const {ctx,words,ink,frames}=recordInk();
    drawShelterPair(ctx,stop,board!.s[0]/board!.s[1]);
    expect(frames).toHaveLength(0);
    expect(words(0,0,512,96)).toHaveLength(ink.length);
    checkHalves(words(0,0,256,96),words(256,0,256,96),site.name,refs!);
  }
});

it('binds both physical panels to their own half of one shared atlas, including battery rendering',()=>{
  const {ctx,ink,words}=recordInk();
  const mock=vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue(ctx);
  let layer:StreetLifeLayer|undefined;
  try{
    layer=new StreetLifeLayer({stops:STREET_LIFE.stops,storefronts:[],fuel:[],advertising:[]});
    const batches=layer.group.children.filter(m=>m instanceof InstancedMesh&&m.geometry.hasAttribute('instanceAtlas'));
    expect(batches).toHaveLength(1);
    const mesh=batches[0] as InstancedMesh<BufferGeometry,MeshStandardMaterial>;
    const atlas=mesh.material.map!;
    expect(atlas).toBe(mesh.material.emissiveMap);
    const {width,height}=atlas.image as HTMLCanvasElement;
    const uv=mesh.geometry.getAttribute('instanceAtlas');
    // Three flips canvas Y when uploading the texture.
    function print(i:number){
      return words(uv.getX(i)*width,(1-uv.getY(i)-uv.getW(i))*height,uv.getZ(i)*width,uv.getW(i)*height);
    }
    const painted=ink.length;
    const matrix=new Matrix4();
    let seconds=0;
    for(const {site,board,refs} of pairs){
      const inverse=new Matrix4().makeRotationY(site.yaw).setPosition(site.x,groundHeight(site.x,site.z)+.12,site.z).invert();
      for(const battery of [false,true]){
        layer.update(++seconds,site,battery,true);
        const seat=layer.seats.find(a=>site.id==='node/'+a.id);
        expect(Boolean(seat)).toBe(Boolean(site.bench));
        if(seat){
          // Seat origin must match the slat tops, inside the rear glazing.
          const centre=new Matrix4().makeTranslation(seat.x,seat.y,seat.z).premultiply(inverse);
          expect(centre.elements[12]).toBeCloseTo(0);
          expect(centre.elements[13]).toBeCloseTo(.5925);
          expect(centre.elements[14]).toBeCloseTo(-.84);
          expect(seat.yaw).toBe(site.yaw);
        }
        const [x,y,z]=board!.p;
        let left=-1,right=-1;
        for(let i=0;i<mesh.count;i++){
          mesh.getMatrixAt(i,matrix);
          const m=matrix.premultiply(inverse).elements;
          if(Math.abs(m[13]-y)>.001||Math.abs(m[14]-z)>.001)continue;
          if(Math.abs(m[12]-x)<.001)right=i;
          if(Math.abs(m[12]+x)<.001)left=i;
        }
        expect(left,site.id).toBeGreaterThanOrEqual(0);
        expect(right,site.id).toBeGreaterThanOrEqual(0);
        expect(uv.getX(right)+uv.getZ(right)).toBeLessThan(uv.getX(left));
        expect(uv.getY(left)).toBe(uv.getY(right));
        expect(uv.getZ(left)).toBe(uv.getZ(right));
        expect(uv.getW(left)).toBe(uv.getW(right));
        checkHalves(print(right),print(left),site.name,refs!);
      }
    }
    expect(ink).toHaveLength(painted);
    expect(mesh.material.map).toBe(atlas);
    const disposed=vi.spyOn(atlas,'dispose');
    layer.dispose();layer.dispose();
    expect(disposed).toHaveBeenCalledOnce();
  }finally{layer?.dispose();mock.mockRestore();}
});
