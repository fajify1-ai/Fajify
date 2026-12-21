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
