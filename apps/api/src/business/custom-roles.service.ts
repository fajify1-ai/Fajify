import {BadRequestException,ConflictException,ForbiddenException,Inject,Injectable,NotFoundException} from '@nestjs/common';
import type {Pool,PoolClient} from 'pg';
import {DATABASE_POOL} from '../tokens';
import {customPermissions,requireCustomPermission,type CustomRolePermission} from './custom-role-policy';
import {recordMerchantActivity} from './merchant-activity';
export type RoleInput={name:string;permissions:CustomRolePermission[]};
type Area='bookings'|'orders'|'catalogue'|'events';
const readPermissions:Record<Area,CustomRolePermission>={bookings:'bookings.read',orders:'orders.read',catalogue:'catalogue.read',events:'events.read'};
@Injectable()
export class CustomRolesService{
 constructor(@Inject(DATABASE_POOL)private readonly pool:Pool){}
 private async tx<T>(fn:(c:PoolClient)=>Promise<T>):Promise<T>{
  const c=await this.pool.connect();try{await c.query('BEGIN');const out=await fn(c);await c.query('COMMIT');return out;}catch(e){await c.query('ROLLBACK');if((e as {code?:string}).code==='23505')throw new ConflictException('Role name already exists');throw e;}finally{c.release();}
 }
 private async owner(c:PoolClient,actor:string,business:string,write=false){
  if(write)await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['merchant-custom-role:'+business]);
  const result=await c.query(`SELECT 1 FROM active_businesses b JOIN resource_memberships m ON m.resource_id=b.id AND m.resource_type='business' AND m.active AND m.role='owner'
   JOIN account_access a ON a.identity_subject=m.identity_subject AND a.account_type='business' AND NOT a.suspended
   JOIN user_profiles p ON p.identity_subject=m.identity_subject AND NOT p.suspended
   JOIN auth_user u ON u.id=m.identity_subject AND u.email_verified AND u.account_type='business'
   WHERE b.id=$1 AND b.status='approved' AND m.identity_subject=$2 FOR SHARE OF b,m,a,p,u`,[business,actor]);
  if(result.rowCount!==1)throw new ForbiddenException('Only approved business owners manage custom roles');
 }
 private roleInput(input:RoleInput){
  const name=input.name.trim();
  if(!name||name.length>60||['owner','manager','staff','branch staff'].includes(name.toLowerCase())||!Array.isArray(input.permissions)||!input.permissions.length||new Set(input.permissions).size!==input.permissions.length||input.permissions.some(p=>!customPermissions.includes(p)))throw new BadRequestException('Choose a distinct role name and valid permissions');
  return {name,permissions:input.permissions};
 }
 async list(actor:string,business:string){
  return this.tx(async c=>{await this.owner(c,actor,business);const roles=(await c.query('SELECT id,name,permissions,version FROM merchant_custom_roles WHERE business_id=$1 AND archived_at IS NULL ORDER BY name LIMIT 100',[business])).rows;
   const grants=(await c.query(`SELECT g.id,g.role_id AS "roleId",r.name AS "roleName",g.branch_id AS "branchId",br.name AS "branchName",u.email,g.expires_at AS "expiresAt",
   CASE WHEN g.revoked_at IS NOT NULL OR r.archived_at IS NOT NULL THEN 'revoked' WHEN g.expires_at<=clock_timestamp() THEN 'expired' WHEN NOT br.active OR br.archived_at IS NOT NULL THEN 'unavailable' ELSE 'active' END AS status
   FROM merchant_custom_grants g JOIN merchant_custom_roles r ON r.id=g.role_id AND r.business_id=g.business_id
   JOIN business_branches br ON br.id=g.branch_id AND br.business_id=g.business_id JOIN auth_user u ON u.id=g.identity_subject
   WHERE g.business_id=$1 ORDER BY (g.revoked_at IS NULL AND r.archived_at IS NULL AND (g.expires_at IS NULL OR g.expires_at>clock_timestamp())) DESC,g.granted_at DESC LIMIT 250`,[business])).rows;return {roles,grants};});
 }
 async create(actor:string,business:string,input:RoleInput){
  const role=this.roleInput(input);
  return this.tx(async c=>{await this.owner(c,actor,business,true);const count=(await c.query('SELECT count(*)::int n FROM merchant_custom_roles WHERE business_id=$1 AND archived_at IS NULL',[business])).rows[0].n;if(count>=100)throw new ConflictException('Custom role limit reached');
   const row=(await c.query('INSERT INTO merchant_custom_roles(business_id,name,permissions) VALUES($1,$2,$3) RETURNING id,name,permissions,version',[business,role.name,role.permissions])).rows[0];
   await recordMerchantActivity(c,actor,business,null,'staff.role.created');return row;});
 }
 async update(actor:string,business:string,id:string,input:RoleInput&{version:number}){
  const role=this.roleInput(input);
  return this.tx(async c=>{await this.owner(c,actor,business,true);const changed=await c.query('UPDATE merchant_custom_roles SET name=$4,permissions=$5,version=version+1 WHERE id=$1 AND business_id=$2 AND version=$3 AND archived_at IS NULL RETURNING id,name,permissions,version',[id,business,input.version,role.name,role.permissions]);
   if(!changed.rowCount)throw new ConflictException('Role changed or unavailable. Refresh and try again.');await recordMerchantActivity(c,actor,business,null,'staff.role.updated');return changed.rows[0];});
 }
 async archive(actor:string,business:string,id:string,version:number){
  return this.tx(async c=>{await this.owner(c,actor,business,true);const changed=await c.query('UPDATE merchant_custom_roles SET archived_at=clock_timestamp(),version=version+1 WHERE id=$1 AND business_id=$2 AND version=$3 AND archived_at IS NULL RETURNING id',[id,business,version]);if(!changed.rowCount)throw new ConflictException('Role changed or unavailable. Refresh and try again.');
   await c.query('UPDATE merchant_custom_grants SET revoked_at=clock_timestamp(),revoked_by=$3 WHERE role_id=$1 AND business_id=$2 AND revoked_at IS NULL',[id,business,actor]);await recordMerchantActivity(c,actor,business,null,'staff.role.archived');return {id};});
 }
 async grant(actor:string,business:string,input:{roleId:string;branchId:string;email:string;expiresAt?:string}){
  const expiry=input.expiresAt===undefined?null:new Date(input.expiresAt);
  if(expiry&&(!Number.isFinite(+expiry)||+expiry<=Date.now()||+expiry>Date.now()+366*86400000))throw new BadRequestException('Choose a future expiry within one year');
  return this.tx(async c=>{await this.owner(c,actor,business,true);
   const role=await c.query('SELECT 1 FROM merchant_custom_roles WHERE id=$1 AND business_id=$2 AND archived_at IS NULL FOR SHARE',[input.roleId,business]);if(!role.rowCount)throw new NotFoundException('Role unavailable');
   const branch=await c.query('SELECT 1 FROM business_branches WHERE id=$1 AND business_id=$2 AND active AND archived_at IS NULL FOR SHARE',[input.branchId,business]);if(!branch.rowCount)throw new NotFoundException('Branch unavailable');
   const target=await c.query(`SELECT u.id FROM auth_user u JOIN account_access a ON a.identity_subject=u.id AND a.account_type='business' AND NOT a.suspended JOIN user_profiles p ON p.identity_subject=u.id AND NOT p.suspended WHERE lower(u.email)=lower($1) AND u.email_verified AND u.account_type='business' FOR SHARE OF u,a,p`,[input.email.trim()]);
   if(target.rowCount!==1)throw new ConflictException('Enter the verified email of an active Fajify Business account.');
   const subject=target.rows[0].id;if(subject===actor)throw new BadRequestException('Cannot grant yourself a custom role');
   if((await c.query("SELECT 1 FROM resource_memberships WHERE identity_subject=$1 AND resource_type='business' AND resource_id=$2 AND active",[subject,business])).rowCount)throw new ConflictException('Remove existing business access before assigning a custom role.');
   if((await c.query(`SELECT 1 FROM merchant_custom_grants WHERE identity_subject=$1 AND business_id=$2 AND branch_id=$3 AND role_id=$4 AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at>clock_timestamp())`,[subject,business,input.branchId,input.roleId])).rowCount)throw new ConflictException('This person already has this role at this branch');
   const count=(await c.query('SELECT count(*)::int n FROM merchant_custom_grants WHERE business_id=$1 AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at>clock_timestamp())',[business])).rows[0].n;if(count>=250)throw new ConflictException('Staff assignment limit reached');
   if(expiry&&+expiry<=Date.now())throw new BadRequestException('Choose a future expiry within one year');
   const row=(await c.query('INSERT INTO merchant_custom_grants(business_id,branch_id,role_id,identity_subject,granted_by,expires_at) VALUES($1,$2,$3,$4,$5,$6) RETURNING id',[business,input.branchId,input.roleId,subject,actor,expiry])).rows[0];
   await recordMerchantActivity(c,actor,business,input.branchId,'staff.access.granted');return row;
  });
 }
 async revoke(actor:string,business:string,id:string){
  return this.tx(async c=>{await this.owner(c,actor,business,true);const changed=await c.query('UPDATE merchant_custom_grants SET revoked_at=clock_timestamp(),revoked_by=$3 WHERE id=$1 AND business_id=$2 AND revoked_at IS NULL RETURNING id,branch_id',[id,business,actor]);if(!changed.rowCount)throw new NotFoundException('Staff assignment unavailable');await recordMerchantActivity(c,actor,business,changed.rows[0].branch_id,'staff.access.revoked');return {id};});
 }
 async read(actor:string,business:string,branch:string,area:Area){
  if(!Object.hasOwn(readPermissions,area))throw new NotFoundException('Work area unavailable');
  return this.tx(async c=>{await requireCustomPermission(c,actor,business,branch,readPermissions[area]);
   const queries:Record<Area,string>={
    bookings:`SELECT r.id,r.status,r.guests,a.starts_at AS "startsAt",a.ends_at AS "endsAt",i.name FROM business_reservations r JOIN business_availability a ON a.id=r.availability_id AND a.business_id=r.business_id AND a.branch_id=r.branch_id JOIN business_catalogue i ON i.id=a.catalogue_id WHERE r.business_id=$1 AND r.branch_id=$2 ORDER BY a.starts_at DESC LIMIT 200`,
    orders:`SELECT o.id,o.status,o.created_at AS "createdAt",(SELECT json_agg(json_build_object('name',p.name,'quantity',l.quantity) ORDER BY p.id) FROM business_order_items l JOIN business_catalogue p ON p.id=l.catalogue_id AND p.business_id=l.business_id AND p.branch_id=l.branch_id WHERE l.order_id=o.id AND l.business_id=o.business_id AND l.branch_id=o.branch_id) AS items FROM business_orders o WHERE o.business_id=$1 AND o.branch_id=$2 ORDER BY o.created_at DESC LIMIT 200`,
    catalogue:`SELECT id,name,kind,published,price_minor::text AS "priceMinor",currency FROM business_catalogue WHERE business_id=$1 AND branch_id=$2 AND active ORDER BY name LIMIT 200`,
    events:`SELECT i.id,i.name,i.published,e.starts_at AS "startsAt",e.ends_at AS "endsAt" FROM business_catalogue i LEFT JOIN business_event_config e ON e.catalogue_id=i.id AND e.business_id=i.business_id AND e.branch_id=i.branch_id WHERE i.business_id=$1 AND i.branch_id=$2 AND i.kind='event' AND i.active ORDER BY e.starts_at DESC NULLS LAST LIMIT 200`};
   const result=await c.query(queries[area],[business,branch]);return {items:result.rows};});
 }
 async renameDraft(actor:string,business:string,branch:string,id:string,name:string){
  const title=name.trim();if(title.length<2||title.length>160)throw new BadRequestException('Enter a valid item name');
  return this.tx(async c=>{await requireCustomPermission(c,actor,business,branch,'catalogue.manage');
   const changed=await c.query('UPDATE business_catalogue SET name=$4 WHERE id=$1 AND business_id=$2 AND branch_id=$3 AND active AND NOT published RETURNING id,name',[id,business,branch,title]);if(!changed.rowCount)throw new ConflictException('Only unpublished active drafts may be renamed');await requireCustomPermission(c,actor,business,branch,'catalogue.manage');
   await recordMerchantActivity(c,actor,business,branch,'catalogue.updated');return changed.rows[0];});
 }
}
