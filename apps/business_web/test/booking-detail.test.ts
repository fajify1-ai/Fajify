import test from 'node:test';
import assert from 'node:assert/strict';
import {readReferenceBooking,type BookingRecord} from '../connected/BookingDetail';
test('booking reference food and earnings data is validated and isolated from the live API',()=>{
 const row:BookingRecord={id:'booking',paid:true,currency:'NGN',total_minor:'1950000',referenceBooking:{phone:'0803 *** 2290',tableMinor:'500000',tableNet:'450000',foodNet:'1305000',food:[{name:'Jollof',quantity:1,unitMinor:'650000'},{name:'Asun',quantity:1,unitMinor:'800000'}]}};
 assert.equal(readReferenceBooking(row),null);
 const data=readReferenceBooking(row,true);assert.ok(data);assert.equal(data.foodMinor,BigInt(1450000));assert.equal(data.tableNet+data.foodNet,BigInt(1755000));
 for(const invalid of [{...row,total_minor:'1'},{...row,currency:'USD'},{...row,paid:false},{...row,referenceBooking:{...row.referenceBooking as object,phone:'08031232290'}},{...row,referenceBooking:{...row.referenceBooking as object,tableNet:'600000'}}])assert.equal(readReferenceBooking(invalid,true),null);
});
