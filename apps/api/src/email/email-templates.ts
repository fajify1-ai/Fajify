import {EMAIL_LOGO_CID,emailLogoAttachment} from './email-logo';
export type EmailKind='verification'|'recovery'|'invitation'|'staff-reset'|'test'|'registration-otp';
const escape=(value:string)=>value.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const copy={
 'registration-otp':{subject:'Your Fajify Business verification code',title:'Verify your email address',body:'Enter the six-digit code below to continue your Business registration. It expires in five minutes.',button:'',note:'Do not share this code with anyone. If you did not create this account, you can ignore this message.'},
 verification:{subject:'Verify your Fajify email address',title:'Verify your email address',body:'Confirm your email address to secure your Fajify account.',button:'Verify email',note:'If you did not create this account, you can ignore this message.'},
 recovery:{subject:'Reset your Faji password',title:'Reset your password',body:'We received a request to reset your Fajify password.',button:'Reset password',note:'If you did not request a password reset, you can ignore this message.'},
 invitation:{subject:'Your invitation to Fajify Admin',title:'Welcome to Fajify Admin',body:'The Head Administrator has invited you to set up a Fajify staff account. Set your password using this single-use link within 24 hours:',button:'Accept invitation',note:'If you were not expecting this invitation, you can ignore this message.'},
 'staff-reset':{subject:'Password reset required for Fajify Admin',title:'Set a new staff password',body:'The Head Administrator has required a password reset for your Fajify staff account. Choose a new password using this single-use link within 24 hours:',button:'Set new password',note:'Contact the Head Administrator if you were not expecting this message.'},
 test:{subject:'Fajify email configuration test',title:'Email configuration test',body:'This test confirms that Fajify can submit a transactional email using the configured sender.',button:'',note:'A received message confirms delivery to this mailbox only; check its sender and authentication before activating.'}
};
export function emailTemplate(kind:EmailKind,url?:string,token?:string){
 const {subject,title,body,button,note}=copy[kind];
 const registrationCode=kind==='registration-otp'?url:undefined;
 if(kind==='registration-otp'){if(!registrationCode||!/^\d{6}$/.test(registrationCode)||token)throw Error('Invalid registration code');url=undefined;}
 if(url){const u=new URL(url);if(u.protocol!=='https:'&&!(u.protocol==='http:'&&['localhost','127.0.0.1'].includes(u.hostname)))throw Error('Invalid transactional link');}
 const code=registrationCode?'Your verification code is: '+registrationCode:token?'Your password recovery token is: '+token+'\nPaste it into the recovery form in your Faji app.':'';
 const text=[title,body,url,code,note,'Fajify'].filter(Boolean).join('\n\n');
 const html='<!doctype html><html><body style="margin:0;background:#f4f5f7;font-family:Arial,sans-serif;color:#17212e"><main style="max-width:560px;margin:24px auto;background:#fff;border:1px solid #e2e6eb;border-radius:16px;padding:32px"><p style="margin:0 0 24px"><img src="cid:'+EMAIL_LOGO_CID+'" width="180" height="67" alt="Fajify" style="display:block;border:0;width:180px;max-width:100%;height:auto"/></p><h1 style="font-size:24px">'+escape(title)+'</h1><p style="line-height:1.6">'+escape(body)+'</p>'+
 (url?'<p><a style="display:inline-block;background:#17212e;color:#fff;padding:14px 20px;border-radius:8px;text-decoration:none" href="'+escape(url)+'">'+escape(button)+'</a></p><p style="font-size:12px;word-break:break-all">If the button does not work, copy this link: '+escape(url)+'</p>':'')+
 (registrationCode?'<p style="margin:24px 0;padding:18px;background:#f4f5f7;border:1px solid #e2e6eb;border-radius:12px;color:#17212e;font-size:32px;font-weight:700;letter-spacing:7px;text-align:center;font-variant-numeric:tabular-nums">'+escape(registrationCode)+'</p>':code?'<p style="line-height:1.6">'+escape(code)+'</p>':'')+'<p style="font-size:14px;color:#536171;line-height:1.6">'+escape(note)+'</p><hr style="border:0;border-top:1px solid #e2e6eb"><p style="font-size:12px;color:#536171">Fajify · Account security</p></main></body></html>';
 return {subject,text,html,attachments:[emailLogoAttachment()]};
}
