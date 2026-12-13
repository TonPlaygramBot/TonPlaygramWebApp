// @vitest-environment node
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {afterEach,describe,expect,it,vi} from 'vitest';
import {humanoidBones} from '../street-career/humanoidRig.mjs';
import {humanoidPalmPoint,mapTuriHandAnatomy} from '../street-career/humanoidHands.mjs';
import {loadCrowd} from './cast';
import {loadTuri} from './turi';
import {createPressView, type PressFrame} from './pressView';

afterEach(()=>{vi.unstubAllGlobals();vi.restoreAllMocks();});

describe('Free Protest press crew',()=>{
  it('films with an independent Turi rig, reacts to spray and recovers, then releases its own assets',async()=>{
    // Use the production skeletons, GLB clips and gear. Skip texture decoding
    // in Node because it has no canvas or image codec.
    vi.stubGlobal('window',{location:{href:'https://example.test/'}});
    vi.stubGlobal('Image',class {async decode(){}});
    const context=new Proxy({}, {get:()=>()=>({addColorStop(){}})});
    vi.stubGlobal('document',{createElement:()=>({getContext:()=>context})});
    vi.stubGlobal('fetch',async (href:string)=>{
      const file=new URL(href,window.location.href).pathname;
      const data=readFileSync(new URL('../../../../public'+file,import.meta.url));
      return new Response(data);
    });
    const parse=GLTFLoader.prototype.parseAsync;
    vi.spyOn(GLTFLoader.prototype,'parseAsync').mockImplementation(function(this:GLTFLoader,bytes,path){
      this.register(()=>({name:'EXT_texture_webp',loadTexture:async()=>new T.Texture()}));
      return parse.call(this,bytes,path);
    });
    vi.spyOn(T.TextureLoader.prototype,'load').mockImplementation(()=>new T.Texture());
    const turi=await loadTuri();
    const crowd=await loadCrowd(new AbortController().signal);
    const shade=new T.Mesh(new T.PlaneGeometry(),new T.MeshBasicMaterial());
    const view=createPressView(turi,crowd,shade);
    const van={x:-2,z:5,yaw:.7};
    const frame:PressFrame={van,crew:[0,1,2].map(x=>({x,z:0,yaw:.55,vx:0,vz:0,filming:true,wet:0,slipAge:-1}))};
    const reporter=view.group.getObjectByName('Turi Press')!;
    const actor=frame.crew[0];
    const camera=reporter.getObjectByName('Samsung Galaxy S25 Ultra')!;
    const arms=mapTuriHandAnatomy(humanoidBones(reporter));
    const player=humanoidBones(turi.group);
    expect(arms.get('head')).not.toBe(player.get('head'));
    const cleanup=vi.spyOn(shade.geometry,'dispose');
    const artwork=camera.getObjectByName('UÇK · eagle') as T.Mesh<T.PlaneGeometry,T.MeshBasicMaterial>;
    const release=vi.spyOn(artwork.material.map!,'dispose');
    const printed=(mesh:T.Object3D)=>mesh instanceof T.SkinnedMesh &&
      mesh.material.name==='PRESS · front and back';
    const clothes=reporter.getObjectsByProperty('isSkinnedMesh',true).find(printed) as T.SkinnedMesh;
    const shirt=clothes.material as T.MeshStandardMaterial;
    const releaseShirt=vi.spyOn(shirt,'dispose');
    try {
      turi.animate(.01,0,false,false,-1,-1,-1,false,-1,true);
      view.update(frame,.05,2,false);
      expect(arms.get('head')!.scale.x).toBeGreaterThan(.9);
      expect(player.get('head')!.scale.x).toBeLessThan(.001);
      expect(shirt.customProgramCacheKey()).toContain('|press-print');
      expect(turi.group.getObjectsByProperty('isSkinnedMesh',true).some(printed)).toBe(false);
      expect(camera.getObjectByName('Viewfinder')).toBeDefined();
      for(const side of [artwork, camera.getObjectByName('Viewfinder') as typeof artwork]) {
        // Test the world orientation after rig posing, not just the texture size.
        const {width,height}=side.geometry.parameters;
        const top=side.localToWorld(new T.Vector3(0,height/2,0));
        const bottom=side.localToWorld(new T.Vector3(0,-height/2,0));
        expect(top.y-bottom.y).toBeGreaterThan(width*2);
        const image=side.material.map!.image as HTMLCanvasElement;
        expect(image.height).toBeGreaterThan(image.width*2);
      }
      expect(artwork.position.x).toBe(0);
      expect(artwork.position.z).toBeLessThan(0);
      expect(view.group.getObjectByName('Field camera 4')!.getObjectByName('Reporter camera')!.visible).toBe(true);
      expect(view.group.getObjectByName('Tirana 27 · PRESS')!.position.x).toBe(-2);
      for(const [key,item] of Object.entries(turi.displayModels)) {
        expect(reporter.getObjectByName(item.name)!.visible).toEqual(['mask','goggles','helmet'].includes(key));
      }
      expect(camera.getObjectByName('On air')!.visible).toBe(true);
      const height=camera.position.y;
      const cameraHand=camera.localToWorld(new T.Vector3(.09,-.07,.034));
      expect(humanoidPalmPoint(arms,'right').distanceTo(cameraHand)).toBeLessThan(.035);
      const support=camera.localToWorld(new T.Vector3(-.09,-.056,.034));
      expect(humanoidPalmPoint(arms,'left').distanceTo(support)).toBeLessThan(.06);
      actor.filming=false;
      view.update(frame,.33,2.15,false);
      expect(camera.getObjectByName('On air')!.visible).toBe(false);
      expect(camera.position.y).toBeLessThan(height-.29);
      actor.filming=true;
      for(const member of frame.crew) Object.assign(member,{slipAge:.82,wet:2});
      view.update(frame,.4,2.4,false);
      expect(camera.getObjectByName('On air')!.visible).toBe(false);
      expect(camera.position.y).toBeLessThan(height-.45);
      const water=view.group.children.find(obj=>obj instanceof T.Points) as T.Points;
      expect(water.geometry.drawRange.count).toBe(30);
      view.update(frame,.1,2.5,true);
      expect(water.visible).toBe(false);
      actor.slipAge=-1;
      view.update(frame,.45,3,false);
      expect(camera.position.y).toBeGreaterThan(height-.1);
      view.update(null,.3,5,false);
      expect(view.group.visible).toBe(false);
      view.group.position.set(100,0,50);
      const proxy=view.group.getObjectByName('Turi Press · distance')!;
      view.update(frame,.03,6,false,new T.Vector3(129,0,50));
      expect(view.group.visible).toBe(true);
      expect(proxy.visible).toBe(true);
      expect(proxy.getObjectByName('Reporter camera')!.visible).toBe(false);
      expect(proxy.getObjectByName('Samsung Galaxy S25 Ultra')).toBeDefined();
      expect(reporter.visible).toBe(false);
      view.update(frame,.03,6.1,false,new T.Vector3(122,0,50));
      expect(proxy.visible).toBe(true);
      view.update(frame,.03,6.2,false,new T.Vector3(117,0,50));
      expect(proxy.visible).toBe(false);
      expect(reporter.visible).toBe(true);
    } finally {
      view.dispose();view.dispose();
      expect(releaseShirt).toHaveBeenCalledOnce();
      expect(release).toHaveBeenCalledOnce();
      expect(cleanup).not.toHaveBeenCalled();
      shade.geometry.dispose();shade.material.dispose();
      crowd.dispose();turi.dispose();
    }
  },45_000);
});
