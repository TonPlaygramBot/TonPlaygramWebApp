// Bundled rights-cleared models only. Do not substitute non-commercial or RPM assets.
export const ROYALE_HUMANS=Object.freeze([
 {id:'royale-field',label:'Field',sourceId:'royale-field',url:'/assets/tirana-streets/battle-royale/field.glb',roles:['civilian'],licence:'MakeHuman CC0, credited clothing CC BY / CC BY 4.0'},
 {id:'royale-maya',label:'Maya',sourceId:'athlete-female',url:'/assets/table-tennis/athlete-female.glb',roles:['civilian'],licence:'Quaternius CC0'},
 {id:'royale-night',label:'Night',sourceId:'royale-night',url:'/assets/tirana-streets/battle-royale/night.glb',roles:['civilian'],licence:'MakeHuman CC0, credited clothing CC BY / CC BY 4.0'},
 {id:'royale-tactical',label:'Tactical',sourceId:'danlyvostok-tactical',url:'/assets/tirana-streets/players/tactical.glb',roles:['civilian'],licence:'DanlyVostok CC BY 4.0'},
 {id:'royale-polish',label:'Polish',sourceId:'buh-polish',url:'/assets/tirana-streets/players/polish.glb',roles:['civilian'],licence:'buh CC BY 4.0'}
]);

// Legacy appearances can still be requested explicitly by saved rounds.
export const ROYALE_RESERVES=Object.freeze([
 {id:'royale-adrian',label:'Adrian',sourceId:'athlete-male',url:'/assets/table-tennis/athlete-male.glb',roles:['civilian'],licence:'Quaternius CC0'},
 {id:'royale-operator',label:'City Operator',sourceId:'quaternius-operator',url:'/assets/tirana-streets/living/operator.glb',roles:['civilian'],licence:'Quaternius CC0'}
]);
export const ROYALE_CATALOGUE=Object.freeze([...ROYALE_HUMANS,...ROYALE_RESERVES]);
