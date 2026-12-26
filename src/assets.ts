import {appImageCheck,encodedImageDimensions} from './image-spec'
import {type ImageAsset} from './model'
const db=()=>new Promise<IDBDatabase>((ok,no)=>{const r=indexedDB.open('ua-tool-assets-v1',1);r.onupgradeneeded=()=>r.result.createObjectStore('images');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)})
export async function ingestImage(file:File):Promise<ImageAsset>{if(!['image/png','image/jpeg'].includes(file.type))throw Error('Only PNG and JPEG supported');if(file.size>5*1024*1024)throw Error('Image exceeds 5 MB limit');const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer()))).map(x=>x.toString(16).padStart(2,'0')).join('');const b=await createImageBitmap(file);const dims=encodedImageDimensions(new Uint8Array(await file.arrayBuffer()));const reason=!dims?'Cannot read original PNG/JPEG dimensions':appImageCheck(dims.width,dims.height).error||appImageCheck(b.width,b.height).error;if(reason){b.close();throw Error(reason)}const canvas=document.createElement('canvas');const scale=Math.min(1,180/Math.max(b.width,b.height));canvas.width=Math.max(1,Math.round(b.width*scale));canvas.height=Math.max(1,Math.round(b.height*scale));canvas.getContext('2d')!.drawImage(b,0,0,canvas.width,canvas.height);const preview=canvas.toDataURL('image/jpeg',.65);const out={id:hash,name:file.name,width:b.width,height:b.height,size:file.size,preview};b.close();const d=await db();await new Promise<void>((ok,no)=>{const tx=d.transaction('images','readwrite');tx.objectStore('images').put(file,hash);tx.oncomplete=()=>ok();tx.onerror=()=>no(tx.error)});d.close();return out}

// Never use D1 thumbnail for a real ad. Retrieve the exact locally uploaded original.
export async function originalImage(id:string):Promise<Blob>{
 const d=await db();try{return await new Promise<Blob>((ok,no)=>{const tx=d.transaction('images','readonly'),r=tx.objectStore('images').get(id);r.onsuccess=()=>r.result instanceof Blob?ok(r.result):no(Error('Original image not available in this browser. Re-upload the original file in Creative Library.'));r.onerror=()=>no(r.error)})}finally{d.close()}
}
export const imageBase64=(blob:Blob)=>new Promise<string>((ok,no)=>{const r=new FileReader();r.onload=()=>ok(String(r.result).split(',')[1]);r.onerror=()=>no(r.error);r.readAsDataURL(blob)})
export async function restoreOriginal(file:File,expected:Set<string>):Promise<string>{
 if(!['image/png','image/jpeg'].includes(file.type)||file.size>5*1024*1024)throw Error('Only PNG/JPEG up to 5 MB')
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer()))).map(v=>v.toString(16).padStart(2,'0')).join('')
 if(!expected.has(hash))throw Error('File does not match an original in this selected batch')
 const d=await db();try{await new Promise<void>((ok,no)=>{const tx=d.transaction('images','readwrite');tx.objectStore('images').put(file,hash);tx.oncomplete=()=>ok();tx.onerror=()=>no(tx.error)})}finally{d.close()}
 return hash
}
