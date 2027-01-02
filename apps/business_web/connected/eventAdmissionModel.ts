export type AdmissionRow={key:string;name:string;ticketClassName:string|null;status:'issued'|'redeemed'};
export type AdmissionPage={total:number;checkedIn:number;items:AdmissionRow[];nextOffset:number|null};
export function readAdmissionPage(value:unknown,limit:number,offset:number):AdmissionPage|null{
 if(!value||typeof value!=='object')return null;
 const page=value as AdmissionPage;
 const count=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;
 if(!count(page.total)||!count(page.checkedIn)||page.checkedIn>page.total||!Array.isArray(page.items)||page.items.length>limit||
   !page.items.every(item=>item&&typeof item.key==='string'&&item.key.length>0&&typeof item.name==='string'&&item.name.trim().length>0&&(item.ticketClassName===null||typeof item.ticketClassName==='string')&&['issued','redeemed'].includes(item.status))||
   new Set(page.items.map(item=>item.key)).size!==page.items.length)return null;
 if(limit===0)return page.items.length===0&&page.nextOffset===null?page:null;
 if(page.items.length>Math.max(0,page.total-offset))return null;
 const expected=offset+page.items.length;
 if(page.nextOffset!==null&&(!count(page.nextOffset)||page.nextOffset!==expected||page.nextOffset<=offset||page.nextOffset>=page.total))return null;
 if(page.nextOffset===null&&expected<page.total)return null;
 return page;
}
