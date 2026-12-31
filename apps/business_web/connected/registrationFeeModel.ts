export type FeeRate={commissionBps:number;version:number};
export type RegistrationFeeDefaults={ticket:FeeRate;reservation:FeeRate;order:FeeRate;package:FeeRate;other:FeeRate};
export function validRegistrationFees(value:unknown):value is RegistrationFeeDefaults{
 if(!value||typeof value!=='object')return false;
 const fees=value as Record<string,unknown>;
 return ['ticket','reservation','order','package','other'].every(kind=>{
  const row=fees[kind] as FeeRate|null;
  return !!row&&Number.isInteger(row.commissionBps)&&row.commissionBps>=0&&row.commissionBps<=10000&&Number.isInteger(row.version)&&row.version>=1;
 });
}
export function commissionExample(amountMinor:number,bps:number){
 return amountMinor-Math.floor(amountMinor*bps/10000);
}
