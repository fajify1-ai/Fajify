import {BadRequestException} from '@nestjs/common';
export const eventArtworkMaxChars=900000;
export const eventArtworkMaxBytes=675000;
const jpegPrefix='data:image/jpeg;base64,';
/** Bounded JPEG only; never decode arbitrary media as an active document. */
export function eventJpeg(value:unknown,limit=eventArtworkMaxChars):Buffer|undefined{
 if(typeof value!=='string'||value.length>limit||!/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(value))return;
 const encoded=value.slice(jpegPrefix.length);
 if(encoded.length%4!==0)return;
 const bytes=Buffer.from(encoded,'base64');
 if(bytes.toString('base64')!==encoded||bytes.length<5||bytes[0]!==255||bytes[1]!==216||bytes[2]!==255||bytes.at(-2)!==255||bytes.at(-1)!==217)return;
 // Inspect the frame dimensions before serving a new upload, rejecting oversized
 // decoded frames without decoding pixels on the API process.
 let offset=2;
 while(offset+3<bytes.length){
  if(bytes[offset++]!==255)return;
  while(bytes[offset]===255)offset++;
  const marker=bytes[offset++];
  if(marker===0xda||marker===0xd9||offset+2>bytes.length)return;
  if(marker===0x01||marker>=0xd0&&marker<=0xd7)continue;
  const length=bytes.readUInt16BE(offset);
  if(length<2||offset+length>bytes.length)return;
  if([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker)){
   if(length<8)return;
   const h=bytes.readUInt16BE(offset+3),w=bytes.readUInt16BE(offset+5);
   return w>0&&h>0&&w<=1920&&h<=1920?bytes:undefined;
  }
  offset+=length;
 }
}
export function submittedEventArtwork(kind:string,photo:string,value:unknown):Buffer|null|undefined{
 if(value===undefined)return;
 if(kind!=='event')throw new BadRequestException('Event artwork is only available for event listings.');
 if(value==='')return null;
 const bytes=eventJpeg(value);
 if(!photo||!bytes)throw new BadRequestException('Choose a valid JPG or PNG up to 5 MB.');
 return bytes;
}
