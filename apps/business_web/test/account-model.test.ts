import {test} from 'node:test';
import assert from 'node:assert/strict';
import {accountMonthTotal,readAccountMonth} from '../connected/accountModel';
test('account monthly total requires every owner report for the same month and currency',()=>{
 const month='2026-12';
 const valid={month,currency:'NGN',netMinor:'1000'};
 assert.equal(readAccountMonth(valid,month),BigInt(1000));
 assert.equal(readAccountMonth({...valid,netMinor:'-20'},month),BigInt(-20));
 for(const row of [null,{...valid,month:'2026-11'},{...valid,currency:'USD'},{...valid,netMinor:1000},{...valid,netMinor:'NaN'}])assert.equal(readAccountMonth(row,month),null);
 assert.equal(accountMonthTotal([{monthNet:BigInt(1000)},{monthNet:BigInt(-20)}],2),BigInt(980));
 assert.equal(accountMonthTotal([{monthNet:BigInt(0)}],1),BigInt(0));
 assert.equal(accountMonthTotal([{monthNet:BigInt(1000)},{monthNet:null}],2),null);
 assert.equal(accountMonthTotal([{monthNet:BigInt(1000)}],2),null);
 assert.equal(accountMonthTotal([],0),null);
});

import {registrationCapability,isTicketWorkspace} from '../connected/businessSelectorModel';
 test('explicit registered workspace type controls navigation even when the catalogue is empty or mixed',()=>{
  assert.equal(registrationCapability('tickets'),'tickets');assert.equal(registrationCapability('restaurant'),'reservations');assert.equal(registrationCapability(null),undefined);
  assert.equal(isTicketWorkspace('tickets',[]),true);assert.equal(isTicketWorkspace('tickets',null),true);assert.equal(isTicketWorkspace('tickets',[{kind:'product'}]),true);
  assert.equal(isTicketWorkspace('restaurant',[{kind:'event'}]),false);
  assert.equal(isTicketWorkspace(null,[{kind:'event'},{kind:'package'}]),true);
  assert.equal(isTicketWorkspace(undefined,[{kind:'event'},{kind:'product'}]),false);
  assert.equal(isTicketWorkspace(null,[]),false);
 });
 