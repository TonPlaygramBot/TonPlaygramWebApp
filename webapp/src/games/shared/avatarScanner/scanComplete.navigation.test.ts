// @vitest-environment node
import {expect,it} from 'vitest'
import {scanSet} from './scan'
it('refuses a duplicate separate rear pair with the twelve-panel layout before any model is loaded',async()=>{
 const image=new Blob(['x'],{type:'image/png'})
 await expect(scanSet([image],()=>{},{layout:'aiSheetComplete',rear:3},undefined,image)).rejects.toThrow(/already includes/)
})
