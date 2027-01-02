export const adminViews=[
 'overview','applications','account-kyc','locations','payments','waitlist','business-waitlist','reviews','restrictions',
 'support','incidents','monitoring','customers','businesses','rides','reports','audit','integrations','access','settings'
] as const;

export type AdminView=typeof adminViews[number];

export function adminView(value:unknown):AdminView{
 return adminViews.find(view=>view===value)??'overview';
}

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
  category?:string;scale?:string;services?:string[];v2?:{kind?:string};
  business?:{registrationNumber?:string;certificateName?:string;address?:string};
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
