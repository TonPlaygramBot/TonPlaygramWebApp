// The box follows the chassis pivot facing either end of the street.
export const ambulanceBody=Object.freeze({halfWidth:1.01,halfDepth:2.72,height:2.45,offset:.2});
export const ambulanceActive=a=>a?.age>0 && a.phase!=='idle';
