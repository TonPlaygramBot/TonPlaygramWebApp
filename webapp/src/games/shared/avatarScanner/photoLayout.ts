export type Layout = 'grid' | 'row' | 'column' | 'aiSheet' | 'aiSheetExtended' | 'aiSheetComplete'
export type Collage = {layout:Layout; rear:number}
export const layouts = {grid:[2,2],row:[4,1],column:[1,4],aiSheet:[3,2],aiSheetExtended:[4,2],aiSheetComplete:[4,3]} as const

// Half-open bounds cover every pixel exactly once, even on odd-sized JPEGs.
export function photoBounds(width:number,height:number,layout:Layout,index:number){
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<=0||height<=0||!Number.isInteger(index)||index<0||!Object.prototype.hasOwnProperty.call(layouts,layout)||index>=layouts[layout][0]*layouts[layout][1])
  throw Error('Select the back of the head in the collage.')
 const ai=layout==='aiSheet'||layout==='aiSheetExtended'||layout==='aiSheetComplete'
 if(ai&&(width/height<(layout==='aiSheetComplete'?1.12:layout==='aiSheetExtended'?1.5:1.25)||(layout==='aiSheetComplete'&&width/height>1.68)))throw Error('Use the landscape reference sheet with the requested panel order.')
 const [cols,rows]=layouts[layout],col=index%cols,row=Math.floor(index/cols)
 const x=Math.floor(width*col/cols),y=Math.floor(height*row/rows)
 const w=Math.floor(width*(col+1)/cols)-x,h=Math.floor(height*(row+1)/rows)-y
 if(Math.min(w,h)<(layout==='aiSheetComplete'?300:ai?384:128)||w>h*2||h>w*3)
  throw Error(ai?'Use a high-resolution landscape AI sheet with equal panels.':'Check the collage layout. Use four equal panels with one close-up in each.')
 return {x,y,w,h}
}

export function inputPlan(count:number,collage?:Collage){
 if(collage){
  if(count!==1||!Number.isInteger(collage.rear)||collage.rear<0||collage.rear>3||!Object.prototype.hasOwnProperty.call(layouts,collage.layout))
   throw Error('Choose one collage and select the back of the head.')
  if(collage.layout==='aiSheet'||collage.layout==='aiSheetExtended'||collage.layout==='aiSheetComplete'){
   if(collage.rear!==3)throw Error('The AI sheet back-of-head view must be panel 4.')
   if(collage.layout==='aiSheetComplete')return {faces:[0,1,2],rear:3,profiles:[4,5],embeddedRear:[6,7],body:[8,9,10,11]}
   return collage.layout==='aiSheetExtended'?{faces:[0,1,2],rear:3,profiles:[6,7]}:{faces:[0,1,2],rear:3}
  }
  return {faces:[0,1,2,3].filter(i=>i!==collage.rear),rear:collage.rear}
 }
 if(count===1)return {faces:[0],rear:null}
 if(count===3||count===4)return {faces:[0,1,2],rear:count===4?3:null}
 throw Error('Choose a front photo or add both angled views.')
}

// Body panels are always excluded from the face detector. The existing
// torso fit has only two observed frontal/rear width stations.
export function bodyReferencePanels(layout:'aiSheet'|'aiSheetExtended'|'aiSheetComplete'){return layout==='aiSheetComplete'?[8,10]:[4,5]}
