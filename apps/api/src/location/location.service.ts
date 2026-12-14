import {BadRequestException,ConflictException,ForbiddenException,Inject,Injectable,NotFoundException} from '@nestjs/common';
import {Pool,type PoolClient} from 'pg';
import {DATABASE_POOL} from '../tokens';
import type {LocationDecisionInput,LocationDraftInput} from './location.dto';
import {validCoordinatePair} from './coordinates';

type Row={id:string;business_id:string;branch_id:string;revision:number;status:string;proposed:LocationDraftInput;author:string;reviewer:string|null;reason:string|null};
export async function applyApprovedLocation(client:PoolClient,business:string,branch:string,location:{address:string;city:string;latitude:number;longitude:number}){
 await client.query('UPDATE business_branches SET address=$3 WHERE id=$1 AND business_id=$2',[branch,business,location.address]);
 await client.query(`INSERT INTO business_public_profiles(branch_id,business_id,city,latitude,longitude)
 VALUES($1,$2,$3,$4,$5) ON CONFLICT(branch_id) DO UPDATE SET city=EXCLUDED.city,latitude=EXCLUDED.latitude,longitude=EXCLUDED.longitude`,
 [branch,business,location.city,location.latitude,location.longitude]);
}

@Injectable()
export class BranchLocationService {
 constructor(@Inject(DATABASE_POOL)private readonly pool:Pool){}

 private async transaction<T>(operation:(client:PoolClient)=>Promise<T>){
  const client=await this.pool.connect();
  try{await client.query('BEGIN');const result=await operation(client);await client.query('COMMIT');return result;}
  catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
 }

 private async current(client:PoolClient,business:string,branch:string,actor?:string){
  const result=await client.query(`SELECT b.address,p.city,p.latitude,p.longitude,
   COALESCE(r.proposed->>'area','') AS area,COALESCE(r.proposed->>'landmark','') AS landmark
   FROM business_branches b LEFT JOIN business_public_profiles p ON p.branch_id=b.id
   LEFT JOIN LATERAL (SELECT proposed FROM branch_location_reviews WHERE branch_id=b.id AND status='approved' ORDER BY decided_at DESC,id DESC LIMIT 1) r ON true
   WHERE b.business_id=$1 AND b.id=$2 AND b.archived_at IS NULL AND ($3::text IS NULL OR EXISTS(
    SELECT 1 FROM resource_memberships m JOIN active_businesses ab ON ab.id=m.resource_id WHERE m.resource_type='business' AND m.resource_id=b.business_id
    AND m.identity_subject=$3 AND m.active AND m.role IN ('owner','manager') FOR SHARE OF m)) FOR UPDATE OF b`,[business,branch,actor??null]);
  if(!result.rowCount)throw new NotFoundException('Branch not found');
  return result.rows[0];
 }

 async view(actor:string,business:string,branch:string){
  return this.transaction(async client=>{
   const approved=await this.current(client,business,branch,actor);
   const history=(await client.query<Row>('SELECT * FROM branch_location_reviews WHERE business_id=$1 AND branch_id=$2 ORDER BY created_at DESC,id DESC LIMIT 50',[business,branch])).rows;
   return {approved,proposal:history.find(row=>row.status==='draft'||row.status==='pending')??null,history};
  });
 }

 async save(actor:string,business:string,branch:string,input:LocationDraftInput){
  const {revision,latitude,longitude}=input;
  const proposed={address:input.address.trim(),city:input.city.trim(),area:input.area.trim(),landmark:input.landmark.trim(),latitude,longitude};
  if(!validCoordinatePair(latitude,longitude)||!proposed.address||!proposed.city||!proposed.area)throw new BadRequestException('Provide an address, city, area and valid coordinates');
  return this.transaction(async client=>{
   const previous=await this.current(client,business,branch,actor);
   const open=(await client.query<Row>("SELECT * FROM branch_location_reviews WHERE branch_id=$1 AND status IN ('draft','pending') FOR UPDATE",[branch])).rows[0];
   if(open?.status==='pending')throw new ConflictException('Location is already awaiting review');
   if(open){
    if(open.revision!==revision){
     const same=await client.query<Row>('SELECT * FROM branch_location_reviews WHERE id=$1 AND revision=$2+1 AND proposed=$3::jsonb',[open.id,revision,JSON.stringify(proposed)]);
     if(same.rowCount)return same.rows[0];
     throw new ConflictException('Location draft changed. Reload and try again.');
    }
    return (await client.query<Row>('UPDATE branch_location_reviews SET proposed=$2,revision=revision+1,author=$3 WHERE id=$1 RETURNING *',[open.id,JSON.stringify(proposed),actor])).rows[0];
   }
   if(revision!==0)throw new ConflictException('Location draft changed. Reload and try again.');
   return (await client.query<Row>('INSERT INTO branch_location_reviews(business_id,branch_id,proposed,previous,author) VALUES($1,$2,$3,$4,$5) RETURNING *',[business,branch,JSON.stringify(proposed),JSON.stringify(previous),actor])).rows[0];
  });
 }

 async submit(actor:string,business:string,branch:string,id:string,revision:number){
  return this.transaction(async client=>{
   await this.current(client,business,branch,actor);
   const row=(await client.query<Row>('SELECT * FROM branch_location_reviews WHERE id=$1 AND business_id=$2 AND branch_id=$3 FOR UPDATE',[id,business,branch])).rows[0];
   if(!row)throw new NotFoundException('Location draft not found');
   if(row.revision!==revision)throw new ConflictException('Location draft changed');
   if(row.status!=='draft')return row;
   return (await client.query<Row>("UPDATE branch_location_reviews SET status='pending',submitted_at=now(),author=$2 WHERE id=$1 RETURNING *",[id,actor])).rows[0];
  });
 }

 async queue(limit:number,offset:number){
  const result=await this.pool.query("SELECT r.*,b.name AS branch_name FROM branch_location_reviews r JOIN business_branches b ON b.id=r.branch_id WHERE b.archived_at IS NULL AND r.status='pending' ORDER BY r.submitted_at,r.id LIMIT $1 OFFSET $2",[limit+1,offset]);
  return {items:result.rows.slice(0,limit),nextOffset:result.rows.length>limit?offset+limit:null};
 }

 async decide(actor:string,id:string,input:LocationDecisionInput){
  const reason=input.reason.trim();
  if(reason.length<8)throw new BadRequestException('Provide a review reason');
  return this.transaction(async client=>{
   const found=(await client.query<Row>('SELECT * FROM branch_location_reviews WHERE id=$1',[id])).rows[0];
   if(!found)throw new NotFoundException('Location request not found');
   await this.current(client,found.business_id,found.branch_id);
   const row=(await client.query<Row>('SELECT * FROM branch_location_reviews WHERE id=$1 FOR UPDATE',[id])).rows[0];
   if(row.author===actor)throw new ForbiddenException('You cannot review your own request');
   if(row.revision!==input.revision)throw new ConflictException('Location request changed');
   if(row.status===input.decision&&row.reviewer===actor&&row.reason===reason)return row;
   if(row.status!=='pending')throw new ConflictException('Location request is no longer awaiting review');
   if(input.decision==='approved'){
    await applyApprovedLocation(client,row.business_id,row.branch_id,row.proposed);
    await client.query('UPDATE business_branches SET active=true,location_required=false WHERE id=$1 AND location_required AND archived_at IS NULL',[row.branch_id]);
   }
   await client.query("INSERT INTO identity_security_events(actor_subject,event_type,details) VALUES($1,$2,$3)",[actor,'branch_location_'+input.decision,id]);
   return (await client.query<Row>('UPDATE branch_location_reviews SET status=$2,reviewer=$3,reason=$4,decided_at=now() WHERE id=$1 RETURNING *',[id,input.decision,actor,reason])).rows[0];
  });
 }
}
