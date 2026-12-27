export const POST_OFFSET=.46;
export const POST_RADIUS=.072;

// Reviewed render offsets in metres. The map point stays at its source.
// Check both coordinates so a relocated fixture never inherits an old fit.
// [kind, original x, original z, dx, dz, optional yaw adjustment in degrees]
const fits=new Map([
 // Rotated 24 cm plinths at ground-level walls. Leave space for the
 // printed face too where a facade extends along the side of the post.
 ['node/1844141180',['stop',-1326.52,1771.08,.08,-.23]],
 ['node/4553150934',['stop',-1192.94,139.52,0,.02]],
 ['node/4680096271',['stop',1618.77,-321.93,.23,-.23]],
 ['node/5348083015',['stop',2177.01,-482.27,.02,-.02]],
 ['node/6373598011',['stop',1183.99,-644.28,-.12,.06]],
 ['way/467590524',['parking',2465.36,-424.29,-.02,-.13]],
 ['way/1171011995',['parking',-4337.55,-2134.75,.36,.15]],
 ['way/1180467052',['parking',-1832.82,471.3,.37,-.13]],
 ['way/1558288319',['parking',-3598.36,-2223.88,-.11,-.07]],
 // Twin supports at the joined asphalt edge.
 ['way/37232332',['direction',-3625.58,-1773.84,0,-.13]],
 ['way/317208532',['direction',1443.38,2704.16,0,.02]],
 ['way/358955876',['direction',1762.3,2212.57,-.02,-.06]],
 ['way/464763584',['direction',-3547.19,-1653.4,-.02,.02]],
 ['way/469058310',['direction',1385.32,2688.75,0,-.27]],
 // The Selite / Tirane median needs an angled board to fit both feet.
 ['way/562022047',['direction',-1428.26,1554.67,.25,.36,21]],
 ['way/624942332',['direction',1832.4,2254.5,.24,-.09]]
]);

export function signMount(p){
 const fit=fits.get(p.id);
 if(!fit||p.kind!==fit[0]||p.x!==fit[1]||p.z!==fit[2])return p;
 return {...p,x:p.x+fit[3],z:p.z+fit[4],yaw:p.yaw+(fit[5]??0)*Math.PI/180};
}
