'use client';
import {Action,Card,CheckCircle,IconBox} from './RegistrationJourney';

import {commissionExample,type RegistrationFeeDefaults} from './registrationFeeModel';
const naira=(amountMinor:number)=>'₦'+(amountMinor/100).toLocaleString('en-NG',{maximumFractionDigits:2});
const percentage=(bps:number)=>(bps/100).toLocaleString('en-NG',{maximumFractionDigits:2})+'%';
export default function RegistrationFees({kind,fees,error,disabled,onRetry,onContinue}:{kind:'restaurant'|'tickets';fees?:RegistrationFeeDefaults;error:boolean;disabled:boolean;onRetry:()=>void;onContinue:()=>void}){
 const reservation=kind==='restaurant';
 const example=reservation?500000:1000000;
 const rate=fees?.[reservation?'reservation':'ticket'];
 return <>
 <Card className="reg-fee"><div className="reg-fee-main"><div>
  <div>{reservation?'For each table booked':'For each ticket you sell'}</div>
  {rate?<><div className="reg-fee-rate"><b>{percentage(rate.commissionBps)}</b> {reservation?'per table':'per ticket'}</div>
   <p>Fajify takes {percentage(rate.commissionBps)} of {reservation?'each table booked':'each ticket sold'} at the current default rate. The rest is yours.</p>
   <p>The applicable fee and merchant share are recorded for each new sale.</p></>:<p className="reg-muted reg-small" role="status">{error?'Unable to load the current fees.':'Checking the current fee…'}</p>}
 </div><IconBox name={reservation?'table':'ticket'}/></div>
 {rate&&<div className="reg-fee-vat"><CheckCircle/><strong>Fajify covers card fees by default</strong></div>}
 </Card>
 {rate&&<Card className="reg-fee-example"><span className="reg-muted">{reservation?'A ₦5,000 table':'A ₦10,000 ticket'}</span><span>You get <strong>{naira(commissionExample(example,rate.commissionBps))}</strong></span></Card>}
 {error?<Action onClick={onRetry}>Try again</Action>:<Action disabled={disabled||!rate} onClick={onContinue}>Continue</Action>}
 </>;
}
