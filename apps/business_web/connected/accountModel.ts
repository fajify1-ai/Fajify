import {readPayoutMinor} from './payoutAmounts';
export function accountMonthTotal(rows:{monthNet:bigint|null}[],expected:number):bigint|null {
 return expected>0&&rows.length===expected&&rows.every(row=>row.monthNet!==null)?rows.reduce((total,row)=>total+(row.monthNet??BigInt(0)),BigInt(0)):null;
}
export function readAccountMonth(value:unknown,month:string):bigint|null{
 if(!value||typeof value!=='object')return null;
 const row=value as {month?:unknown;currency?:unknown;netMinor?:unknown};
 return row.month===month&&row.currency==='NGN'?readPayoutMinor(row.netMinor,true):null;
}

/** A staff/manager membership in one business must not suppress or inflate
 * an owner's totals for another; every owned business must have a known value. */
export function ownedAccountMonthTotal(members:readonly {resourceId:string;role:string}[],rows:readonly {id:string;monthNet:bigint|null}[]):bigint|null{
 const owned=new Set(members.filter(m=>m.role==='owner').map(m=>m.resourceId));
 const unique=new Map<string,{id:string;monthNet:bigint|null}>();
 for(const row of rows)if(owned.has(row.id)){
  const prior=unique.get(row.id);
  if(prior&&prior.monthNet!==row.monthNet)return null;
  unique.set(row.id,row);
 }
 return accountMonthTotal([...unique.values()],owned.size);
}
