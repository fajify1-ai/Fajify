export type PromoCode={id:string;code:string;discountKind:'percent'|'fixed';discountValue:string;expiresAt:string;usageLimit:number;perPersonLimit:number;eventIds:string[];active:boolean;used:number;held:number};
type PromoInput=Pick<PromoCode,'code'|'discountKind'|'discountValue'|'expiresAt'|'usageLimit'|'perPersonLimit'|'eventIds'>;
export function promoInput(codeInput:string,discountInput:string,end:string,usageLimit:number,perPersonLimit:number,eventIds:string[]):PromoInput|null{
 const code=codeInput.trim().toUpperCase(),off=discountInput.trim();
 let discountKind:PromoInput['discountKind'],discountValue:string;
 if(/^(?:[1-9][0-9]?)%$/.test(off)){discountKind='percent';discountValue=off.slice(0,-1);}
 else if(/^₦?\s*[0-9]+(?:,[0-9]{3})*(?:\.[0-9]{1,2})?$/.test(off)){
  const [whole,fraction='']=off.replace(/[₦,\s]/g,'').split('.');
  const amount=BigInt(whole)*BigInt(100)+BigInt(fraction.padEnd(2,'0'));
  if(amount<=BigInt(0)||amount>BigInt("9007199254740991"))return null;
  discountKind='fixed';discountValue=amount.toString();
 }else return null;
 // Expiration is the end of the selected calendar day in the merchant's WAT zone.
 const instant=new Date(end+'T23:59:59.999+01:00');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(end)||!Number.isFinite(instant.getTime())||instant.getTime()<=Date.now()||new Date(instant.getTime()+3600000).toISOString().slice(0,10)!==end||
 !/^[A-Z0-9_-]{2,32}$/.test(code)||!Number.isSafeInteger(usageLimit)||usageLimit<1||!Number.isSafeInteger(perPersonLimit)||perPersonLimit<1||perPersonLimit>usageLimit)return null;
 return {code,discountKind,discountValue,expiresAt:instant.toISOString(),usageLimit,perPersonLimit,eventIds};
}
export type TicketClass={id:string;name:string;priceMinor:string;capacity:number;held:number;issued:number;remaining:number;active:boolean};
export function classInput(nameInput:string,priceInput:string,capacity:number){
 const name=nameInput.trim();
 if(name.length<1||name.length>80||!Number.isSafeInteger(capacity)||capacity<1||capacity>1000000||!/^\d+(?:\.\d{1,2})?$/.test(priceInput))return null;
 const [whole,fraction='']=priceInput.split('.');
 const price=BigInt(whole)*BigInt(100)+BigInt(fraction.padEnd(2,'0'));
 if(price<=BigInt(0)||price>BigInt("9007199254740991"))return null;
 return {name,priceMinor:price.toString(),capacity};
}
export function validTicketClassList(value:unknown):value is {items:TicketClass[]}{
 if(!value||typeof value!=='object'||!('items' in value)||!Array.isArray(value.items))return false;
 return value.items.every((raw:unknown)=>{
  if(!raw||typeof raw!=='object')return false;
  const row=raw as TicketClass;
  return typeof row.id==='string'&&typeof row.name==='string'&&row.name.length>0&&typeof row.priceMinor==='string'&&/^\d{1,16}$/.test(row.priceMinor)&&Number.isSafeInteger(Number(row.priceMinor))&&BigInt(row.priceMinor)>BigInt(0)&&typeof row.active==='boolean'&&[row.capacity,row.held,row.issued,row.remaining].every(n=>Number.isSafeInteger(n)&&n>=0)&&row.held+row.issued+row.remaining<=row.capacity;
 });
}
export function validPromoList(value:unknown):value is {items:PromoCode[]}{
 if(!value||typeof value!=='object'||!('items' in value)||!Array.isArray(value.items))return false;
 return value.items.every((raw:unknown)=>{
  if(!raw||typeof raw!=='object')return false;
  const row=raw as PromoCode;
  return typeof row.id==='string'&&typeof row.code==='string'&&/^[A-Z0-9_-]{2,32}$/.test(row.code)&&['percent','fixed'].includes(row.discountKind)&&typeof row.discountValue==='string'&&/^\d{1,16}$/.test(row.discountValue)&&Number.isSafeInteger(Number(row.discountValue))&&Number(row.discountValue)>0&&(row.discountKind!=='percent'||Number(row.discountValue)<100)&&typeof row.expiresAt==='string'&&Number.isFinite(Date.parse(row.expiresAt))&&typeof row.active==='boolean'&&[row.usageLimit,row.perPersonLimit,row.used,row.held].every(n=>Number.isSafeInteger(n)&&n>=0)&&row.perPersonLimit>=1&&row.perPersonLimit<=row.usageLimit&&row.used+row.held<=row.usageLimit&&Array.isArray(row.eventIds)&&row.eventIds.every(id=>typeof id==='string');
 });
}
