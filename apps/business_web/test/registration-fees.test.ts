import test from 'node:test';
import assert from 'node:assert/strict';
import {commissionExample,validRegistrationFees} from '../connected/registrationFeeModel';

test('registration examples match independent configured commissions in kobo',()=>{
 assert.equal(commissionExample(1000000,800),920000);
 assert.equal(commissionExample(500000,3000),350000);
 assert.equal(commissionExample(1000000,725),927500);
 assert.equal(commissionExample(101,800),93); // ledger floors commission to a whole kobo
 assert.equal(commissionExample(500000,0),500000);
 assert.equal(commissionExample(500000,10000),0);
});
test('fee disclosure refuses absent or out-of-range platform policy',()=>{
 const fees={ticket:{commissionBps:800,version:1},reservation:{commissionBps:3000,version:2},order:{commissionBps:1000,version:1},package:{commissionBps:1000,version:1},other:{commissionBps:1000,version:1}};
 assert.equal(validRegistrationFees(fees),true);
 assert.equal(validRegistrationFees(null),false);
 assert.equal(validRegistrationFees({...fees,ticket:{commissionBps:800.5,version:1}}),false);
 assert.equal(validRegistrationFees({...fees,reservation:{commissionBps:10001,version:1}}),false);
 assert.equal(validRegistrationFees({...fees,other:undefined}),false);
 assert.equal(validRegistrationFees({...fees,ticket:{commissionBps:800,version:-1}}),false);
});
