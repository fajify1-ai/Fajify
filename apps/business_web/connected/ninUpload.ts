// Identity files retain their original pixels and resolution. Android motion
// photos may append a video after the actual still image; extract that still
// by following the container's structure, without decoding or resizing it.
const MAX_FILE=5*1024*1024;
const PNG_HEADER=[137,80,78,71,13,10,26,10],PNG_END=[0,0,0,0,73,69,78,68,174,66,96,130];
const allowed={slip:['image/png','image/jpeg','application/pdf'],selfie:['image/png','image/jpeg']};
type Kind=keyof typeof allowed;
const matches=(bytes:Uint8Array,signature:number[],at=0)=>at>=0&&signature.every((v,i)=>bytes[at+i]===v);
function jpegEnd(bytes:Uint8Array){
 if(!matches(bytes,[255,216,255]))return null;
 let pos=2,inScan=false,seenScan=false;
 while(pos<bytes.length){
  if(inScan){while(pos<bytes.length&&bytes[pos]!==255)pos++;if(pos>=bytes.length)return null;}
  else if(bytes[pos]!==255)return null;
  while(bytes[pos]===255)pos++;
  if(pos>=bytes.length)return null;
  const marker=bytes[pos++];
  if(inScan&&(marker===0||marker>=0xd0&&marker<=0xd7))continue; // stuffed byte or restart
  inScan=false;
  if(marker===0xd9)return seenScan?pos:null;
  if(marker===0xd8||marker===0||marker>=0xd0&&marker<=0xd7)return null;
  if(marker===1)continue;
  if(pos+2>bytes.length)return null;
  const length=(bytes[pos]<<8)|bytes[pos+1];
  if(length<2||pos+length>bytes.length)return null;
  pos+=length;
  if(marker===0xda){seenScan=true;inScan=true;}
 }
 return null;
}
function pngEnd(bytes:Uint8Array){
 if(!matches(bytes,PNG_HEADER))return null;
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 let pos=8,header=false,data=false;
 while(pos+12<=bytes.length){
  const length=view.getUint32(pos),end=pos+12+length;
  if(end>bytes.length)return null;
  const type=String.fromCharCode(...bytes.subarray(pos+4,pos+8));
  if(!header){if(type!=='IHDR'||length!==13)return null;header=true;}
  if(type==='IDAT')data=true;
  if(type==='IEND')return data&&matches(bytes,PNG_END,pos)?end:null;
  pos=end;
 }
 return null;
}
export function completeNinFile(bytes:Uint8Array,mime:string){
 if(bytes.length>MAX_FILE)return false;
 if(mime==='image/jpeg')return jpegEnd(bytes)===bytes.length;
 if(mime==='image/png')return pngEnd(bytes)===bytes.length;
 return mime==='application/pdf'&&String.fromCharCode(...bytes.subarray(0,5))==='%PDF-'&&String.fromCharCode(...bytes.subarray(-1024)).includes('%%EOF');
}
export async function prepareNinEvidence(file:File,kind:Kind):Promise<File>{
 const label=kind==='slip'?'NIN slip':'selfie';
 if(file.size>MAX_FILE||!allowed[kind].includes(file.type))throw Error(kind==='slip'?'Choose a JPEG, PNG or PDF NIN slip up to 5 MB.':'Choose a JPEG or PNG selfie up to 5 MB.');
 let bytes:Uint8Array<ArrayBuffer>;
 try{bytes=new Uint8Array(await file.arrayBuffer());if(bytes.length!==file.size)throw Error();}
 catch{throw Error('Could not read this file. Save it to your device and select it again from Files.');}
 if(completeNinFile(bytes,file.type))return new File([bytes],file.name,{type:file.type,lastModified:file.lastModified});
 if(file.type==='application/pdf')throw Error('The NIN slip PDF is incomplete. Download it again and select the new copy.');
 const end=file.type==='image/jpeg'?jpegEnd(bytes):pngEnd(bytes);
 if(end!==null&&end<bytes.length){
  const image=bytes.slice(0,end);
  if(completeNinFile(image,file.type))return new File([image],file.name,{type:file.type,lastModified:file.lastModified});
 }
 throw Error('The '+label+' file is incomplete or not a valid image. Choose a JPEG or PNG photo up to 5 MB.');
}
