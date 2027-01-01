import {ForbiddenException} from '@nestjs/common';
import type {PoolClient} from 'pg';
export const customPermissions=['bookings.read','bookings.manage','orders.read','orders.manage','catalogue.read','catalogue.manage','events.read','activity.read'] as const;
export type CustomRolePermission=typeof customPermissions[number];
export function customPermissionKeys(permission:CustomRolePermission):string[]{
 if(!customPermissions.includes(permission))return [];
 const implied:Partial<Record<CustomRolePermission,CustomRolePermission>>={'bookings.read':'bookings.manage','orders.read':'orders.manage','catalogue.read':'catalogue.manage'};
 return [permission,...(implied[permission]?[implied[permission]!]:[])];
}
/** Enforce branch scope, active verified accounts and active roles transactionally.
 * Lock authorization records until the operation commits; revocations/edits cannot overtake it. */
export async function requireCustomPermission(c:PoolClient,actor:string,business:string,branch:string|undefined|null,permission:CustomRolePermission){
 if(!branch||!customPermissions.includes(permission))throw new ForbiddenException('Custom role permission required');
 const result=await c.query(`SELECT g.id FROM merchant_custom_grants g JOIN merchant_custom_roles r ON r.id=g.role_id AND r.business_id=g.business_id
 JOIN active_businesses b ON b.id=g.business_id AND b.status='approved'
 JOIN business_branches br ON br.business_id=g.business_id AND br.id=g.branch_id AND br.active AND br.archived_at IS NULL
 JOIN auth_user u ON u.id=g.identity_subject AND u.email_verified AND u.account_type='business'
 JOIN account_access a ON a.identity_subject=g.identity_subject AND a.account_type='business' AND NOT a.suspended
 JOIN user_profiles p ON p.identity_subject=g.identity_subject AND NOT p.suspended
 WHERE g.identity_subject=$1 AND g.business_id=$2 AND g.branch_id=$3 AND r.archived_at IS NULL
 AND g.revoked_at IS NULL AND (g.expires_at IS NULL OR g.expires_at>clock_timestamp()) AND r.permissions && $4::text[]
 ORDER BY g.id FOR SHARE OF g,r,b,br,u,a,p`,[actor,business,branch,customPermissionKeys(permission)]);
 if(!result.rowCount)throw new ForbiddenException('Custom role permission required');
 // PostgreSQL may have waited for a row lock. Evaluate expiry again against the
 // real clock using only the locked grants; no expired grant may survive a wait.
 const fresh=await c.query('SELECT 1 FROM merchant_custom_grants WHERE id=ANY($1::uuid[]) AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at>clock_timestamp()) LIMIT 1',[result.rows.map(row=>row.id)]);
 if(!fresh.rowCount)throw new ForbiddenException('Custom role permission required');
}
