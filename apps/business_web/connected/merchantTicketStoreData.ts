import {eventVenueLabel} from './eventVenue';
import type {MerchantRow} from '@faji/web-ui/types';
import type {TicketStoreClass,TicketStoreEvent} from '@faji/web-ui/ticket-storefront';
import type {EventRead} from './merchantEventData';
import {validTicketClassList} from './ticketManagement';
import type {EventPublicLink} from './eventPublicLinkModel';
export type PreviewTicketItem=MerchantRow&{description?:string;menu_photo?:string;service_paused?:boolean};
export type PreviewEvent={event:TicketStoreEvent;end?:string;capacity:number|null;link:EventPublicLink|null;published:boolean};
const price=(value:unknown)=>typeof value==='string'&&/^\d{1,16}$/.test(value)&&Number.isSafeInteger(Number(value))&&Number(value)>0?Number(value):null;
export function ticketStoreItems(items:PreviewTicketItem[],draftPreview:boolean){
 return items.filter(i=>i.kind==='event'&&i.active!==false&&i.service_paused!==true&&typeof i.name==='string'&&!!i.name.trim()&&(draftPreview||i.published===true));
}
export function previewEvent(item:PreviewTicketItem,config:EventRead,classes:unknown,link:EventPublicLink|null,media?:string,location?:string,draftPreview=false,now=Date.now()):PreviewEvent{
 const stock=config.inventory;
 const cutoff=stock?.saleClosesAt;
 const canChoose=!!stock&&(draftPreview||item.published!==true||stock.saleEligible===true&&Date.parse(stock.startsAt)>now&&(!cutoff||Date.parse(cutoff)>now));
 const aggregate=stock?Math.max(0,draftPreview||item.published!==true?stock.remaining:stock.saleRemaining??stock.remaining):null;
 const rows:TicketStoreClass[]=[];
 if(validTicketClassList(classes)){
  // Never substitute the catalogue's legacy price when explicit classes exist (including all-paused classes).
  for(const row of classes.items.filter(c=>c.active)){
   const minor=price(row.priceMinor);
   if(minor===null||item.currency!=='NGN')continue;
   rows.push({id:row.id,name:row.name,priceMinor:minor,currency:item.currency,remaining:aggregate===null||aggregate===0||!canChoose?row.remaining:Math.min(row.remaining,aggregate),...(!draftPreview&&cutoff?{salesEnd:cutoff}:{}),unavailable:!canChoose||aggregate===0&&row.remaining>0});
  }
  if(classes.items.length===0&&stock&&item.currency==='NGN'){
   const minor=price(item.price_minor);
   if(minor!==null)rows.push({id:item.id+'-standard',name:'Ticket',priceMinor:minor,currency:item.currency,remaining:canChoose&&aggregate!==0?aggregate??0:stock.remaining,...(!draftPreview&&cutoff?{salesEnd:cutoff}:{}),unavailable:!canChoose||aggregate===0&&stock.remaining>0});
  }
 }
 return {event:{id:item.id,name:item.name!,slug:link?.slug??undefined,startsAt:config.start,location:eventVenueLabel(item,location),venueLatitude:item.venue_latitude,venueLongitude:item.venue_longitude,description:item.description,imageUrl:item.menu_photo||media,classes:rows},end:config.end,capacity:canChoose?aggregate:0,link,published:item.published===true};
}
export function visiblePreviewEvents(events:PreviewEvent[],draftPreview:boolean,now:number){
 return events.filter(row=>{const end=row.end&&Date.parse(row.end);return draftPreview&&!row.published||!end||end>now;}).sort((a,b)=>(Date.parse(a.event.startsAt??'')||Number.MAX_SAFE_INTEGER)-(Date.parse(b.event.startsAt??'')||Number.MAX_SAFE_INTEGER));
}
export function changePreviewQuantity(quantities:Record<string,number>,event:PreviewEvent,id:string,quantity:number,max=50){
 const row=event.event.classes.find(c=>c.id===id);
 if(!row||row.unavailable||!Number.isSafeInteger(quantity)||quantity<0||quantity>row.remaining||quantity>max)return quantities;
 const result={...quantities,[id]:quantity},total=event.event.classes.reduce((sum,c)=>sum+(result[c.id]??0),0),amount=event.event.classes.reduce((sum,c)=>sum+BigInt(result[c.id]??0)*BigInt(c.priceMinor),BigInt(0));
 return total<=max&&(event.capacity===null||total<=event.capacity)&&amount<=BigInt(Number.MAX_SAFE_INTEGER)?result:quantities;
}
