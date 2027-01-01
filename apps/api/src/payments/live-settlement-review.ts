import {ConflictException,ForbiddenException} from '@nestjs/common';
import type {PoolClient} from 'pg';
import type {VerifiedIdentity} from '../auth/identity.types';
import type {BankDetails} from '../web-completion/payout-account';
import {settlementBankEvidence} from '../web-completion/payout-account';
import {requireLiveLedger} from './live-settlement-gate';

export async function ownerProof(c:PoolClient,identity:VerifiedIdentity,business:string,fresh=true){
 if(identity.accountType!=='business'||!identity.sessionId)throw new ForbiddenException('Owner session required');
 const exists=await c.query(`SELECT 1 FROM auth_user u JOIN auth_session s ON s.user_id=u.id JOIN account_access a ON a.identity_subject=u.id
 JOIN user_profiles p ON p.identity_subject=u.id JOIN resource_memberships m ON m.identity_subject=u.id AND m.resource_type='business'
 WHERE u.id=$1 AND s.id=$2 AND m.resource_id=$3 AND m.role='owner' AND m.active AND u.email_verified
 AND u.account_type='business' AND a.account_type='business' AND NOT a.suspended AND NOT p.suspended AND s.expires_at>clock_timestamp()
 AND (a.revoked_after IS NULL OR a.revoked_after<s.created_at)
 AND NOT EXISTS(SELECT 1 FROM revoked_identity_sessions r WHERE r.identity_subject=u.id AND r.session_id=s.id)
 AND (NOT $4::boolean OR (u.two_factor_enabled AND s.step_up_at>clock_timestamp()-interval '5 minutes' AND s.mfa_verified_at>clock_timestamp()-interval '5 minutes'))
 FOR SHARE OF u,s,a,p,m`,[identity.subject,identity.sessionId,business,fresh]);
 if(!exists.rowCount)throw new ForbiddenException('Owner password and enrolled authenticator proof required');
}
const normalized=(v:unknown)=>typeof v==='string'?v.normalize('NFKC').trim().replace(/\s+/g,' ').toUpperCase():'';
export function recipientMatches(bank:BankDetails,details:any){
 return details&&details.account_number===bank.accountNumber&&normalized(details.account_name)===normalized(bank.accountName)
 && !!normalized(bank.accountName)&& (bank.bankCode?details.bank_code===bank.bankCode:!!normalized(details.bank_name)&&normalized(details.bank_name)===normalized(bank.bankName));
}
export async function currentLiveReview(c:PoolClient,business:string){
 return (await c.query(`SELECT r.*,m.recipient_code,m.active,m.environment FROM merchant_live_recipient_reviews r
 JOIN merchant_recipients m ON m.id=r.recipient_id AND m.business_id=r.business_id
 WHERE r.business_id=$1 ORDER BY r.reviewed_at DESC,r.id DESC LIMIT 1 FOR SHARE OF r,m`,[business])).rows[0]??null;
}
export async function requireActiveLiveReview(c:PoolClient,business:string,reviewId:string){
 await requireLiveLedger(c);
 const evidence=await settlementBankEvidence(c,business),review=await currentLiveReview(c,business);
 if(!review||review.id!==reviewId||review.owner_subject!==evidence.owner||review.evidence_digest!==evidence.digest||review.evidence_revision!==evidence.revision||!review.activated_at||!review.active||review.environment!=='live')throw new ConflictException('Activate the verified payout account first');
 return {review,evidence};
}
