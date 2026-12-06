// Public-facing commercial/community shells only. These are original game
// interiors, not surveyed plans and not additional real entrances.
const entries = [
 ['331538013','Galeria e lagjes','straight-north'],
 ['332164769','Atelie e lagjes',false],
 ['336992773','Dyqan i lagjes',false],
 ['475524245','Qendër tregtare',false],
 ['478297117','Dyqane të lagjes',false],
 ['486127507','Kafe e lagjes',false],
 ['555982514','Kafe e lagjes',false],
 ['638738998','Galeria e lagjes','straight-south'],
 ['696985919','Kënd tregtar',false],
 ['725681028','Dyqan i lagjes','straight-north'],
 ['836446502','Galeria e dyqaneve',true],
 ['320979761','Qendër kulturore',true],
];
export const PLAYABLE_FOYERS = new Map(entries.map(([id,label,stairs])=>[id,Object.freeze({label,stairs})]));
