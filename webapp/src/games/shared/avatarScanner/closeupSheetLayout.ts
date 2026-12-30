/** Eight-panel expression/oral layout. 2:1 is preferred for square tiles,
 * but 3:2 landscape output from image generators gives valid portrait tiles.
 * Never stretch or infer a different grid: the existing per-tile detector
 * and geometry checks still decide whether each reference is usable. */
export function closeupSheetBounds(width:number,height:number,index:number){
 const ratio=width/height
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||
   !Number.isInteger(index)||index<0||index>=8||ratio<1.49||ratio>2.2||
   Math.min(width/4,height/2)<200)
  throw Error('Use one landscape 4 × 2 sheet (eight equal tiles), ideally 2:1 or 3:2, with each tile at least 200 × 200 px.')
 const column=index%4,row=Math.floor(index/4)
 const x=Math.floor(width*column/4),y=Math.floor(height*row/2)
 return {x,y,w:Math.floor(width*(column+1)/4)-x,h:Math.floor(height*(row+1)/2)-y}
}
