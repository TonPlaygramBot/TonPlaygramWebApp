import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {CityMap as Original} from './CityMapCore';
import {CityMap as Career} from '../../tiranastreets-november/map/CityMapCore';
import {buildMapGraph,findMapRoute} from './mapCore.mjs';

// Keep the actual map components, routing, street picking and SVG controls.
// A small connected street fixture avoids rebuilding the 3D city on every test.
const city=vi.hoisted(()=>({
  bounds:[-5000,-3500,3600,3100],origin:[41.3275,19.8188],
  buildings:[],landmarks:[],parks:[],areas:[],water:[],
  roads:[
    {a:[-1000,-300],b:[-1000,1100],w:8},
    {a:[-1000,1100],b:[400,1100],w:8},
    {a:[400,1100],b:[400,-240],w:8},
  ]
}));
vi.mock('../shared/world.mjs',()=>({WORLD:city}));
vi.mock('../../tiranastreets-november/shared/world.mjs',()=>({WORLD:city}));
vi.mock('../../tirana-neighbourhood/data.mjs',()=>({NEIGHBOURHOOD:{water:[],places:[],districts:[]}}));
vi.mock('../../tirana-east/data.mjs',()=>({EAST:{places:[],districts:[]}}));
vi.mock('../../tirana-city-source/bankServiceData.mjs',()=>({BANK_SERVICES:[]}));
vi.mock('../../tiranastreets-november/soloCivilianLandmarks.mjs',()=>({balletSchoolMapPlace:()=>null}));
vi.mock('../../tirana-east/TerrainMap',()=>({TerrainReading:()=>null,TerrainMap:()=>null,TerrainCredit:()=>null,TerrainKey:()=>null}));
vi.mock('../street-career/cityEconomyCatalog.mjs',()=>({cityEconomySites:()=>[]}));
vi.mock('../../tiranastreets-november/street-career/cityEconomyCatalog.mjs',()=>({cityEconomySites:()=>[]}));
vi.mock('../../tirana-city-source/ShopAtlas',()=>({
  ShopFilters:()=>null,ShopDetails:()=>null,
  useShopAtlas:()=>({pins:[],byId:new Map(),search:[]})
}));

const player={x:-1020,z:-300,heading:0};
const destination={id:'shop',name:'Saved café',x:422,z:-240};
const route=findMapRoute(buildMapGraph(city),player,destination).points;
let rect,node,root,resize,held;
const svg=()=>node.querySelector('svg[role="application"]');
const button=label=>node.querySelector('button[aria-label="'+label+'"]');
const frame=()=>svg().getAttribute('viewBox').split(' ').map(Number);
const press=label=>act(()=>button(label).click());
const clickText=text=>act(()=>[...node.querySelectorAll('button')].find(b=>b.textContent===text).click());
const selected=()=>node.querySelector('input[aria-label="Place name"]');
const touch=(type,id,x,y,button=0)=>act(()=>{
  const event=new MouseEvent('pointer'+type,{clientX:x,clientY:y,bubbles:true,cancelable:true,button});
  Object.defineProperty(event,'pointerId',{value:id});
  svg().dispatchEvent(event);
});

beforeEach(()=>{
  globalThis.IS_REACT_ACT_ENVIRONMENT=true;
  rect={width:320,height:365,left:20,top:110};
  held=new Set();
  vi.spyOn(SVGSVGElement.prototype,'getBoundingClientRect').mockImplementation(()=>rect);
  vi.stubGlobal('ResizeObserver',class{
    constructor(callback){resize=callback;}
    observe(){} disconnect(){}
  });
  node=document.body.appendChild(document.createElement('div'));
  root=createRoot(node);
});
afterEach(()=>{
  act(()=>root.unmount());
  node.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  delete globalThis.IS_REACT_ACT_ENVIRONMENT;
});

describe.each([['original',Original],['Career',Career]])('%s map',(_,MapComponent)=>{
  function mount(props={}){
    act(()=>root.render(<MapComponent large player={player} state={null} route={[]} {...props}/>));
    svg().setPointerCapture=id=>held.add(id);
    svg().releasePointerCapture=id=>held.delete(id);
    svg().hasPointerCapture=id=>held.has(id);
  }
  it('frames every mapped bend, the pin and the player through rotation, preserving local zoom',()=>{
    const onDestination=vi.fn();
    mount({destination,route,onDestination});
    expect(route.length).toBe(4);
    press('Zoom in');
    const local=frame()[2];
    press('Show full route');
    for(const [width,height] of [[320,365],[350,390],[390,428],[620,250]]){
      rect={...rect,width,height};
      act(()=>resize());
      const [x,z,w,h]=frame();
      expect(w/h).toBeCloseTo(width/height);
      for(const p of [player,...route,destination]){
        const xPx=(p.x-x)*width/w,yPx=(p.z-z)*height/h;
        expect(xPx).toBeGreaterThanOrEqual(19.99);
        expect(xPx).toBeLessThanOrEqual(width-69.99);
        expect(yPx).toBeGreaterThanOrEqual(49.99);
        expect(yPx).toBeLessThanOrEqual(height-63.99);
      }
    }
    press('Return to player');
    const [x,z,w,h]=frame();
    expect(w).toBeCloseTo(local);
    expect(x+w/2).toBeCloseTo(player.x);
    expect(z+h/2).toBeCloseTo(player.z);
    press('Show whole city');
    expect(frame()[2]).toBeGreaterThan(8000);
    press('Centre on player');
    expect(frame()[2]).toBeCloseTo(local);
    expect(onDestination).not.toHaveBeenCalled();
  });
  it('reframes a replacement route, hides a missing route and respects a read-only destination',()=>{
    mount({destination,route});
    expect(button('Clear destination')).toBeNull();
    expect(node.textContent).not.toContain('Clear route');
    press('Show full route');
    const originalWidth=frame()[2];
    mount({route:[route[0]],destination:{...destination,x:-1010,z:-278}});
    expect(frame()[2]).toBeLessThan(originalWidth);
    mount();
    expect(button('Show full route')).toBeNull();
    expect(frame()[2]).toBe(900);
  });
  it('marks the street endpoint separately when zoomed in without inventing a connector to the shop',()=>{
    mount({route,destination});
    const endpoint=()=>svg().querySelector('[aria-label="End of mapped route"]');
    for(let i=0;i<3;i++)press('Zoom in');
    expect(endpoint().getAttribute('cx')).toBe(String(route.at(-1).x));
    expect(endpoint().getAttribute('cy')).toBe(String(route.at(-1).z));
    const lines=[...svg().querySelectorAll('polyline')];
    expect(lines.length).toBe(2);
    expect(lines.every(l=>l.getAttribute('points')===route.map(p=>p.x+','+p.z).join(' '))).toBe(true);
    press('Show full route');
    expect(endpoint()).toBeNull();
  });
  it('consumes a fast swipe on release without placing a pin and still supports tap-to-route',()=>{
    const onDestination=vi.fn();
    mount({onDestination});
    const [x,z,w]=frame();
    touch('down',1,100,210);
    touch('up',1,180,250);
    expect(frame()[0]).toBeCloseTo(x-80*w/rect.width);
    expect(frame()[1]).toBeCloseTo(z-40*w/rect.width);
    expect(selected()).toBeNull();
    touch('down',2,180,250);touch('up',2,180,250);
    expect(selected().value).toBe('Dropped pin');
    clickText('Set destination');
    expect(onDestination.mock.calls[0][0].x).toBeCloseTo(x+80*w/rect.width);
  });
  it('keeps an active task selected across route overview and assigns a manually dropped pin independently',()=>{
    const onDestination=vi.fn();
    const task={name:'Delivery',point:destination,followStopId:destination.id};
    mount({task,route,onDestination});
    clickText('Tasks');clickText('Show task');
    expect(frame()[2]).toBe(360);
    press('Show full route');press('Centre on player');
    expect(frame()[2]).toBe(360);
    clickText('Set destination');
    const [selectedPoint,owner]=onDestination.mock.calls[0];
    expect(selectedPoint).toMatchObject({name:task.name,id:destination.id});
    expect(owner).toBe(MapComponent===Career?destination.id:undefined);
    touch('down',2,120,260);touch('up',2,120,260);
    clickText('Set destination');
    expect(onDestination.mock.calls[1][0].name).toBe('Dropped pin');
    expect(onDestination.mock.calls[1][1]).toBeUndefined();
  });
  it('interrupts an old drag on route fit and ignores an out-of-viewport release',()=>{
    mount({route});
    touch('down',1,100,210);
    press('Show full route');
    const overview=frame();
    expect(held.has(1)).toBe(false);
    touch('up',1,280,300);
    expect(frame()).toEqual(overview);
    touch('down',2,21,210);touch('up',2,18,210);
    expect(selected()).toBeNull();
  });
  it('retains a new map position after a user drag even if the same route is republished',()=>{
    mount({route});
    press('Show full route');
    expect(button('Return to player')).toBeTruthy();
    touch('down',1,165,270);
    touch('up',1,200,280);
    const manual=frame();
    expect(button('Show full route')).toBeTruthy();
    mount({route:[...route]});
    expect(frame()).toEqual(manual);
  });
  it('pinches around the moving midpoint, then pans with the remaining finger without a phantom tap',()=>{
    mount();
    const [x,z,w]=frame();
    touch('down',1,80,290);touch('down',2,180,290);
    touch('move',2,280,290);
    const [nx,nz,nw]=frame();
    expect(nw).toBeCloseTo(w/2);
    expect(nx+160*nw/rect.width).toBeCloseTo(x+110*w/rect.width);
    expect(nz+180*nw/rect.width).toBeCloseTo(z+180*w/rect.width);
    touch('up',1,80,290);
    touch('up',2,235,290);
    expect(frame()[0]).toBeCloseTo(nx+45*nw/rect.width);
    expect(selected()).toBeNull();
  });
  it('drops stale captures on cancellation, lost focus and viewport resize',()=>{
    mount();
    const baseline=frame();
    touch('down',1,110,210,2);touch('up',1,110,210,2);
    svg().setPointerCapture=vi.fn().mockImplementationOnce(()=>{throw new Error('inactive');}).mockImplementation(id=>held.add(id));
    touch('down',2,110,210);touch('up',2,110,210);
    touch('down',3,110,210);touch('cancel',3,0,0);touch('up',3,170,280);
    touch('down',4,110,210);
    act(()=>window.dispatchEvent(new Event('pagehide')));
    expect(held.has(4)).toBe(false);
    touch('up',4,200,230);
    expect(frame()).toEqual(baseline);
    touch('down',5,110,210);
    rect={...rect,width:430,height:280};act(()=>resize());
    expect(held.has(5)).toBe(false);
    const rotated=frame();
    touch('up',5,130,280);
    expect(frame()).toEqual(rotated);
    expect(selected()).toBeNull();
  });
});
