import {previewNeck} from './gameAdapter'
import {directions,frameDirection,readDirections,type InspectionView} from './inspectionCamera'
import {Color,Group,DirectionalLight,HemisphereLight,OrthographicCamera,Scene,Vector2,
 type WebGLRenderer} from 'three'

// One contact sheet per new head, using the studio's existing context and
// renderer settings. No sensor access, extra animation loop or persisted image.
export function headScene(head:Group){
 const scene=new Scene(),model=head.clone(true)
 const release=previewNeck(model)
 const pivot=new Group()
 pivot.add(model)
 const photos=readDirections(head)
 const frame=(view:InspectionView)=>frameDirection(pivot,view,photos)
 const half=frame('Front')
 if(!(half>0&&Number.isFinite(half))){release?.();return}
 scene.background=new Color('#182838')
 const key=new DirectionalLight(0xfff1dc,2.15)
 key.position.set(2,3,4)
 scene.add(pivot,key,new HemisphereLight(0xeef4ff,0x978575,1.95))
 const camera=new OrthographicCamera(-half,half,half,-half,.01,2)
 camera.position.z=1
 return {scene,pivot,camera,half,frame,dispose(){release?.();scene.clear()}}
}

export function renderHeadViews(renderer:WebGLRenderer,head:Group){
 const setup=headScene(head)
 if(!setup)return []
 const {scene,camera}=setup
 const size=renderer.getSize(new Vector2())
 const px=Math.round(264/renderer.getPixelRatio())
 try{
  renderer.setSize(px,px,false)
  return directions.map(view=>{
   const half=view==='Front'?setup.half:setup.frame(view)
   camera.left=camera.bottom=-half
   camera.right=camera.top=half
   camera.updateProjectionMatrix()
   renderer.render(scene,camera)
   return renderer.domElement.toDataURL('image/png')
  })
 }finally{
  renderer.setSize(size.x,size.y,false)
  setup.dispose()
 }
}
