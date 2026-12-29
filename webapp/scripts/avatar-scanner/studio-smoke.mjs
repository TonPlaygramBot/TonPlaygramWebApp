// From the repo root with both npm installs and Chromium available:
// node webapp/scripts/avatar-scanner/studio-smoke.mjs [front|separate|collage]
// Local component test. Only the bundled, original Turi GLB is used as input.
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {once} from 'node:events'
import express from 'express'
import {chromium} from 'playwright'
import {build} from 'esbuild'

const web=fileURLToPath(new URL('../../',import.meta.url))
const mode=process.argv[2]??'front'
assert.ok(['front','separate','collage'].includes(mode))
const {outputFiles}=await build({
 entryPoints:[web+'scripts/avatar-scanner/studio-fixture.tsx'],bundle:true,write:false,
 jsx:'automatic',platform:'browser',outdir:'out',define:{'import.meta.env':'{}','process.env.NODE_ENV':'"production"'}
})
const app=express()
for(const f of outputFiles){
 const ext=f.path.endsWith('.css')?'css':'js'
 app.get('/studio.'+ext,(_,res)=>res.type(ext).send(Buffer.from(f.contents)))
}
app.get('/',(_,res)=>res.type('html').send('<!doctype html><meta charset="UTF-8"><link rel="stylesheet" href="/studio.css"><style>*{box-sizing:border-box}body,p{font-family:system-ui;margin:0}</style><body><script type="module" src="/studio.js"></script>'))
app.use(express.static(web+'public'))
const server=app.listen(0,'127.0.0.1')
await once(server,'listening')
const origin='http://127.0.0.1:'+server.address().port
let browser
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH, args:['--enable-unsafe-swiftshader']})
 const page=await browser.newPage({viewport:mode==='front'?{width:390,height:844}:{width:360,height:800}})
 page.setDefaultTimeout(180000)
 const failures=[]
 page.on('pageerror',error=>failures.push(error.message))
 await page.route('**/*',route=>{
  const req=route.request()
  if(req.url().startsWith(origin+'/') && req.method()==='GET')return route.continue()
  failures.push('Unexpected request: '+req.method())
  return route.abort()
 })
 await page.goto(origin)
 const files=page.locator('input[type=file]')
 assert.ok(await files.first().isDisabled())
 await page.locator('input[type=checkbox]').first().check()
 if(mode==='separate')await page.getByText('Separate photos',{exact:true}).click()
 if(mode==='collage'){
  await page.getByText('Collage',{exact:true}).click()
  await page.getByLabel('Equal panels').selectOption('row')
  await page.getByLabel('Back of head').selectOption('2')
 }
 await page.evaluate(method=>window.fillPhotos(method),mode)
 await page.locator('.tpg-studio-primary').first().click()
 const ready=async()=>{
  await page.waitForFunction(()=>document.querySelector('[role=status]')?.textContent.includes('Preview ready'))
  assert.equal(await page.locator('.tpg-studio-angles img').count(),4)
  assert.ok(await page.locator('.tpg-studio').evaluate(el=>el.scrollWidth<=el.clientWidth))
 }
 await ready()
 const body=page.getByLabel('Character body')
 for(const id of ['rpm-current','operator']){
  await body.selectOption(id)
  await ready()
 }
 await page.locator('input[type=checkbox]').last().check()
 const save=page.getByText('Save on this device',{exact:true})
 for(let i=0;i<2;i++){
  await save.click()
  await page.getByText(/Saved on this device/).waitFor()
  await page.reload()
  await ready()
  assert.equal(await body.inputValue(),'operator')
  assert.ok(await page.locator('input[type=checkbox]').last().isChecked())
 }
 await page.getByText('Remove saved avatar',{exact:true}).click()
 await page.getByText(/Personal avatar removed/).waitFor()
 assert.deepEqual(failures,[])
 console.log('Studio passed',mode)
} finally {
 await browser?.close()
 server.close()
}
