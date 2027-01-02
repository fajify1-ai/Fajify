import assert from 'node:assert/strict';
import test from 'node:test';
import {admissionQr,currentHistoryRecord} from '../connected/historyCredential';

const id='a13e4c80-1244-4160-a878-f868d4fb01d2';
const token=id+'.'+'a'.repeat(48)+'.fixture-key.'+'b'.repeat(64);
const issued={id,type:'ticket',status:'issued',qrToken:token};
test('only current issued ticket returns the exact server-supplied credential',()=>{
 assert.equal(admissionQr(issued),token);
 for (const type of ['reservation','hold','food','booking']) {
  assert.equal(admissionQr({...issued,type}),undefined);
 }
 for (const status of ['confirmed','checked_in','held','cancelled','redeemed','revoked']) {
  assert.equal(admissionQr({...issued,status}),undefined);
 }
 assert.equal(admissionQr({...issued,qrToken:undefined}),undefined);
 assert.equal(admissionQr({...issued,qrToken:'fajify:reservation:'+id}),undefined);
 assert.equal(admissionQr({...issued,qrToken:'FAJI:'+id}),undefined);
 assert.equal(admissionQr({...issued,id:'b13e4c80-1244-4160-a878-f868d4fb01d2'}),undefined);
});
test('detail is resolved from current history, not stale selected or another record type',()=>{
 assert.equal(currentHistoryRecord([issued],issued,true),issued);
 const revoked={...issued,status:'revoked'};
 assert.equal(admissionQr(currentHistoryRecord([revoked],issued,true)),undefined);
 for(const ready of [true,false])assert.equal(currentHistoryRecord([],issued,ready),undefined);
 assert.equal(currentHistoryRecord([issued],issued,false),undefined);
 assert.equal(currentHistoryRecord([{...issued,type:'reservation'}],issued,true),undefined);
});
