/** No extensions, fetches or GPU probe draws. If the renderer cannot verify
 * WebGL2 highp and the existing façade texture units, keep the old program. */
export function supportsOrdinaryCoating(caps?: {
 isWebGL2?:boolean;
 precision?:string;
 maxTextures?:number;
}){
 return caps?.isWebGL2===true&&caps.precision==='highp'&&
   typeof caps.maxTextures==='number'&&Number.isFinite(caps.maxTextures)&&caps.maxTextures>=8;
}
