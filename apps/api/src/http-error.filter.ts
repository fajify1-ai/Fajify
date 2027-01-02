import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import type { Request,Response } from 'express';
import {SesTestFailureException} from './email/ses-diagnostics';
@Catch()
export class HttpErrorFilter implements ExceptionFilter {
 private readonly logger=new Logger(HttpErrorFilter.name);
 catch(error:unknown,host:ArgumentsHost){
  const http=host.switchToHttp(),req=http.getRequest<Request & {correlationId?:string}>(),res=http.getResponse<Response>();
  const financeConflict=error instanceof Error&&(error as {code?:string}).code==='P0001'&&error.message.startsWith('M5:');
  const paused=error instanceof Error&&(error as {code?:string}).code==='P0001'&&error.message==='BUSINESS_SALES_PAUSED';
  const venueConflict=error instanceof Error&&(error as {code?:string}).code==='23514'&&['Set the event venue before publishing','Ticketing businesses can only publish events'].includes(error.message);
  const status=financeConflict||paused||venueConflict?HttpStatus.CONFLICT:error instanceof HttpException?error.getStatus():HttpStatus.INTERNAL_SERVER_ERROR;
  const response=error instanceof HttpException?error.getResponse():undefined;
  const detail=typeof response==='string'?response:typeof response==='object'&&response!==null&&'message'in response?(response as {message:unknown}).message:undefined;
  const ses=error instanceof SesTestFailureException&&status===503&&req.method==='POST'&&req.path==='/api/v1/admin/settings/email/test'?error.diagnostic:null;
  if(ses)this.logger.warn(JSON.stringify({event:'admin_email_smtp_test_failed',requestId:req.correlationId,...ses}));
  if(status>=500)this.logger.error(JSON.stringify({event:'request_failed',requestId:req.correlationId,status,method:req.method,path:req.path}));
  const code=ses?.code??(status===400?'VALIDATION_ERROR':status===401?'UNAUTHORIZED':status===403?'FORBIDDEN':status===404?'NOT_FOUND':status===503?'SERVICE_UNAVAILABLE':status>=500?'INTERNAL_ERROR':'HTTP_ERROR');
  res.status(status).json({error:{code,message:venueConflict?(error as Error).message:paused?'Business sales are paused':financeConflict?'Financial state conflict':status>=500?'Service unavailable':detail??'Request failed',requestId:req.correlationId??'unknown'}});
 }
}
