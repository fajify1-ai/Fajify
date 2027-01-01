import test from 'node:test';
import assert from 'node:assert/strict';
import { formatPayoutMinor, parseWithdrawalAmount, readPayoutMinor } from '../connected/payoutAmounts';

test('Business withdrawal formatting uses exact integer minor units',()=>{
 assert.equal(parseWithdrawalAmount('15'), '1500');
 assert.equal(parseWithdrawalAmount('15.5'), '1550');
 assert.equal(parseWithdrawalAmount('000015.05'), '1505');
 assert.equal(parseWithdrawalAmount('0.01'), '1');
 assert.equal(parseWithdrawalAmount('9999999999999.99'), '999999999999999');
 for (const invalid of ['', '1.', '.5','15.005','-15','1,500',' 1','1e2','1\n','10000000000000']) assert.equal(parseWithdrawalAmount(invalid),null,invalid);
});

test('finance amounts preserve unavailable, confirmed zero, and exact signed ledger currency',()=>{
 const format=(raw:string,signed=false)=>{const amount=readPayoutMinor(raw,signed);assert.ok(amount!==null);return formatPayoutMinor(amount);};
 for(const invalid of [null,undefined,'',' ','01.0','bogus','1e6','12\n',0,{},'-1']) assert.equal(readPayoutMinor(invalid),null);
 assert.equal(format('0'), '₦0.00');
 assert.equal(format('675000'), '₦6,750.00');
 assert.equal(format('-1',true), '-₦0.01');
 assert.equal(format('900719925474099399'), '₦9,007,199,254,740,993.99');
});

import {validEventEarnings,type EventEarningsReport} from '../connected/EventEarnings';
const report:EventEarningsReport={
 monthly:{grossMinor:'1465000000',feeMinor:'117200000',netMinor:'1347800000',paidMinor:'460000000',comingMinor:'887800000',feePercent:8,buyerPaysCardFee:true},
 next:{title:'Rooftop Night Party',amountMinor:'791200000',date:'2026-12-29',caption:'For Rooftop Night Party, the day after it ends.'},
 payouts:[{id:'a',title:'New Year Comedy Night',amountMinor:'96600000',date:'2027-01-01',status:'coming'},{id:'b',title:'Rooftop Night Party',amountMinor:'791200000',date:'2026-12-29',status:'coming'},{id:'c',title:'Christmas Beach Jam',amountMinor:'460000000',date:'2026-12-26',status:'paid'}],
 timing:{score:72,rows:[{label:'First event',value:'1 to 2 days after'},{label:'Score under 80 (you)',value:'Day after the event',current:true}]},
 bank:{name:'GTBank',lastFour:'4821',accountName:'Island Vibes Ltd'}
};
test('event earnings never treats missing or contradictory reports as verified numbers',()=>{
 assert.equal(validEventEarnings(report),true);
 for(const invalid of [null,{}, {...report,monthly:{...report.monthly,netMinor:'0'}},{...report,monthly:{...report.monthly,comingMinor:'0'}},{...report,next:{...report.next,date:'2026-12-30'}},{...report,payouts:[report.payouts[0],report.payouts[0]]},{...report,timing:{...report.timing,score:101}},{...report,bank:{...report.bank,lastFour:'1234567890'}}])assert.equal(validEventEarnings(invalid),false);
});

import {actualPayoutCopy,payoutPolicyCopy,referenceRestaurantPayoutCopy} from '../connected/payoutPolicyCopy';
test('restaurant reference disclosure is opt-in only and never changes live or ticketing policy',()=>{
 assert.equal(payoutPolicyCopy(false,true),referenceRestaurantPayoutCopy);
 assert.equal(payoutPolicyCopy(false),actualPayoutCopy);
 assert.equal(payoutPolicyCopy(true,true),actualPayoutCopy);
 assert.match(referenceRestaurantPayoutCopy,/₦5,000 a table\. You get ₦3,500\./);
 assert.match(referenceRestaurantPayoutCopy,/30 minutes/);
});

import {validEventLedger,type EventLedgerReport} from '../connected/EventEarnings';
test('ledger event report accepts actual negative adjustments, distinguishes paid and pending, and rejects cross-event history',()=>{
 const monthly={grossMinor:'0',netMinor:'-100',feeMinor:'-10',unallocatedMinor:'0'};
 const ledger:EventLedgerReport={month:'2027-01',asOf:'2027-01-01T12:00:00Z',monthly,events:[{...monthly,id:'event',name:'Event',allGrossMinor:'1000',allNetMinor:'900',paidMinor:'1000',pendingMinor:'0',uncertainMinor:'10',eligibleMinor:'0',heldMinor:'0',reviewMinor:'0',nextEligibleAt:null,estimatedEligibleAt:null}],payouts:[{id:'batch:event',eventId:'event',title:'Event',amountMinor:'1000',status:'succeeded',date:'2027-01-01T11:00:00Z',environment:'test'}]};
 assert.equal(validEventLedger(ledger),true);
 assert.equal(validEventLedger({...ledger,monthly:{...monthly,netMinor:'0'}}),false);
 assert.equal(validEventLedger({...ledger,payouts:[{...ledger.payouts[0],eventId:'other'}]}),false);
 assert.equal(validEventLedger({...ledger,events:[{...ledger.events[0],eligibleMinor:'-1'}]}),false);
});

import {ownedAccountMonthTotal} from '../connected/accountModel';
test('combined month income includes only unique owned businesses and refuses unavailable or inconsistent totals',()=>{
 const members=[{resourceId:'owned',role:'owner'},{resourceId:'owned',role:'manager'},{resourceId:'pending',role:'owner'},{resourceId:'staff',role:'staff'}];
 const known=[{id:'owned',monthNet:BigInt(-50)},{id:'pending',monthNet:BigInt(0)},{id:'staff',monthNet:BigInt(99999)}];
 assert.equal(ownedAccountMonthTotal(members,known),BigInt(-50));
 assert.equal(ownedAccountMonthTotal(members,[...known,known[0]]),BigInt(-50));
 assert.equal(ownedAccountMonthTotal(members,known.filter(r=>r.id!=='pending')),null);
 assert.equal(ownedAccountMonthTotal(members,[...known,{id:'owned',monthNet:BigInt(100)}]),null);
});
