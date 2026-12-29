// Uniformly spaced measurements. Harmonic-mean tangents keep the spline
// monotone between samples, including flat runs and sharp changes of slope.
function tangent(a:number,b:number){
 return a*b>0 ? 2*a*b/(a+b) : 0
}

export function anatomicalSection(samples:readonly number[],t:number){
 const last=samples.length-1
 if(t<=0)return samples[0]
 if(t>=last)return samples[last]
 const i=Math.floor(t),u=t-i
 const a=samples[i],b=samples[i+1],slope=b-a
 const m=i===0?slope:tangent(a-samples[i-1],slope)
 const n=i+1===last?slope:tangent(slope,samples[i+2]-b)
 return a+slope*u*u*(3-2*u)+u*(1-u)*((1-u)*m-u*n)
}
