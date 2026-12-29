import {ApiProperty} from '@nestjs/swagger';
import {ArrayMaxSize,ArrayUnique,IsArray,IsEmail,IsIn,IsString,Length,Matches} from 'class-validator';
import {ADMIN_SCOPES,type AdminScope} from './admin-scope.guard';

export class AdminInvitationCommandInput {
 @ApiProperty({type:String,minLength:8,maxLength:500})
 @IsString() @Length(8,500) reason!:string;
 @ApiProperty({type:String,pattern:'^[A-Za-z0-9_-]{8,100}$'})
 @IsString() @Matches(/^[A-Za-z0-9_-]{8,100}$/) requestKey!:string;
}

export class AdminInvitationInput extends AdminInvitationCommandInput {
 @ApiProperty({type:String,format:'email',maxLength:254})
 @IsEmail() @Length(3,254) email!:string;
 @ApiProperty({type:String,minLength:2,maxLength:100})
 @IsString() @Length(2,100) @Matches(/^[^\r\n]+$/) name!:string;
 @ApiProperty({type:[String],enum:ADMIN_SCOPES,maxItems:ADMIN_SCOPES.length})
 @IsArray() @ArrayMaxSize(ADMIN_SCOPES.length) @ArrayUnique() @IsIn([...ADMIN_SCOPES],{each:true})
 scopes!:AdminScope[];
}

export class AcceptAdminInvitationInput {
 @ApiProperty({type:String,minLength:80,maxLength:80})
 @IsString() @Matches(/^[a-f0-9-]{36}\.[A-Za-z0-9_-]{43}$/) token!:string;
 @ApiProperty({type:String,format:'password',minLength:12,maxLength:128})
 @IsString() @Length(12,128) password!:string;
}

export class AdminInvitationView {
 @ApiProperty({type:String,format:'uuid'}) id!:string;
 @ApiProperty({type:String,format:'email'}) email!:string;
 @ApiProperty({type:String}) name!:string;
 @ApiProperty({type:String,format:'date-time'}) expiresAt!:string;
 @ApiProperty({enum:['pending','accepted','revoked','expired']})
 status!:'pending'|'accepted'|'revoked'|'expired';
}

export class AdminInvitationIssuedView {
 @ApiProperty({type:String,format:'uuid'}) id!:string;
 @ApiProperty({enum:['sent','unconfirmed','inactive']}) delivery!:'sent'|'unconfirmed'|'inactive';
}
