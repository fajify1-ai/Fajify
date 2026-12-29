import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import type { Request,Response } from 'express';
import {HeadSmtpFailureException} from './admin/head-smtp-diagnostics';
@Catch()
export class HttpErrorFilter implements ExceptionFilter {
 private readonly logger=new Logger(HttpErrorFilter.name);
 catch(error:unknown,host:ArgumentsHost){
  const http=host.switchToHttp(),req=http.getRequest<Request & {correlationId?:string}>(),res=http.getResponse<Response>();
  const financeConflict=error instanceof Error&&(error as {code?:string}).code==='P0001'&&error.message.startsWith('M5:');
  const status=financeConflict?HttpStatus.CONFLICT:error instanceof HttpException?error.getStatus():HttpStatus.INTERNAL_SERVER_ERROR;
  const response=error instanceof HttpException?error.getResponse():undefined;
  const detail=typeof response==='string'?response:typeof response==='object'&&response!==null&&'message'in response?(response as {message:unknown}).message:undefined;
  const headSmtp=error instanceof HeadSmtpFailureException&&status===503&&req.method==='POST'&&req.path==='/api/v1/admin/head-bootstrap/request'?error.diagnostic:null;
  if(headSmtp)this.logger.warn(JSON.stringify({event:'head_bootstrap_smtp_failed',requestId:req.correlationId,...headSmtp}));
  if(status>=500)this.logger.error(JSON.stringify({event:'request_failed',requestId:req.correlationId,status,method:req.method,path:req.path}));
  const code=headSmtp?.code??(status===400?'VALIDATION_ERROR':status===401?'UNAUTHORIZED':status===403?'FORBIDDEN':status===404?'NOT_FOUND':status===503?'SERVICE_UNAVAILABLE':status>=500?'INTERNAL_ERROR':'HTTP_ERROR');
  res.status(status).json({error:{code,message:financeConflict?'Financial state conflict':status>=500?'Service unavailable':detail??'Request failed',requestId:req.correlationId??'unknown'}});
 }
}
