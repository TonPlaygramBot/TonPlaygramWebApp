// Original shapes selected from the numbered Racing Royal concept sheet.
// Simulation specs stay in the existing class range; these are free selections.
export const FUTURE_KART_CONCEPTS = Object.freeze([
  {id:'razor-01',name:'Razor 01',detail:'Carbon sprint · Split nose',radius:.235,speed:1.05,handling:1.08,brake:1.02},
  {id:'ion-02',name:'Ion 02',detail:'Electric sprint · Twin cooling pods',radius:.235,speed:1.08,handling:1.04,brake:1},
  {id:'trail-03',name:'Trail 03',detail:'All-terrain · Exposed suspension',radius:.285,speed:1,handling:1.08,brake:1.12},
  {id:'aero-04',name:'Aero 04',detail:'Endurance · Pearl and emerald aero',radius:.235,speed:1.03,handling:1.10,brake:1.12},
  {id:'drift-05',name:'Drift 05',detail:'Drift · Violet low aero',radius:.235,speed:1.01,handling:1.20,brake:1.04},
  {id:'forge-06',name:'Forge 06',detail:'Endurance · Bronze modular frame',radius:.235,speed:.99,handling:1.12,brake:1.16}
].map(spec=>Object.freeze({...spec,shield:0,ammunition:0})));
export const FUTURE_KART_BY_ID = new Map(FUTURE_KART_CONCEPTS.map(k=>[k.id,k]));
