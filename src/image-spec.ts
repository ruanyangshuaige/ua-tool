// Google Ads App campaign static images: https://support.google.com/google-ads/answer/9948381
// Use the 1% aspect-ratio tolerance documented for App campaign image assets.
export const APP_IMAGE_SPECS = [
 {label:'Square 1:1',ratio:1,minWidth:200,minHeight:200},
 {label:'Landscape 1.91:1',ratio:1.91,minWidth:600,minHeight:314},
 {label:'Portrait 4:5',ratio:0.8,minWidth:320,minHeight:400},
] as const
export function appImageCheck(width:number,height:number){
 const dimensions=width+' × '+height
 if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<=0||height<=0)return {error:'Invalid image dimensions',label:''}
 const spec=APP_IMAGE_SPECS.find(s=>Math.abs(width/height/s.ratio-1)<=0.01+Number.EPSILON)
 if(!spec)return {error:dimensions+' — unsupported image ratio. Use 1:1, 1.91:1 or 4:5 (not 9:16 or 16:9).',label:''}
 if(width<spec.minWidth||height<spec.minHeight)return {error:dimensions+' — '+spec.label+' requires at least '+spec.minWidth+' × '+spec.minHeight+' px.',label:spec.label}
 return {error:'',label:spec.label}
}
// Read stored PNG/JPEG dimensions; not a full image decoder. Google still checks actual media.
export function encodedImageDimensions(bytes:Uint8Array):{width:number;height:number}|null{
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
 if(bytes.length>=33&&[137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v)&&view.getUint32(8)===13&&String.fromCharCode(...bytes.subarray(12,16))==='IHDR'){
  return {width:view.getUint32(16),height:view.getUint32(20)}
 }
 if(bytes.length<4||bytes[0]!==255||bytes[1]!==216)return null
 const sof=new Set([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf])
 let p=2
 while(p<bytes.length){
  if(bytes[p++]!==255)return null
  while(p<bytes.length&&bytes[p]===255)p++
  const marker=bytes[p++]
  if(marker===undefined||marker===0||marker===0xda||marker===0xd9)return null
  if(marker===1||(marker>=0xd0&&marker<=0xd7))continue
  if(p+2>bytes.length)return null
  const n=view.getUint16(p)
  if(n<2||p+n>bytes.length)return null
  if(sof.has(marker)){
   if(n<8)return null
   return {width:view.getUint16(p+5),height:view.getUint16(p+3)}
  }
  p+=n
 }
 return null
}
