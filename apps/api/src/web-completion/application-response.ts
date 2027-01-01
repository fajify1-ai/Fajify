import {ApiProperty,ApiPropertyOptional} from '@nestjs/swagger';
export class WebApplicationContact {
 @ApiProperty({type:String}) fullName!:string;
 @ApiProperty({type:String,format:'email'}) email!:string;
 @ApiProperty({type:String}) phone!:string;
}
export class WebApplicationBusiness {
 @ApiProperty({type:String}) registrationNumber!:string;
 @ApiPropertyOptional({type:String,maxLength:120}) certificateName?:string;
 @ApiProperty({type:String}) address!:string;
}
export class WebApplicationLocation {
 @ApiProperty({type:String}) city!:string;
 @ApiProperty({type:String}) area!:string;
 @ApiProperty({type:String}) landmark!:string;
 @ApiPropertyOptional({type:Number,minimum:-90,maximum:90}) latitude?:number;
 @ApiPropertyOptional({type:Number,minimum:-180,maximum:180}) longitude?:number;

}
export class WebRegistrationHour {
 @ApiProperty({type:Boolean}) open!:boolean;
 @ApiProperty({type:[String],minItems:3,maxItems:3}) from!:string[];
 @ApiProperty({type:[String],minItems:3,maxItems:3}) to!:string[];
}
export class WebRegistrationMenuItem {
 @ApiProperty({type:String}) name!:string;
 @ApiProperty({type:Number}) priceMinor!:number;
}
export class WebRegistrationSetup {
 @ApiProperty({type:String}) stage!:string;
 @ApiProperty({enum:['restaurant','tickets']}) kind!:'restaurant'|'tickets';
 @ApiProperty({type:Boolean}) fixed!:boolean;
 @ApiProperty({type:String}) categoryLabel!:string;
 @ApiProperty({type:()=>[WebRegistrationHour]}) hours!:WebRegistrationHour[];
 @ApiProperty({type:()=>[WebRegistrationMenuItem]}) menu!:WebRegistrationMenuItem[];
}
export class WebApplicationSnapshot {
 @ApiProperty({type:String}) businessName!:string;
 @ApiProperty({type:String}) category!:string;
 @ApiProperty({type:[String]}) services!:string[];
 @ApiProperty({type:String}) scale!:string;
 @ApiProperty({type:()=>WebApplicationContact}) contact!:WebApplicationContact;
 @ApiProperty({type:()=>WebApplicationBusiness}) business!:WebApplicationBusiness;
 @ApiProperty({type:()=>WebApplicationLocation}) location!:WebApplicationLocation;
 @ApiProperty({enum:['not_reviewed']}) verificationStatus!:'not_reviewed';
 @ApiPropertyOptional({type:()=>WebRegistrationSetup}) v2?:WebRegistrationSetup;
}
export class WebBusinessReviewDocument {
 @ApiProperty({type:String,format:'uuid'}) id!:string;
 @ApiProperty({type:String}) name!:string;
 @ApiProperty({type:String}) mime!:string;
 @ApiProperty({type:String}) documentType!:string;
 @ApiProperty({type:Number}) sizeBytes!:number;
 @ApiProperty({type:String,format:'date-time'}) createdAt!:string;
}
export class WebApplicationReviewDetail {
 @ApiProperty({type:String,format:'uuid'}) id!:string;
 @ApiProperty({type:String}) displayName!:string;
 @ApiProperty({enum:['pending','approved','rejected']}) status!:string;
 @ApiProperty({type:String}) applicantSubject!:string;
 @ApiProperty({type:String,nullable:true}) reviewReason!:string|null;
 @ApiProperty({type:String,format:'date-time',nullable:true}) reviewedAt!:string|null;
 @ApiProperty({type:Number}) reviewRevision!:number;
 @ApiProperty({enum:['unverified','pending','verified','rejected']}) accountKycStatus!:string;
 @ApiProperty({type:()=>[WebBusinessReviewDocument]}) verificationDocuments!:WebBusinessReviewDocument[];
 @ApiProperty({type:String,format:'date-time'}) createdAt!:string;
 @ApiProperty({type:String,format:'date-time',nullable:true}) submittedAt!:string|null;
 @ApiProperty({type:()=>WebApplicationSnapshot,nullable:true}) application!:WebApplicationSnapshot|null;
}
