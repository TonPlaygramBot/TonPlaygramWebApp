import {describe,it,expect,vi} from 'vitest';
import {createSnakeDetailedOpponentLoader,snakeDetailedOpponentProfile,discardSnakeDetailedModel,polishSnakeDetailedLashes} from './detailedOpponent.mjs';
import {BufferGeometry,Mesh,SkinnedMesh,MeshStandardMaterial,Texture,Group,DoubleSide} from 'three';
const model=new Group();
const profile=snakeDetailedOpponentProfile();
const consent={manualHigh:true,solo:true,saver:false};
const response=(size=profile.bytes)=>new Response(new Uint8Array(size),{status:200,headers:{'Content-Length':String(size)}});
function setup(overrides={}){
 const reservation={request:vi.fn(()=>profile),verifyBytes:vi.fn(async()=>true),claim:vi.fn(()=>true),close:vi.fn()};
 const fetcher=vi.fn(async()=>response()),parse=vi.fn(async()=>model),discard=vi.fn();
 const loader=createSnakeDetailedOpponentLoader({reservation,fetcher,parse,discard,...overrides});
 return {loader,reservation,fetcher,parse,discard};
}
describe('Snake local optional civilian source',()=>{
 it('admits only the exact measured asset and never fetches without manual local consent',async()=>{
  expect(profile.sha256).toBe('ab894360132bf7eccfec4b2471242a8080cf91b14e0ec1bbcdbe542751061dc0');
  const {loader,fetcher}=setup();await loader.load();await loader.load({...consent,solo:false});await loader.load({...consent,saver:true});
  expect(fetcher).not.toHaveBeenCalled();expect(loader.used()).toBe(false);
 });
 it('reads exactly one source, verifies bytes before parsing, and claims the exact actor',async()=>{
  const {loader,fetcher,parse,reservation}=setup();
  expect(await loader.load(consent)).toBe(model);
  expect(await loader.load(consent)).toBeNull();expect(fetcher).toHaveBeenCalledTimes(1);
  expect(reservation.verifyBytes).toHaveBeenCalledTimes(1);
  expect(reservation.verifyBytes.mock.invocationCallOrder[0]).toBeLessThan(parse.mock.invocationCallOrder[0]);
  expect(reservation.claim).toHaveBeenCalledWith(model,'snake-local-ai-seat-1');
 });
 it('rejects an oversized/truncated source without parsing and consumes the reservation',async()=>{
  const fetcher=vi.fn(async()=>response(150));const {loader,parse}=setup({fetcher});
  expect(await loader.load(consent)).toBeNull();expect(parse).not.toHaveBeenCalled();
  expect(await loader.load(consent)).toBeNull();expect(fetcher).toHaveBeenCalledTimes(1);
 });
 it('rejects failed byte verification before parse',async()=>{
  const {loader,parse,reservation}=setup();reservation.verifyBytes.mockResolvedValue(false);
  expect(await loader.load(consent)).toBeNull();expect(parse).not.toHaveBeenCalled();
 });
 it('disposes a parsed model rejected by the rig verifier',async()=>{
  const {loader,reservation,discard}=setup();reservation.claim.mockReturnValue(false);
  expect(await loader.load(consent)).toBeNull();expect(discard).toHaveBeenCalledWith(model);
 });
 it('cancellation before late parse resolution discards the source and prevents mounting',async()=>{
  let resolve;const parse=vi.fn(()=>new Promise(r=>{resolve=r}));const {loader,discard}=setup({parse});
  const loading=loader.load(consent);await vi.waitUntil(()=>!!resolve);loader.cancel();resolve(model);
  expect(await loading).toBeNull();expect(discard).toHaveBeenCalledTimes(1);expect(loader.closed()).toBe(true);
 });
 it('disposes shared candidate resources exactly once and detaches only the supplied root',()=>{
  const world=new Group(),a=new Group(),b=new Group();world.add(a,b);
  const g=new BufferGeometry(),t=new Texture(),m=new MeshStandardMaterial({map:t});
  a.add(new Mesh(g,m),new Mesh(g,m));const gDispose=vi.spyOn(g,'dispose'),mDispose=vi.spyOn(m,'dispose'),tDispose=vi.spyOn(t,'dispose');
  discardSnakeDetailedModel(a);
  expect(gDispose).toHaveBeenCalledTimes(1);expect(mDispose).toHaveBeenCalledTimes(1);expect(tDispose).toHaveBeenCalledTimes(1);
  expect(a.parent).toBeNull();expect(b.parent).toBe(world);
 });
 it('makes only the exact dark lash material matte with original alpha and map intact',()=>{
  const root=new Group(),map=new Texture(),m=new MeshStandardMaterial({name:'Human.eyelashes01',map,transparent:true,side:DoubleSide,roughness:.5,opacity:1,alphaTest:0,depthWrite:false});
  const lash=new SkinnedMesh(new BufferGeometry(),m);lash.name='Humaneyelashes01_export';root.add(lash);
  const hairMat=new MeshStandardMaterial({roughness:.7,transparent:true,side:DoubleSide});
  const hair=new Mesh(new BufferGeometry(),hairMat);hair.name='Human.short01';root.add(hair);
  expect(polishSnakeDetailedLashes(root)).toBe(true);expect(lash.material).toBe(m);expect(m.roughness).toBe(1);
  expect(m.map).toBe(map);expect(m.transparent).toBe(true);expect(m.alphaTest).toBe(0);expect(m.opacity).toBe(1);expect(m.depthWrite).toBe(false);
  expect(m.side).toBe(DoubleSide);expect(hairMat.roughness).toBe(.7);expect(hairMat.transparent).toBe(true);
  expect(polishSnakeDetailedLashes(new Group())).toBe(false);
 });

});
