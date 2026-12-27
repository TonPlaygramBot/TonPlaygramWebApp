/** Snow-only selection. Every entry is a checked existing raceCatalog segment,
 * not a new map. Do not add unvalidated routes or mutate shared city geometry. */
export const SNOW_SLED_COURSES = Object.freeze([
 Object.freeze({id:'tirana-prokop-mima',label:'Dëshmorët e Kombit · Lana',distance:210,drop:7}),
 Object.freeze({id:'tirana-myslym-shyri',label:'Myslym Shyri · Sami Frashëri',distance:175,drop:6.4}),
 Object.freeze({id:'tirana-gjollesha-lana',label:'Bajram Curri · Ibrahim Rugova',distance:245,drop:7.8})
] as const);
export type SnowSledCourse = typeof SNOW_SLED_COURSES[number];
export type SnowSledCourseId = SnowSledCourse['id'];
export function resolveSnowSledCourse(id:string=SNOW_SLED_COURSES[0].id):SnowSledCourse {
 const course=SNOW_SLED_COURSES.find(c=>c.id===id);
 if(!course)throw new RangeError('Choose a validated winter sprint.');
 return course;
}
export function snowSledCourseOptions(course:SnowSledCourse){return {targetLength:course.distance,maxDrop:course.drop,berms:true};}
