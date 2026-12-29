import {Type} from 'class-transformer';
import {ApiProperty,ApiPropertyOptional} from '@nestjs/swagger';
import {IsBoolean,IsIn,IsInt,IsOptional,IsString,IsUUID,Length,Matches,Max,Min} from 'class-validator';

const customerStatuses=['active','suspended'] as const;
const businessStatuses=['pending','approved','rejected','inactive','deleted','suspended'] as const;
export type CustomerDirectoryStatus=typeof customerStatuses[number];
export type BusinessDirectoryStatus=typeof businessStatuses[number];

class DirectoryQuery {
 @ApiPropertyOptional({type:Number,default:25,minimum:1,maximum:50})
 @IsOptional() @Type(()=>Number) @IsInt() @Min(1) @Max(50) limit=25;
 @ApiPropertyOptional({type:String,maxLength:120})
 @IsOptional() @IsString() @Length(1,120) q?:string;
}

export class CustomerDirectoryQuery extends DirectoryQuery {
 @ApiPropertyOptional({enum:customerStatuses})
 @IsOptional() @IsIn(customerStatuses) status?:CustomerDirectoryStatus;
 @ApiPropertyOptional({type:String,maxLength:255,description:'Cursor from the preceding customer page.'})
 @IsOptional() @IsString() @Length(1,255) cursor?:string;
}

export class BusinessDirectoryQuery extends DirectoryQuery {
 @ApiPropertyOptional({enum:businessStatuses})
 @IsOptional() @IsIn(businessStatuses) status?:BusinessDirectoryStatus;
 @ApiPropertyOptional({type:String,format:'uuid',description:'Cursor from the preceding business page.'})
 @IsOptional() @IsUUID() cursor?:string;
}

class DirectoryEntry {
 @ApiProperty({type:String}) name!:string;
 @ApiProperty({type:String,format:'date-time'}) createdAt!:string;
}

export class CustomerDirectoryEntry extends DirectoryEntry {
 @ApiProperty({type:String}) id!:string;
 @ApiProperty({type:String,format:'email'}) email!:string;
 @ApiProperty({enum:customerStatuses}) status!:CustomerDirectoryStatus;
 @ApiProperty({type:Boolean}) emailVerified!:boolean;
}

export class BusinessDirectoryEntry extends DirectoryEntry {
 @ApiProperty({type:String,format:'uuid'}) id!:string;
 @ApiProperty({enum:businessStatuses}) status!:BusinessDirectoryStatus;
}

class DirectoryTotals {
 @ApiProperty({type:Number}) total!:number;
}

class CustomerDirectoryTotals extends DirectoryTotals {
 @ApiProperty({type:Number}) active!:number;
 @ApiProperty({type:Number}) suspended!:number;
}

class BusinessDirectoryTotals extends DirectoryTotals {
 @ApiProperty({type:Number}) pending!:number;
 @ApiProperty({type:Number}) approved!:number;
 @ApiProperty({type:Number}) rejected!:number;
 @ApiProperty({type:Number}) inactive!:number;
 @ApiProperty({type:Number}) deleted!:number;
 @ApiProperty({type:Number}) suspended!:number;
}

class DirectoryPage {
 @ApiProperty({type:Number}) matchingTotal!:number;
 @ApiProperty({type:String,nullable:true}) nextCursor!:string|null;
}

export class CustomerDirectoryPage extends DirectoryPage {
 @ApiProperty({type:[CustomerDirectoryEntry]}) items!:CustomerDirectoryEntry[];
 @ApiProperty({type:CustomerDirectoryTotals}) totals!:CustomerDirectoryTotals;
}

export class BusinessDirectoryPage extends DirectoryPage {
 @ApiProperty({type:[BusinessDirectoryEntry]}) items!:BusinessDirectoryEntry[];
 @ApiProperty({type:BusinessDirectoryTotals}) totals!:BusinessDirectoryTotals;
}

class BusinessActivityEntry {
 @ApiProperty({type:String,format:'uuid'}) id!:string;
 @ApiProperty({enum:['order','reservation']}) kind!:'order'|'reservation';
 @ApiProperty({type:String}) status!:string;
 @ApiProperty({type:String,format:'date-time'}) createdAt!:string;
 @ApiProperty({type:String}) branchName!:string;
}

export class BusinessActivityPage {
 @ApiProperty({type:[BusinessActivityEntry]}) items!:BusinessActivityEntry[];
 @ApiProperty({type:Number,nullable:true}) nextOffset!:number|null;
}

export class BusinessSuspensionPreview {
 @ApiProperty({type:Boolean}) suspended!:boolean;
 @ApiProperty({type:Number}) branches!:number;
 @ApiProperty({type:Number}) activeBranches!:number;
 @ApiProperty({type:Number}) openOrders!:number;
 @ApiProperty({type:Number}) openReservations!:number;
 @ApiProperty({type:Number}) unpaidHolds!:number;
 @ApiProperty({type:Number}) issuedTickets!:number;
 @ApiProperty({type:String,pattern:'^[a-f0-9]{64}$'}) preview!:string;
}

export class BusinessSuspensionInput {
 @ApiProperty({type:Boolean}) @IsBoolean() suspended!:boolean;
 @ApiProperty({type:String,minLength:8,maxLength:500}) @IsString() @Length(8,500) reason!:string;
 @ApiProperty({type:String,pattern:'^[a-f0-9]{64}$'}) @Matches(/^[a-f0-9]{64}$/) preview!:string;
 @ApiProperty({type:String,pattern:'^[A-Za-z0-9_-]{8,100}$'}) @Matches(/^[A-Za-z0-9_-]{8,100}$/) requestKey!:string;
}
export class BusinessSuspensionResult {
 @ApiProperty({type:Boolean}) changed!:boolean;
 @ApiProperty({type:Boolean}) suspended!:boolean;
}
