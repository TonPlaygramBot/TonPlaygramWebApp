// Career lobby and city share role IDs, proportions and source rigs.
export const venueMediaRoles=/** @type {const} */ ([
  {id:'media-ergi',name:'Ergi Qoku',height:1.90,citizen:0,dx:-1.22,dz:.24,yaw:.67},
  {id:'media-norest',name:'Norest Reka',height:1.68,citizen:1,dx:1.22,dz:.23,yaw:-.67},
  {id:'media-turi',name:'Turi Media',height:1.78,citizen:3,dx:-.34,dz:1.48,yaw:2.86}
]);

export const marchCompanions=/** @type {const} */ ([
  ...venueMediaRoles,
  {id:'media-ali',name:'Ali',height:1.90,citizen:2}
]);
