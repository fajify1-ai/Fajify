import test from 'node:test';
import assert from 'node:assert/strict';
import {parseReferenceTableFee,validReferenceTableForm,type ReferenceTableForm} from '../connected/ReferenceReservationSetup';
test('reference table setup validates integer capacity and naira without treating table price as guest price',()=>{
 const valid:ReferenceTableForm={name:'Dinner',tables:'4',seats:'4',weekday:'₦5,000',weekend:'₦6,000.50',duration:'120',days:'10'};
 assert.equal(parseReferenceTableFee(valid.weekday),500000);
 assert.equal(parseReferenceTableFee(valid.weekend),600050);
 for(const raw of ['','0','-1','1e5','1,00','2.001','Infinity','₦-50'])assert.equal(parseReferenceTableFee(raw),null);
 assert.equal(validReferenceTableForm(valid),true);
 for(const field of [{tables:'0'},{seats:'51'},{tables:'1000000'},{duration:'0'},{days:'91'},{weekday:'₦0'},{name:'x'}])assert.equal(validReferenceTableForm({...valid,...field}),false);
});
