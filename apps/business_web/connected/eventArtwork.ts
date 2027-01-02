import {thumbnailFromBitmap} from './thumbnail';
export const eventArtworkDataLimit=900000;
export const eventArtworkMaxSide=1920;
export function eventArtworkDimensions(width:number,height:number,maxSide=eventArtworkMaxSide){
 const scale=Math.min(1,maxSide/Math.max(width,height));
 return {width:Math.max(1,Math.round(width*scale)),height:Math.max(1,Math.round(height*scale))};
}
/** Keep the small existing catalogue image and a separate high-quality flyer.
 * Canvas removes location/EXIF metadata and never enlarges small uploads.
 */
export async function eventArtworkPhotos(file:File){
 if(!['image/jpeg','image/png'].includes(file.type)||file.size>5*1024*1024)
  throw Error('Choose a valid JPG or PNG up to 5 MB.');
 const bitmap=await createImageBitmap(file);
 try{
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
  if(!ctx)throw Error('Photo preview unavailable.');
  // The output ceiling is a bandwidth limit, not a minimum dimension.
  // Prefer large dimensions and high JPEG quality, reducing only as needed.
  for(const side of [1920,1600,1280,1024,768]){
   const {width,height}=eventArtworkDimensions(bitmap.width,bitmap.height,side);
   canvas.width=width;canvas.height=height;
   ctx.fillStyle='#fff';ctx.fillRect(0,0,width,height);ctx.drawImage(bitmap,0,0,width,height);
   for(const quality of [0.92,0.87,0.82]){
    // Encode asynchronously to avoid repeatedly blocking mobile UI during selection.
    const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));
    if(!blob||blob.type!=='image/jpeg'||Math.ceil(blob.size/3)*4+'data:image/jpeg;base64,'.length>eventArtworkDataLimit)continue;
    const artwork=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>typeof reader.result==='string'?resolve(reader.result):reject(Error('Photo preview unavailable.'));reader.onerror=()=>reject(Error('Photo preview unavailable.'));reader.readAsDataURL(blob)});
    if(artwork.startsWith('data:image/jpeg;base64,/9j/')&&artwork.length<=eventArtworkDataLimit){
     return {artwork,thumbnail:thumbnailFromBitmap(bitmap,null)};
    }
   }
  }
  throw Error('Photo preview unavailable.');
 }finally{bitmap.close();}
}
