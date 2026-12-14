import type {Storefront} from './registry.mjs';
import type {StreetPart,StreetSign} from './streetModels.mjs';
import type {Cover} from './awningPlan';

// Original fittings for individual mapped bays. Never carry a tenant's
// finishes to a different branch, street, host shell or replacement tenant.
type Scheme = readonly [bg:number,fg:number,edge:number,weave:number];
const wine=[0x652136,0xffedd1,0xc6925e,0] as const;
const teal=[0x104e50,0xffefc6,0xd4ac72,2] as const;
const porcelain=[0xe6dbc0,0x413727,0x865733,3] as const;
const indigo=[0x193858,0xfff6de,0x94afba,2] as const;
const coal=[0x242932,0xffedbe,0xb9915b,0] as const;
const brick=[0x8c3028,0xffefd6,0xdbb174,1] as const;
const leaf=[0x1b6052,0xfff8e9,0x98c6ab,1] as const;
type Shop=[host:string,style:Scheme];
const hosts:Record<string,Shop>={};
function shop(host:string,style:Scheme,...nodes:string[]){
 for(const node of nodes)hosts['node/'+node]=[host,style];
}
// The four nine-storey wings and the intermediate shops.
shop('682795212',brick,'7791471489');
shop('682795211',wine,'7791466843','6442256742');
shop('682795211',leaf,'6442256745');
shop('682795211',indigo,'11215357371','13809441720');
shop('682795211',coal,'6841226800','5791489340');
shop('682795153',indigo,'10671862596');
shop('682795153',leaf,'5922575598');
shop('682795153',teal,'10101347122');
shop('682795153',porcelain,'5418315322');
shop('682795152',wine,'5590861421');
shop('682795152',brick,'10101347145');
shop('470177345',coal,'10101347147');
shop('470177345',porcelain,'7214507485');
// The corner by Ushtari i Panjohur and both sides of Luigj Gurakuqi.
shop('404972881',indigo,'4405609589','6841201390','10101347151');
shop('404972881',wine,'10101347153','6053784085');
shop('404972881',brick,'4357686092','4568877869');
shop('404972881',teal,'9124938540','10101347148');
shop('404972881',coal,'10101347149','10101347152');
shop('409325659',leaf,'6841232587');
shop('409325659',coal,'11107791811');
shop('409325659',wine,'9057355555');
shop('530551225',brick,'4612319789');
shop('530551225',coal,'6841201391');
shop('530551219',indigo,'4342514389');
shop('409325666',coal,'7807317162','11181444637');
shop('409325666',porcelain,'4464783314');
shop('695679633',indigo,'11182219611');
shop('695679633',teal,'12090355265');
shop('409325638',indigo,'6841232588');

const code=(n:number)=>'#'+n.toString(16).padStart(6,'0');
type Model={parts:StreetPart[];signs:NineSign[];cover?:Cover;trim?:StreetPart[]};
export type NineSign = StreetSign & {arcade?:string};
const categories:Record<string,string>={
 cafe:'KAFE',fast_food:'GATIME',restaurant:'RESTORANT',ice_cream:'AKULLORE',
 cosmetics:'KOZMETIKË',chemist:'KOZMETIKË',pharmacy:'FARMACI',photo:'FOTOGRAFI',
 optician:'OPTIKË',gift:'SUVENIRE',clothes:'MODË',car_rental:'MAKINA ME QIRA',
 mobile_phone:'TELEFONA',telecommunication:'TELEKOM',convenience:'MARKET',
 jewelry:'ARGJENDARI',electronics:'ELEKTRONIKË',appliance:'ELEKTROSHTËPIAKE',
 bureau_de_change:'KËMBIM VALUTOR',dry_cleaning:'PASTRIM',bank:'BANKË',
 office_estate_agent:'IMOBILIARE'
};

export function finishNineShop(site:Storefront,model:Model){
 const row=hosts[site.id.replace(/^commercial-frontage\//,'')];
 if(!row||row[0]!==String(site.buildingId)||!site.name)return;
 const [bg,fg,edge,weave]=row[1],sign=model.signs[0],w=site.width;
 if(site.kind==='building-sign'&&sign){
  sign.bg=code(bg);sign.fg=code(fg);sign.arcade='fast_food';
  model.parts.push({shape:'box',color:edge,p:[0,sign.p[1],.15],s:[sign.s[0]+.08,sign.s[1]+.08,.12]});
  return;
 }
 const use=site.shop||site.kind;
 if(!categories[use]||!sign||sign.yaw!==0||sign.text!==site.name)return;
 const panes=model.parts.filter(p=>p.shape==='glass');
 if(panes.length<2)return;
 const z=site.shallowMount?.62:1;
 // Match the projecting frame to the sign instead of leaving a broad
 // mismatched metal strip. The silhouette and threshold remain fixed.
 const rail=model.parts.find(p=>p.p[1]===3.21&&p.s[1]===.48);
 if(!rail)return;
 rail.color=bg;
 sign.bg=code(bg);sign.fg=code(fg);sign.arcade=use;
 sign.s[1]=.405;
 if(model.cover)for(const span of model.cover.spans){
   span.color=bg;span.pattern=weave;
 }
 for(const p of model.parts){
   if(p.pitch===.12||p.p[1]===2.69&&p.s[1]===.18)p.color=bg;
   if(p.p[1]===1.5&&p.s[1]===2.9&&p.s[0]===.062)p.color=edge;
 }
 const trim=model.trim??=[];
 const box=(color:number,x:number,y:number,d:number,a:number,b:number,c:number)=>
  trim.push({shape:'box',color,p:[x,y,d*z],s:[a,b,c*z]});
 // Recessed posts with fluted edges, stone shoes and a projecting drip lip.
 for(const side of [-1,1]){
   const x=side*(w/2-.059);
   box(bg,x,1.49,.353,.11,2.86,.04);
   for(const k of [-1,1])box(edge,x+k*.038,1.56,.378,.013,2.68,.012);
   box(edge,x,.163,.38,.117,.196,.046);
   box(bg,x,2.933,.285,.118,.076,.21);
 }
 box(bg,0,3.471,.176,w,.046,.32);
 box(edge,0,3.456,.342,w,.023,.021);
 // Hanging lights are restricted to the fixed panes. They sit in the
 // reveal, clear of door glass, hours plates, grilles and counter space.
 if(['cafe','restaurant','fast_food','ice_cream'].includes(use)){
  const pane=panes[0];
  for(const side of [-1,1]){
   const x=pane.p[0]+side*pane.s[0]*.324;
   box(0x31302c,x,2.5,.338,.013,.29,.013);
   box(edge,x,2.342,.338,.095,.061,.067);
   box(bg,x,2.291,.338,.219,.055,.091);
   box(0xffdea1,x,2.25,.338,.144,.027,.062);
  }
 }
}

// Original lettering in the existing atlas. Packaged logos take precedence
// when loaded. Draw only within the slot even at the smallest texture tier.
export function paintNineSign(c:CanvasRenderingContext2D,x:number,y:number,s:NineSign){
 const kind=s.arcade!,caps=categories[kind];
 const ratio=256/48*s.s[1]/s.s[0];
 const serif=['cafe','restaurant','jewelry','clothes','gift'].includes(kind);
 c.save();c.translate(x+128,y+24);c.scale(ratio,1);
 const half=117/ratio,room=half-50;
 c.fillStyle=c.strokeStyle=s.fg;
 c.lineWidth=1.9;c.lineCap='round';
 c.font=serif?'italic bold 31px Georgia,serif':'bold 27px Arial';
 const label=serif?s.text:s.text.toUpperCase();
 const size=Math.min(room*2,c.measureText(label).width);
 c.fillText(label,0,0,size);
 for(const side of [-1,1]){
   const m=(size/2+half)/2*side;
   c.beginPath();c.moveTo(m-12,0);c.lineTo(m+12,0);c.stroke();
   if(kind==='cafe'){
    c.beginPath();c.arc(m,0,8,0,Math.PI);c.stroke();
    c.beginPath();c.arc(m+8,2,3,-Math.PI/2,Math.PI/2);c.stroke();
    c.fillRect(m-10,10,21,1.5);
    for(const u of [-3,2]){c.beginPath();c.moveTo(m+u,-4);c.bezierCurveTo(m+u+4,-7,m+u-4,-8,m+u,-12);c.stroke()}
   }else if(kind==='optician'){
    for(const u of [-6,6]){c.beginPath();c.arc(m+u,4,5,0,Math.PI*2);c.stroke()}
   }else if(kind==='pharmacy'){
    c.fillRect(m-3,-10,6,20);c.fillRect(m-10,-3,20,6);
   }else if(half-size/2>95){
    c.font='bold 11px Arial';c.fillText(caps,m,10,half-size/2-15);
   }else{c.fillRect(m-2,-2,4,4)}
 }
 c.restore();
}

// Put double-resolution lettering in paired rows, leaving compact cells
// together. The normal and enlarged faces share one upload and draw call.
export function signSlots(signs:readonly {arcade?:string}[],columns:number){
 const wide=signs.filter(s=>s.arcade).length;
 const perRow=Math.floor(columns/2);
 const firstCompact=2*columns*Math.ceil(wide/perRow);
 let large=0,next=firstCompact;
 const cells=signs.map(s=>{
  if(!s.arcade)return {slot:next++,span:1};
  const i=large++;
  return {slot:2*(i%perRow+columns*Math.floor(i/perRow)),span:2};
 });
 return {cells,rows:Math.max(1,Math.ceil(next/columns))};
}
