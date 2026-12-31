// @vitest-environment node
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {expect,it,vi} from 'vitest'
import {CivicChorus} from './CivicChorus'
import type {CivicSpeaker} from './CivicDialogueRuntime'
const guests:CivicSpeaker[]=[{id:'venue-guest-1',root:new T.Group(),group:'a',position:new T.Vector3(-1,0,0)},{id:'venue-guest-2',root:new T.Group(),group:'a',position:new T.Vector3(1,0,0)}]
const viewer={x:0,z:0}

it('preserves all square captions, with no manifest or recording requests even after a full cycle',()=>{
 const path=new URL('../../../../../public/assets/character-voice/chorus-alignment.json',import.meta.url)
 const archive=JSON.parse(readFileSync(path,'utf8'))
 const fetch=vi.fn(),c=new CivicChorus()
 vi.stubGlobal('fetch',fetch)
 try{
  const lines=new Set<string>()
  for(let i=0;i<1200;i++){
   c.update(true,guests,viewer,i/10,false)
   if(c.caption){
    expect(c.caption.voiced).toBe(false)
    lines.add(c.caption.text)
   }
  }
  expect(lines).toEqual(new Set(archive.lines.map((l:{text:string})=>l.text)))
  expect(fetch).not.toHaveBeenCalled()
 }finally{c.dispose();vi.unstubAllGlobals()}
})
it('waits for other dialogue, keeps a caption pair together, and cancels a pending response on exit',()=>{
 const c=new CivicChorus()
 c.update(true,guests,viewer,0,false)
 c.update(true,guests,viewer,4,true);expect(c.caption).toBeUndefined()
 c.update(true,guests,viewer,4.1,false)
 expect(c.caption?.speaker).toBe('Thirrje fiktive');expect(c.occupiesCaption).toBe(true)
 c.update(true,guests,viewer,6,false);expect(c.occupiesCaption).toBe(true)
 c.update(true,guests,viewer,7,false)
 expect(c.caption?.speaker).toBe('Kor fiktiv')
 c.update(false,guests,viewer,7.1,false);expect(c.caption).toBeUndefined();expect(c.occupiesCaption).toBe(false)
 c.dispose()
})
it('suppresses captions for an absent, single, hidden, or distant group and on rewind',()=>{
 const c=new CivicChorus()
 c.update(true,[guests[0]],viewer,0,false);c.update(true,[guests[0]],viewer,20,false);expect(c.caption).toBeUndefined()
 c.update(false,guests,viewer,21,false);expect(c.caption).toBeUndefined()
 c.update(true,guests,viewer,22,false);c.update(true,guests,viewer,26.1,false)
 expect(c.caption?.voiced).toBe(false)
 const hidden=new T.Group();hidden.visible=false
 c.update(true,[guests[0],{...guests[1],root:hidden}],viewer,26.2,false);expect(c.occupiesCaption).toBe(false)
 c.update(true,guests,viewer,27,false);c.update(true,guests,{x:0,z:15},32,false)
 expect(c.caption).toBeUndefined()
 c.update(true,guests,viewer,33,false);c.update(true,guests,viewer,38,false)
 expect(c.caption).toBeDefined()
 c.update(true,guests,viewer,0,false);expect(c.caption).toBeUndefined()
 c.dispose();c.update(true,guests,viewer,4,false);expect(c.caption).toBeUndefined()
})
