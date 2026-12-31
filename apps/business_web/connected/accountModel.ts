import {readPayoutMinor} from './payoutAmounts';
export function accountMonthTotal(rows:{monthNet:bigint|null}[],expected:number):bigint|null {
 return expected>0&&rows.length===expected&&rows.every(row=>row.monthNet!==null)?rows.reduce((total,row)=>total+(row.monthNet??BigInt(0)),BigInt(0)):null;
}
export function readAccountMonth(value:unknown,month:string):bigint|null{
 if(!value||typeof value!=='object')return null;
 const row=value as {month?:unknown;currency?:unknown;netMinor?:unknown};
 return row.month===month&&row.currency==='NGN'?readPayoutMinor(row.netMinor,true):null;
}
