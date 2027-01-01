import {BadRequestException,ConflictException,ForbiddenException,Inject,Injectable,ServiceUnavailableException} from '@nestjs/common';
import {createCipheriv,createDecipheriv,createHmac,randomBytes,randomUUID} from 'node:crypto';
import type {Pool,PoolClient} from 'pg';
import {z} from 'zod';
import type {VerifiedIdentity} from '../auth/identity.types';
import {DATABASE_POOL} from '../tokens';
import {parseV2Setup} from './v2-registration';

const limit=2*1024*1024;
const maxEncoded=4*Math.ceil(limit/3);
const base64=z.string().min(4).max(maxEncoded).regex(/^[A-Za-z0-9+/]+={0,2}$/);
const nin=z.string().regex(/^\d{11}$/);
const dateOfBirth=z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const slipSchema=z.strictObject({mime:z.enum(['image/jpeg','image/png','application/pdf']),base64});
const selfieSchema=z.strictObject({mime:z.enum(['image/jpeg','image/png']),base64});
const inputSchema=z.strictObject({draftRevision:z.number().int().min(1).max(2147483647),nin,dateOfBirth,ninSlip:slipSchema,selfie:selfieSchema});
type Mime=z.infer<typeof slipSchema>['mime'];
type Kind='nin_details'|'nin_slip'|'nin_selfie';
type Evidence={kind:Kind;name:string;mime:Mime;bytes:Buffer};
type State={status:'unverified'|'pending'|'verified'|'rejected';evidence_method:'legacy'|'nin';nin_legacy_accepted:boolean};
type Draft={revision:number;data:{fields?:string}};
type EncryptedDocument={id:string;identity_subject:string;name:string;mime:Mime;ciphertext:Buffer;iv:Buffer;tag:Buffer;evidence_kind:Kind;digest:string};
const genericError=()=>new BadRequestException('Enter a valid 11-digit NIN, date of birth, NIN slip and selfie (each file maximum 2 MB)');
const unavailable=()=>new ServiceUnavailableException('Secure identity evidence is unavailable');
const prefix='fajify:owner-nin:v1';
const validDOB=(input:string,now=new Date())=>{
 const [year,month,day]=input.split('-').map(Number);
 const dob=new Date(Date.UTC(year,month-1,day));
 if(year<1900||!Number.isFinite(dob.valueOf())||dob.toISOString().slice(0,10)!==input)return false;
 return input<=now.toISOString().slice(0,10);
};
function decoded(file:{mime:Mime;base64:string}){
 const bytes=Buffer.from(file.base64,'base64');
 if(bytes.length>limit||bytes.length<12||bytes.toString('base64')!==file.base64)throw genericError();
 const valid=file.mime==='image/png'
  ?bytes.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex'))&&bytes.subarray(-12).equals(Buffer.from('0000000049454e44ae426082','hex'))
  :file.mime==='image/jpeg'
   ?bytes.subarray(0,3).equals(Buffer.from('ffd8ff','hex'))&&bytes.subarray(-2).equals(Buffer.from('ffd9','hex'))
   :bytes.subarray(0,5).toString()==='%PDF-'&&bytes.subarray(-1024).toString('latin1').includes('%%EOF');
 if(!valid)throw genericError();
 return bytes;
}
/** A tiny deterministic PDF of the validated, self-reported number/date. No
 * arbitrary strings, fonts, links, external content or user file names are rendered.
 * This lets the existing privileged KYC document viewer perform honest manual review. */
function detailsPdf(number:string,dob:string){
 const lines=[
  'Owner NIN evidence - manual review',
  'Self-reported NIN: '+number,
  'Self-reported date of birth: '+dob,
  'Compare the NIN slip, submitted details and selfie before deciding.',
  'No automated NIMC verification was performed.'
 ];
 const stream='BT /F1 12 Tf 48 785 Td 19 TL\n'+lines.map((line,i)=>(i?'T* ':'')+'('+line+') Tj').join('\n')+'\nET\n';
 const objects=[
  '<< /Type /Catalog /Pages 2 0 R >>',
  '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
  '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
  '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  '<< /Length '+Buffer.byteLength(stream)+' >>\nstream\n'+stream+'endstream'
 ];
 let pdf='%PDF-1.4\n';const offsets=[0];
 for(const [i,obj] of objects.entries()){offsets.push(Buffer.byteLength(pdf));pdf+=(i+1)+' 0 obj\n'+obj+'\nendobj\n';}
 const xref=Buffer.byteLength(pdf);
 pdf+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(offset=>String(offset).padStart(10,'0')+' 00000 n \n').join('');
 pdf+='trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';
 return Buffer.from(pdf);
}
function evidence(raw:unknown){
 const parsed=inputSchema.safeParse(raw);
 if(!parsed.success||!validDOB(parsed.data.dateOfBirth))throw genericError();
 const input=parsed.data,slip=decoded(input.ninSlip),selfie=decoded(input.selfie);
 if(slip.equals(selfie))throw new BadRequestException('Use separate NIN slip and selfie images');
 const files:Evidence[]=[
  {kind:'nin_details',name:'NIN details (self-reported).pdf',mime:'application/pdf',bytes:detailsPdf(input.nin,input.dateOfBirth)},
  {kind:'nin_slip',name:'NIN slip.'+(input.ninSlip.mime==='application/pdf'?'pdf':input.ninSlip.mime==='image/png'?'png':'jpg'),mime:input.ninSlip.mime,bytes:slip},
  {kind:'nin_selfie',name:'Owner selfie.'+(input.selfie.mime==='image/png'?'png':'jpg'),mime:input.selfie.mime,bytes:selfie}
 ];
 return {draftRevision:input.draftRevision,files};
}
function rootKey(){
 const raw=process.env.FAJI_VERIFICATION_ENCRYPTION_KEY;
 if(!raw||!(/^[a-f0-9]{64}$/i.test(raw)))throw unavailable();
 return Buffer.from(raw,'hex');
}
const domainKey=(domain:'encryption'|'digest')=>createHmac('sha256',rootKey()).update(prefix+':'+domain).digest();
const aad=(subject:string,id:string,kind:Kind)=>Buffer.from(JSON.stringify([prefix,subject,id,kind]));
const digest=(subject:string,item:Evidence)=>createHmac('sha256',domainKey('digest')).update(JSON.stringify([subject,item.kind])).update(item.bytes).digest('hex');
export const isNinEvidenceKind=(value:unknown):value is Kind=>value==='nin_details'||value==='nin_slip'||value==='nin_selfie';
function encrypted(subject:string,id:string,item:Evidence){
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',domainKey('encryption'),iv);
 cipher.setAAD(aad(subject,id,item.kind));
 return {ciphertext:Buffer.concat([cipher.update(item.bytes),cipher.final()]),iv,tag:cipher.getAuthTag()};
}
export function openNinEvidence(row:EncryptedDocument){
 if(!isNinEvidenceKind(row.evidence_kind))throw unavailable();
 try{
  const decipher=createDecipheriv('aes-256-gcm',domainKey('encryption'),row.iv);
  decipher.setAAD(aad(row.identity_subject,row.id,row.evidence_kind));decipher.setAuthTag(row.tag);
  const bytes=Buffer.concat([decipher.update(row.ciphertext),decipher.final()]);
  if(digest(row.identity_subject,{kind:row.evidence_kind,name:row.name,mime:row.mime,bytes})!==row.digest)throw unavailable();
  return bytes;
 }catch{throw unavailable();}
}
async function transaction<T>(pool:Pool,fn:(c:PoolClient)=>Promise<T>){
 const c=await pool.connect();try{await c.query('BEGIN');const result=await fn(c);await c.query('COMMIT');return result;}
 catch(error){await c.query('ROLLBACK');throw error;}finally{c.release();}
}
async function draftLock(client:PoolClient,subject:string){
 return (await client.query<Draft>('SELECT revision,data FROM web_onboarding_drafts WHERE subject=$1 FOR UPDATE',[subject])).rows[0]??null;
}
function setupOf(draft:Draft|null){
 const fields=draft&&JSON.parse(draft.data.fields??'{}');
 return fields?.v2===undefined?undefined:parseV2Setup(fields.v2);
}
async function submittedCurrent(client:PoolClient,subject:string,draft:Draft|null){
 if(!draft||!setupOf(draft))return false;
 return Boolean((await client.query(`SELECT 1 FROM web_business_submissions s JOIN active_businesses b ON b.id=s.application_id AND b.applicant_subject=s.subject
 WHERE s.subject=$1 AND s.draft_revision=$2 AND s.snapshot ? 'v2' AND b.status IN ('pending','approved') LIMIT 1`,[subject,draft.revision])).rowCount);
}
/** Same lock order as application submission and payout evidence: draft, then auth
 * account/session, then KYC row. The caller cannot supply their subject or reviewer. */
async function requireSession(client:PoolClient,identity:VerifiedIdentity){
 if(identity.accountType!=='business'||!identity.sessionId)throw new ForbiddenException('A verified Business session is required');
 const result=await client.query(`SELECT u.id FROM auth_user u
 JOIN auth_session s ON s.user_id=u.id JOIN account_access a ON a.identity_subject=u.id JOIN user_profiles p ON p.identity_subject=u.id
 WHERE u.id=$1 AND s.id=$2 AND u.account_type='business' AND a.account_type='business' AND u.email_verified
 AND NOT a.suspended AND NOT p.suspended AND s.expires_at>now() AND (a.revoked_after IS NULL OR a.revoked_after<s.created_at)
 AND NOT EXISTS(SELECT 1 FROM revoked_identity_sessions r WHERE r.identity_subject=u.id AND r.session_id=s.id)
 FOR UPDATE OF u FOR SHARE OF a,p,s`,[identity.subject,identity.sessionId]);
 if(result.rowCount!==1)throw new ForbiddenException('A verified Business session is required');
}
async function completeNin(client:PoolClient,subject:string){
 const row=(await client.query<{complete:boolean}>(`SELECT count(*) FILTER(WHERE evidence_kind IN ('nin_details','nin_slip','nin_selfie'))=3 AS complete
 FROM account_kyc_documents WHERE identity_subject=$1`,[subject])).rows[0];
 return row.complete;
}
async function accepted(client:PoolClient,subject:string,state:State|null,existingSubmitted=false){
 if(!state||!['verified','pending'].includes(state.status))return false;
 if(state.evidence_method==='nin')return completeNin(client,subject);
 // Only migration-grandfathered legacy approvals or exact submitted applications are accepted.
 return (state.status==='verified'&&state.nin_legacy_accepted)||existingSubmitted;
}
/** Use after acquiring the draft and auth-user locks in BusinessApprovalService.
 * The KYC row lock makes the gate stable until the business application commits. */
export async function requireV2OwnerEvidence(client:PoolClient,subject:string,existingSubmitted=false){
 const state=(await client.query<State>('SELECT status,evidence_method,nin_legacy_accepted FROM account_kyc_verifications WHERE identity_subject=$1 FOR SHARE',[subject])).rows[0]??null;
 if(!await accepted(client,subject,state,existingSubmitted))throw new ConflictException('Submit your owner NIN evidence first');
}
/** Reviewer must retrieve every current NIN evidence file before approving. This is
 * compatible with the existing privileged document viewer; no automatic NIMC
 * determination, biometric match or automatic approval is claimed. */
export async function requireNinReviewEvidence(client:PoolClient,subject:string,reviewer:string){
 if(!await completeNin(client,subject))throw new ConflictException('Complete the NIN details, slip and selfie before reviewing');
 const count=(await client.query<{n:number}>(`SELECT count(*)::int AS n FROM account_kyc_documents d WHERE d.identity_subject=$1 AND d.evidence_kind<>'legacy'
 AND EXISTS(SELECT 1 FROM audit_events a WHERE a.actor_subject=$2 AND a.action='account_kyc.document_read'
 AND a.resource_type='verification_document' AND a.resource_id=d.id)`,[subject,reviewer])).rows[0].n;
 if(count!==3)throw new ConflictException('Open all three NIN evidence documents before verifying the account');
}

@Injectable()
export class OnboardingNinEvidence {
 constructor(@Inject(DATABASE_POOL)private readonly pool:Pool){}
 async status(identity:VerifiedIdentity){
  return transaction(this.pool,async client=>{
   const subject=identity.subject,draft=await draftLock(client,subject);await requireSession(client,identity);
   const state=(await client.query<State>('SELECT status,evidence_method,nin_legacy_accepted FROM account_kyc_verifications WHERE identity_subject=$1 FOR SHARE',[subject])).rows[0]??null;
   const status=state?.status??'unverified';
   return {status,method:status==='unverified'?null:state!.evidence_method,acceptedForV2:await accepted(client,subject,state,await submittedCurrent(client,subject,draft))};
  });
 }
 async submit(identity:VerifiedIdentity,raw:unknown){
  const input=evidence(raw);
  return transaction(this.pool,async client=>{
   const subject=identity.subject,draft=await draftLock(client,subject);await requireSession(client,identity);
   if(!draft||draft.revision!==input.draftRevision||setupOf(draft)?.stage!=='owner-id')throw new ConflictException('Reload the current owner identity step before submitting');
   if(await submittedCurrent(client,subject,draft))throw new ConflictException('This application is already submitted');
   const state=(await client.query<State>(`INSERT INTO account_kyc_verifications(identity_subject) VALUES($1)
    ON CONFLICT(identity_subject) DO UPDATE SET updated_at=account_kyc_verifications.updated_at RETURNING status,evidence_method,nin_legacy_accepted`,[subject])).rows[0];
   if(state.status==='verified'&&(state.evidence_method==='nin'||state.nin_legacy_accepted))throw new ConflictException('Account identity is already manually verified');
   if(state.status==='pending'&&state.evidence_method==='nin'){
    const stored=(await client.query<{evidence_kind:Kind;digest:string}>("SELECT evidence_kind,digest FROM account_kyc_documents WHERE identity_subject=$1 AND evidence_kind<>'legacy'",[subject])).rows;
    if(stored.length===3&&input.files.every(item=>stored.some(row=>row.evidence_kind===item.kind&&row.digest===digest(subject,item))))
     return {status:'pending',method:'nin',acceptedForV2:true};
    throw new ConflictException('NIN evidence is awaiting manual review');
   }
   // Validate all files first; replace the old pending/rejected legacy evidence,
   // insert the three encrypted documents, and mark pending in one transaction.
   // Keep approved legacy documents if this owner explicitly upgrades to the NIN
   // workflow. Subsequent NIN resubmission replaces only the rejected NIN set.
   if(state.status==='verified'||state.evidence_method==='nin')
    await client.query("DELETE FROM account_kyc_documents WHERE identity_subject=$1 AND evidence_kind<>'legacy'",[subject]);
   else await client.query('DELETE FROM account_kyc_documents WHERE identity_subject=$1',[subject]);
   for(const item of input.files){
    const id=randomUUID(),enc=encrypted(subject,id,item);
    await client.query(`INSERT INTO account_kyc_documents(id,identity_subject,name,mime,ciphertext,iv,tag,digest,evidence_kind)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,[id,subject,item.name,item.mime,enc.ciphertext,enc.iv,enc.tag,digest(subject,item),item.kind]);
   }
   if(!await completeNin(client,subject))throw unavailable();
   await client.query(`UPDATE account_kyc_verifications SET status='pending',evidence_method='nin',submitted_at=now(),
    reviewer_subject=NULL,reviewed_at=NULL,rejection_reason=NULL,updated_at=now() WHERE identity_subject=$1`,[subject]);
   await client.query("INSERT INTO identity_security_events(actor_subject,event_type) VALUES($1,'account_kyc_nin_evidence_submitted')",[subject]);
   return {status:'pending',method:'nin',acceptedForV2:true};
  });
 }
}
