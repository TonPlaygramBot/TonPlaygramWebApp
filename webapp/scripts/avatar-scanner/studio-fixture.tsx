import * as T from 'three'
import {createRoot} from 'react-dom/client'
import {CAREER_TURI} from '../../src/config/playerCharacter.js'
import {HumanModelLoader} from '../../src/games/tiranastreets-november/HumanModelLoader'
import AvatarStudio from '../../src/games/shared/avatarScanner/AvatarStudio'

localStorage.setItem('accountOwnerKey','google:local-studio-fixture')
localStorage.setItem('accountId','studio-fixture')
createRoot(document.body.appendChild(document.createElement('div'))).render(
 <AvatarStudio accountId="studio-fixture" onClose={()=>{}}/>
)

async function fillPhotos(mode:string,sideLight=false){
 const renderer=new T.WebGLRenderer({preserveDrawingBuffer:true,antialias:true,alpha:sideLight})
 const loader=new HumanModelLoader()
 try{
  renderer.setSize(520,580)
  renderer.toneMapping=T.ACESFilmicToneMapping
  loader.configure(renderer)
  const {scene:actor}=await loader.loadAsync(CAREER_TURI.url)
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-.163,.163,.18,-.18,.02,5)
  if(!sideLight)scene.background=new T.Color(0xced0cc)
  const key=new T.DirectionalLight(0xffefe2,2)
  scene.add(actor,new T.HemisphereLight(0xffffff,0xdccaba,2.1),key)
  actor.updateMatrixWorld(true)
  const box=new T.Box3()
  actor.traverse(o=>{
   if(o instanceof T.SkinnedMesh&&o.material.name==='Turi multi-view head')box.setFromObject(o,true)
  })
  if(box.isEmpty())throw Error('Missing source head')
  const center=box.getCenter(new T.Vector3())
  const row=mode==='collage'
  const canvas=document.createElement('canvas')
  canvas.width=row?2080:520;canvas.height=580
  const inputs=document.querySelectorAll<HTMLInputElement>('input[type=file]')
  const angles=mode==='front'?[0]:row?[0,34,180,-34]:[0,34,-34,180]
  for(const [i,deg] of angles.entries()){
   const a=T.MathUtils.degToRad(deg)
   camera.position.copy(center).add(new T.Vector3(Math.sin(a),0,Math.cos(a)))
   camera.lookAt(center)
   key.position.set(camera.position.x*3,2,camera.position.z*3)
   renderer.render(scene,camera)
   const ctx=canvas.getContext('2d')!,x=row?520*i:0
   if(sideLight){
    const wall=ctx.createLinearGradient(x,0,x+520,80)
    wall.addColorStop(0,'#8a8e93')
    wall.addColorStop(1,'#fafaf9')
    ctx.fillStyle=wall
    ctx.fillRect(x,0,520,580)
   }
   ctx.drawImage(renderer.domElement,x,0)
   if(row&&i<3)continue
   const photo=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('Empty capture'))))
   const transfer=new DataTransfer(),input=inputs[row?0:i]
   transfer.items.add(new File([photo],i+'.png',{type:'image/png'}))
   input.files=transfer.files
   input.dispatchEvent(new Event('change',{bubbles:true}))
  }
 }finally{renderer.dispose();renderer.forceContextLoss();loader.dispose()}
}
Object.assign(window,{fillPhotos})
