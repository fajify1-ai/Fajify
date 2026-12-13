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
