import {optionalCoordinates} from '../location/coordinates';
import {parseV2Setup,validateV2Submission,type V2Setup} from './v2-registration';
import {BadRequestException} from '@nestjs/common';
export function containsCertificateControl(name:string){
 return Array.from(name).some(char=>char.charCodeAt(0)<32||char.charCodeAt(0)===127);
}
export type ApplicationSnapshot={businessName:string;category:string;services:string[];scale:string;contact:{fullName:string;email:string;phone:string};business:{registrationNumber:string;address:string;certificateName?:string};location:{city:string;area:string;landmark:string;latitude?:number;longitude?:number};verificationStatus:'not_reviewed';v2?:V2Setup};
/** Validate the complete application independently of the browser's current step. */
export function applicationSnapshot(data:{step:number;businessName:string;fields?:string},allowExistingUnspecifiedScale=false):ApplicationSnapshot{
 let fields:Record<string,unknown>;
 try{fields=JSON.parse(data.fields??'{}');}catch{throw new BadRequestException('Invalid application fields');}
 if(!fields||typeof fields!=='object'||Array.isArray(fields))throw new BadRequestException('Invalid application fields');
 const text=(key:string,min:number,max:number)=>{const value=fields[key];if(typeof value!=='string'||value.trim().length<min||value.trim().length>max)throw new BadRequestException(`Complete ${key} before submitting`);return value.trim();};
 const setup=fields.v2===undefined?undefined:parseV2Setup(fields.v2);
 const optionalScale=!!setup||allowExistingUnspecifiedScale;
 const category=text('category',1,64),scale=optionalScale&&fields.scale===undefined?'':text('scale',optionalScale?0:1,64),services=fields.services;
 if(data.step!==8||!['restaurant','hotel','venue','spa','cinema','retail','park','other'].includes(category)||!['solo','small','medium','enterprise',...(optionalScale?['']:[])].includes(scale)||!Array.isArray(services)||!services.length||new Set(services).size!==services.length||services.some(value=>!['reservations','ordering','tickets','delivery','transport','loyalty','packages','gifting'].includes(value)))throw new BadRequestException('Complete the business type, services and scale');
 const businessName=data.businessName?.trim(),fullName=text('fullName',2,120),email=text('email',3,254),phone=text('phone',7,30);
 if(!businessName||businessName.length<2||businessName.length>120||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw new BadRequestException('Invalid application contact details');
 if(!/^(?:0[1-9]\d{9}|\+234[1-9]\d{9}|\+(?!234)[1-9]\d{7,14})$/.test(phone.replace(/[\s()-]/g,'')))throw new BadRequestException('Enter an 11-digit Nigerian number or an international number with its country code');
 if(setup)validateV2Submission(setup,services as string[],category);
 const registrationNumber=text('regNum',0,120);
 const venueOptional=setup?.kind==='tickets';
 const locationText=(key:string,min:number,max:number)=>venueOptional&&fields[key]===undefined?'':text(key,venueOptional?0:min,max);
 const certificateName=fields.certificateName===undefined||fields.certificateName===''?undefined:text('certificateName',2,120);
 if(certificateName&&(!registrationNumber||containsCertificateControl(certificateName)))throw new BadRequestException('Invalid certificate name');

 return {businessName,category,services:[...services].sort(),scale,contact:{fullName,email,phone},business:{registrationNumber,address:locationText('bizAddr',1,1000),...(certificateName?{certificateName}:{})},location:{city:locationText('city',setup?.locationDeferred?0:1,120),area:locationText('lga',setup?.locationDeferred?0:1,120),landmark:locationText('landmark',0,300),...optionalCoordinates(fields.latitude,fields.longitude)},verificationStatus:'not_reviewed',...(setup?{v2:setup}:{})};
}

/** V2 corrections can amend applicant evidence/contact/business details, not
 * replace the expression or its approved/deferred location through a legacy form.
 * Preserve the original setup; location changes use the separate scoped review. */
export function canonicalCorrectionData<T extends {step:number;businessName:string;fields?:string}>(data:T,previous?:ApplicationSnapshot|null):T{
 if(!previous?.v2)return data;
 let fields:Record<string,unknown>;try{fields=JSON.parse(data.fields??'{}')}catch{throw new BadRequestException('Invalid correction draft')}
 if(!fields||Array.isArray(fields)||typeof fields!=='object')throw new BadRequestException('Invalid correction draft');
 const trusted=JSON.stringify(previous.v2);parseV2Setup(trusted);
 return {...data,fields:JSON.stringify({...fields,category:previous.category,services:previous.services,scale:previous.scale,v2:trusted,
  bizAddr:previous.business.address,city:previous.location.city,lga:previous.location.area,landmark:previous.location.landmark,latitude:previous.location.latitude,longitude:previous.location.longitude,
  ...(fields.certificateName===undefined&&fields.regNum===previous.business.registrationNumber&&previous.business.certificateName?{certificateName:previous.business.certificateName}:{})})};
}

/** Seed corrections from the selected submission without touching the new-business draft. */
export function correctionDraft(name:string,snapshot:ApplicationSnapshot|null){
 if(!snapshot)return {step:1,businessName:name,fields:'{}'};
 return {step:8,businessName:snapshot.businessName,fields:JSON.stringify({
  category:snapshot.category,services:snapshot.services,scale:snapshot.scale,
  fullName:snapshot.contact.fullName,email:snapshot.contact.email,phone:snapshot.contact.phone,
  regNum:snapshot.business.registrationNumber,...(snapshot.business.certificateName?{certificateName:snapshot.business.certificateName}:{}),bizAddr:snapshot.business.address,
  city:snapshot.location.city,lga:snapshot.location.area,landmark:snapshot.location.landmark,latitude:snapshot.location.latitude,longitude:snapshot.location.longitude,
  ...(snapshot.v2?{v2:JSON.stringify(snapshot.v2)}:{}),
 })};
}
