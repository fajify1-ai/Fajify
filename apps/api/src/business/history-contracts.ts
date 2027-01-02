import {applyDecorators} from '@nestjs/common';
import {ApiOkResponse,ApiParam,ApiQuery} from '@nestjs/swagger';

const uuid={type:'string',format:'uuid'};
const count={type:'integer',minimum:0};
const row={type:'object',required:['id','status'],properties:{id:uuid,status:{type:'string'}},additionalProperties:true};
const cursor={...uuid,nullable:true};
const before=()=>ApiQuery({name:'before',required:false,schema:uuid});
const page=(items:typeof row)=>ApiOkResponse({schema:{
 type:'object',required:['items','nextCursor'],properties:{items:{type:'array',items},nextCursor:cursor},
}});

export const BranchParams=()=>applyDecorators(
 ApiParam({name:'businessId',type:String,format:'uuid'}),
 ApiParam({name:'branchId',type:String,format:'uuid'}),
);
export const HistoryContract=(kind:'orders'|'reservations')=>applyDecorators(
 BranchParams(),before(),
 ApiQuery({name:'limit',required:false,schema:{type:'integer',minimum:1,maximum:100,default:25}}),
 ApiQuery({name:'record',required:false,schema:uuid,description:'Exact branch record. Omit status, active and before.'}),
 ApiQuery({name:'status',required:false,type:String}),
 ...(kind==='orders'?[ApiQuery({name:'active',required:false,enum:['true'],description:'All open orders. Omit status and record.'})]:[]),
 page(row),
);
export const CalendarContract=()=>applyDecorators(BranchParams(),before(),page({
 ...row,properties:{...row.properties,availability_id:uuid,guests:count,guest_name:{type:'string',nullable:true}},
} as typeof row));

export const OrderCountsContract=()=>applyDecorators(BranchParams(),ApiOkResponse({schema:{
 type:'object',required:['fulfilled','cancelled'],properties:{fulfilled:count,cancelled:count},
}}));
export const TasksContract=()=>applyDecorators(BranchParams(),ApiOkResponse({schema:{
 type:'object',required:['orderCount','reservationCount','confirmedCount','active','recent'],
 properties:{
  orderCount:count,reservationCount:count,confirmedCount:count,
  active:{type:'object',required:['placed','accepted','preparing','ready'],properties:{placed:count,accepted:count,preparing:count,ready:count}},
  recent:{type:'array',maxItems:3,items:{type:'object',required:['id','guest_name','guests','created_at','starts_at','paid'],
   properties:{id:uuid,guest_name:{type:'string',nullable:true},guests:count,created_at:{type:'string',format:'date-time'},
    starts_at:{type:'string',format:'date-time',nullable:true},paid:{type:'boolean'}}}},
 },
}}));
