import * as T from 'three';
import {buildArenaChair} from '../../../shared/arenaFurniture.js';
import {createMurlanStyleTable} from '../../../../utils/murlanTable.js';
import {createLudoPremiumBoardCarrier,createLudoPremiumTileGeometry} from '../../../../utils/ludoPremiumBoardSurface';

const colors=[0xbd262d,0x1a9065,0x265abb,0xffbb27];
const ivory=0xffedd2;
function batch(root:T.Group,g:T.BufferGeometry,cells:number[][]){
  const m=new T.InstancedMesh(g,new T.MeshStandardMaterial({roughness:.45}),cells.length);
  cells.forEach(([x,y,z,color],i)=>{
    m.setMatrixAt(i,new T.Matrix4().makeTranslation(x,y,z));
    m.setColorAt(i,new T.Color(color));
  });
  root.add(m);
}
function ludo(root:T.Group){
  const unit=.062,tiles:number[][]=[],pawns:number[][]=[];
  root.add(createLudoPremiumBoardCarrier(15,unit));
  for(let x=-7;x<=7;x++)for(let z=-7;z<=7;z++){
    const ax=Math.abs(x),az=Math.abs(z);
    let color=ivory;
    if(ax>1&&az>1){
      color=colors[(x>0?1:0)+(z>0?2:0)];
      if(ax>=3&&ax<=6&&az>=3&&az<=6)color=ivory;
    }else if(ax<=1&&az<=1)color=0xba8841;
    else if(x===0&&az<7||x===1&&z===-6||x===-1&&z===6)color=colors[z<0?1:2];
    else if(z===0&&ax<7||z===-1&&x===-6||z===1&&x===6)color=colors[x<0?0:3];
    tiles.push([x*unit,.011,z*unit,color]);
  }
  for(const x of [-5.5,-3.5,3.5,5.5])for(const z of [-5.5,-3.5,3.5,5.5])
    pawns.push([x*unit,.017,z*unit,colors[(x>0?1:0)+(z>0?2:0)]]);
  batch(root,createLudoPremiumTileGeometry(unit*.974,.012),tiles);
  batch(root,new T.LatheGeometry([[0,0],[.026,0],[.026,.01],[.018,.016],[.012,.041],[.02,.052],[.016,.068],[0,.074]].map(([x,y])=>new T.Vector2(x,y)),16),pawns);
}
function board(root:T.Group,slug:string){
  const pieces:number[][]=[],base:number[][]=[];
  if(slug==='domino-royal'){
    for(let i=0;i<6;i++){
      const x=(i-2.5)*.092;
      base.push([x,.012,0,ivory]);
      for(const side of [-1,1]){
        const dots=side>0?i+1:i;
        for(const [n,[a,b]]of [[0,0],[-1,-1],[1,1],[1,-1],[-1,1],[0,-1],[0,1]].entries()){
          if(n===0?dots%2:n<=dots-(dots%2))pieces.push([x+side*.022+a*.011,.024,b*.011,0x171923]);
        }
      }
    }
    batch(root,new T.BoxGeometry(.09,.023,.044),base);
    batch(root,new T.CylinderGeometry(.004,.004,.002,8),pieces);
  }else if(slug==='fourinrowroyale'){
    for(let i=-3;i<=3;i++)for(let j=0;j<6;j++)base.push([i*.082,.05+j*.082,0,j<2?colors[(i+j)%2===0?0:3]:0x17365e]);
    const rings=new T.CylinderGeometry(.039,.039,.022,24);
    rings.rotateX(Math.PI/2);
    batch(root,rings,base);
    batch(root,new T.BoxGeometry(.018,.52,.15),[[-.301,.26,0,0x24477c],[.301,.26,0,0x24477c]]);
  }else{
    const snake=slug==='snake', chess=slug==='chessbattleroyal', count=snake?10:8;
    for(let i=0;i<count;i++)for(let j=0;j<count;j++){
      const x=(i-(count-1)/2)*.086,z=(j-(count-1)/2)*.086;
      base.push([x,.008,z,snake?colors[(i+j)%4]:(i+j)%2?0x744327:ivory]);
      if(!snake&&(chess?j<2||j>5:(j<3||j>4)&&(i+j)%2===1))pieces.push([x,.029,z,j<4?0x211c1a:0xe5bd75]);
    }
    batch(root,new T.BoxGeometry(.085,.016,.085),base);
    if(chess){
      batch(root,new T.LatheGeometry([[0,0],[.03,0],[.026,.013],[.012,.045],[.021,.061],[0,.077]].map(([x,y])=>new T.Vector2(x,y)),16),pieces.map(([x,,z,c])=>[x,.016,z,c]));
    }else if(snake){
      for(const sign of [-1,1])for(const side of [-1,1])pieces.push([.22*sign+.027*side,.038,.12*sign,0xab713b]);
      batch(root,new T.BoxGeometry(.01,.014,.37),pieces);
      const steps:number[][]=[];
      for(const sign of [-1,1])for(let i=-3;i<=3;i++)steps.push([.22*sign,.043,.12*sign+i*.049,0xecd39a]);
      batch(root,new T.BoxGeometry(.062,.012,.008),steps);
    }else batch(root,new T.CylinderGeometry(.034,.034,.026,24),pieces);
  }
}
export async function setTable(root:T.Group,slug:string,dirty:()=>void,signal:AbortSignal){
  if(slug==='tennisroyal'||slug==='tabletennisroyal'){
    const {createTableTennisPaddle,createTennisRacket}=await import('../../../shared/racketEquipment');
    const tennis=slug==='tennisroyal';
    batch(root,new T.BoxGeometry(1.45,.06,2.52),[[0,.745,0,tennis?0x278667:0x1f5383]]);
    const legs:number[][]=[];
    for(const i of [-1,1])for(const j of [-1,1])legs.push([i*.61,.357,j*1.1,0x323947]);
    batch(root,new T.BoxGeometry(.06,.714,.06),legs);
    batch(root,new T.BoxGeometry(1.56,.16,.012),[[0,.855,0,0x28303e]]);
    batch(root,new T.BoxGeometry(1.56,.01,.014),[[0,.94,0,ivory]]);
    for(const side of [-1,1]){
      const racket=tennis?createTennisRacket(side>0?0xda4f3e:0x6edcef).racket:createTableTennisPaddle();
      racket.rotation.x=-side*Math.PI/2;
      racket.position.set(0,.81,side*.95);
      root.add(racket);
    }
    return;
  }
  const options={arena:root,tableRadius:.92,tableHeight:.78,flushPlayingSurface:true,textures:false};
  const table=createMurlanStyleTable(options);
  try{
    table.materials.topWoodMat.color.set(0x482619);
    table.materials.rimWoodMat.color.set(0x845c3d);
    table.materials.surfaceMat.color.set(0x185546);
    const play=new T.Group();
    play.position.y=table.surfaceY+.003;
    root.add(play);
    const {chairTemplate}=buildArenaChair({width:.49,depth:.49,seatColor:'#234139'});
    for(let i=0;i<4;i++){
      const angle=i*Math.PI/2;
      const chair=chairTemplate.clone();
      chair.position.set(Math.sin(angle)*1.09,0,Math.cos(angle)*1.09);
      chair.rotation.y=angle+Math.PI;
      root.add(chair);
    }
    if(slug==='ludobattleroyal')ludo(play);
    else if(slug==='texasholdem'||slug==='murlanroyale'){
      const {createCardGeometry,createCardMesh}=await import('../../../../utils/cards3d.js');
      const geometry=createCardGeometry(.115,.16,.002);
      for(const [i,rank]of ['A','K','8','5','2'].entries()){
        const mesh=createCardMesh({rank,suit:['S','H','D','C','H'][i]},geometry,undefined);
        mesh.rotation.x=-Math.PI/2;
        mesh.position.set((i-2)*.123,.002,0);
        play.add(mesh);
      }
      if(!signal.aborted){
        const id=setTimeout(dirty,450);
        signal.addEventListener('abort',()=>clearTimeout(id),{once:true});
      }
      if(slug==='texasholdem'){
        const chips:number[][]=[];
        for(let i=0;i<4;i++)for(let j=0;j<i+3;j++)chips.push([(i-1.5)*.081,.006+j*.011,.24,colors[i]]);
        batch(play,new T.CylinderGeometry(.034,.034,.01,24),chips);
      }
    }else board(play,slug);
    return table.dispose;
  }catch(error){
    table.dispose();
    throw error;
  }
}
