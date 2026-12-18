import {ApiProperty} from '@nestjs/swagger';
import {IsString,Length,Matches} from 'class-validator';

export class StaffPasswordResetInput {
 @ApiProperty({type:String,minLength:8,maxLength:500})
 @IsString() @Length(8,500) reason!:string;
 @ApiProperty({type:String,pattern:'^[A-Za-z0-9_-]{8,100}$'})
 @IsString() @Matches(/^[A-Za-z0-9_-]{8,100}$/) requestKey!:string;
}

export class CompleteStaffPasswordResetInput {
 @ApiProperty({type:String,minLength:80,maxLength:80})
 @IsString() @Matches(/^[a-f0-9-]{36}\.[A-Za-z0-9_-]{43}$/) token!:string;
 @ApiProperty({type:String,format:'password',minLength:12,maxLength:128})
 @IsString() @Length(12,128) password!:string;
}

export class StaffPasswordResetIssuedView {
 @ApiProperty({enum:['sent','unconfirmed','inactive']}) delivery!:'sent'|'unconfirmed'|'inactive';
}
