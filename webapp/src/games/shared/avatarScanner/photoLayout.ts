export type Layout = 'grid' | 'row' | 'column' | 'aiSheet'
export type Collage = {layout:Layout; rear:number}
export const layouts = {grid:[2,2],row:[4,1],column:[1,4],aiSheet:[3,2]} as const

// Half-open bounds cover every pixel exactly once, even on odd-sized JPEGs.
export function photoBounds(width:number,height:number,layout:Layout,index:number){
 if(!Number.isInteger(index)||index<0||!Object.prototype.hasOwnProperty.call(layouts,layout)||index>=(layout==='aiSheet'?6:4))
  throw Error('Select the back of the head in the collage.')
 const [cols,rows]=layouts[layout],col=index%cols,row=Math.floor(index/cols)
 const x=Math.floor(width*col/cols),y=Math.floor(height*row/rows)
 const w=Math.floor(width*(col+1)/cols)-x,h=Math.floor(height*(row+1)/rows)-y
 if(Math.min(w,h)<(layout==='aiSheet'?384:128)||w>h*2||h>w*3)
  throw Error(layout==='aiSheet'?'Use a high-resolution 3 × 2 sheet with six equal panels.':'Check the collage layout. Use four equal panels with one close-up in each.')
 return {x,y,w,h}
}

export function inputPlan(count:number,collage?:Collage){
 if(collage){
  if(count!==1||!Number.isInteger(collage.rear)||collage.rear<0||collage.rear>3||!Object.prototype.hasOwnProperty.call(layouts,collage.layout))
   throw Error('Choose one collage and select the back of the head.')
  if(collage.layout==='aiSheet'){
   if(collage.rear!==3)throw Error('The AI sheet back-of-head view must be panel 4.')
   return {faces:[0,1,2],rear:3}
  }
  return {faces:[0,1,2,3].filter(i=>i!==collage.rear),rear:collage.rear}
 }
 if(count===1)return {faces:[0],rear:null}
 if(count===3||count===4)return {faces:[0,1,2],rear:count===4?3:null}
 throw Error('Choose a front photo or add both angled views.')
}
