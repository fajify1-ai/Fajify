import {snapshotEvidence} from './verificationUpload';

// Keep the exact server limit and format rules. Some Android camera/gallery JPEGs
// include motion-photo or vendor metadata after the image end marker, so an image
// that displays correctly may otherwise be refused by the secure evidence API.
const MAX_FILE=2*1024*1024;
const MIN_FILE=12;
const PNG_END=[0,0,0,0,73,69,78,68,174,66,96,130];
const allowed={slip:['image/png','image/jpeg','application/pdf'],selfie:['image/png','image/jpeg']};
type Kind=keyof typeof allowed;
const tailMatches=(bytes:Uint8Array,tail:number[])=>bytes.length>=tail.length&&tail.every((v,i)=>bytes[bytes.length-tail.length+i]===v);
export function completeNinFile(bytes:Uint8Array,mime:string){
 if(bytes.length<MIN_FILE||bytes.length>MAX_FILE)return false;
 if(mime==='image/jpeg')return bytes[0]===255&&bytes[1]===216&&bytes[2]===255&&tailMatches(bytes,[255,217]);
 if(mime==='image/png')return [137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v)&&tailMatches(bytes,PNG_END);
 return mime==='application/pdf'&&String.fromCharCode(...bytes.subarray(0,5))==='%PDF-'&&String.fromCharCode(...bytes.subarray(-1024)).includes('%%EOF');
}
async function stillImage(file:File){
 // Decode the real image, never accept arbitrary bytes or pass the appended video
 // to the identity API. Keep the full image dimensions and correct EXIF orientation.
 const bitmap=await createImageBitmap(file,{imageOrientation:'from-image'});
 try{
  if(!bitmap.width||!bitmap.height||bitmap.width*bitmap.height>24_000_000)throw Error('Choose a smaller photo.');
  const canvas=document.createElement('canvas');
  canvas.width=bitmap.width;canvas.height=bitmap.height;
  const ctx=canvas.getContext('2d');if(!ctx)throw Error('Image processing is unavailable.');
  ctx.drawImage(bitmap,0,0);
  try{
   const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,file.type,0.95));
   if(!blob||blob.type!==file.type||blob.size>MAX_FILE)throw Error('Choose a smaller photo.');
   return new File([blob],file.name,{type:file.type});
  }finally{canvas.width=canvas.height=0;}
 }finally{bitmap.close();}
}
export async function prepareNinEvidence(file:File,kind:Kind):Promise<File>{
 const label=kind==='slip'?'NIN slip':'selfie';
 if(file.size<MIN_FILE||file.size>MAX_FILE||!allowed[kind].includes(file.type))throw Error(kind==='slip'?'Choose a JPEG, PNG or PDF NIN slip up to 2 MB.':'Choose a JPEG or PNG selfie up to 2 MB.');
 const copy=await snapshotEvidence(file);
 const bytes=new Uint8Array(await copy.arrayBuffer());
 if(completeNinFile(bytes,copy.type))return copy;
 if(copy.type==='application/pdf')throw Error('The NIN slip PDF is incomplete. Download it again and select the new copy.');
 try{
  const still=await stillImage(copy);
  if(completeNinFile(new Uint8Array(await still.arrayBuffer()),still.type))return still;
 }catch{/* Fail closed, with a specific recovery instruction. */}
 throw Error('The '+label+' photo could not be prepared. Choose a clear JPEG or PNG photo up to 2 MB.');
}
