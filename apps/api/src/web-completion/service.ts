import {BadRequestException,ConflictException,ForbiddenException,Inject,Injectable,NotFoundException,ServiceUnavailableException} from '@nestjs/common';
import {Pool,type PoolClient} from 'pg';
import {createCipheriv,createDecipheriv,createHash,randomBytes} from 'node:crypto';
import {DATABASE_POOL} from '../tokens';
import {AccessService} from '../auth/access.service';
import type {PageQuery} from '../customer/customer.dto';
import type {DraftInput,UploadInput,CartInput,HostedEventInput,PromotionInput,MerchantSupportInput} from './dto';
import {optionalCoordinates} from '../location/coordinates';
import {firebaseSettings} from './firebase-settings';
import {merchantInbox} from './merchant-inbox';
import {formatCapturedReceipt,type CapturedReceiptRow} from './receipt';
import {parseV2Setup} from './v2-registration';
import {advancePayoutDraft} from './payout-account';
import {isNinEvidenceKind,openNinEvidence,requireNinReviewEvidence} from './nin-evidence';
import {canonicalCorrectionData,containsCertificateControl,correctionDraft,type ApplicationSnapshot} from './onboarding';
const hash=(value:string|Buffer)=>createHash('sha256').update(value).digest('hex');
@Injectable()
export class WebCompletionService {
 constructor(@Inject(DATABASE_POOL)private readonly pool:Pool,@Inject(AccessService)private readonly access:AccessService){}
 private async page(sql:string,values:unknown[],page:PageQuery){const rows=(await this.pool.query(sql+` LIMIT $${values.length+1} OFFSET $${values.length+2}`,[...values,page.limit+1,page.offset])).rows;return {items:rows.slice(0,page.limit),nextOffset:rows.length>page.limit?page.offset+page.limit:null};}
 async scope(subject:string,business:string){if(!await this.access.member(subject,'business',business,['owner','manager']))throw new ForbiddenException();}
 async eventAvailability(id:string){const row=(await this.pool.query(`SELECT CASE WHEN classes.configured THEN t.held+t.issued+classes.sellable ELSE t.capacity END AS capacity,t.issued,t.held,CASE WHEN classes.configured THEN classes.sellable ELSE t.capacity-t.held-t.issued END AS remaining,e.starts_at AS "startsAt",e.ends_at AS "endsAt" FROM ticket_inventory t JOIN business_event_config e ON e.catalogue_id=t.catalogue_id CROSS JOIN LATERAL (SELECT count(*)>0 AS configured,COALESCE(sum(capacity-held-issued) FILTER(WHERE active),0)::int AS sellable FROM ticket_classes WHERE catalogue_id=t.catalogue_id) classes JOIN customer_catalogue c ON c.id=t.catalogue_id JOIN business_branches b ON b.id=c.branch_id JOIN active_businesses m ON m.id=c.business_id WHERE c.id=$1 AND c.active AND c.published AND b.active AND m.status='approved' AND e.ends_at>now()`,[id])).rows[0];if(!row)throw new NotFoundException('Ticket availability is not published');return row;}
 async draft(subject:string,newBusiness=false){
  // Keep optimistic concurrency intact when the previous draft was submitted.
  const result=await this.pool.query(`SELECT d.revision,d.data,d.updated_at,
    (SELECT s.application_id FROM web_business_submissions s
      WHERE s.subject=d.subject AND s.draft_revision=d.revision
        AND s.submitted_at>=d.updated_at AND s.snapshot->>'businessName'=d.data->>'businessName'
      ORDER BY s.submitted_at DESC LIMIT 1) AS submitted_application
    FROM web_onboarding_drafts d WHERE d.subject=$1`,[subject]);
  const empty={step:1,businessName:'',fields:'{}'};
  if(!result.rows.length)return {revision:0,data:empty};
  const {submitted_application,...draft}=result.rows[0];
  // A V2 draft remains resumable until the browser confirms every evidence upload
  // and clears the draft using its current revision. Legacy reset behaviour stays intact.
  const fields=JSON.parse(draft.data.fields??'{}');
  if(newBusiness&&submitted_application&&fields.v2!==undefined){
   const pending=await this.pool.query("SELECT 1 FROM active_businesses WHERE id=$1 AND applicant_subject=$2 AND status='pending'",[submitted_application,subject]);
   if(pending.rowCount)return {...draft,resumeApplicationId:submitted_application};
  }
  return newBusiness&&submitted_application?{...draft,data:empty}:draft;
 }
 async saveDraft(subject:string,input:DraftInput){
  const client=await this.pool.connect();
  try{
   await client.query('BEGIN');
   const previous=(await client.query('SELECT revision,data FROM web_onboarding_drafts WHERE subject=$1 FOR UPDATE',[subject])).rows[0];
   if(previous&&previous.revision===input.revision&&JSON.parse(previous.data.fields??'{}').v2!==undefined){
    const submitted=await client.query(`SELECT b.id,COALESCE((s.snapshot->'v2'->>'kind'='tickets' OR s.snapshot->'v2'->>'kind'='restaurant' AND s.snapshot->'v2'->>'locationDeferred'='true'),false) AS location_deferred FROM web_business_submissions s JOIN active_businesses b ON b.id=s.application_id
     WHERE s.subject=$1 AND s.draft_revision=$2 AND b.status='pending' AND s.snapshot ? 'v2' LIMIT 1`,[subject,input.revision]);
    if(submitted.rowCount){
     const clearing=input.step===1&&input.businessName===''&&input.fields==='{}';
     if(!clearing)throw new ConflictException('Finish the submitted application before changing this draft');
     const evidence=(await client.query(`SELECT count(*) FILTER (WHERE document_type IN ('business_registration','business_nin','business_passport','business_drivers_license'))::int AS registration,
      count(*) FILTER (WHERE document_type='business_photo')::int AS photos FROM web_verification_documents WHERE application_id=$1 AND subject=$2`,[submitted.rows[0].id,subject])).rows[0];
     if(!evidence?.registration||(!evidence?.photos&&!submitted.rows[0].location_deferred))throw new ConflictException('Complete the business evidence before finishing this draft');
    }
   }
   const result=await this.saveDraftRow(client,subject,input,false);
   if(previous)await advancePayoutDraft(client,subject,input.revision,result.revision,JSON.parse(result.data.fields??'{}').v2!==undefined);
   await client.query('COMMIT');return result;
  }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
 }
 async correction(subject:string,application:string){
  const result=await this.pool.query<{display_name:string;snapshot:ApplicationSnapshot|null;revision:number|null;data:Pick<DraftInput,'step'|'businessName'|'fields'>;updated_at:Date|null}>(`
   SELECT b.display_name,s.snapshot,d.revision,d.data,d.updated_at
   FROM active_businesses b LEFT JOIN web_business_submissions s ON s.application_id=b.id
   LEFT JOIN web_business_correction_drafts d ON d.application_id=b.id
   WHERE b.id=$1 AND b.applicant_subject=$2 AND b.status='rejected'`,[application,subject]);
  const row=result.rows[0];
  if(!row)throw new NotFoundException('Rejected business application not found');
  return row.revision===null?{revision:0,data:correctionDraft(row.display_name,row.snapshot)}
   :{revision:row.revision,data:canonicalCorrectionData(row.data,row.snapshot),updated_at:row.updated_at};
 }
 async saveCorrection(subject:string,application:string,input:DraftInput){
  const client=await this.pool.connect();
  try{
   await client.query('BEGIN');
   const result=await client.query("SELECT 1 FROM active_businesses WHERE id=$1 AND applicant_subject=$2 AND status='rejected' FOR UPDATE",[application,subject]);
   if(!result.rowCount)throw new NotFoundException('Rejected business application not found');
   const previous=(await client.query<{snapshot:ApplicationSnapshot}>('SELECT snapshot FROM web_business_submissions WHERE application_id=$1',[application])).rows[0]?.snapshot;
   const canonical=canonicalCorrectionData(input,previous);
   const saved=await this.saveDraftRow(client,application,canonical,true,!!previous?.v2);
   await client.query('COMMIT');
   return saved;
  }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
 }
 private async saveDraftRow(client:Pool|PoolClient,id:string,input:DraftInput,correction:boolean,trustedV2Correction=false){
  let fields:Record<string,unknown>;try{fields=JSON.parse(input.fields??'{}');}catch{throw new BadRequestException('Invalid draft');}
  const keys=['category','services','scale','fullName','email','phone','bizAddr','regNum','certificateName','city','lga','landmark','idType','v2'];
  if(!fields||Array.isArray(fields)||typeof fields!=='object'||Object.keys(fields).some(key=>!keys.includes(key)&&key!=='latitude'&&key!=='longitude')||Object.entries(fields).filter(([key])=>key!=='latitude'&&key!=='longitude'&&key!=='v2').some(([key,value])=>key==='services'?(!Array.isArray(value)||value.length>20||value.some(item=>typeof item!=='string'||item.length>64)):(typeof value!=='string'||value.length>1000)))throw new BadRequestException('Unexpected draft field');
  if(fields.certificateName!==undefined&&(typeof fields.certificateName!=='string'||fields.certificateName.length>120||containsCertificateControl(fields.certificateName)))throw new BadRequestException('Invalid certificate name');
  if(fields.idType!==undefined&&!['','business_registration','business_nin','business_passport','business_drivers_license'].includes(String(fields.idType)))throw new BadRequestException('Unsupported business evidence type');
  if(fields.v2!==undefined){if(correction&&!trustedV2Correction)throw new BadRequestException('Use the existing correction workflow');parseV2Setup(fields.v2);}
  optionalCoordinates(fields.latitude,fields.longitude);
  const table=correction?'web_business_correction_drafts':'web_onboarding_drafts';
  const column=correction?'application_id':'subject';
  const data=JSON.stringify({step:input.step,businessName:input.businessName,fields:JSON.stringify(fields)});
  const result=input.revision===0
   ?await client.query(`INSERT INTO ${table}(${column},revision,data) VALUES($1,1,$2) ON CONFLICT DO NOTHING RETURNING revision,data,updated_at`,[id,data])
   :await client.query(`UPDATE ${table} SET data=$2,revision=revision+1,updated_at=now() WHERE ${column}=$1 AND revision=$3 RETURNING revision,data,updated_at`,[id,data,input.revision]);
  if(result.rowCount)return result.rows[0];
  throw new ConflictException('Draft changed. Reload before saving.');
 }
 async applications(subject:string,page:PageQuery){return this.page('SELECT id,display_name,status,review_reason,created_at FROM active_businesses WHERE applicant_subject=$1 ORDER BY created_at DESC,id',[subject],page);}
 async application(subject:string,id:string){const row=(await this.pool.query('SELECT id,status FROM active_businesses WHERE id=$1 AND applicant_subject=$2',[id,subject])).rows[0];if(!row)throw new NotFoundException();return row;}
 private key(){const value=process.env.FAJI_VERIFICATION_ENCRYPTION_KEY;if(!value||!/^[a-f0-9]{64}$/i.test(value))throw new ServiceUnavailableException('Secure verification storage is not configured');return Buffer.from(value,'hex');}
 private validFile(input:UploadInput,bytes:Buffer){
  const valid=input.mime==='image/png'?bytes.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex'))
   :input.mime==='image/jpeg'?bytes.subarray(0,3).equals(Buffer.from('ffd8ff','hex'))
   :input.mime==='application/pdf'?bytes.subarray(0,5).toString()==='%PDF-'
   :input.mime==='video/mp4'?bytes.length>=12&&bytes.subarray(4,8).toString()==='ftyp'
   :input.mime==='video/webm'?bytes.subarray(0,4).equals(Buffer.from('1a45dfa3','hex')):false;
  if(!valid||bytes.length>5_242_880||bytes.length<8||bytes.toString('base64')!==input.base64)throw new BadRequestException('Invalid document encoding, type or size');
 }
 async upload(subject:string,application:string,input:UploadInput){
  const key=this.key();await this.application(subject,application);const bytes=Buffer.from(input.base64,'base64');
  this.validFile(input,bytes);
  if(input.mime.startsWith('video/')&&input.documentType!=='business_video')throw new BadRequestException('Video files must be submitted as business video evidence');
  if(input.documentType==='business_photo'&&!input.mime.startsWith('image/'))throw new BadRequestException('Business photos must be JPEG or PNG images');
  if(!input.mime.startsWith('video/')&&input.documentType==='business_video')throw new BadRequestException('Business video evidence must be a video file');
  const type=input.documentType??'business_document';
  const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv);cipher.setAAD(Buffer.from(application+':'+subject));const ciphertext=Buffer.concat([cipher.update(bytes),cipher.final()]);
  const client=await this.pool.connect();try{
   await client.query('BEGIN');
   const state=await client.query('SELECT status FROM active_businesses WHERE id=$1 AND applicant_subject=$2 FOR UPDATE',[application,subject]);
   if(!state.rowCount)throw new NotFoundException();
   if(state.rows[0].status==='approved')throw new ConflictException('Verified business documents cannot be changed');
   const previous=await client.query('SELECT id,name,mime,created_at,document_type FROM web_verification_documents WHERE application_id=$1 AND digest=$2',[application,hash(bytes)]);
   if(previous.rowCount){
    if(previous.rows[0].document_type!==type)throw new ConflictException('This file is already used for a different evidence type. Choose a different file.');
    await client.query('COMMIT');
    return {stored:true,document:previous.rows[0],verificationStatus:state.rows[0].status};
   }
   const count=await client.query('SELECT count(*)::int AS n FROM web_verification_documents WHERE application_id=$1',[application]);
   if(count.rows[0].n>=10)throw new ConflictException('Ten business verification files are already stored');
   const result=await client.query('INSERT INTO web_verification_documents(application_id,subject,name,mime,ciphertext,iv,tag,digest,document_type) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT(application_id,digest) DO NOTHING RETURNING id,name,mime,created_at,document_type',[application,subject,input.name,input.mime,ciphertext,iv,cipher.getAuthTag(),hash(bytes),type]);
   await client.query("INSERT INTO audit_events(actor_subject,action,resource_type,resource_id) VALUES($1,'verification.document_stored','business_application',$2)",[subject,application]);
   await client.query('COMMIT');return {stored:true,document:result.rows[0]??null,verificationStatus:state.rows[0].status};
  }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
 }
 async documents(subject:string,application:string){const app=await this.application(subject,application);return {items:(await this.pool.query('SELECT id,name,mime,created_at,document_type FROM web_verification_documents WHERE application_id=$1 AND subject=$2 ORDER BY created_at,id',[application,subject])).rows,verificationStatus:app.status};}
 async document(subject:string,application:string,id:string){await this.application(subject,application);const row=(await this.pool.query('SELECT * FROM web_verification_documents WHERE id=$1 AND application_id=$2 AND subject=$3',[id,application,subject])).rows[0];if(!row)throw new NotFoundException();return this.decrypt(row,application+':'+subject,'verification.document_read',subject,id);}
 private async decrypt(row:{id:string;name:string;mime:string;iv:Buffer;tag:Buffer;ciphertext:Buffer},aad:string,action:string,actor:string,resourceId:string){
  const decipher=createDecipheriv('aes-256-gcm',this.key(),row.iv);decipher.setAAD(Buffer.from(aad));decipher.setAuthTag(row.tag);const plain=Buffer.concat([decipher.update(row.ciphertext),decipher.final()]);
  await this.pool.query("INSERT INTO audit_events(actor_subject,action,resource_type,resource_id) VALUES($1,$2,'verification_document',$3)",[actor,action,resourceId]);return {id:row.id,name:row.name,mime:row.mime,base64:plain.toString('base64')};
 }
 async kyc(subject:string){
  const status=await this.access.accountKycStatus(subject),items=(await this.pool.query('SELECT id,name,mime,created_at FROM account_kyc_documents WHERE identity_subject=$1 ORDER BY created_at,id',[subject])).rows;
  return {...status,documents:items};
 }
 async uploadKyc(subject:string,input:UploadInput){
  if(!['image/jpeg','image/png','application/pdf'].includes(input.mime))throw new BadRequestException('Account verification accepts a government-issued ID image or PDF');
  const key=this.key(),bytes=Buffer.from(input.base64,'base64');this.validFile(input,bytes);
  const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv);cipher.setAAD(Buffer.from('account-kyc:'+subject));const ciphertext=Buffer.concat([cipher.update(bytes),cipher.final()]);
  const client=await this.pool.connect();try{
   await client.query('BEGIN');
   const state=await client.query("INSERT INTO account_kyc_verifications(identity_subject) VALUES($1) ON CONFLICT(identity_subject) DO UPDATE SET updated_at=now() RETURNING status,evidence_method",[subject]);
   if(state.rows[0].evidence_method==='nin')throw new ConflictException('Use the NIN identity evidence workflow');
   if(state.rows[0].status==='verified')throw new ConflictException('Account KYC is already verified');
   if(state.rows[0].status==='rejected')await client.query('DELETE FROM account_kyc_documents WHERE identity_subject=$1',[subject]);
   const count=await client.query('SELECT count(*)::int AS n FROM account_kyc_documents WHERE identity_subject=$1',[subject]);
   if(count.rows[0].n>=3)throw new ConflictException('Three account identity files are already stored');
   const result=await client.query('INSERT INTO account_kyc_documents(identity_subject,name,mime,ciphertext,iv,tag,digest) VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(identity_subject,digest) DO NOTHING RETURNING id,name,mime,created_at',[subject,input.name,input.mime,ciphertext,iv,cipher.getAuthTag(),hash(bytes)]);
   await client.query("UPDATE account_kyc_verifications SET status='pending',submitted_at=now(),reviewer_subject=NULL,reviewed_at=NULL,rejection_reason=NULL,updated_at=now() WHERE identity_subject=$1",[subject]);
   await client.query("INSERT INTO identity_security_events(actor_subject,event_type,details) VALUES($1,'account_kyc_document_stored',$2)",[subject,result.rows[0]?.id??'duplicate']);
   await client.query('COMMIT');return {status:'pending',document:result.rows[0]??null};
  }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
 }
 async kycDocument(actor:string,subject:string,id:string,privileged=false){
  const row=(await this.pool.query('SELECT * FROM account_kyc_documents WHERE id=$1 AND identity_subject=$2',[id,subject])).rows[0];if(!row)throw new NotFoundException();
  if(isNinEvidenceKind(row.evidence_kind)){
   if(!privileged)throw new NotFoundException();
   const plain=openNinEvidence(row);
   await this.pool.query("INSERT INTO audit_events(actor_subject,action,resource_type,resource_id) VALUES($1,'account_kyc.document_read','verification_document',$2)",[actor,id]);
   return {id:row.id,name:row.name,mime:row.mime,base64:plain.toString('base64')};
  }
  return this.decrypt(row,'account-kyc:'+subject,'account_kyc.document_read',actor,id);
 }
 async kycHistory(page:PageQuery){
  // A resubmission replaces the current KYC row. Keep each audited decision visible.
  return this.page(`WITH decisions AS (
   SELECT e.id::text AS id,e.resource_id AS subject,e.actor_subject AS reviewer,
    CASE WHEN e.operation='account_kyc.verified' THEN 'verified' ELSE 'rejected' END AS status,
    e.occurred_at AS reviewed_at,e.reason AS rejection_reason
   FROM admin_action_events e WHERE e.resource_type='account_kyc' AND e.outcome='applied'
    AND e.operation IN ('account_kyc.verified','account_kyc.rejected')
   UNION ALL
   SELECT 'legacy-'||k.identity_subject,k.identity_subject,k.reviewer_subject,k.status,k.reviewed_at,k.rejection_reason
   FROM account_kyc_verifications k WHERE k.status IN ('verified','rejected') AND NOT EXISTS(
    SELECT FROM admin_action_events e WHERE e.resource_type='account_kyc' AND e.resource_id=k.identity_subject
     AND e.operation='account_kyc.'||k.status AND e.outcome='applied' AND e.occurred_at=k.reviewed_at)
  )
  SELECT d.*,u.name AS account_name,u.email,r.name AS reviewer_name
  FROM decisions d LEFT JOIN auth_user u ON u.id=d.subject LEFT JOIN auth_user r ON r.id=d.reviewer
  ORDER BY d.reviewed_at DESC NULLS LAST,d.id DESC`,[],page);
 }
 async kycQueue(page:PageQuery){return this.page("SELECT k.identity_subject AS subject,u.name AS account_name,u.email,k.status,k.submitted_at,k.reviewed_at,k.rejection_reason FROM account_kyc_verifications k JOIN auth_user u ON u.id=k.identity_subject WHERE k.status='pending' ORDER BY k.submitted_at DESC NULLS LAST,k.identity_subject",[ ],page);}
 async kycDocuments(subject:string){
  const status=await this.kyc(subject);
  return {status:status.status,rejectionReason:status.rejection_reason,documents:status.documents};
 }
 async businessDocuments(application:string){
  const result=await this.pool.query('SELECT id,name,mime,created_at,document_type FROM web_verification_documents WHERE application_id=$1 ORDER BY created_at,id',[application]);
  return result.rows;
 }
 async businessDocument(actor:string,application:string,id:string){
  const row=(await this.pool.query('SELECT * FROM web_verification_documents WHERE id=$1 AND application_id=$2',[id,application])).rows[0];
  if(!row)throw new NotFoundException('Business verification document not found');
  return this.decrypt(row,application+':'+row.subject,'business_verification.document_read',actor,id);
 }
 async decideKyc(actor:string,subject:string,decision:'verified'|'rejected',reason?:string){
  const client=await this.pool.connect();try{
   await client.query('BEGIN');
   const result=await this.decideKycInTransaction(client,actor,subject,decision,reason);
   await client.query('COMMIT');return result;
  }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
 }
 async decideKycInTransaction(client:PoolClient,actor:string,subject:string,decision:'verified'|'rejected',reason?:string){
  if(decision==='rejected'&&(!reason||reason.trim().length<8||reason.trim().length>500))throw new BadRequestException('A rejection reason of 8 to 500 characters is required');
  const current=(await client.query("SELECT status,evidence_method FROM account_kyc_verifications WHERE identity_subject=$1 FOR UPDATE",[subject])).rows[0];
  if(current?.status!=='pending')throw new ConflictException('Account KYC is not awaiting review');
  if(decision==='verified'&&current.evidence_method==='nin')await requireNinReviewEvidence(client,subject,actor);
  const result=await client.query("UPDATE account_kyc_verifications SET status=$3,reviewer_subject=$1,reviewed_at=now(),rejection_reason=$4,updated_at=now() WHERE identity_subject=$2 AND status='pending' RETURNING identity_subject,status,rejection_reason",[actor,subject,decision,decision==='rejected'?reason!.trim():null]);
  if(!result.rowCount)throw new ConflictException('Account KYC is not awaiting review');
  await client.query('INSERT INTO identity_security_events(actor_subject,event_type,details) VALUES($1,$2,$3)',[actor,'account_kyc_'+decision,subject]);
  return result.rows[0];
 }
 async receipt(subject:string,id:string){
  const row=(await this.pool.query<CapturedReceiptRow>(`SELECT p.id,p.amount_minor::text,p.currency,p.verified_at,r.evidence_source,p.environment,
   h.ticket_class_name,h.ticket_promo_code,h.ticket_subtotal_minor::text,h.ticket_discount_minor::text
   FROM payment_intents p JOIN payment_receipts r ON r.intent_id=p.id JOIN ledger_entries l ON l.intent_id=p.id
   LEFT JOIN paid_holds h ON h.intent_id=p.id AND h.customer_subject=p.customer_subject AND h.business_id=p.business_id AND h.kind='ticket'
   WHERE p.id=$1 AND p.customer_subject=$2 AND p.status='succeeded' AND l.amount_minor=p.amount_minor AND l.currency=p.currency`,[id,subject])).rows[0];
  if(!row)throw new NotFoundException('Payment receipt not found');
  return formatCapturedReceipt(row);
 }
 async cart(subject:string){const saved=(await this.pool.query('SELECT revision,items FROM web_carts WHERE subject=$1',[subject])).rows[0]??{revision:0,items:[]};const ids=saved.items.map((line:{catalogueId:string})=>line.catalogueId);const items=(await this.pool.query(`SELECT c.id,c.name,c.branch_id,b.merchant_delivery,b.name AS branch_name,a.display_name AS business_name,c.price_minor::text,c.currency,CASE WHEN c.menu_photo IS NOT NULL THEN json_build_array(json_build_object('id',c.id,'url',c.menu_photo,'alt',c.name,'position',0)) ELSE COALESCE((SELECT json_agg(json_build_object('id',p.id,'url',p.url,'alt',p.alt,'position',p.position) ORDER BY p.position) FROM business_public_media p WHERE p.catalogue_id=c.id),'[]'::json) END AS media FROM customer_catalogue c JOIN business_branches b ON b.id=c.branch_id JOIN active_businesses a ON a.id=c.business_id WHERE c.id=ANY($1::uuid[]) AND c.kind='product' AND c.active AND c.published AND b.active AND a.status='approved'`,[ids])).rows;return {...saved,quotes:items,checkoutEnabled:items.length>0};}
 async saveCart(subject:string,input:CartInput){if(new Set(input.items.map(item=>item.catalogueId)).size!==input.items.length)throw new BadRequestException('Duplicate cart item');const result=input.revision===0?await this.pool.query('INSERT INTO web_carts(subject,items) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING revision',[subject,JSON.stringify(input.items)]):await this.pool.query('UPDATE web_carts SET items=$2,revision=revision+1,updated_at=now() WHERE subject=$1 AND revision=$3 RETURNING revision',[subject,JSON.stringify(input.items),input.revision]);if(!result.rows[0])throw new ConflictException('Cart changed');return this.cart(subject);}
 async events(subject:string,page:PageQuery){return this.page('SELECT e.id,e.name,e.description,e.location,e.starts_at,e.ends_at,e.capacity,(e.subject=$1) AS is_owner FROM web_customer_events e WHERE e.subject=$1 OR EXISTS(SELECT 1 FROM web_event_invitations i WHERE i.event_id=e.id AND i.accepted_subject=$1) ORDER BY e.starts_at,e.id',[subject],page);}
 async event(subject:string,id:string){const row=(await this.pool.query(`SELECT e.id,e.name,e.description,e.location,e.starts_at,e.ends_at,e.capacity,(e.subject=$1) AS is_owner,(SELECT count(DISTINCT accepted_subject)::int FROM web_event_invitations WHERE event_id=e.id AND accepted_subject IS NOT NULL) AS accepted_guests FROM web_customer_events e WHERE e.id=$2 AND (e.subject=$1 OR EXISTS(SELECT 1 FROM web_event_invitations i WHERE i.event_id=e.id AND i.accepted_subject=$1))`,[subject,id])).rows[0];if(!row)throw new NotFoundException();return row;}
 async createEvent(subject:string,input:HostedEventInput){if(new Date(input.startsAt).getTime()<=Date.now()||new Date(input.endsAt)<=new Date(input.startsAt))throw new BadRequestException('Choose a future valid time range');return (await this.pool.query('INSERT INTO web_customer_events(subject,name,description,location,starts_at,ends_at,capacity) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id,name,description,location,starts_at,ends_at,capacity',[subject,input.name,input.description,input.location,input.startsAt,input.endsAt,input.capacity])).rows[0];}
 async invite(subject:string,event:string){if(!(await this.pool.query('SELECT id FROM web_customer_events WHERE id=$1 AND subject=$2',[event,subject])).rowCount)throw new NotFoundException();const token=randomBytes(32).toString('hex');const row=(await this.pool.query('INSERT INTO web_event_invitations(event_id,subject,token_hash) VALUES($1,$2,$3) RETURNING id,expires_at',[event,subject,hash(token)])).rows[0];return {...row,token,delivery:'share_link',grants:'event_attendance_only'};}
 async previewInvite(subject:string,token:string){const row=(await this.pool.query(`SELECT e.id,e.name,e.description,e.location,e.starts_at,e.ends_at,e.capacity FROM web_event_invitations i JOIN web_customer_events e ON e.id=i.event_id WHERE i.token_hash=$1 AND i.expires_at>now() AND e.ends_at>now() AND (i.accepted_subject IS NULL OR i.accepted_subject=$2)`,[hash(token),subject])).rows[0];if(!row)throw new NotFoundException();return row;}
 async acceptInvite(subject:string,token:string){const client=await this.pool.connect();try{await client.query('BEGIN');const row=(await client.query(`SELECT i.*,e.capacity,e.subject AS owner FROM web_event_invitations i JOIN web_customer_events e ON e.id=i.event_id WHERE i.token_hash=$1 AND i.expires_at>now() AND e.ends_at>now() FOR UPDATE OF e,i`,[hash(token)])).rows[0];if(!row)throw new NotFoundException();if(row.accepted_subject&&row.accepted_subject!==subject)throw new ConflictException('Invitation already used');const count=(await client.query('SELECT count(DISTINCT accepted_subject)::int AS n FROM web_event_invitations WHERE event_id=$1 AND accepted_subject IS NOT NULL',[row.event_id])).rows[0].n;const attending=await client.query('SELECT 1 FROM web_event_invitations WHERE event_id=$1 AND accepted_subject=$2 LIMIT 1',[row.event_id,subject]);if(!row.accepted_subject&&!attending.rowCount&&count>=row.capacity)throw new ConflictException('Event is full');await client.query('UPDATE web_event_invitations SET accepted_subject=$2,accepted_at=COALESCE(accepted_at,now()) WHERE id=$1',[row.id,subject]);await client.query('COMMIT');return {eventId:row.event_id,status:'accepted',bookingCreated:false};}catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}}
 async promotions(business:string|undefined,page:PageQuery){return this.page(`SELECT p.id,p.business_id,p.title,p.description,p.expires_at FROM web_merchant_promotions p JOIN active_businesses b ON b.id=p.business_id WHERE b.status='approved' AND NOT EXISTS (SELECT 1 FROM business_onboarding tenant WHERE tenant.id=b.id AND tenant.admin_suspended) AND p.active AND p.expires_at>now() AND ($1::uuid IS NULL OR p.business_id=$1) ORDER BY p.created_at DESC,p.id`,[business??null],page);}
 async createPromotion(subject:string,business:string,input:PromotionInput){await this.scope(subject,business);if(new Date(input.expiresAt).getTime()<=Date.now())throw new BadRequestException('Choose a future expiry');return (await this.pool.query('INSERT INTO web_merchant_promotions(business_id,title,description,expires_at) VALUES($1,$2,$3,$4) RETURNING id,business_id,title,description,expires_at',[business,input.title,input.description,input.expiresAt])).rows[0];}
 async packageOptions(subject:string,business:string,branch:string,item:string){await this.scope(subject,business);if(!(await this.pool.query("SELECT id FROM business_catalogue WHERE id=$1 AND branch_id=$2 AND business_id=$3 AND kind='package'",[item,branch,business])).rowCount)throw new NotFoundException();const row=(await this.pool.query('SELECT pricing_model,min_guests,max_guests FROM business_public_packages WHERE catalogue_id=$1 AND business_id=$2 AND branch_id=$3',[item,business,branch])).rows[0];const addons=(await this.pool.query('SELECT addon_id,max_quantity FROM business_package_addons WHERE package_id=$1 AND business_id=$2 AND branch_id=$3',[item,business,branch])).rows;return {configured:!!row,pricingModel:row?.pricing_model??'per_group',minGuests:row?.min_guests??1,maxGuests:row?.max_guests??10,addOns:addons.map(addon=>({catalogueId:addon.addon_id,maxQuantity:addon.max_quantity}))};}
 async publicProfile(subject:string,business:string,branch:string){await this.scope(subject,business);if(!(await this.pool.query('SELECT id FROM business_branches WHERE id=$1 AND business_id=$2',[branch,business])).rowCount)throw new NotFoundException();return (await this.pool.query('SELECT summary,city,public_phone,latitude,longitude FROM business_public_profiles WHERE branch_id=$1 AND business_id=$2',[branch,business])).rows[0]??{summary:'',city:'',public_phone:null,latitude:null,longitude:null};}
 async catalogueMedia(subject:string,business:string,branch:string,item:string){await this.scope(subject,business);if(!(await this.pool.query('SELECT id FROM business_catalogue WHERE id=$1 AND branch_id=$2 AND business_id=$3',[item,branch,business])).rowCount)throw new NotFoundException();return {items:(await this.pool.query('SELECT id,url,alt,position FROM business_public_media WHERE catalogue_id=$1 AND branch_id=$2 AND business_id=$3 ORDER BY position',[item,branch,business])).rows};}
 async reporting(subject:string,business:string){await this.scope(subject,business);const orders=(await this.pool.query(`SELECT currency,count(*)::int AS orders,count(*) FILTER(WHERE status='cancelled')::int AS cancelled,COALESCE(sum(total_minor) FILTER(WHERE status='fulfilled'),0)::text AS fulfilled_minor FROM business_orders WHERE business_id=$1 GROUP BY currency`,[business])).rows;const reservations=(await this.pool.query("SELECT status,count(*)::int AS count FROM business_reservations WHERE business_id=$1 GROUP BY status",[business])).rows;const daily=(await this.pool.query(`SELECT to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD') AS day,currency,count(*)::int AS orders,COALESCE(sum(total_minor) FILTER(WHERE status='fulfilled'),0)::text AS fulfilled_minor FROM business_orders WHERE business_id=$1 AND created_at>now()-interval '30 days' GROUP BY day,currency ORDER BY day`,[business])).rows;return {orders,reservations,daily,timezone:'UTC',periodDays:30,metric:'fulfilled_order_value_not_settled_earnings'};}
 async pushConfiguration(){
  const config=await firebaseSettings(this.pool);
  return {enabled:!!config?.enabled,android:config?.enabled?config.android??null:null};
 }
 async pushDevice(subject:string,installation:string,token?:string){
  if(!token){
   await this.pool.query('DELETE FROM merchant_push_devices WHERE installation=$1 AND subject=$2',[installation,subject]);
   return {enabled:false};
  }
  if(!(await firebaseSettings(this.pool))?.enabled)throw new ServiceUnavailableException('Business push is not configured');
  const client=await this.pool.connect();
  try {
   await client.query('BEGIN');
   await client.query('SELECT pg_advisory_xact_lock(hashtext($1))',[subject]);
   await client.query('DELETE FROM merchant_push_devices WHERE installation=$1 AND subject=$2 AND token<>$3',[installation,subject,token]);
   await client.query(`INSERT INTO merchant_push_devices(token,subject,installation) VALUES($1,$2,$3)
    ON CONFLICT(token) DO UPDATE SET subject=excluded.subject,installation=excluded.installation,
    expires_at=excluded.expires_at,
    registered_at=CASE WHEN merchant_push_devices.subject=excluded.subject THEN merchant_push_devices.registered_at ELSE now() END`,[token,subject,installation]);
   await client.query('DELETE FROM merchant_push_devices WHERE token IN (SELECT token FROM merchant_push_devices WHERE subject=$1 ORDER BY expires_at DESC OFFSET 10)',[subject]);
   await client.query('COMMIT');
   return {enabled:true};
  }catch{await client.query('ROLLBACK');throw new ConflictException('Unable to register device');}
  finally{client.release();}
 }
 async notifications(subject:string,business:string|null,page:PageQuery,state:'all'|'unread'|'read'='all'){
  if(business)await this.scope(subject,business);
  const filter=state==='unread'? ' WHERE NOT read':state==='read'?' WHERE read':'';
  return this.page(merchantInbox+` SELECT * FROM inbox${filter} ORDER BY created_at DESC,id`,[subject,business],page);
 }
 async unreadNotifications(subject:string,business:string|null=null){
  if(business)await this.scope(subject,business);
  return (await this.pool.query<{unread:number}>(merchantInbox+' SELECT count(*)::int AS unread FROM inbox WHERE NOT read',[subject,business])).rows[0];
 }
 async readAllNotifications(subject:string,business:string|null){
  if(business)await this.scope(subject,business);
  const rows=(await this.pool.query<{id:string;businessId:string|null}>(merchantInbox+' SELECT id,"businessId" FROM inbox WHERE NOT read',[subject,business])).rows;
  const client=await this.pool.connect();
  try{
   await client.query('BEGIN');
   for(const row of rows.filter(row=>row.businessId)){
    await client.query(`INSERT INTO web_merchant_notification_reads(business_id,subject,notification_id)
     VALUES($1,$2,$3) ON CONFLICT DO NOTHING`,[row.businessId,subject,row.id]);
   }
   const accountIds=rows.filter(row=>!row.businessId).map(row=>row.id);
   if(accountIds.length)await client.query(`INSERT INTO merchant_account_notification_reads(subject,notification_id)
    SELECT $1,unnest($2::text[]) ON CONFLICT DO NOTHING`,[subject,accountIds]);
   await client.query('COMMIT');
   return {read:true,count:rows.length};
  }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
 }
 async readNotification(subject:string,business:string|null,id:string){
  if(business)await this.scope(subject,business);
  if(!/^[a-z0-9_-]{1,100}$/i.test(id))throw new BadRequestException('Invalid notification ID');
  const result=await this.pool.query(merchantInbox+`
   , target AS (SELECT "businessId" FROM inbox WHERE id=$3),
   business_receipt AS (
    INSERT INTO web_merchant_notification_reads(business_id,subject,notification_id)
    SELECT "businessId",$1,$3 FROM target WHERE "businessId" IS NOT NULL ON CONFLICT DO NOTHING
   ), account_receipt AS (
    INSERT INTO merchant_account_notification_reads(subject,notification_id)
    SELECT $1,$3 FROM target WHERE "businessId" IS NULL ON CONFLICT DO NOTHING
   ) SELECT 1 FROM target`,[subject,business,id]);
  if(!result.rowCount)throw new NotFoundException('Notification not found');
  return {read:true};
 }
 async support(subject:string,business:string,page:PageQuery){await this.scope(subject,business);return this.page('SELECT m.id,m.title,COALESCE(c.status,m.status) AS status,m.created_at FROM web_merchant_support m LEFT JOIN customer_support_cases c ON c.id=m.customer_case_id WHERE m.business_id=$1 ORDER BY m.created_at DESC,m.id',[business],page);}
 async createSupport(subject:string,business:string,input:MerchantSupportInput){await this.scope(subject,business);const client=await this.pool.connect();try{await client.query('BEGIN');const support=(await client.query("INSERT INTO customer_support_cases(customer_subject,request_key,fingerprint,category,subject) VALUES($1,$2,$3,'other',$4) RETURNING id",[subject,randomBytes(16).toString('hex'),hash(JSON.stringify({business,...input})),(`[Business ${business.slice(0,8)}] `+input.title).slice(0,160)])).rows[0];const row=(await client.query('INSERT INTO web_merchant_support(business_id,subject,title,customer_case_id) VALUES($1,$2,$3,$4) RETURNING id,title,status,created_at',[business,subject,input.title,support.id])).rows[0];await client.query('INSERT INTO customer_support_messages(case_id,request_key,body,author_subject) VALUES($1,$2,$3,$4)',[support.id,randomBytes(16).toString('hex'),input.message,subject]);await client.query('COMMIT');return row;}catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}}
 async thread(subject:string,business:string,id:string,message?:string,page:PageQuery={limit:20,offset:0}){await this.scope(subject,business);const support=(await this.pool.query('SELECT m.customer_case_id,COALESCE(c.status,m.status) AS status FROM web_merchant_support m LEFT JOIN customer_support_cases c ON c.id=m.customer_case_id WHERE m.id=$1 AND m.business_id=$2',[id,business])).rows[0];if(!support)throw new NotFoundException();if(message&&support.status==='closed')throw new ConflictException('Support case is closed');if(support.customer_case_id){if(message)await this.pool.query('INSERT INTO customer_support_messages(case_id,request_key,body,author_subject) VALUES($1,$2,$3,$4)',[support.customer_case_id,randomBytes(16).toString('hex'),message,subject]);return this.page('SELECT id,body,created_at FROM customer_support_messages WHERE case_id=$1 ORDER BY created_at,id',[support.customer_case_id],page);}if(message)await this.pool.query('INSERT INTO web_merchant_support_messages(case_id,subject,body) VALUES($1,$2,$3)',[id,subject,message]);return this.page('SELECT id,body,created_at FROM web_merchant_support_messages WHERE case_id=$1 ORDER BY created_at,id',[id],page);}
}
