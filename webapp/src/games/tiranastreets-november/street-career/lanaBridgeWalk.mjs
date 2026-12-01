import {BRIDGE,bridgeDeckHeight} from '../../tirana-tabakeve/quarterCore.mjs';

// Use the same authored bridge deck that the renderer and foot collision use.
// Two in-world observation points, not new objects or navigation obstacles.
const stop=(along,id,label,detail)=>Object.freeze({
  id,name:'Shëtitje te Lana',label,detail,x:BRIDGE.x+Math.cos(BRIDGE.yaw)*along,
  z:BRIDGE.z+Math.sin(BRIDGE.yaw)*along,y:bridgeDeckHeight(along)
});
export const LANA_WALK_STOPS=Object.freeze([
  stop(-7.4,'civic:lana-bank','SHIKO BRIGJET','1/2 · Afrohu te ana e urës dhe zgjidh “Shiko brigjet”.'),
  stop(6.2,'civic:lana-bridge','SHIKO URËN','2/2 · Kalo në anën tjetër dhe zgjidh “Shiko urën”.')
]);

export class LanaBridgeWalk {
  stage=0;
  get stop(){return LANA_WALK_STOPS[this.stage]||null;}
  mapTask(){
    const point=this.stop;
    return {
      name:'Shëtitje te Lana',
      detail:point?.detail||'2/2 · Shëtitja përfundoi.',
      ...(point?{point,followStopId:point.id}:{})
    };
  }
  visit(id){
    if(this.stop?.id!==id)return null;
    this.stage++;
    return this.stage===1
      ? '1/2 · Vazhdo në anën tjetër të Urës së Tabakëve.'
      : '2/2 · E përfundove shëtitjen te Lana.';
  }
}
