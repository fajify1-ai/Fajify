export const TICKET_LINK_ORIGIN='https://ticket.fajify.com/';
export type EventPublicLink={slug:string|null;url:string|null;published:boolean};
export function validEventSlug(input:string){
 return input.length>=3&&input.length<=64&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(input);
}
export function suggestEventSlug(name:string){
 const slug=name.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,64).replace(/-+$/g,'');
 return validEventSlug(slug)?slug:'';
}
export function readEventPublicLink(raw:unknown):EventPublicLink|null{
 if(!raw||typeof raw!=='object')return null;
 const link=raw as EventPublicLink;
 if(typeof link.published!=='boolean')return null;
 if(link.slug===null&&link.url===null)return link;
 if(typeof link.slug!=='string'||!validEventSlug(link.slug)||link.url!==TICKET_LINK_ORIGIN+link.slug)return null;
 return link;
}
export function shareableEventUrl(link:EventPublicLink|null,allowed:boolean){
 return allowed&&link?.published&&link.slug!==null?link.url:null;
}
export async function shareEventUrl(url:string,title:string,nativeShare=false){
 if(nativeShare&&typeof navigator.share==='function'){
  try{await navigator.share({title,url});return 'shared' as const}
  catch(e){if(e instanceof Error&&e.name==='AbortError')return 'cancelled' as const;throw e}
 }
 if(!navigator.clipboard?.writeText)throw Error('Copy this link manually.');
 await navigator.clipboard.writeText(url);
 return 'copied' as const;
}
