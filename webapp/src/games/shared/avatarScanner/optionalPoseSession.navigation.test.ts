// @vitest-environment node
import {afterEach,beforeEach,expect,it,vi} from 'vitest'
import {closeOptionalPose,optionalPoseSession,POSE_INIT_DEADLINE_MS} from './optionalPoseSession'
beforeEach(()=>vi.useFakeTimers())
afterEach(()=>vi.useRealTimers())
it('ordinary scan layouts never begin optional pose loading',async()=>{
 const start=vi.fn(async()=>({close:vi.fn()}))
 for(const layout of ['front','separate','aiSheet','aiSheetExtended'])expect(await optionalPoseSession(layout,start)).toBeUndefined()
 expect(start).not.toHaveBeenCalled()
})
it('returns the successful full-sheet session with no lingering timer',async()=>{
 const session={close:vi.fn()},start=vi.fn(async()=>session)
 expect(await optionalPoseSession('aiSheetComplete',start)).toBe(session)
 await vi.advanceTimersByTimeAsync(POSE_INIT_DEADLINE_MS+1)
 expect(session.close).not.toHaveBeenCalled()
 closeOptionalPose(session);expect(session.close).toHaveBeenCalledTimes(1)
 expect(vi.getTimerCount()).toBe(0)
})
it('rejects or throws fail open without invalidating the base review',async()=>{
 const reject=()=>Promise.reject(Error('404'))
 const throws=()=>{throw Error('WASM init failed')}
 expect(await optionalPoseSession('aiSheetComplete',reject)).toBeUndefined()
 expect(await optionalPoseSession('aiSheetComplete',throws)).toBeUndefined()
})
it('bounds a permanently pending session and cleans up a late successful session',async()=>{
 const session={close:vi.fn()}
 let complete:(s:typeof session)=>void=()=>{}
 const possiblyLate=optionalPoseSession('aiSheetComplete',()=>new Promise<typeof session>(r=>complete=r))
 await vi.advanceTimersByTimeAsync(POSE_INIT_DEADLINE_MS)
 expect(await possiblyLate).toBeUndefined()
 complete(session);await vi.advanceTimersByTimeAsync(0)
 expect(session.close).toHaveBeenCalledTimes(1)
 expect(vi.getTimerCount()).toBe(0)
})
it('absorbs late rejection and cleanup errors',async()=>{
 let fail:(e:Error)=>void=()=>{}
 const pending=optionalPoseSession('aiSheetComplete',()=>new Promise<{close:()=>void}>((_,r)=>fail=r))
 await vi.advanceTimersByTimeAsync(POSE_INIT_DEADLINE_MS)
 expect(await pending).toBeUndefined()
 fail(Error('late network error'));await vi.advanceTimersByTimeAsync(0)
 expect(()=>closeOptionalPose({close(){throw Error('close failed')}})).not.toThrow()
})
