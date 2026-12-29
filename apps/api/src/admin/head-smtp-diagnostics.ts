import {ServiceUnavailableException} from '@nestjs/common';

// Only fixed categories and a bounded numeric SMTP status survive provider errors.
// Never persist or return error.message, response text, commands with arguments,
// SMTP credentials, recipient addresses, or a challenge/code.
export type HeadSmtpFailureCode='SMTP_AUTH_REJECTED'|'SMTP_AUTH_REQUIRED'|'SMTP_ACCOUNT_NOT_SUBSCRIBED'|'SMTP_PERMISSION_DENIED'|'SMTP_IDENTITY_UNVERIFIED'|'SMTP_AUTH_FAILED'|'SMTP_TEMPORARY'|'SMTP_SENDER_REJECTED'|'SMTP_RECIPIENT_REJECTED'|'SMTP_MESSAGE_REJECTED'|'SMTP_TLS_FAILED'|'SMTP_CONNECTION_FAILED'|'SMTP_UNKNOWN';
type Stage='auth'|'sender'|'recipient'|'message'|'tls'|'connection'|'unknown';
export type HeadSmtpDiagnostic={code:HeadSmtpFailureCode;stage:Stage;smtpStatus:number|null};
export function diagnoseHeadSmtpFailure(error:unknown):HeadSmtpDiagnostic{
 const e=error&&typeof error==='object'?error as {code?:unknown;command?:unknown;responseCode?:unknown;response?:unknown}:{};
 const smtpStatus=typeof e.responseCode==='number'&&Number.isInteger(e.responseCode)&&e.responseCode>=400&&e.responseCode<=599?e.responseCode:null;
 const command=typeof e.command==='string'?e.command:'',transportCode=typeof e.code==='string'?e.code:'';
 const stage:Stage=transportCode==='EAUTH'||['AUTH','AUTH PLAIN','AUTH LOGIN','AUTH CRAM-MD5','AUTH XOAUTH2'].includes(command)?'auth':command==='MAIL FROM'?'sender':command==='RCPT TO'?'recipient':command==='DATA'||command==='DOT'?'message':transportCode==='ETLS'||command==='STARTTLS'||['CERT_HAS_EXPIRED','DEPTH_ZERO_SELF_SIGNED_CERT','SELF_SIGNED_CERT_IN_CHAIN','UNABLE_TO_VERIFY_LEAF_SIGNATURE','ERR_TLS_CERT_ALTNAME_INVALID'].includes(transportCode)?'tls':['ECONNECTION','ESOCKET','ETIMEDOUT','EDNS','ECONNREFUSED','ECONNRESET','ENOTFOUND','EAI_AGAIN'].includes(transportCode)||['CONN','EHLO','HELO','GREETING'].includes(command)?'connection':'unknown';
 // SES documents these exact rejection families; recognize only bounded text
 // internally and emit a constant category, never the response itself.
 const response=typeof e.response==='string'&&e.response.length<=4096?e.response:'';
 let code:HeadSmtpFailureCode='SMTP_UNKNOWN';
 if(smtpStatus!==null&&smtpStatus<500)code='SMTP_TEMPORARY';
 else if(smtpStatus===530)code='SMTP_AUTH_REQUIRED';
 else if(smtpStatus===535&&/account not subscribed to ses/i.test(response))code='SMTP_ACCOUNT_NOT_SUBSCRIBED';
 else if(smtpStatus===554&&/not authorized to perform ses:SendRawEmail/i.test(response))code='SMTP_PERMISSION_DENIED';
 else if(smtpStatus===554&&/email address is not verified/i.test(response))code='SMTP_IDENTITY_UNVERIFIED';
 else if(stage==='auth')code=smtpStatus===535||smtpStatus===534?'SMTP_AUTH_REJECTED':'SMTP_AUTH_FAILED';
 else if(stage==='sender')code='SMTP_SENDER_REJECTED';
 else if(stage==='recipient')code='SMTP_RECIPIENT_REJECTED';
 else if(stage==='message'||smtpStatus===554)code='SMTP_MESSAGE_REJECTED';
 else if(stage==='tls')code='SMTP_TLS_FAILED';
 else if(stage==='connection')code='SMTP_CONNECTION_FAILED';
 return {code,stage,smtpStatus};
}
export class HeadSmtpFailureException extends ServiceUnavailableException{
 readonly diagnostic:HeadSmtpDiagnostic;
 constructor(error:unknown){
  super('SMTP could not confirm acceptance.');
  this.diagnostic=diagnoseHeadSmtpFailure(error);
 }
}
