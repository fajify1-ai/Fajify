import {ApiProperty} from '@nestjs/swagger';
import {IsIn,IsInt,IsNumber,IsOptional,IsString,Length,Max,Min} from 'class-validator';

export class BranchLocationInput {
 @ApiProperty({type:String}) @IsString() @Length(1,1000) address!:string;
 @ApiProperty({type:String}) @IsString() @Length(1,120) city!:string;
 @ApiProperty({type:String}) @IsString() @Length(1,120) area!:string;
 @ApiProperty({type:String}) @IsString() @Length(0,300) landmark!:string;
 @ApiProperty({minimum:-90,maximum:90,type:Number}) @IsNumber() @Min(-90) @Max(90) latitude!:number;
 @ApiProperty({minimum:-180,maximum:180,type:Number}) @IsNumber() @Min(-180) @Max(180) longitude!:number;
}
export class LocationDraftInput extends BranchLocationInput {
 @ApiProperty({minimum:0,type:Number}) @IsInt() @Min(0) revision!:number;
}
export class LocationRevisionInput {
 @ApiProperty({minimum:1,type:Number}) @IsInt() @Min(1) revision!:number;
}
export class LocationDecisionInput extends LocationRevisionInput {
 @ApiProperty({enum:['approved','rejected']}) @IsIn(['approved','rejected']) decision!:'approved'|'rejected';
 @ApiProperty({type:String}) @IsString() @Length(8,500) reason!:string;
}
export class LocationSearchInput {
 @ApiProperty({required:false,type:String}) @IsOptional() @IsString() @Length(3,160) query?:string;
 @ApiProperty({required:false,type:Number}) @IsOptional() @IsNumber() @Min(-90) @Max(90) latitude?:number;
 @ApiProperty({required:false,type:Number}) @IsOptional() @IsNumber() @Min(-180) @Max(180) longitude?:number;
}

export class PlaceResult {
 @ApiProperty({type:String}) address!:string;
 @ApiProperty({type:String}) city!:string;
 @ApiProperty({type:String}) area!:string;
 @ApiProperty({type:Number}) latitude!:number;
 @ApiProperty({type:Number}) longitude!:number;
}

export class BranchLocationView {
 @ApiProperty({type:String,nullable:true}) address!:string|null;
 @ApiProperty({type:String,nullable:true}) city!:string|null;
 @ApiProperty({type:String}) area!:string;
 @ApiProperty({type:String}) landmark!:string;
 @ApiProperty({type:Number,nullable:true}) latitude!:number|null;
 @ApiProperty({type:Number,nullable:true}) longitude!:number|null;
}
export class LocationReviewView {
 @ApiProperty({format:'uuid',type:String}) id!:string;
 @ApiProperty({format:'uuid',type:String}) business_id!:string;
 @ApiProperty({format:'uuid',type:String}) branch_id!:string;
 @ApiProperty({type:Number}) revision!:number;
 @ApiProperty({enum:['draft','pending','approved','rejected'],type:String}) status!:string;
 @ApiProperty({type:BranchLocationInput}) proposed!:BranchLocationInput;
 @ApiProperty({type:BranchLocationView}) previous!:BranchLocationView;
 @ApiProperty({required:false,type:String}) branch_name?:string;
 @ApiProperty({type:String,nullable:true}) reason!:string|null;
 @ApiProperty({type:String,format:'date-time',nullable:true}) submitted_at!:string|null;
 @ApiProperty({type:String,format:'date-time',nullable:true}) decided_at!:string|null;
}
export class LocationStateView {
 @ApiProperty({type:BranchLocationView}) approved!:BranchLocationView;
 @ApiProperty({type:LocationReviewView,nullable:true}) proposal!:LocationReviewView|null;
 @ApiProperty({type:[LocationReviewView]}) history!:LocationReviewView[];
}
export class LocationQueueView {
 @ApiProperty({type:[LocationReviewView]}) items!:LocationReviewView[];
 @ApiProperty({type:Number,nullable:true}) nextOffset!:number|null;
}
