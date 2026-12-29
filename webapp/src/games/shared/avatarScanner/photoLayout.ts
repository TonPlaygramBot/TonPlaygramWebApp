export type Layout = 'grid' | 'row' | 'column'
export type Collage = {layout:Layout; rear:number}
export const layouts = {grid:[2,2],row:[4,1],column:[1,4]} as const

// Half-open bounds cover every pixel exactly once, even on odd-sized JPEGs.
export function photoBounds(width:number,height:number,layout:Layout,index:number){
 if(!Number.isInteger(index)||index<0||index>=4||!Object.prototype.hasOwnProperty.call(layouts,layout))
  throw Error('Select the back of the head in the collage.')
 const [cols,rows]=layouts[layout],col=index%cols,row=Math.floor(index/cols)
 const x=Math.floor(width*col/cols),y=Math.floor(height*row/rows)
 const w=Math.floor(width*(col+1)/cols)-x,h=Math.floor(height*(row+1)/rows)-y
 if(Math.min(w,h)<128||w>h*2||h>w*3)
  throw Error('Check the collage layout. Use four equal panels with one close-up in each.')
 return {x,y,w,h}
}

export function inputPlan(count:number,collage?:Collage){
 if(collage){
  if(count!==1||!Number.isInteger(collage.rear)||collage.rear<0||collage.rear>3||!Object.prototype.hasOwnProperty.call(layouts,collage.layout))
   throw Error('Choose one collage and select the back of the head.')
  return {faces:[0,1,2,3].filter(i=>i!==collage.rear),rear:collage.rear}
 }
 if(count===1)return {faces:[0],rear:null}
 if(count===3||count===4)return {faces:[0,1,2],rear:count===4?3:null}
 throw Error('Choose a front photo or add both angled views.')
}
