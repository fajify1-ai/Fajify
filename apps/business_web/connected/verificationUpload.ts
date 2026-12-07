// Keep the wire filename compatible with UploadInput; never mutate the selected File.
const MAX_NAME = 120;
const extensions: Record<string,string> = {'application/pdf':'.pdf','image/jpeg':'.jpg','image/png':'.png','video/mp4':'.mp4','video/webm':'.webm'};

export function normalizeVerificationFilename(name:string,mime:string):string {
 const leaf=name.split(/[\\/]/).pop()??'';
 const cleaned=leaf.normalize('NFKD').replace(/\p{M}/gu,'').replace(/[^\w .()-]/g,'_').trim();
 const match=cleaned.match(/\.[A-Za-z0-9]{1,10}$/);
 const extension=match?.[0]??extensions[mime]??'';
 const stem=(match?cleaned.slice(0,-extension.length):cleaned).replace(/^[. ]+|[. ]+$/g,'');
 return (/[A-Za-z0-9]/.test(stem)?stem:'document').slice(0,MAX_NAME-extension.length).trimEnd()+extension;
}

export function validVerificationFile(file:File,types:readonly string[]):boolean {
 return types.includes(file.type)&&file.size>=8&&file.size<=5*1024*1024;
}

export async function verificationUploadPayload(file:File,documentType?:string){
 const types=documentType==='business_photo'?['image/jpeg','image/png']:documentType==='business_video'?['video/mp4','video/webm']:['image/jpeg','image/png','application/pdf'];
 if(!validVerificationFile(file,types))throw Error('Select an accepted file between 8 bytes and 5 MB.');
 const bytes=new Uint8Array(await file.arrayBuffer());let binary='';
 for(const byte of bytes)binary+=String.fromCharCode(byte);
 return {name:normalizeVerificationFilename(file.name,file.type),mime:file.type,...(documentType?{documentType}:{}),base64:btoa(binary)};
}
