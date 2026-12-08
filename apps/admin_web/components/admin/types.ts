export type AdminView='overview'|'applications'|'account-kyc'|'payments'|'waitlist'|'business-waitlist'|'reviews'|'restrictions'|'support'|'incidents'|'monitoring'|'customers'|'businesses'|'rides'|'reports'|'audit'|'integrations'|'access'|'settings';

export type Application={
 id:string;
 displayName:string;
 status:string;
 createdAt:string;
};

export type ApplicationDetails=Application & {
 applicantSubject:string;
 reviewReason:string|null;
 reviewRevision:number;
 accountKycStatus:string;
 verificationDocuments:{id:string;name:string;mime:string;documentType:string;createdAt:string;sizeBytes?:number}[];
 application:{
  category?:string;scale?:string;services?:string[];
  business?:{registrationNumber?:string;address?:string};
  contact?:{fullName?:string;email?:string;phone?:string};
  location?:{city?:string;area?:string;address?:string;landmark?:string;latitude?:number;longitude?:number};
 }|null;
 submittedAt:string|null;
 history:{reviewedAt:string|null;reviewReason:string|null;reviewerSubject:string|null;submittedAt:string|null;resubmittedAt:string|null}[];
};

export type Payment={
 id:string;
 amountMinor:string;
 currency:string;
 createdAt:string;
};
