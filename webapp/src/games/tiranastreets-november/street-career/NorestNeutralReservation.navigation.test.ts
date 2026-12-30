// @vitest-environment node
import {readFile} from 'node:fs/promises';
import {afterEach,expect,it,vi} from 'vitest';
import * as T from 'three';
import {GLTFLoader,type GLTF} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {SharedHumans} from './SharedHumans';
import {stableActorHash} from './humanRoster.mjs';
import {NOREST_CITIZEN_ID,NOREST_CITIZEN_URL} from './neutralNamedBodyReservation.mjs';
import type {NPC} from '../shared/engine.mjs';

vi.mock('../livingVisuals',()=>({LivingVisuals:class{pose(){}forget(){}dispose(){}}}));
vi.mock('../HumanModelLoader',()=>({HumanModelLoader:class{dispose(){}}}));
vi.mock('./SharedGameCast',()=>({SHARED_GAME_CAST:[]}));
vi.mock('../../tirana-east/terrainCore.mjs',()=>({groundHeight:()=>0}));
vi.mock('../../tirana-neighbourhood/raisedPaving',()=>({topAt:()=>0}));
vi.mock('../battle-royale/royaleHumanRoster.mjs',()=>({ROYALE_CATALOGUE:[],ROYALE_HUMANS:[],royaleAppearance:(npc:unknown)=>npc}));

afterEach(()=>vi.unstubAllGlobals());
it('actual neutral renderer replaces the dedicated face without deleting any anonymous NPC; non-Career remains unchanged',async()=>{
  vi.stubGlobal('self',globalThis);
  vi.stubGlobal('createImageBitmap',async()=>({width:1,height:1,close(){}}));
  vi.stubGlobal('ProgressEvent',class{});
  const cast=Array.from({length:8},(_,i)=>({id:'tirana-citizen-'+i,label:'Street '+i,
    url:'/assets/tirana-streets/population/citizen-'+i+'.glb',roles:['civilian'],sourceId:'test',licence:'test',height:1.76}));
  const models=new Map<string,GLTF>();
  for(const a of cast){
    const bytes=await readFile(new URL('../../../../public'+a.url,import.meta.url));
    models.set(a.url,await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),''));
  }
  const people=new SharedHumans(cast);
  people['started']=true;
  for(const a of cast){
    people['requested'].add(a.url);people['sources'].set(a.url,models.get(a.url)!);
    people['signs'].set(a.label.toUpperCase(),new T.SpriteMaterial());
  }
  const npcs=Array.from({length:24},(_,i)=>({
    id:'citizen-'+i,x:i%6*1.7,z:10+Math.floor(i/6)*1.7,kind:'civilian',motion:'walk',anim:'walk',behavior:'walk',
    heading:0,speed:1.2,health:100,weapon:null,downUntil:0
  } as NPC));
  const posed=()=>{
    const result=new Map<string,string>();
    for(const [id,actor] of people['actors'])if(actor.root.visible)result.set(id,actor.asset);
    return result;
  };
  const paving={raisedPavingAt:()=>undefined},viewer={x:0,z:0};
  const tick=(time:number,career:boolean)=>people.update(npcs,viewer,time,1/60,false,undefined,false,true,false,'off',career?paving:undefined);
  try{
    tick(0,false);const baseline=posed();
    expect(baseline.size).toBe(npcs.length);
    expect([...baseline.values()].filter(a=>a===NOREST_CITIZEN_ID).length).toBeGreaterThan(1);
    for(const n of npcs)expect(baseline.get(n.id)).toBe('tirana-citizen-'+stableActorHash(n.id)%8);
    tick(1,true);const fixed=posed();
    expect(fixed.size).toBe(npcs.length);
    for(const [id,asset] of fixed){
      expect(asset).not.toBe(NOREST_CITIZEN_ID);
      if(baseline.get(id)!==NOREST_CITIZEN_ID)expect(asset).toBe(baseline.get(id));
    }
    expect(people.venueCitizen(1)).toBe(models.get(NOREST_CITIZEN_URL)!.scene);
    tick(2,true);expect(posed()).toEqual(fixed);
    tick(3,false);expect(posed()).toEqual(baseline);
  }finally{people.dispose();}
},90000);
