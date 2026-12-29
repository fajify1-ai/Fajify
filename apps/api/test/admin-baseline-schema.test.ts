import assert from 'node:assert/strict';
import test from 'node:test';
import type {Pool} from 'pg';
import {requireAdminBaselineSchema} from '../src/admin/admin-baseline-schema';

test('deployment-only Admin image refuses a migrated or unverified schema',async()=>{
 const pool=(compatible:boolean|null)=>({query:async(sql:string)=>{
  assert.match(sql,/admin_staff_password_resets/);assert.match(sql,/admin_suspended/);
  return {rows:[{compatible}]};
 }} as unknown as Pick<Pool,'query'>);
 await requireAdminBaselineSchema(pool(true));
 await assert.rejects(requireAdminBaselineSchema(pool(false)),/cannot run/);
 await assert.rejects(requireAdminBaselineSchema(pool(null)),/cannot run/);
});
