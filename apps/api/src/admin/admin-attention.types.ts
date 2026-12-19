export type AdminAttentionQueue={
 queue:'business_approvals'|'account_kyc'|'location_reviews'|'support_cases'|'incidents';
 count:number;
 oldestAt:string|null;
 urgentCount:number;
};
