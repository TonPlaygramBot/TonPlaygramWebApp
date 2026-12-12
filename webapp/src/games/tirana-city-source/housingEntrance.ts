// Existing wall-local units (metres). Keep all hardware within the old sill
// projection. The only deeper piece is the overhead rain cover at 2.73 m.
type Wall = (material:number,u:number,y:number,w:number,h:number,d:number,offset:number,color?:number)=>void;
const enamel = [0x30554e, 0x3b5264, 0x704641, 0x475355, 0x385d67];

export function apartmentEntrance(wall:Wall,u:number,seed:number) {
  const paint = enamel[seed%enamel.length];
  const side = seed%2 ? 1 : -1;
  const metal = (x:number,y:number,w:number,h:number,d:number,z:number,tint=paint) =>
    wall(3,u+side*x,y,w,h,d,z,tint);

  // Travertine surround with a deep shadow line, a narrow stationary leaf
  // and a continuous top light above the entrance.
  wall(1,u,1.39,2.08,2.72,.08,.087);
  wall(4,u,1.345,1.79,2.64,.055,.151);
  wall(2,u,1.58,1.61,2.01,.026,.193);
  for (const x of [-.814,-.251,.814]) metal(x,1.34,.062,2.52,.067,.228);
  for (const y of [.115,.764,2.212,2.576]) metal(0,y,1.67,.068,.068,.23);
  for (const [x,w] of [[-.53,.48],[.28,.992]]) {
    metal(x,.447,w,.596,.033,.218);
    metal(x,.2,w-.02,.102,.019,.244,0x9c9583);
    if (seed%3===1) metal(x,1.53,w,.04,.044,.237);
  }
  for (let i=0;i<12;i++) {
    const x = -.74+i*.134;
    if (Math.abs(x+.251)>.052) metal(x,.504,.019,.434,.013,.241,0x223336);
  }
  // Raised pull and brushed aluminium lock plate.
  metal(-.144,1.23,.093,.423,.047,.244,0xb9b3a1);
  for (const y of [1.075,1.383]) metal(-.144,y,.029,.029,.094,.309,0x77776b);
  metal(-.144,1.23,.037,.34,.035,.36,0xc9ab74);

  // Inset call panel, speaker, button bank and individual name strips.
  const x=u+side*1.069;
  wall(4,x,1.42,.256,.546,.09,.142);
  wall(3,x,1.42,.23,.512,.026,.20,0x989b94);
  for(let i=0;i<3;i++) wall(4,x,1.618-i*.028,.154,.011,.012,.218);
  for(let i=0;i<5;i++) {
    wall(1,x-side*.025,1.493-i*.062,.106,.032,.014,.221);
    wall(4,x+side*.057,1.493-i*.062,.028,.033,.02,.223);
  }

  // Folded rain cap and return lip with a slim soffit light.
  wall(4,u,2.783,2.39,.075,.66,.379);
  metal(0,2.831,2.46,.046,.713,.399,seed%2 ? 0x8d9393 : paint);
  metal(0,2.771,2.46,.095,.036,.739);
  wall(1,u,2.714,.51,.056,.115,.407);
}

export function apartmentGrille(wall:Wall,u:number,y:number,seed:number) {
  const paint = seed%2 ? 0x343e41 : 0x4f514e;
  for (let i=-3;i<=3;i++) wall(3,u+i*.208,y,.024,1.624,.024,.305,paint);
  for (const h of [-.791,.791]) wall(3,u,y+h,1.346,.041,.073,.302,paint);
  // Small square collars on a pair of crossbars for alternating blocks.
  for (const h of [-.273,.273]) {
    wall(3,u,y+h,1.33,.025,.02,.327,paint);
    if (seed%3===0) for (const i of [-2,0,2]) wall(3,u+i*.208,y+h,.061,.061,.022,.341,0x736d5f);
  }
}
