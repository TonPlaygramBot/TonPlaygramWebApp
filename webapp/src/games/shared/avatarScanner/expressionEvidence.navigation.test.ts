// @vitest-environment node
import {Group,Mesh,MeshStandardMaterial,Vector3} from 'three'
import {it,expect} from 'vitest'
import {faceMesh} from './faceMesh'
import {installScannedFacialRig} from './facialRig'
import {calibrateExpressionEvidence,EXPRESSION_REFERENCE_PANELS,type LandmarkFrame} from './expressionEvidence'
import topology from './topology'
function fixture(){
 const points=topology.base.map(([x,y,z])=>new Vector3(10*x,10*y,10*z))
 const {geometry}=faceMesh(points,points.flatMap(p=>[.5+p.x/200,.5+p.y/260]),280)
 const root=new Group(),face=new Mesh(geometry,new MeshStandardMaterial());face.name='Portrait';root.add(face)
 installScannedFacialRig(root)
 const base=face.geometry.getAttribute('position'),w=600,h=600
 function frame(weights:Record<string,number>={}):LandmarkFrame{
  const points=Array.from({length:468},(_,i)=>{
   let x=base.getX(i),y=base.getY(i),z=base.getZ(i)
   for(const [name,v] of Object.entries(weights)){
    const k=face.morphTargetDictionary?.[name];if(k===undefined)continue
    const d=face.geometry.morphAttributes.position[k]
    x+=d.getX(i)*v;y+=d.getY(i)*v;z+=d.getZ(i)*v
   }
   return {x:(300+x*2.2)/w,y:(270-y*2.2)/h,z:z*2.2/w}
  })
  return {points,width:w,height:h}
 }
 return {root,face,frame,base}
}
it('measures actual known non-unit morph strengths without altering neutral geometry or current weights',()=>{
 const {root,face,frame,base}=fixture(),before=base.array.slice()
 face.morphTargetInfluences![face.morphTargetDictionary!.viseme_aa]=.2
 const previous=face.morphTargetInfluences!.slice()
 const result=calibrateExpressionEvidence(root,[frame(),frame({viseme_aa:.5}),frame({viseme_E:.8}),frame({viseme_oh:.8}),frame({viseme_PP:1}),frame(),frame({mouthSmileLeft:.7,mouthSmileRight:.6}),frame()],'generated')
 expect(result.geometryCompatible).toBe(true)
 expect(result.strengths.viseme_aa).toBeCloseTo(.5,2)
 expect(result.strengths.viseme_E??result.strengths.viseme_ih).toBeGreaterThan(.1)
 expect(result.strengths.viseme_oh??result.strengths.viseme_ou).toBeGreaterThan(.1)
 expect(result.strengths.mouthSmileLeft).toBeGreaterThan(.1)
 expect(result.strengths.mouthSmileRight).toBeGreaterThan(.1)
 const unsupported=result.panels.filter(p=>p.status==='unsupported').map(p=>p.panel)
 expect(unsupported).toEqual([EXPRESSION_REFERENCE_PANELS[5],EXPRESSION_REFERENCE_PANELS[7]])
 expect(result.strengths).not.toHaveProperty('viseme_FF')
 expect(result.strengths).not.toHaveProperty('eyeBlinkLeft')
 expect(base.array).toEqual(before)
 expect(face.morphTargetInfluences).toEqual(previous)
 expect(result.source).toBe('generated')
})
it('caps overdrawn source expressions at safe target strength and reports a residual',()=>{
 const {root,frame}=fixture()
 const report=calibrateExpressionEvidence(root,[frame(),frame({viseme_aa:1.7}),null,null,null,null,null,null])
 const aa=report.panels.find(p=>p.target==='viseme_aa')
 expect(aa).toBeDefined();expect(aa!.strength).toBe(1);expect(aa!.status).toBe('capacity-limited');expect(aa!.residual).toBeGreaterThan(.1)
 expect(aa!.reason).toContain('capped')
})
it('rejects inconsistent neutral shape, excessive roll, duplicate neutral phonemes, and missing faces',()=>{
 const {root,frame}=fixture()
 const incompatible=frame()
 incompatible.points[234].x-=.1;incompatible.points[454].x+=.1
 const rejected=calibrateExpressionEvidence(root,[incompatible,frame({viseme_aa:.7})])
 expect(rejected.geometryCompatible).toBe(false);expect(rejected.strengths).toEqual({})
 const rotated=frame({viseme_aa:.7})
 for(const p of rotated.points){const x=p.x-.5,y=p.y-.5;p.x=.5+x*Math.cos(.4)-y*Math.sin(.4);p.y=.5+x*Math.sin(.4)+y*Math.cos(.4)}
 const result=calibrateExpressionEvidence(root,[frame(),rotated,frame(),null,null,null,null,null])
 expect(result.geometryCompatible).toBe(true)
 expect(result.panels[1].status).toBe('rejected')
 expect(result.panels[2].status).toBe('rejected')
 expect(result.panels[3].status).toBe('rejected')
 expect(result.strengths).toEqual({})
})
