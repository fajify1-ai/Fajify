import {BadRequestException,ConflictException,ForbiddenException,HttpException,Inject,Injectable,Optional,ServiceUnavailableException} from '@nestjs/common';
import {createCipheriv,createDecipheriv,createHash,createHmac,randomBytes} from 'node:crypto';
import type {Pool,PoolClient} from 'pg';
import {z} from 'zod';
import {DATABASE_POOL} from '../tokens';
import type {VerifiedIdentity} from '../auth/identity.types';
import {providerRequest} from '../payments/finance-provider';
import {parseV2Setup} from './v2-registration';

const cleanText=z.string().trim().min(2).max(160).refine(value=>!/\p{Cc}/u.test(value));
const number=z.string().regex(/^\d{10}$/);
const bankCode=z.string().regex(/^\d{3,6}$/);
const revision=z.number().int().min(1).max(2147483646);
const bankSchema=z.strictObject({bankName:cleanText,accountName:cleanText,accountNumber:number,bankCode:bankCode.optional()});
const saveSchema=bankSchema.extend({draftRevision:revision});
const clearSchema=z.strictObject({draftRevision:revision,clear:z.literal(true)});
const resolveSchema=z.strictObject({draftRevision:revision,bankCode,accountNumber:number});
const inputError=()=>new BadRequestException('Enter valid bank details');
const unavailable=()=>new ServiceUnavailableException('Bank details are temporarily unavailable');
const lookupUnavailable=()=>new ServiceUnavailableException('Bank lookup is unavailable. Enter the details manually.');
export type BankDetails=z.infer<typeof bankSchema>;
type CipherRow={ciphertext:Buffer;iv:Buffer;tag:Buffer;draft_revision:number};
type DraftRow={revision:number;data:{fields?:string;step:number;businessName:string}};
const prefix='fajify:registration-payout:v1';

function storageKey(){
 const root=process.env.FAJI_VERIFICATION_ENCRYPTION_KEY;
 if(!root||!(/^[a-f0-9]{64}$/i.test(root)))throw unavailable();
 // Keep the bank evidence domain separate from encrypted KYC documents.
 return createHmac('sha256',Buffer.from(root,'hex')).update(prefix).digest();
}
const aad=(subject:string,scope:string,rev:number)=>Buffer.from(JSON.stringify([prefix,subject,scope,rev]));
function seal(value:BankDetails,subject:string,scope:string,rev:number){
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',storageKey(),iv);
 cipher.setAAD(aad(subject,scope,rev));
 return {ciphertext:Buffer.concat([cipher.update(JSON.stringify(value)),cipher.final()]),iv,tag:cipher.getAuthTag()};
}
function open(row:CipherRow,subject:string,scope:string):BankDetails{
 try{
  const decipher=createDecipheriv('aes-256-gcm',storageKey(),row.iv);decipher.setAAD(aad(subject,scope,row.draft_revision));decipher.setAuthTag(row.tag);
  return bankSchema.parse(JSON.parse(Buffer.concat([decipher.update(row.ciphertext),decipher.final()]).toString('utf8')));
 }catch{throw unavailable();}
}
function setupOf(draft:DraftRow|null|undefined){
 const fields=draft&&JSON.parse(draft.data.fields??'{}');
 return fields?.v2===undefined?undefined:parseV2Setup(fields.v2);
}
async function transaction<T>(pool:Pool,fn:(c:PoolClient)=>Promise<T>){
 const c=await pool.connect();
 try{await c.query('BEGIN');const result=await fn(c);await c.query('COMMIT');return result;}
 catch(error){await c.query('ROLLBACK');throw error;}finally{c.release();}
}
async function lockDraft(c:PoolClient,subject:string){
 return (await c.query<DraftRow>('SELECT revision,data FROM web_onboarding_drafts WHERE subject=$1 FOR UPDATE',[subject])).rows[0]??null;
}
/** Recheck the specific still-active Business session and its verified email. The
 * subject is always derived from the authenticated request, never from bank inputs.
 * Draft lock is taken first, consistent with BusinessApprovalService.apply. */
async function requireVerifiedAccount(c:PoolClient,identity:VerifiedIdentity){
 if(identity.accountType!=='business'||!identity.sessionId)throw new ForbiddenException('A verified Business session is required');
 const result=await c.query(`SELECT u.id FROM auth_user u
  JOIN auth_session s ON s.user_id=u.id
  JOIN account_access a ON a.identity_subject=u.id
  JOIN user_profiles p ON p.identity_subject=u.id
  WHERE u.id=$1 AND s.id=$2 AND u.account_type='business' AND a.account_type='business'
   AND u.email_verified AND NOT a.suspended AND NOT p.suspended AND s.expires_at>now()
   AND (a.revoked_after IS NULL OR a.revoked_after<s.created_at)
   AND NOT EXISTS(SELECT 1 FROM revoked_identity_sessions r WHERE r.identity_subject=u.id AND r.session_id=s.id)
  FOR UPDATE OF u FOR SHARE OF a,p,s`,[identity.subject,identity.sessionId]);
 if(result.rowCount!==1)throw new ForbiddenException('A verified Business session is required');
}
async function submitted(c:PoolClient,subject:string,rev:number){
 return (await c.query<{id:string;status:string}>(`SELECT b.id,b.status FROM web_business_submissions s
 JOIN business_onboarding b ON b.id=s.application_id AND b.applicant_subject=s.subject
 WHERE s.subject=$1 AND s.draft_revision=$2 AND s.snapshot ? 'v2'
 ORDER BY s.submitted_at DESC LIMIT 1`,[subject,rev])).rows[0]??null;
}
async function editable(c:PoolClient,identity:VerifiedIdentity,rev?:number){
 const draft=await lockDraft(c,identity.subject);await requireVerifiedAccount(c,identity);
 if(!draft||setupOf(draft)?.stage!=='payout'||(rev!==undefined&&draft.revision!==rev))throw new ConflictException('Reload your current payout step before continuing');
 if(await submitted(c,identity.subject,draft.revision))throw new ConflictException('Submitted bank details cannot be changed here');
 return draft;
}
async function draftBank(c:PoolClient,subject:string){
 return (await c.query<CipherRow>('SELECT draft_revision,ciphertext,iv,tag FROM web_onboarding_payout_accounts WHERE subject=$1 FOR UPDATE',[subject])).rows[0]??null;
}
/** Called inside the ordinary draft save transaction with its row lock already held.
 * A full reset or legacy conversion removes the transient data. Advancing the V2
 * revision rebinds the ciphertext, atomically with the draft update. */
export async function advancePayoutDraft(c:PoolClient,subject:string,previousRevision:number,nextRevision:number,keep:boolean){
 const row=await draftBank(c,subject);
 if(!row)return;
 if(row.draft_revision!==previousRevision)throw new ConflictException('Bank details changed. Reload before saving.');
 if(!keep){await c.query('DELETE FROM web_onboarding_payout_accounts WHERE subject=$1',[subject]);return;}
 const value=open(row,subject,'draft'),enc=seal(value,subject,'draft',nextRevision);
 const updated=await c.query('UPDATE web_onboarding_payout_accounts SET draft_revision=$2,ciphertext=$3,iv=$4,tag=$5,updated_at=now() WHERE subject=$1 AND draft_revision=$6',[subject,nextRevision,enc.ciphertext,enc.iv,enc.tag,previousRevision]);
 if(updated.rowCount!==1)throw new ConflictException('Bank details changed. Reload before saving.');
}
/** A previous identical business application remains idempotent. Never silently
 * discard bank details from a new draft, or mutate the previous application. */
export async function rejectUnattachedPayout(c:PoolClient,subject:string){
 if(await draftBank(c,subject))throw new ConflictException('An identical business application already exists. Review it before submitting bank details again.');
}
/** Atomically attach only to the exact immutable submitted snapshot, and rebind the
 * ciphertext to its application identity. No recipient, review or payout is created. */
export async function attachPayoutDraft(c:PoolClient,subject:string,application:string,rev:number){
 const row=await draftBank(c,subject);if(!row)return;
 if(row.draft_revision!==rev)throw new ConflictException('Bank details changed. Reload before submitting.');
 const value=open(row,subject,'draft'),enc=seal(value,subject,application,rev);
 const inserted=await c.query(`INSERT INTO web_business_payout_submissions(application_id,subject,draft_revision,ciphertext,iv,tag)
 SELECT application_id,subject,draft_revision,$4,$5,$6 FROM web_business_submissions
 WHERE application_id=$1 AND subject=$2 AND draft_revision=$3 AND snapshot ? 'v2'`,[application,subject,rev,enc.ciphertext,enc.iv,enc.tag]);
 if(inserted.rowCount!==1)throw new ConflictException('Cannot attach bank details to this application');
 await c.query('DELETE FROM web_onboarding_payout_accounts WHERE subject=$1 AND draft_revision=$2',[subject,rev]);
}

export const BANK_RESOLUTION_TEST_TRANSPORT=Symbol('BANK_RESOLUTION_TEST_TRANSPORT');
/** No live transport is registered in this release; finance-provider deliberately
 * rejects global fetch. The adapter is testable without contacting Paystack. A
 * future authorized provider activation must supply its own reviewed transport. */
@Injectable()
export class OnboardingBankResolver {
 constructor(@Optional() @Inject(BANK_RESOLUTION_TEST_TRANSPORT)private readonly transport?:typeof fetch){}
 available(){
  return process.env.FAJI_ONBOARDING_BANK_RESOLUTION==='true'&&/^sk_(test|live)_[A-Za-z0-9]+$/.test(process.env.PAYSTACK_SECRET_KEY??'')&&!!this.transport&&this.transport!==globalThis.fetch;
 }
 private async request(path:string){
  if(!this.available())throw lookupUnavailable();
  try{return await providerRequest(process.env.PAYSTACK_SECRET_KEY!,path,'GET',undefined,this.transport!);}catch{throw lookupUnavailable();}
 }
 async banks(){
  const result=await this.request('/bank?country=nigeria&currency=NGN&perPage=100');
  const list=z.array(z.object({name:cleanText,code:bankCode,active:z.boolean().optional(),country:z.string().optional(),currency:z.string().optional()})).max(500).safeParse(result);
  if(!list.success)throw lookupUnavailable();
  // A bank that is inactive, a foreign-country record, or a wrong currency must not be offered.
  return list.data.filter(bank=>bank.active!==false&&(!bank.country||bank.country.toLowerCase()==='nigeria')&&(!bank.currency||bank.currency==='NGN')).map(({name,code})=>({name,code}));
 }
 async resolve(input:z.infer<typeof resolveSchema>){
  const query=new URLSearchParams({bank_code:input.bankCode,account_number:input.accountNumber});
  const result=await this.request('/bank/resolve?'+query.toString());
  const record=z.object({account_name:cleanText,account_number:number}).safeParse(result);
  if(!record.success||record.data.account_number!==input.accountNumber)throw lookupUnavailable();
  return {bankCode:input.bankCode,accountNumber:input.accountNumber,accountName:record.data.account_name};
 }
}
/** Record only aggregate attempts, never bank names, account numbers or provider responses.
 * Account lock serializes per-owner requests across all API instances. No lookup when
 * disabled; the manual form can continue independently. */
async function reserve(c:PoolClient,subject:string,kind:'list'|'resolve'){
 const event='business_onboarding_bank_'+kind+'_attempt';
 const total=(await c.query<{n:number}>(`SELECT count(*)::int AS n FROM identity_security_events
 WHERE actor_subject=$1 AND event_type=$2 AND occurred_at>now()-interval '1 hour'`,[subject,event])).rows[0].n;
 if(total>=10)return false;
 await c.query('INSERT INTO identity_security_events(actor_subject,event_type) VALUES($1,$2)',[subject,event]);
 return true;
}

@Injectable()
export class OnboardingPayoutAccounts {
 constructor(@Inject(DATABASE_POOL)private readonly pool:Pool,@Inject(OnboardingBankResolver)private readonly resolver:OnboardingBankResolver){}
 async read(identity:VerifiedIdentity){
  return transaction(this.pool,async c=>{
   const subject=identity.subject;
   const draft=await lockDraft(c,subject);await requireVerifiedAccount(c,identity);
   if(!draft||!setupOf(draft))return null;
   const application=await submitted(c,subject,draft.revision);
   if(application){
    if(application.status!=='pending')return null;
    const row=(await c.query<CipherRow>(`SELECT draft_revision,ciphertext,iv,tag FROM web_business_payout_submissions
     WHERE application_id=$1 AND subject=$2 AND draft_revision=$3`,[application.id,subject,draft.revision])).rows[0];
    return row?{...open(row,subject,application.id),draftRevision:draft.revision,verification:'manual' as const,locked:true}:null;
   }
   const row=await draftBank(c,subject);if(!row)return null;
   if(row.draft_revision!==draft.revision)throw new ConflictException('Bank details changed. Reload before continuing.');
   return {...open(row,subject,'draft'),draftRevision:draft.revision,verification:'manual' as const,locked:false};
  });
 }
 async write(identity:VerifiedIdentity,raw:unknown){
  const clear=clearSchema.safeParse(raw),save=saveSchema.safeParse(raw);
  if(!clear.success&&!save.success)throw inputError();
  const expected=clear.success?clear.data.draftRevision:save.data!.draftRevision;
  return transaction(this.pool,async c=>{
   const subject=identity.subject;const draft=await editable(c,identity,expected);
   const previous=await draftBank(c,subject);
   if(previous&&previous.draft_revision!==expected)throw new ConflictException('Bank details changed. Reload before saving.');
   const next=draft.revision+1;
   if(clear.success){await c.query('DELETE FROM web_onboarding_payout_accounts WHERE subject=$1',[subject]);}
   else{
    if(!save.success)throw inputError();
    const {bankName,accountName,accountNumber,bankCode}=save.data;
    const enc=seal({bankName,accountName,accountNumber,bankCode},subject,'draft',next);
    await c.query(`INSERT INTO web_onboarding_payout_accounts(subject,draft_revision,ciphertext,iv,tag) VALUES($1,$2,$3,$4,$5)
     ON CONFLICT(subject) DO UPDATE SET draft_revision=excluded.draft_revision,ciphertext=excluded.ciphertext,iv=excluded.iv,tag=excluded.tag,updated_at=now()`,[subject,next,enc.ciphertext,enc.iv,enc.tag]);
   }
   const moved=await c.query('UPDATE web_onboarding_drafts SET revision=$2,updated_at=now() WHERE subject=$1 AND revision=$3',[subject,next,expected]);
   if(moved.rowCount!==1)throw new ConflictException('Draft changed. Reload before saving.');
   return {draftRevision:next,verification:clear.success?null:'manual' as const};
  });
 }
 async applicationBank(identity:VerifiedIdentity,application:string,raw?:unknown){
  const parsed=raw===undefined?null:bankSchema.safeParse(raw);
  if(parsed&&!parsed.success)throw inputError();
  return transaction(this.pool,async c=>{
   const subject=identity.subject;
   await requireVerifiedAccount(c,identity);
   const owned=(await c.query<{draft_revision:number}>(`SELECT s.draft_revision FROM web_business_submissions s
    JOIN active_businesses b ON b.id=s.application_id AND b.applicant_subject=s.subject
    JOIN resource_memberships m ON m.resource_type='business' AND m.resource_id=b.id AND m.identity_subject=s.subject AND m.role='owner' AND m.active
    WHERE s.application_id=$1 AND s.subject=$2 AND b.status IN ('pending','approved','rejected')
    AND s.snapshot->'v2'->>'kind' IN ('restaurant','tickets') FOR UPDATE OF b FOR SHARE OF m`,[application,subject])).rows[0];
   if(!owned)throw new ForbiddenException('This payout account is unavailable');
   let row=(await c.query<CipherRow>('SELECT draft_revision,ciphertext,iv,tag FROM web_business_payout_submissions WHERE application_id=$1 AND subject=$2',[application,subject])).rows[0];
   if(parsed?.success){
    if(row){
     const previous=open(row,subject,application),next=parsed.data;
     if(previous.bankName!==next.bankName||previous.accountName!==next.accountName||previous.accountNumber!==next.accountNumber||(previous.bankCode??null)!==(next.bankCode??null))throw new ConflictException('Submitted bank details require a separate review to change');
    }else{
     const enc=seal(parsed.data,subject,application,owned.draft_revision);
     const stored=await c.query<CipherRow>(`INSERT INTO web_business_payout_submissions(application_id,subject,draft_revision,ciphertext,iv,tag)
      VALUES($1,$2,$3,$4,$5,$6) RETURNING draft_revision,ciphertext,iv,tag`,[application,subject,owned.draft_revision,enc.ciphertext,enc.iv,enc.tag]);
     row=stored.rows[0];
     await c.query("INSERT INTO identity_security_events(actor_subject,event_type,details) VALUES($1,'business_payout_details_submitted',$2)",[subject,application]);
    }
   }
   if(!row)return null;
   const bank=open(row,subject,application);
   return {bankName:bank.bankName,accountName:bank.accountName,accountLast4:bank.accountNumber.slice(-4),verification:'manual' as const};
  });
 }
 async banks(identity:VerifiedIdentity){
  const allowed=await transaction(this.pool,async c=>{await editable(c,identity);if(!this.resolver.available())throw lookupUnavailable();return reserve(c,identity.subject,'list');});
  if(!allowed)throw new HttpException('Too many bank lookups. Enter details manually or try later.',429);
  const banks=await this.resolver.banks();
  await transaction(this.pool,async c=>{await editable(c,identity);});
  return banks;
 }
 async resolve(identity:VerifiedIdentity,raw:unknown){
  const parsed=resolveSchema.safeParse(raw);if(!parsed.success)throw inputError();
  const input=parsed.data;
  const allowed=await transaction(this.pool,async c=>{await editable(c,identity,input.draftRevision);if(!this.resolver.available())throw lookupUnavailable();return reserve(c,identity.subject,'resolve');});
  if(!allowed)throw new HttpException('Too many account lookups. Enter details manually or try later.',429);
  const result=await this.resolver.resolve(input);
  await transaction(this.pool,async c=>{await editable(c,identity,input.draftRevision);});
  // This matches a provider's account name, not proof that the merchant owns the account.
  return result;
 }
}


/** Decrypt only inside the gated settlement service. Evidence is never returned to the caller. */
export async function settlementBankEvidence(c:PoolClient,business:string){
 const row=(await c.query<CipherRow&{subject:string}>(`SELECT s.subject,s.draft_revision,s.ciphertext,s.iv,s.tag
 FROM web_business_payout_submissions s JOIN active_businesses b ON b.id=s.application_id AND b.applicant_subject=s.subject
 JOIN resource_memberships m ON m.resource_type='business' AND m.resource_id=b.id AND m.identity_subject=s.subject AND m.role='owner' AND m.active
 JOIN account_kyc_verifications k ON k.identity_subject=s.subject AND k.status='verified'
 JOIN account_access a ON a.identity_subject=s.subject AND a.account_type='business' AND NOT a.suspended
 JOIN user_profiles p ON p.identity_subject=s.subject AND NOT p.suspended
 WHERE s.application_id=$1 AND b.status='approved' FOR SHARE OF b,m,k,a,p`,[business])).rows[0];
 if(!row)throw new ConflictException('Approved owner and submitted bank details required');
 return {owner:row.subject,revision:row.draft_revision,digest:createHash('sha256').update(row.iv).update(row.tag).update(row.ciphertext).digest('hex'),bank:open(row,row.subject,business)};
}
