import {previewNeck} from './gameAdapter'
import {Box3,Color,Group,DirectionalLight,HemisphereLight,OrthographicCamera,Scene,Vector2,Vector3,
 type WebGLRenderer} from 'three'

// One contact sheet per new head, using the studio's existing context and
// renderer settings. No sensor access, extra animation loop or persisted image.
export function renderHeadViews(renderer:WebGLRenderer,head:Group){
 const scene=new Scene(),model=head.clone(true),size=renderer.getSize(new Vector2())
 const release=previewNeck(model)
 const bounds=new Box3().setFromObject(model,true),extent=bounds.getSize(new Vector3())
 const half=.565*Math.max(extent.x,extent.y,extent.z)
 if(!(half>0&&Number.isFinite(half))){release?.();return []}
 model.position.sub(bounds.getCenter(new Vector3()))
 const pivot=new Group()
 pivot.add(model)
 scene.background=new Color('#182838')
 const key=new DirectionalLight(0xfff1dc,2.15)
 key.position.set(2,3,4)
 scene.add(pivot,key,new HemisphereLight(0xeef4ff,0x978575,1.95))
 const camera=new OrthographicCamera(-half,half,half,-half,.01,2)
 camera.position.z=1
 const px=Math.round(264/renderer.getPixelRatio())
 try{
  renderer.setSize(px,px,false)
  return [0,-Math.PI/2,Math.PI/2,Math.PI].map(angle=>{
   pivot.rotation.y=angle
   renderer.render(scene,camera)
   return renderer.domElement.toDataURL('image/png')
  })
 }finally{
  renderer.setSize(size.x,size.y,false)
  release?.()
  scene.clear()
 }
}
