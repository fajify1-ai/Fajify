import {BadRequestException} from '@nestjs/common';

export interface HistoryPage {limit:number; status?:string; before?:string; record?:string; active?:boolean}

export function historyPage(query:Record<string,unknown>,statuses:readonly string[]):HistoryPage {
 const {limit='25',status,before,record}=query;
 if(typeof limit!=='string'||!/^([1-9][0-9]?|100)$/.test(limit)||
    (status!==undefined&&(typeof status!=='string'||!statuses.includes(status)))||
    (record!==undefined&&(before!==undefined||status!==undefined||typeof record!=='string'||!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(record)))||
    (before!==undefined&&(typeof before!=='string'||!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(before))))
  throw new BadRequestException('Invalid history page');
 return {limit:Number(limit),status,before,record};
}

// Resolve the cursor within the same branch, retaining PostgreSQL timestamp precision.
export function historySource(table:'business_orders'|'business_reservations',page:HistoryPage|undefined,values:unknown[]){
 if(!page)return table;
 const status=page.status?' AND status=$'+values.push(page.status):'';
 const exact=page.record?' AND id=$'+values.push(page.record):'';
 const active=page.active?" AND status IN ('placed','accepted','preparing','ready')":'';
 const cursor=page.before?' AND (created_at,id)<(SELECT created_at,id FROM '+table+
  ' WHERE business_id=$1 AND branch_id=$2 AND id=$'+values.push(page.before)+')':'';
 return '(SELECT * FROM '+table+' WHERE business_id=$1 AND branch_id=$2'+status+exact+active+cursor+
  ' ORDER BY created_at DESC,id DESC LIMIT $'+values.push(page.limit+1)+')';
}

export function historyResult(rows:{id:string}[],limit:number){
 return {items:rows.slice(0,limit),nextCursor:rows.length>limit?rows[limit-1].id:null};
}
