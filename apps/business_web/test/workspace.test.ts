import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  accessible,
  locations,
  valid,
  type Member,
} from '../connected/workspace';

test('restore only permitted business and active branch IDs', () => {
  const rows = [
    { id: 'x', business_id: 'other', active: true },
    { id: 'y', business_id: 'current', active: false },
    { id: 'z', business_id: 'current', active: true },
  ];
  assert.equal(valid([], 'stale'), '');
  assert.equal(valid(['one', 'two'], 'two'), 'two');
  assert.equal(
    valid(
      locations(rows, 'current').map((row) => row.id),
      'x',
    ),
    'z',
  );
});
test('deduplicate roles without extending unapproved access', () => {
  const member = (
    role: Member['role'],
    status: Member['status'],
    resourceId: string,
  ): Member => ({ role, status, resourceId, resourceType: 'business' });
  const memberships = [
    member('staff', 'approved', 'a'),
    member('manager', 'approved', 'a'),
    member('manager', 'pending', 'b'),
    member('owner', 'rejected', 'c'),
    member('owner', 'pending', 'd'),
  ];
  assert.deepEqual(accessible({ subject: 'user', roles: [], memberships }), [
    memberships[1],
    memberships[3],
    memberships[4],
  ]);
});

test('new login with multiple authorized spaces demands a choice even with a previous workspace',async()=>{
 const {businessSelection}=await import('../connected/workspace');
 assert.deepEqual(businessSelection(['owner-a','owner-b'],'owner-a','pending'),{required:true,current:'owner-a',id:''});
 assert.deepEqual(businessSelection(['owner-a','owner-b'],null,null),{required:true,current:'',id:''});
 assert.deepEqual(businessSelection(['owner-a','owner-b'],'owner-a','owner-b'),{required:false,current:'owner-b',id:'owner-b'});
 assert.deepEqual(businessSelection(['owner-a','owner-b'],'owner-a',null),{required:true,current:'owner-a',id:''});
});
test('pending selection never invents an unauthorized or unassigned business',async()=>{
 const {businessSelection}=await import('../connected/workspace');
 assert.equal(businessSelection([], 'stale','pending').id,'');
 assert.equal(businessSelection([], 'stale','pending').required,false);
 assert.equal(businessSelection(['sole-staff-workspace'],'foreign','pending').id,'sole-staff-workspace');
 assert.equal(businessSelection(['owner-a','owner-b'],'owner-a','revoked-workspace').required,true);
 assert.equal(businessSelection(['owner-a','owner-b'],'foreign','revoked-workspace').id,'');
});
test('selector categorizes only valid complete published-listing counts and uses real name initials',async()=>{
 const {workspaceCapability,workspaceInitials}=await import('../connected/businessSelectorModel');
 assert.equal(workspaceCapability([{event:2}]),'tickets');
 assert.equal(workspaceCapability([{service:1},{service:4}]),'reservations');
 assert.equal(workspaceCapability([{service:1},{event:4}]),'both');
 assert.equal(workspaceCapability([{service:1},undefined]),undefined);
 assert.equal(workspaceCapability([{event:2},{service:'4'}]),undefined);
 assert.equal(workspaceCapability([null,{}]),undefined);
 assert.equal(workspaceInitials('  Island Vibes Ltd  '),'IV');
 assert.equal(workspaceInitials('Bukka'),'B');
});

test('expression selection depends only on the distinct authorized workspace IDs',async()=>{
 const {businessSelection}=await import('../connected/workspace');
 for(const id of ['tickets','reservations','other'])assert.deepEqual(businessSelection([id],'uninvited','pending'),{required:false,current:'',id});
 for(const ids of [['tickets','reservations'],['tickets','other'],['reservations','other'],['tickets','reservations','other']]){
  assert.equal(businessSelection(ids,ids[0],null).required,true);
  assert.equal(businessSelection(ids,ids[0],'pending').id,'');
  assert.equal(businessSelection(ids,ids[0],ids[1]).id,ids[1]);
 }
});

import {recentlyLoaded} from '../connected/workspace';
test('navigation freshness never crosses identities, branches or failed reads',()=>{
  const result={path:'catalogue',homeScope:'user1/business1/branch1',receivedAt:100};
  assert.equal(recentlyLoaded(result,result.path,result.homeScope,3099),true);
  for(const scope of [undefined,'user2/business1/branch1','user1/business2/branch1','user1/business1/branch2'])
    assert.equal(recentlyLoaded(result,result.path,scope,101),false);
  assert.equal(recentlyLoaded(result,'availability',result.homeScope,101),false);
  assert.equal(recentlyLoaded(result,result.path,result.homeScope,3100),false);
  assert.equal(recentlyLoaded({...result,receivedAt:undefined},result.path,result.homeScope,101),false);
});
