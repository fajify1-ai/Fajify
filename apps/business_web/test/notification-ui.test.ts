import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {notificationPage,noticeRecord,resolveNotification} from '../connected/notificationDestination';
import type {Member} from '../connected/workspace';
test('Business notification UI exposes filters, mark-all and actionable surfaces',()=>{
 const component=readFileSync(new URL('../connected/BusinessNotifications.tsx',import.meta.url),'utf8');
 assert.match(component,/state=\$\{filter\}/);
 assert.match(component,/Mark all as read/);
 assert.match(component,/role="tablist"/);
 assert.match(component,/merchant-notice-open/);
 assert.match(component,/await read\(row\)/);
 assert.match(component,/read-all/);
});
test('Business notification responsive styles use full-width pill and accessible row controls',()=>{
 const css=readFileSync(new URL('../connected/business-v2.css',import.meta.url),'utf8');
 assert.match(css,/grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
 assert.match(css,/merchant-notice-open:focus-visible/);
 assert.match(css,/max-width:480px/);
});
const member=(id:string,role:Member['role']='owner',status:Member['status']='approved'):Member=>({resourceId:id,resourceType:'business',role,status});
test('business notification routing permits only known authorized targets',async()=>{
 const users=[member('b1'),member('b2','manager'),member('b3','staff')];
 const never=async()=>{throw Error('unexpected read')};
 assert.equal(notificationPage('ticket_purchase'),'Events');assert.equal(notificationPage('payout'),'Finance');assert.equal(notificationPage('review'),'Health');
 assert.deepEqual(await resolveNotification({id:'n',kind:'account_verification',businessId:null},users,never),{page:'Identity verification',businessId:null});
 assert.deepEqual(await resolveNotification({id:'n',kind:'ticket_purchase',businessId:'b2'},users,never),{page:'Events',businessId:'b2'});
 assert.equal(await resolveNotification({id:'n',kind:'payout',businessId:'b3'},users,never),null);
 assert.equal(await resolveNotification({id:'n',kind:'location',businessId:'foreign'},users,never),null);
 assert.equal(await resolveNotification({id:'n',kind:'unknown',businessId:'b1'},users,never),null);
 assert.equal(await resolveNotification({id:'n',kind:'account_verification',businessId:'b1'},users,never),null);
});
test('a reservation opens only its exact authorized record and branch; ticket hold is not mistaken for event',async()=>{
 const uuid='12345678-1234-1234-1234-123456789abc';
 const row={id:'reservation-'+uuid+'-confirmed',kind:'reservation',businessId:'b1'};
 const read=async(path:string)=>path.endsWith('/branches')?[{id:'a',business_id:'b1',active:true},{id:'b',business_id:'b1',active:true},{id:'bad',business_id:'foreign',active:true}]:path.includes('/b/')?[{id:uuid,branch_id:'b',business_id:'b1',status:'confirmed'}]:[];
 assert.equal(noticeRecord(row),uuid);
 assert.deepEqual(await resolveNotification(row,[member('b1')],read),{page:'Reservations',businessId:'b1',branchId:'b',recordId:uuid,recordStatus:'confirmed'});
 assert.equal(noticeRecord({id:'ticket-'+uuid+'-purchased',kind:'ticket_purchase',businessId:'b1'}),undefined);
 assert.deepEqual(await resolveNotification({...row,branchId:'bad'},[member('b1')],read),{page:'Reservations',businessId:'b1'});
});

test('pending owners can act on their location and verification notifications without unlocking transactions',async()=>{
 const rows=[member('b1','owner','pending'),member('b2','manager','pending'),member('b3','owner','rejected')];
 const never=async()=>{throw Error('unexpected branch read')};
 assert.deepEqual(await resolveNotification({id:'pending',kind:'location',businessId:'b1'},rows,never),{page:'Location',businessId:'b1'});
 assert.deepEqual(await resolveNotification({id:'pending',kind:'business_verification',businessId:'b1'},rows,never),{page:'Verification',businessId:'b1'});
 assert.equal(await resolveNotification({id:'pending',kind:'location',businessId:'b2'},rows,never),null);
 assert.equal(await resolveNotification({id:'pending',kind:'location',businessId:'b3'},rows,never),null);
 assert.equal(await resolveNotification({id:'pending',kind:'ticket_purchase',businessId:'b1'},rows,never),null);
 });

test('an obsolete order identifier falls back to the authorized page',async()=>{
 const row={id:'legacy',resourceId:'legacy-order',kind:'order',businessId:'b1'};
 const destination=await resolveNotification(row,[member('b1')],async path=>{
  assert.equal(path,'businesses/b1/branches');
  return [{id:'a',business_id:'b1',active:true}];
 });
 assert.deepEqual(destination,{page:'Orders',businessId:'b1'});
});
