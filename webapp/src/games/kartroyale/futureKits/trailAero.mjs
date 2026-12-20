// Original bodywork for Racing Royal concept sheets 03 and 04.
// Shared chassis, driver sockets and wheel pivots are supplied by the host.
function trail(k) {
  const {low,m,box,loft,tube,path}=k;
  const ember=m('Trail burned-orange enamel','#bb4c19',.38,.43);
  const dark=m('Trail rough graphite skid metal','#25282c',.52,.64);
  const grip=m('Trail ribbed polymer','#202122',0,.81);
  const bright=m('Trail damper brushed steel','#aeb1af',.83,.41);
  const coil=m('Trail orange spring lacquer','#ed6d26',.26,.46);
  const satin=m('Trail faded fastener steel','#666a60',.68,.56);
  // Narrow spine between the boots. The wide shoulders
  // now start ahead of the pedals and the shield follows the narrower spine.
  loft('Trail raised pointed bonnet',[
    [.38,.072,.35,.59],[.58,.092,.30,.60],[.84,.106,.26,.56],
    [.90,.240,.24,.517],[1.01,.208,.24,.45],[1.19,.159,.24,.30]],ember);
  loft('Trail bonnet inset heat shield',[
    [.53,.058,.581,.608],[.65,.067,.562,.597],[.84,.081,.519,.568],
    [.98,.093,.460,.480]],dark);
  loft('Trail swept skid plate',[
    [.78,.30,.137,.162],[1.01,.294,.143,.171],[1.17,.278,.188,.228],
    [1.27,.245,.232,.270]],bright);
  for(const s of [-1,1]){
    const x=s*.44;
    loft('Trail angular side armour',[
      [-.85,.107,.22,.39,x],[-.43,.117,.21,.42,x],
      [.16,.096,.19,.36,x],[.48,.060,.22,.30,s*.40]],ember);
    tube('Trail outer armour support',[s*.53,.24,-.54],[s*.51,.23,.31],.018,satin);
    tube('Trail upper wishbone',[s*.23,.40,.90],[s*.584,.295,.82],.017,dark);
    tube('Trail upper wishbone brace',[s*.37,.185,.70],[s*.584,.295,.82],.015,dark);
    tube('Trail lower wishbone',[s*.28,.17,.69],[s*.585,.242,.84],.020,bright);
    tube('Trail lower wishbone brace',[s*.31,.18,.51],[s*.585,.242,.84],.018,dark);
    // A compact helical coil around each angled damper, not tyre jewellery.
    tube('Trail shock piston',[s*.215,.41,.90],[s*.57,.298,.805],.028,bright);
    const turns=low?3:5, coilPoints=[];
    for(let i=0;i<=turns*6;i++){
      const u=i/(turns*6),a=u*Math.PI*2*turns;
      coilPoints.push([s*(.23+.318*u)+Math.cos(a)*.030,
        .401-.082*u+Math.cos(a)*s*.023,
        .893-.083*u+Math.sin(a)*.043]);
    }
    path('Trail exposed progressive coil',coilPoints,.008,coil);
    tube('Trail rear hoop brace',[s*.329,.93,-.51],[s*.485,.34,-1.03],.017,bright);
    loft('Trail rear utility shell',[
      [-1.13,.105,.31,.45,s*.36],[-1.02,.115,.31,.55,s*.36],
      [-.75,.11,.31,.51,s*.36],[-.63,.075,.32,.42,s*.36]],dark);
    if(!low){
      for(let i=0;i<3;i++){
        box('Trail utility spine',[s*.36,.53-i*.017,-.98+i*.087],[.179,.022,.023],satin);
      }
    }
  }
  path('Trail protective hoop',[
    [-.33,.31,-.59],[-.35,.81,-.56],[-.253,1.15,-.57],
    [-.135,1.235,-.57],[.135,1.235,-.57],[.253,1.15,-.57],
    [.35,.81,-.56],[.33,.31,-.59]],.026,bright);
  path('Trail low bumper bar',[
    [-.35,.245,1.09],[-.27,.225,1.25],[.27,.225,1.25],[.35,.245,1.09]],.019,grip);
  if(!low){
    for(const dx of [-.045,-.015,.015,.045]){
      box('Trail vent slat',[dx,.59,.682],[.013,.02,.114],grip).rotation.x=.18;
    }
  }
}
function aero(k) {
  const {low,m,box,loft,tube,path}=k;
  const pearl=m('Aero pearl ivoried lacquer','#e7ded0',.34,.40);
  const jade=m('Aero heritage green lacquer','#124d39',.28,.41);
  const dark=m('Aero bonded carbon intake','#20252a',.46,.61);
  const bright=m('Aero machined support alloy','#989b93',.82,.36);
  const optics=m('Aero warm optic','#e8cda4',.46,.32);
  loft('Aero full-width front splitter',[
    [.95,.49,.125,.147],[1.09,.632,.125,.157],[1.21,.729,.124,.156],
    [1.285,.674,.123,.147]],dark);
  loft('Aero central cream spine',[
    [.27,.083,.348,.582],[.52,.094,.27,.518],[.76,.102,.205,.392],
    [.965,.137,.151,.317],[1.163,.118,.151,.289],
    [1.275,.126,.149,.251]],pearl);
  loft('Aero molded green spine insert',[
    [.31,.046,.555,.574],[.52,.051,.502,.531],[.765,.049,.376,.401],
    [.961,.045,.309,.327],[1.164,.044,.276,.295],
    [1.271,.044,.245,.256]],jade);
  for(const s of [-1,1]){
    loft('Aero pearl roadster side fairing',[
      [-.96,.066,.20,.294,s*.49],[-.73,.100,.183,.343,s*.467],
      [-.26,.118,.173,.371,s*.487],[.24,.103,.167,.348,s*.485],
      [.69,.095,.161,.347,s*.485],[.95,.091,.157,.367,s*.458],
      [1.12,.20,.153,.36,s*.491],[1.262,.168,.147,.299,s*.493]],pearl);
    loft('Aero twin intake backing',[
      [1.155,.142,.151,.244,s*.405],[1.254,.150,.151,.24,s*.442],
      [1.279,.132,.152,.227,s*.44]],dark);
    loft('Aero floating wheel-arch blade',[
      [.31,.035,.311,.357,s*.506],[.72,.056,.325,.395,s*.482],
      [.94,.055,.348,.416,s*.463],[1.118,.072,.318,.386,s*.565],
      [1.241,.057,.280,.330,s*.563]],pearl);
    path('Aero green side edge',[
      [s*.552,.261,-.84],[s*.593,.256,-.35],[s*.587,.242,.22],
      [s*.568,.248,.84]],.008,jade);
    path('Aero light blade insert',[
      [s*.438,.318,1.235],[s*.56,.328,1.205],[s*.629,.323,1.204]],.011,optics);
    tube('Aero triangulated rear stay',[s*.45,.24,-.91],[s*.36,.77,-1.03],.022,bright);
    tube('Aero rear stay support',[s*.36,.77,-1.03],[s*.38,.375,-.63],.020,bright);
    tube('Aero stay cross lug',[s*.398,.355,-1.04],[s*.377,.608,-.875],.013,dark);
  }
  loft('Aero rear diffuser channels',[
    [-1.285,.51,.13,.182],[-1.157,.51,.132,.175],
    [-.925,.433,.147,.173]],dark);
  if(!low){
    for(const x of [-.35,-.18,0,.18,.35])
      box('Aero rear diffuser vane',[x,.155,-1.185],[.012,.065,.177],dark);
  }
}
export function buildTrailAero(id,k) {
  if(id==='trail-03')trail(k);
  else if(id==='aero-04')aero(k);
}
