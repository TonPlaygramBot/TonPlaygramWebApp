// Offline authoring and audit only. These are mapped-world widths, not road surveys.
export const URBAN_ROUTE_LAYOUT_VERSION='tirana-urban-routes-v2';
const namedArterial=/^(Bulevardi|Unaza )|(?:Myslym Shyri|Sami Frashëri|Ibrahim Rugova|Dëshmorët e 4 Shkurtit|Sulejman Delvina|Prokop Mima|Luigj Gurakuqi|Dritan Hoxha|e Kavajës|Gjollesha|e Dibrës|e Elbasanit|Bardhyl|Ferit Xhajko|Aleksandër Moisiu|Teodor Keko|Vangjel Noti|Don Bosko|5 Maji|Qemal Stafa|e Durrësit)/i;
const isMain=e=>namedArterial.test(e.name||'')||/^(trunk|primary|secondary)$/.test(e.highway||'');
export function urbanRouteStatistics(edges){
 const named=new Map();let length=0,main=0,broad=0,widthSum=0,minimum=Infinity;
 for(const edge of edges){
  const m=Math.hypot(edge.a[0]-edge.b[0],edge.a[1]-edge.b[1]);
  length+=m;widthSum+=m*edge.w;minimum=Math.min(minimum,edge.w);
  if(edge.w>=9)broad+=m;
  if(isMain(edge)){
   main+=m;
   if(edge.name)named.set(edge.name,(named.get(edge.name)||0)+m);
  }
 }
 return {minimumSourceWidth:minimum,broadRoadShare:Number((broad/length).toFixed(4)),
  averageSourceWidth:Number((widthSum/length).toFixed(2)),mainRoadShare:Number((main/length).toFixed(4)),
  longestNamedArterial:Math.round(Math.max(0,...named.values()))};
}
