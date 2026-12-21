const brandedJpegPattern = '^data:image/jpeg;base64,/9j/[A-Za-z0-9+/]+={0,2}$';
export const maximumVenueCoverDataLength = 44000;

// Used in the public venue read model, so media bytes stay out of JSON list pages.
export const publishedBrandCover = `length(p.brand_images->>'cover') <= ${maximumVenueCoverDataLength}
 AND p.brand_images->>'cover' ~ '${brandedJpegPattern}'`;

export function brandedVenueCover(value: unknown) {
 if(typeof value!=='string'||value.length>maximumVenueCoverDataLength||!new RegExp(brandedJpegPattern).test(value))return undefined;
 const encoded=value.slice('data:image/jpeg;base64,'.length);
 if(encoded.length%4!==0)return undefined;
 const bytes=Buffer.from(encoded,'base64');
 return bytes.length>4&&bytes[0]===0xff&&bytes[1]===0xd8&&bytes.at(-2)===0xff&&bytes.at(-1)===0xd9?bytes:undefined;
}

export function publicMediaHosts() {
 return (process.env.PUBLIC_MEDIA_HOSTS??'').split(',').map(v=>v.trim().toLowerCase()).filter(Boolean);
}

export function approvedPublicMediaUrl(value: string, hosts: readonly string[]) {
 try {
  const url=new URL(value);
  return url.protocol==='https:'&&!url.username&&!url.password&&!url.search&&!url.hash&&
   (!url.port||url.port==='443')&&hosts.includes(url.hostname.toLowerCase());
 }catch{return false;}
}
