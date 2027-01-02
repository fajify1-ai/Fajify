import {applyApprovedLocation} from '../location/location.service';
import {optionalCoordinates} from '../location/coordinates';
import {BadRequestException,ConflictException,Inject,Injectable,NotFoundException} from '@nestjs/common';
import {Pool,type PoolClient} from 'pg';
import {createHash} from 'node:crypto';
import {registrationSlots} from '../web-completion/v2-registration';
import {applicationSnapshot,canonicalCorrectionData,type ApplicationSnapshot} from '../web-completion/onboarding';
import {attachPayoutDraft,rejectUnattachedPayout} from '../web-completion/payout-account';
import {requireV2OwnerEvidence} from '../web-completion/nin-evidence';
import {DATABASE_POOL} from '../tokens';
export type BusinessStatus='pending'|'approved'|'rejected';
@Injectable()
export class BusinessApprovalService {
 constructor(@Inject(DATABASE_POOL) private readonly pool:Pool){}
 async recoverable(subject:string){
  return (await this.pool.query(`SELECT b.id,b.display_name AS name,b.deletion_due_at AS "dueAt",clock_timestamp() AS "serverTime"
    FROM business_onboarding b WHERE b.deletion_due_at>clock_timestamp()
    AND EXISTS (SELECT 1 FROM resource_memberships m WHERE m.identity_subject=$1 AND m.active
     AND m.resource_type='business' AND m.resource_id=b.id AND m.role='owner')
    ORDER BY b.deletion_due_at,b.id`,[subject])).rows;
 }
 async changeDeletion(subject:string,id:string,action:'delete'|'restore',confirmed:boolean){
  if(confirmed!==true)throw new BadRequestException('Confirmation required');
  const c=await this.pool.connect();
  try{
   await c.query('BEGIN');
   const owned=await c.query(`SELECT b.id FROM business_onboarding b JOIN resource_memberships m
     ON m.resource_type='business' AND m.resource_id=b.id AND m.role='owner' AND m.active
     WHERE b.id=$1 AND m.identity_subject=$2 FOR UPDATE OF b FOR SHARE OF m`,[id,subject]);
   if(!owned.rowCount)throw new NotFoundException('Business unavailable');
   const changed=await c.query(action==='delete'
    ? "UPDATE business_onboarding SET deletion_due_at=clock_timestamp()+interval '720 hours' WHERE id=$1 AND deletion_due_at IS NULL RETURNING id,deletion_due_at"
    : 'UPDATE business_onboarding SET deletion_due_at=NULL WHERE id=$1 AND deletion_due_at>clock_timestamp() RETURNING id,deletion_due_at',[id]);
   if(!changed.rowCount)throw new ConflictException('Business already changed or recovery window closed');
   await c.query('INSERT INTO identity_security_events(actor_subject,event_type,details) VALUES($1,$2,$3)',
    [subject,action==='delete'?'business.deletion_requested':'business.restored',JSON.stringify(changed.rows[0])]);
   await c.query('COMMIT');
   return changed.rows[0];
  }catch(error){await c.query('ROLLBACK');throw error;}finally{c.release();}
 }
 async apply(subject:string,name:string,draftRevision?:number){
  if(!subject||subject.length>255||name.trim().length<2||name.trim().length>120)throw new BadRequestException('Invalid business application');
  const client=await this.pool.connect();
  try{
   await client.query('BEGIN');
   const state=await client.query('SELECT 1 FROM account_access WHERE identity_subject=$1',[subject]);
   if(state.rowCount!==1)throw new BadRequestException('Account enrollment required');
   let submission:{snapshot:ReturnType<typeof applicationSnapshot>;hash:string}|undefined;
   if(draftRevision!==undefined){
    const draft=await client.query('SELECT revision,data FROM web_onboarding_drafts WHERE subject=$1 FOR UPDATE',[subject]);
    if(!draft.rows[0]||draft.rows[0].revision!==draftRevision)throw new ConflictException('Draft changed. Reload before submitting.');
    const snapshot=applicationSnapshot(draft.rows[0].data);
    if(snapshot.businessName!==name.trim())throw new BadRequestException('Business name must match the saved application');
    if(snapshot.v2)await this.requireV2Contact(client,subject,snapshot);
    const hash=createHash('sha256').update(JSON.stringify(snapshot)).digest('hex');
    const previous=await client.query("SELECT b.id,b.status,s.draft_revision FROM web_business_submissions s JOIN active_businesses b ON b.id=s.application_id WHERE s.subject=$1 AND s.content_hash=$2 AND b.status IN ('pending','approved') ORDER BY b.created_at DESC LIMIT 1",[subject,hash]);
    if(snapshot.v2)await requireV2OwnerEvidence(client,subject,previous.rows[0]?.draft_revision===draftRevision);
    if(previous.rows[0]){if(snapshot.v2)await rejectUnattachedPayout(client,subject);await client.query('COMMIT');return {id:previous.rows[0].id,status:previous.rows[0].status};}
    submission={snapshot,hash};
   }
   const row=await client.query<{id:string,status:BusinessStatus}>(
    "INSERT INTO business_onboarding(applicant_subject,display_name) VALUES($1,$2) RETURNING id,status",[subject,name.trim()]);
   await client.query(`INSERT INTO resource_memberships(identity_subject,resource_type,resource_id,role,active)
    VALUES($1,'business',$2::uuid,'owner',true)
    ON CONFLICT(identity_subject,resource_type,resource_id,role) DO UPDATE SET active=true`,[subject,row.rows[0].id]);
   if(submission){
    const {businessName,business,contact}=submission.snapshot;
    const setup=submission.snapshot.v2;
    const branch=(await client.query('INSERT INTO business_branches(business_id,name,address,contact_email,is_default,registered_location,ticket_venue_capacity) VALUES($1,$2,$3,$4,true,true,$5) RETURNING id',[row.rows[0].id,businessName,business.address,contact.email,setup?.venueCapacity??null])).rows[0].id;
    if(setup?.kind==='restaurant'){
     for(const slot of registrationSlots(setup))await client.query('INSERT INTO business_branch_hours(business_id,branch_id,weekday,opens_minute,closes_minute) VALUES($1,$2,$3,$4,$5)',[row.rows[0].id,branch,slot.weekday,slot.opensMinute,slot.closesMinute]);
     await client.query('UPDATE business_branches SET hours_configured=true WHERE id=$1',[branch]);
     for(const item of setup.menu)await client.query("INSERT INTO business_catalogue(business_id,branch_id,name,kind,price_minor,published,currency,menu_category) VALUES($1,$2,$3,'product',$4,false,'NGN','Food')",[row.rows[0].id,branch,item.name,item.priceMinor]);
    }
   }
   if(submission)await client.query('INSERT INTO web_business_submissions(application_id,subject,draft_revision,content_hash,snapshot) VALUES($1,$2,$3,$4,$5)',[row.rows[0].id,subject,draftRevision,submission.hash,JSON.stringify(submission.snapshot)]);
   if(submission?.snapshot.v2&&draftRevision!==undefined)await attachPayoutDraft(client,subject,row.rows[0].id,draftRevision);
   await client.query("INSERT INTO identity_security_events(actor_subject,event_type,details) VALUES($1,'business_applied',$2)",[subject,row.rows[0].id]);
   await client.query('COMMIT');
   return row.rows[0];
  }catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
 }
 async getOwn(subject:string,id:string){
  const r=await this.pool.query('SELECT id,display_name,status,created_at,reviewed_at,review_reason FROM active_businesses WHERE id=$1::uuid AND applicant_subject=$2',[id,subject]);
  if(!r.rowCount)throw new NotFoundException('Business application not found');
  return r.rows[0];
 }
 async getOwnWorkspace(subject:string,id:string){
  const result=await this.pool.query(
   "SELECT b.id,b.display_name,b.status,b.review_reason,s.snapshot->'v2'->>'kind' AS registration_kind,CASE WHEN s.snapshot->'v2'->'reservation' IS NULL THEN NULL ELSE s.snapshot->'v2'->'reservation'||jsonb_build_object('opensMinute',COALESCE((SELECT min(h.opens_minute) FROM business_branch_hours h JOIN business_branches br ON br.id=h.branch_id WHERE br.business_id=b.id AND br.registered_location AND br.archived_at IS NULL),720),'closesMinute',COALESCE((SELECT max(h.closes_minute) FROM business_branch_hours h JOIN business_branches br ON br.id=h.branch_id WHERE br.business_id=b.id AND br.registered_location AND br.archived_at IS NULL),1320)) END AS reservation_setup,COALESCE(s.snapshot->'v2'->>'kind'<>'tickets' AND s.snapshot->'v2'->>'locationDeferred'='true',false) AS location_deferred,EXISTS(SELECT 1 FROM business_branches br JOIN branch_location_reviews r ON r.branch_id=br.id AND r.business_id=br.business_id WHERE br.business_id=b.id AND br.registered_location AND br.archived_at IS NULL AND r.status='approved') AS location_verified,EXISTS(SELECT 1 FROM web_verification_documents d WHERE d.application_id=b.id AND d.document_type='business_photo' AND d.mime IN ('image/jpeg','image/png')) AS location_photo_added,(SELECT id FROM business_branches WHERE business_id=b.id AND registered_location AND archived_at IS NULL ORDER BY is_default DESC,created_at,id LIMIT 1) AS registered_branch_id FROM active_businesses b LEFT JOIN web_business_submissions s ON s.application_id=b.id JOIN resource_memberships m ON m.resource_type='business' AND m.resource_id=b.id AND m.identity_subject=$2 AND m.active=true AND m.role IN ('owner','manager','staff') WHERE b.id=$1::uuid AND (b.status='approved' OR (m.role='owner' AND b.applicant_subject=$2))",
   [id,subject]);
  if(!result.rowCount)throw new NotFoundException('Business workspace unavailable');
  return result.rows[0];
 }
 private async requireV2Contact(client:PoolClient,subject:string,snapshot:ApplicationSnapshot){
  const identity=await client.query("SELECT u.name,u.email,u.email_verified,u.registration_phone,u.phone_number,u.phone_number_verified FROM auth_user u WHERE u.id=$1 FOR SHARE OF u",[subject]);
  const account=identity.rows[0];
  if(!account?.email_verified||account.email.toLowerCase()!==snapshot.contact.email.toLowerCase()||account.name.trim()!==snapshot.contact.fullName)throw new ConflictException('Verify your account email before submitting');
  const contactPhone=account.phone_number_verified&&account.phone_number?account.phone_number:account.registration_phone;
  if(contactPhone&&contactPhone!==snapshot.contact.phone)throw new ConflictException('Use the current account contact phone');
 }
 private async requireApprovalEvidence(client:PoolClient,subject:string,id:string,requireApprovedLocation=true){
    const kyc=await client.query("SELECT 1 FROM account_kyc_verifications WHERE identity_subject=$1 AND status='verified'",[subject]);
    if(!kyc.rowCount)throw new ConflictException('Account identity verification must be approved first');
    const ticketing=(await client.query("SELECT 1 FROM web_business_submissions WHERE application_id=$1 AND snapshot->'v2'->>'kind'='tickets'",[id])).rowCount===1;
    const evidence=await client.query(`SELECT count(*) FILTER(WHERE document_type IN ('business_registration','business_nin','business_passport','business_drivers_license') AND mime IN ('application/pdf','image/jpeg','image/png'))::int AS registration,
     count(*) FILTER(WHERE document_type='business_photo' AND mime IN ('image/jpeg','image/png'))::int AS photos FROM web_verification_documents WHERE application_id=$1`,[id]);
    if(!evidence.rows[0]||evidence.rows[0].registration<1||(!ticketing&&evidence.rows[0].photos<1))throw new ConflictException(ticketing?'A CAC or accepted alternative ID document is required':'A CAC or accepted alternative ID document and at least one business photo are required');
    // Resubmission only re-enters the pending queue. Reservation businesses
    // retain the independent location decision; organizer venues are event scoped.
    if(!requireApprovedLocation)return;
    // A deferred map is not a verified location. Require the existing, independently
    // approved registered-branch location before making this business public.
    const deferred=(await client.query("SELECT 1 FROM web_business_submissions WHERE application_id=$1 AND snapshot->'v2'->>'kind'='restaurant' AND snapshot->'v2'->>'locationDeferred'='true'",[id])).rowCount;
    if(deferred&&!(await client.query("SELECT 1 FROM business_branches b JOIN branch_location_reviews r ON r.branch_id=b.id AND r.business_id=b.business_id WHERE b.business_id=$1 AND b.registered_location AND b.archived_at IS NULL AND r.status='approved'",[id])).rowCount)throw new ConflictException('Complete and approve the registered location before approving this business');

 }
 async resubmit(subject:string,id:string,draftRevision?:number){
  const client=await this.pool.connect();
  try{
   await client.query('BEGIN');
   const result=await client.query<{status:BusinessStatus}>(
    'SELECT status FROM active_businesses WHERE id=$1 AND applicant_subject=$2 FOR UPDATE',[id,subject]);
   if(!result.rowCount)throw new NotFoundException('Business application not found');
   if(result.rows[0].status!=='rejected')throw new ConflictException('Only a rejected application can be resubmitted');
   await this.requireApprovalEvidence(client,subject,id,false);
   await client.query(`INSERT INTO web_business_review_history(application_id,display_name,snapshot,submitted_at,reviewer_subject,reviewed_at,review_reason)
    SELECT b.id,b.display_name,s.snapshot,s.submitted_at,b.reviewer_subject,b.reviewed_at,b.review_reason
    FROM active_businesses b LEFT JOIN web_business_submissions s ON s.application_id=b.id WHERE b.id=$1`,[id]);
   let displayName:string|undefined;
   if(draftRevision!==undefined){
    const draft=await client.query('SELECT revision,data FROM web_business_correction_drafts WHERE application_id=$1 FOR UPDATE',[id]);
    if(draft.rows[0]?.revision!==draftRevision)throw new ConflictException('Draft changed. Reload before submitting.');
    // Reconcile stale legacy correction drafts against the already submitted
    // expression and location. The application lock protects this snapshot.
    const previous=(await client.query<{snapshot:ApplicationSnapshot}>('SELECT snapshot FROM web_business_submissions WHERE application_id=$1',[id])).rows[0]?.snapshot;
    const data=canonicalCorrectionData(draft.rows[0].data,previous);
    if(!previous?.v2&&JSON.parse(data.fields??'{}').v2!==undefined)throw new BadRequestException('Use the existing correction workflow');
    const snapshot=applicationSnapshot(data,previous?.scale==='');
    displayName=snapshot.businessName;
    if(snapshot.v2){
     await this.requireV2Contact(client,subject,snapshot);
     // Actual branch location is changed only through the separately reviewed
     // location endpoint, not by resubmitting business evidence.
     await client.query('UPDATE business_branches SET name=$2,contact_email=$3 WHERE business_id=$1 AND is_default AND registered_location',[id,displayName,snapshot.contact.email]);
    }else{
     await client.query('UPDATE business_branches SET name=$2,address=$3,contact_email=$4 WHERE business_id=$1 AND is_default AND registered_location',[id,displayName,snapshot.business.address,snapshot.contact.email]);
    }
    const json=JSON.stringify(snapshot);
    await client.query(`INSERT INTO web_business_submissions(application_id,subject,draft_revision,content_hash,snapshot)
     VALUES($1,$2,$3,$4,$5) ON CONFLICT(application_id) DO UPDATE SET draft_revision=EXCLUDED.draft_revision,
     content_hash=EXCLUDED.content_hash,snapshot=EXCLUDED.snapshot,submitted_at=now()`,
     [id,subject,draftRevision,createHash('sha256').update(json).digest('hex'),json]);
   }else{
    await client.query('UPDATE web_business_submissions SET submitted_at=now() WHERE application_id=$1',[id]);
   }
   await client.query(`UPDATE business_onboarding SET status='pending',display_name=COALESCE($2,display_name),
    reviewer_subject=NULL,reviewed_at=NULL,review_reason=NULL,review_revision=review_revision+1 WHERE id=$1`,[id,displayName]);
   await client.query('DELETE FROM web_business_correction_drafts WHERE application_id=$1',[id]);
   await client.query("INSERT INTO identity_security_events(actor_subject,event_type,details) VALUES($1,'business_resubmitted',$2)",[subject,id]);
   await client.query('COMMIT');
   return {id,status:'pending' as const};
  }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
 }
 async review(actor:string,id:string,decision:'approved'|'rejected',reason?:string,reviewRevision?:number){
  if(!actor||!id||!['approved','rejected'].includes(decision)||decision==='rejected'&&(!reason||reason.trim().length<8||reason.trim().length>500))throw new BadRequestException('A rejection reason of 8 to 500 characters is required');
  const client=await this.pool.connect();
  try{
   await client.query('BEGIN');
   const found=await client.query<{applicant_subject:string;status:BusinessStatus;review_revision:number}>(
    'SELECT applicant_subject,status,review_revision FROM active_businesses WHERE id=$1::uuid FOR UPDATE',[id]);
   if(found.rowCount!==1)throw new NotFoundException('Business application not found');
   if(found.rows[0].applicant_subject===actor)throw new BadRequestException('Self approval prohibited');
   if(found.rows[0].status!=='pending')throw new ConflictException('Business application already reviewed');
   if((reviewRevision??0)!==found.rows[0].review_revision)throw new ConflictException('Application changed. Reopen it before recording a decision.');
   if(decision==='approved'){
    await this.requireApprovalEvidence(client,found.rows[0].applicant_subject,id);
    const snapshot=(await client.query<{snapshot:ReturnType<typeof applicationSnapshot>}>('SELECT snapshot FROM web_business_submissions WHERE application_id=$1',[id])).rows[0]?.snapshot;
    if(snapshot){
     const point=optionalCoordinates(snapshot.location.latitude,snapshot.location.longitude);
     const setupBranch=(await client.query(`SELECT id,address FROM business_branches
      WHERE business_id=$1 AND archived_at IS NULL AND (registered_location OR lower(trim(address))=lower(trim($2)))
      ORDER BY registered_location DESC,is_default DESC,created_at,id LIMIT 1 FOR UPDATE`,[id,snapshot.business.address])).rows[0];
     await client.query('UPDATE business_branches SET is_default=false WHERE business_id=$1 AND is_default',[id]);
     const branchId=setupBranch?.id??(await client.query('INSERT INTO business_branches(business_id,name,address,contact_email,ticket_venue_capacity) VALUES($1,$2,$3,$4,$5) RETURNING id',[id,snapshot.businessName,snapshot.business.address,snapshot.contact.email,snapshot.v2?.venueCapacity??null])).rows[0].id;
     await client.query('UPDATE business_branches SET is_default=true,registered_location=true WHERE id=$1',[branchId]);
     if(point.latitude!==undefined&&point.longitude!==undefined){
      if(!(await client.query("SELECT 1 FROM branch_location_reviews WHERE branch_id=$1 AND status='approved'",[branchId])).rowCount){
       await client.query("UPDATE branch_location_reviews SET status='rejected',reviewer=$2,reason='Superseded by business verification',decided_at=now() WHERE branch_id=$1 AND status IN ('draft','pending')",[branchId,actor]);
       const location={address:snapshot.business.address,city:snapshot.location.city,area:snapshot.location.area,
        landmark:snapshot.location.landmark,latitude:point.latitude,longitude:point.longitude};
       const previous={address:setupBranch?.address??null,city:null,area:'',landmark:'',latitude:null,longitude:null};
       await applyApprovedLocation(client,id,branchId,location);
       await client.query(`INSERT INTO branch_location_reviews(business_id,branch_id,proposed,previous,status,author,reviewer,reason,decided_at)
        VALUES($1,$2,$3,$4,'approved',$5,$6,'Initial business approval',now())`,
        [id,branchId,JSON.stringify(location),JSON.stringify(previous),found.rows[0].applicant_subject,actor]);
      }

     }
    }

   }
   await client.query('UPDATE business_onboarding SET status=$2,reviewer_subject=$3,reviewed_at=now(),review_reason=$4 WHERE id=$1::uuid',[id,decision,actor,reason?.trim()||null]);
   if(decision==='approved'){
    await client.query(`INSERT INTO resource_memberships(identity_subject,resource_type,resource_id,role,active)
     VALUES($1,'business',$2::uuid,'owner',true)
     ON CONFLICT(identity_subject,resource_type,resource_id,role) DO UPDATE SET active=true`,[found.rows[0].applicant_subject,id]);
   }
   await client.query('INSERT INTO identity_security_events(actor_subject,event_type,details) VALUES($1,$2,$3)',[actor,decision==='approved'?'business_approved':'business_rejected',id]);
   await client.query('COMMIT');
   return {id,status:decision,reviewReason:reason?.trim()||null};
  }catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
 }
 async approvedMember(subject:string,id:string,roles:readonly string[]):Promise<boolean>{
  if(!roles.length)return false;
  const r=await this.pool.query(`SELECT 1 FROM active_businesses b
   JOIN resource_memberships m ON m.resource_type='business' AND m.resource_id=b.id AND m.identity_subject=$1
   JOIN account_access a ON a.identity_subject=m.identity_subject
   JOIN user_profiles p ON p.identity_subject=m.identity_subject
   WHERE b.id=$2::uuid AND b.status='approved' AND m.active=true
    AND m.role=ANY($3::varchar[]) AND a.suspended=false AND p.suspended=false LIMIT 1`,[subject,id,roles]);
  return r.rowCount===1;
 }
}
