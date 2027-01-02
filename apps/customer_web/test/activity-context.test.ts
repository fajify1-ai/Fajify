import assert from 'node:assert/strict';
import {test} from 'node:test';
import {activityContext,activityPath,activityToken,parseActivityToken,notificationPath} from '../connected/activityContext';
const id='11111111-1111-4111-8111-111111111111';
test('notification resource links permit only supported typed owner routes',()=>{
 const order=activityContext('order',id)!;
 assert.deepEqual(parseActivityToken(activityToken(order)),order);
 assert.equal(activityPath(order),'customer/orders/'+id);
 assert.equal(activityPath(activityContext('reservation',id)!),'customer/reservations/'+id);
 for(const token of ['ticket~'+id,'order~../secret','order~'+id+'~admin','support~'+id,'https://example.test'])assert.equal(parseActivityToken(token),null);
});
test('all, unread and read filters use the authoritative endpoint query',()=>{
 for(const filter of ['all','unread','read'] as const)assert.equal(notificationPath(filter),'customer/notifications?state='+filter);
});
