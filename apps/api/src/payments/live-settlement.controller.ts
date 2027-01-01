import {BadRequestException,Body,ConflictException,Controller,ForbiddenException,Get,Header,HttpCode,Inject,Param,ParseUUIDPipe,Post,Req,UseGuards} from '@nestjs/common';
import {ApiBearerAuth,ApiBody,ApiOkResponse,ApiParam,ApiTags} from '@nestjs/swagger';
import {z} from 'zod';
import type {PoolClient} from 'pg';
import type {VerifiedIdentity} from '../auth/identity.types';
import {IdentityGuard} from '../auth/identity.guard';
import {AccountGuard} from '../auth/account.guard';
import {RequireAccountType} from '../auth/account-type.policy';
import {PrivilegedGuard} from '../auth/privileged.guard';
import {AdminRateGuard} from '../auth/admin-rate.guard';
import {CustomerWriteGuard} from '../customer/customer-write.guard';
import {PlatformSettingsOwnerGuard} from '../admin/platform-settings-owner.guard';
import {ADMIN_SCOPES,AdminScopeGuard,RequireAdminScope} from '../admin/admin-scope.guard';
import {FinancialOperations} from './financial-operations.service';
import {liveSettlementEnabled,requireLiveLedger} from './live-settlement-gate';
import {currentLiveReview,ownerProof,recipientMatches,requireActiveLiveReview} from './live-settlement-review';
import {settlementBankEvidence} from '../web-completion/payout-account';
import {recordMerchantActivity} from '../business/merchant-activity';

const activateInput=z.strictObject({reviewId:z.string().uuid()});
const withdrawInput=activateInput.extend({requestKey:z.string().uuid(),expectedAmountMinor:z.string().regex(/^[1-9][0-9]{0,15}$/)});
const reviewInput=z.strictObject({recipientCode:z.string().regex(/^RCP_[A-Za-z0-9]+$/).max(90),confirmOwnership:z.literal(true)});
function parse<T>(schema:z.ZodType<T>,value:unknown):T{const result=schema.safeParse(value);if(!result.success)throw new BadRequestException('Invalid settlement request');return result.data;}
type Request={identity:VerifiedIdentity};
const schema={type:'object' as const,additionalProperties:false,properties:{available:{type:'boolean'},status:{type:'string'},reviewId:{type:'string',format:'uuid'},accountLast4:{type:'string'},eligibleMinor:{type:'string'}}};
const batchSchema={type:'object' as const,properties:{id:{type:'string',format:'uuid'},businessId:{type:'string',format:'uuid'},amountMinor:{type:'string'},recoveredMinor:{type:'string'},status:{type:'string'},createdAt:{type:'string',format:'date-time'}}};
function body(properties:Record<string,any>){return {schema:{type:'object' as const,properties,required:Object.keys(properties),additionalProperties:false}};}
const idField={type:'string',format:'uuid'};
async function headProof(c:PoolClient,identity:VerifiedIdentity){
 const row=await c.query(`SELECT 1 FROM auth_user u JOIN auth_session s ON s.user_id=u.id
 JOIN platform_admin_owner o ON o.identity_subject=u.id AND o.singleton
 JOIN application_roles ar ON ar.identity_subject=u.id AND ar.role='platform-admin'
 JOIN account_access a ON a.identity_subject=u.id JOIN user_profiles p ON p.identity_subject=u.id
 WHERE u.id=$1 AND s.id=$2 AND lower(u.email)=$3 AND u.email_verified AND u.account_type='admin' AND a.account_type='admin'
 AND NOT a.suspended AND NOT p.suspended AND u.two_factor_enabled AND s.expires_at>clock_timestamp()
 AND s.step_up_at>clock_timestamp()-interval '5 minutes' AND s.mfa_verified_at>clock_timestamp()-interval '5 minutes'
 AND (a.revoked_after IS NULL OR a.revoked_after<s.created_at)
 AND NOT EXISTS(SELECT 1 FROM revoked_identity_sessions r WHERE r.identity_subject=u.id AND r.session_id=s.id)
 AND NOT EXISTS(SELECT 1 FROM unnest($4::varchar[]) req(scope) WHERE NOT EXISTS(SELECT 1 FROM admin_scope_grants g WHERE g.identity_subject=u.id AND g.scope=req.scope AND g.active))
 FOR SHARE OF u,s,a,p`,[identity.subject,identity.sessionId,process.env.FAJI_PLATFORM_ADMIN_OWNER_EMAIL?.trim().toLowerCase(),[...ADMIN_SCOPES]]);
 if(row.rowCount!==1)throw new ForbiddenException('Head Administrator and fresh authenticator proof required');
}
@ApiTags('Merchant live settlements') @ApiBearerAuth('session')
@Controller({path:'businesses/:businessId/live-settlement',version:'1'})
@UseGuards(IdentityGuard,AccountGuard,CustomerWriteGuard) @RequireAccountType('business')
@ApiParam({name:'businessId',format:'uuid'})
export class MerchantLiveSettlementController{
 constructor(@Inject(FinancialOperations)private readonly finance:FinancialOperations){}
 private tx<T>(identity:VerifiedIdentity,business:string,fresh:boolean,fn:(c:PoolClient)=>Promise<T>){
  return this.finance.commerce.customers.withAccountTransaction(identity,async c=>{await this.finance.ledger.lock(c,business);await ownerProof(c,identity,business,fresh);return fn(c);});
 }
 @Get() @Header('Cache-Control','no-store') @ApiOkResponse({schema})
 status(@Req()req:Request,@Param('businessId',new ParseUUIDPipe())business:string){
  return this.tx(req.identity,business,false,async c=>{
   if(!liveSettlementEnabled())return {available:false};
   await requireLiveLedger(c);
   const approved=await c.query("SELECT 1 FROM active_businesses WHERE id=$1 AND status='approved'",[business]);
   if(!approved.rowCount)return {available:true,status:'not_verified',eligibleMinor:'0'};
   let evidence;
   try{evidence=await settlementBankEvidence(c,business);}catch(e){if(e instanceof ConflictException)return {available:true,status:'not_verified',eligibleMinor:'0'};throw e;}
   if(evidence.owner!==req.identity.subject)throw new ForbiddenException('Account owner required');
   const review=await currentLiveReview(c,business);
   const valid=review&&review.owner_subject===evidence.owner&&review.evidence_digest===evidence.digest&&review.evidence_revision===evidence.revision&&review.environment==='live';
   if(!valid)return {available:true,status:'review_required',accountLast4:evidence.bank.accountNumber.slice(-4),eligibleMinor:'0'};
   let eligible=0n;
   const active=!!review.activated_at&&review.active;
   if(active){
    const blocked=!!(await c.query("SELECT 1 FROM finance_disputes d JOIN payment_intents p ON p.id=d.intent_id WHERE p.business_id=$1 AND d.state='open' UNION ALL SELECT 1 FROM finance_reconciliation_cases x JOIN payment_intents p ON p.id=x.intent_id WHERE p.business_id=$1 AND x.state='open' LIMIT 1",[business])).rowCount;
    const payable=await this.finance.ledger.balance(c,'merchant_payable:'+business),recovery=await this.finance.ledger.balance(c,'merchant_recoverable:'+business);
    const net=(await this.finance.candidates(c,business)).filter(p=>p.environment==='live'&&p.execution_mode==='legacy'&&p.provider==='paystack'&&p.verified_capture).reduce((sum,p)=>sum+p.net,0n)+(recovery<0n?recovery:0n);
    if(!blocked&&net>0n&&net<=payable)eligible=net;
   }
   return {available:true,status:active?'active':review.activated_at?'disabled':'reviewed',reviewId:review.id,accountLast4:evidence.bank.accountNumber.slice(-4),eligibleMinor:eligible.toString()};
  });
 }
 @Post('activate') @HttpCode(200) @Header('Cache-Control','no-store') @ApiBody(body({reviewId:idField})) @ApiOkResponse({schema})
 async activate(@Req()req:Request,@Param('businessId',new ParseUUIDPipe())business:string,@Body()raw:unknown){
  const input=parse(activateInput,raw);
  const check=async(c:PoolClient)=>{
   await requireLiveLedger(c);
   const evidence=await settlementBankEvidence(c,business),review=await currentLiveReview(c,business);
   if(evidence.owner!==req.identity.subject||!review||review.id!==input.reviewId||review.owner_subject!==evidence.owner||review.evidence_digest!==evidence.digest||review.evidence_revision!==evidence.revision||review.environment!=='live')throw new ConflictException('Verified payout account changed. Refresh before continuing.');
   if(review.activated_at&&!review.active)throw new ConflictException('Payout account requires a new review');
   return {evidence,review};
  };
  const initial=await this.tx(req.identity,business,true,check);
  const provider=await this.finance.gateway.recipient(initial.review.recipient_code,true);
  if(!recipientMatches(initial.evidence.bank,provider.details))throw new ConflictException('Verified payout account changed');
  return this.tx(req.identity,business,true,async c=>{
   const {evidence,review}=await check(c);
   if(review.id!==initial.review.id||evidence.digest!==initial.evidence.digest)throw new ConflictException('Verified payout account changed');
   if(!review.activated_at){
    await c.query('UPDATE merchant_live_recipient_reviews SET activated_at=clock_timestamp() WHERE id=$1',[review.id]);
    await c.query('UPDATE merchant_recipients SET active=true WHERE id=$1',[review.recipient_id]);
    await this.finance.ledger.event(c,'recipient',review.recipient_id,'owner_activated',req.identity.subject);
    await recordMerchantActivity(c,req.identity.subject,business,null,'payout.account.verified');
   }
   return {available:true,status:'active',reviewId:review.id,accountLast4:evidence.bank.accountNumber.slice(-4),eligibleMinor:'0'};
  });
 }
 @Post('withdraw') @HttpCode(200) @Header('Cache-Control','no-store') @ApiBody(body({reviewId:idField,requestKey:idField,expectedAmountMinor:{type:'string'}})) @ApiOkResponse({schema:batchSchema})
 withdraw(@Req()req:Request,@Param('businessId',new ParseUUIDPipe())business:string,@Body()raw:unknown){
  const input=parse(withdrawInput,raw);
  return this.tx(req.identity,business,true,async c=>{
   await requireLiveLedger(c);
   const prior=(await c.query('SELECT b.*,b.amount_minor::text,w.review_id,r.owner_subject FROM settlement_batches b JOIN merchant_live_withdrawals w ON w.batch_id=b.id JOIN merchant_live_recipient_reviews r ON r.id=w.review_id WHERE b.business_id=$1 AND b.request_key=$2',[business,input.requestKey])).rows[0];
   if(prior){if(prior.review_id!==input.reviewId||prior.amount_minor!==input.expectedAmountMinor||prior.owner_subject!==req.identity.subject)throw new ConflictException('Payout retry conflict');return this.finance.batchView(prior);}
   const {review,evidence}=await requireActiveLiveReview(c,business,input.reviewId);
   if(evidence.owner!==req.identity.subject)throw new ForbiddenException('Account owner required');
   const batch=await this.finance.reserveBatch(c,req.identity.subject,business,review.recipient_id,input.requestKey,input);
   await ownerProof(c,req.identity,business,true);
   return batch;
  });
 }
}

@ApiTags('Live recipient review') @ApiBearerAuth('session')
@Controller({path:'admin/finance/businesses/:businessId/live-recipient-approval',version:'1'})
@UseGuards(IdentityGuard,AccountGuard,PrivilegedGuard,AdminRateGuard,AdminScopeGuard,PlatformSettingsOwnerGuard)
@RequireAdminScope('finance.write') @ApiParam({name:'businessId',format:'uuid'})
export class AdminLiveRecipientController{
 constructor(@Inject(FinancialOperations)private readonly finance:FinancialOperations){}
 @Post() @HttpCode(200) @Header('Cache-Control','no-store')
 @ApiBody(body({recipientCode:{type:'string'},confirmOwnership:{type:'boolean',enum:[true]}})) @ApiOkResponse({schema})
 async review(@Req()req:Request,@Param('businessId',new ParseUUIDPipe())business:string,@Body()raw:unknown){
  const input=parse(reviewInput,raw);
  const load=async(c:PoolClient)=>{await requireLiveLedger(c);await headProof(c,req.identity);const evidence=await settlementBankEvidence(c,business);if(evidence.owner===req.identity.subject)throw new ForbiddenException('Independent owner review required');return evidence;};
  const initial=await this.finance.ledger.tx(business,load);
  const provider=await this.finance.gateway.recipient(input.recipientCode,true);
  if(!recipientMatches(initial.bank,provider.details))throw new ConflictException('Recipient does not match approved bank evidence');
  return this.finance.ledger.tx(business,async c=>{
   const evidence=await load(c);
   if(evidence.digest!==initial.digest||evidence.owner!==initial.owner||evidence.revision!==initial.revision)throw new ConflictException('Bank evidence changed; review again');
   if((await c.query("SELECT 1 FROM settlement_batches WHERE business_id=$1 AND environment='live' AND state IN ('approved','submitting','uncertain','pending','otp') LIMIT 1",[business])).rowCount)throw new ConflictException('Resolve pending payouts before changing settlement account');
   const current=await currentLiveReview(c,business);
   if(current&&current.recipient_code===input.recipientCode&&current.evidence_digest===evidence.digest&&(!current.activated_at||current.active))return {available:true,status:current.activated_at?'active':'reviewed',reviewId:current.id};
   const recipient=(await c.query(`INSERT INTO merchant_recipients(business_id,recipient_code,environment,verified_by,active) VALUES($1,$2,'live',$3,false)
    ON CONFLICT(business_id,recipient_code,environment) DO UPDATE SET active=false RETURNING id`,[business,input.recipientCode,req.identity.subject])).rows[0];
   if(current&&current.recipient_id!==recipient.id)await c.query('UPDATE merchant_recipients SET active=false WHERE id=$1',[current.recipient_id]);
   const review=(await c.query('INSERT INTO merchant_live_recipient_reviews(business_id,owner_subject,recipient_id,evidence_revision,evidence_digest,reviewed_by) VALUES($1,$2,$3,$4,$5,$6) RETURNING id',[business,evidence.owner,recipient.id,evidence.revision,evidence.digest,req.identity.subject])).rows[0];
   await this.finance.ledger.event(c,'recipient',recipient.id,'ownership_reviewed',req.identity.subject);
   return {available:true,status:'reviewed',reviewId:review.id};
  });
 }
}
