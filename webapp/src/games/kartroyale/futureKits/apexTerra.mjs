// Original moulding and hardware for the selected 05 and 06 concepts.
// Metres, +Z forward. The existing platform supplies tyres, driver and controls.
export function buildApexTerra(id,k){
 if(id==='drift-05'){
  const violet=k.m('05 Violet anodized shell','#79528a',.55,.36);
  const carbon=k.m('05 Satin carbon','#25242c',.23,.48);
  const teal=k.m('05 Petrol edge inlay','#338d8d',.35,.34);
  const silver=k.m('05 Machined mesh fittings','#a4a6ac',.75,.43);
  // Central raised wedge tapers toward the ground, with a separate low splitter.
  k.loft('05 pointed center spine',[[.28,.19,.24,.43],[.58,.18,.215,.375],[.86,.155,.174,.277],[1.13,.095,.13,.187],[1.25,.014,.118,.14]],violet);
  k.loft('05 carbon lower splitter',[[.87,.29,.104,.130],[1.09,.39,.104,.132],[1.24,.26,.102,.123],[1.302,.06,.101,.116]],carbon);
  for(const s of [-1,1]){
   k.loft('05 swept front vane',[[.78,.122,.14,.199,s*.29],[1.02,.126,.116,.173,s*.35],[1.18,.071,.108,.154,s*.32],[1.225,.018,.107,.133,s*.27]],violet);
   k.path('05 turquoise splitter seam',[[s*.19,.173,.79],[s*.30,.151,1.08],[s*.271,.135,1.217]],.005,teal);
   k.loft('05 chamfered side aero',[[-.54,.11,.16,.31,s*.55],[-.35,.12,.165,.345,s*.58],[.16,.127,.175,.293,s*.59],[.45,.05,.174,.238,s*.52]],violet);
   k.loft('05 lower side sill',[[ -.59,.091,.104,.143,s*.58],[-.31,.114,.104,.155,s*.61],[.25,.095,.113,.15,s*.60],[.45,.037,.131,.155,s*.54]],carbon);
   k.path('05 teal side signature',[[s*.666,.267,-.49],[s*.694,.251,-.21],[s*.68,.216,.23]],.009,teal);
   k.tube('05 wing pedestal',[s*.24,.37,-.85],[s*.31,.86,-1.02],.014,silver);
   k.box('05 swept wing endplate',[s*.548,.87,-1.037],[.017,.14,.25],carbon);
   if(!k.low){
    k.tube('05 triangular wing brace',[s*.32,.864,-1.04],[s*.25,.458,-1.14],.008,silver);
    for(const z of [.93,1.11])k.tube('05 exposed nose fasteners',[s*.072,.15+(1.11-z)*.5,z],[s*.072,.16+(1.11-z)*.5,z],.008,silver);
    for(const z of [-.38,-.21,-.04])k.box('05 recessed vent line',[s*.584,.294,z],[.108,.009,.016],carbon);
   }
  }
  k.loft('05 curved raised carbon wing',[[-1.192,.547,.853,.86],[-1.115,.55,.837,.867],[-1.004,.55,.846,.878],[-.923,.54,.869,.890],[-.902,.5,.875,.885]],carbon);
  if(!k.low)for(const x of [-.36,-.17,.17,.36])k.box('05 diffuser strake',[x,.137,-1.08],[.012,.066,.27],carbon);
  return;
 }
 if(id!=='forge-06')return;
 const bronze=k.m('06 Burnished dark bronze','#83634e',.65,.43);
 const olive=k.m('06 Satin olive armor polymer','#5e6148',.18,.59);
 const steel=k.m('06 Brushed tubular steel','#96989a',.78,.42);
 const black=k.m('06 Integral dark housing','#272a26',.19,.63);
 const inset=k.m('06 Graphite grille and seals','#343734',.28,.67);
 // Straight shoulders and a clipped edge distinguish this utility chassis.
 k.loft('06 square-shouldered angular bonnet',[
  [.25,.101,.235,.445],[.52,.108,.215,.435],[.84,.11,.186,.349],
  [.9,.226,.177,.332],[1.062,.205,.169,.280],[1.152,.169,.17,.235]],bronze);
 k.loft('06 black nose grille surround',[[1.098,.197,.159,.232],[1.166,.182,.156,.231],[1.195,.143,.16,.218]],black);
 for(let i=0;i<(k.low?4:7);i++){
  const z=.58+i*.042, y=.435-(z-.52)*.27;
  k.box('06 upper slotted grille',[0,y+.003,z],[.155,.012,.016],inset);
 }
 for(const s of [-1,1]){
  k.loft('06 thick olive nose cheeks',[[.29,.105,.225,.343,s*.31],[.58,.118,.191,.323,s*.34],[.93,.107,.166,.252,s*.34],[1.13,.077,.155,.199,s*.27]],olive);
  k.loft('06 armored side sill',[[ -.57,.077,.19,.37,s*.54],[-.31,.113,.155,.378,s*.582],[.24,.091,.163,.33,s*.564],[.485,.045,.179,.251,s*.514]],olive);
  k.path('06 continuous outer metal guard',[[s*.637,.277,-1.25],[s*.544,.236,-1.02],[s*.69,.195,-.43],[s*.683,.205,.34],[s*.550,.222,.75],[s*.555,.226,1.072],[s*.646,.24,1.202],[s*.481,.267,1.265],[s*.125,.267,1.267]],.022,steel);
  k.tube('06 guard mount',[s*.44,.248,-.47],[s*.682,.204,-.47],.014,steel);
  k.tube('06 guard front mount',[s*.420,.221,1.069],[s*.613,.238,1.218],.014,steel);
  k.loft('06 rear removable battery case',[[-1.22,.137,.392,.671,s*.445],[-1.12,.158,.366,.711,s*.452],[-.807,.156,.372,.717,s*.453],[-.69,.127,.405,.678,s*.438]],black);
  k.box('06 olive battery lid',[s*.449,.715,-.958],[.255,.034,.346],olive);
  k.path('06 silver battery carry handle',[[s*.441,.728,-1.083],[s*.442,.769,-1.048],[s*.441,.765,-.885],[s*.442,.728,-.850]],.011,steel);
  if(!k.low){
   for(let j=0;j<6;j++)k.box('06 battery cooling vanes',[s*.595,.540,-1.09+j*.049],[.022,.099,.017],inset);
   for(const [x,y,z] of [[.070,.437,.45],[.158,.310,.97]])
    k.tube('06 bronze panel fastener',[s*x,y,z],[s*x,y+.01,z],.008,steel);
  }
 }
 k.tube('06 uninterrupted front bumper',[ -.128,.267,1.267],[.128,.267,1.267],.023,steel);
 k.loft('06 reinforced front skid plate',[[.77,.279,.122,.148],[1.06,.309,.112,.143],[1.195,.245,.115,.152],[1.233,.162,.123,.144]],steel);
}
