import {EMAIL_LOGO_CID,emailLogoAttachment} from './email-logo';
export type EmailKind='verification'|'recovery'|'invitation'|'staff-reset'|'test'|'registration-otp';
const escape=(value:string)=>value.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const copy={
 'registration-otp':{subject:'Your Fajify Business verification code',title:'Verify your email address',body:'Enter the six-digit code below to continue your Business registration. It expires in five minutes.',button:'',note:'Do not share this code with anyone. If you did not create this account, you can ignore this message.'},
 verification:{subject:'Verify your Fajify email address',title:'Verify your email address',body:'Confirm your email address to secure your Fajify account.',button:'Verify email',note:'If you did not create this account, you can ignore this message.'},
 recovery:{subject:'Reset your Fajify password',title:'Reset your password',body:'We received a request to reset your Fajify password.',button:'Reset password',note:'If you did not request a password reset, you can ignore this message.'},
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
 // Transactional email uses presentation tables and inline styling. Gmail
 // removes many layout styles from semantic block tags; padding belongs on
 // table cells. The embedded red app mark remains legible on both themes;
 // the separate text wordmark follows the email client's colour scheme.
 const action=url?`<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:0 auto"><tr><td bgcolor="#C92D27" style="background:#C92D27;border-radius:12px;text-align:center"><a href="${escape(url)}" style="display:inline-block;border:1px solid #C92D27;border-radius:12px;padding:15px 28px;color:#FFFFFF;font-family:Arial,Helvetica,sans-serif;font-size:16px;font-weight:700;text-decoration:none;line-height:22px">${escape(button)}</a></td></tr></table><p class="muted" style="margin:18px 0 0;font-size:12px;line-height:20px;color:#66615F;word-break:break-all;overflow-wrap:anywhere">If the button does not work, copy this link:<br/>${escape(url)}</p>`:'';
 const challenge=registrationCode?`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="code-panel" bgcolor="#FFF3F1" style="background:#FFF3F1;border:1px solid #F5C7C3;border-radius:16px;padding:22px 12px;text-align:center"><p class="code-label" style="margin:0 0 12px;color:#A8322D;font-size:11px;font-weight:700;line-height:16px;letter-spacing:2px">VERIFICATION CODE</p><p class="code-number" style="margin:0;color:#251716;font-family:Arial,Helvetica,sans-serif;font-size:36px;font-weight:700;line-height:44px;letter-spacing:6px;font-variant-numeric:tabular-nums;white-space:nowrap;mso-line-height-rule:exactly">${escape(registrationCode)}</p></td></tr></table>`:token?`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="code-panel" bgcolor="#FFF3F1" style="background:#FFF3F1;border:1px solid #F5C7C3;border-radius:16px;padding:18px;text-align:center"><p class="code-label" style="margin:0 0 10px;color:#A8322D;font-size:12px;font-weight:700;line-height:18px">Password recovery token</p><p class="code-token" style="margin:0;color:#251716;font-size:16px;font-weight:700;line-height:24px;word-break:break-all;overflow-wrap:anywhere">${escape(token)}</p><p class="muted" style="margin:12px 0 0;color:#66615F;font-size:12px;line-height:19px">Paste it into the recovery form in your Fajify app.</p></td></tr></table>`:'';
 const html=`<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><title>${escape(subject)}</title>
<style>
:root{color-scheme:light dark;supported-color-schemes:light dark}
@media only screen and (max-width:480px){.outer-pad{padding:18px 10px!important}.card-pad{padding-left:22px!important;padding-right:22px!important}.heading{font-size:25px!important;line-height:32px!important}.code-number{font-size:32px!important;letter-spacing:4px!important}}
@media(prefers-color-scheme:dark){.mail-body,.mail-bg{background:#111113!important}.mail-card{background:#1D1D20!important;border-color:#38383D!important}.heading,.copy,.code-number,.code-token,.brand-wordmark{color:#F7F6F6!important}.muted{color:#C1BDBE!important}.code-panel{background:#30201F!important;border-color:#70403C!important}.code-label{color:#FFAAA3!important}.security-panel{background:#262629!important;border-color:#3D3D41!important}.footer-rule{border-color:#38383D!important}}
[data-ogsc] .mail-body,[data-ogsc] .mail-bg{background:#111113!important}[data-ogsc] .mail-card{background:#1D1D20!important;border-color:#38383D!important}[data-ogsc] .heading,[data-ogsc] .copy,[data-ogsc] .code-number,[data-ogsc] .code-token,[data-ogsc] .brand-wordmark{color:#F7F6F6!important}[data-ogsc] .muted{color:#C1BDBE!important}[data-ogsc] .code-panel{background:#30201F!important;border-color:#70403C!important}[data-ogsc] .code-label{color:#FFAAA3!important}[data-ogsc] .security-panel{background:#262629!important;border-color:#3D3D41!important}[data-ogsc] .footer-rule{border-color:#38383D!important}
</style></head>
<body class="mail-body" bgcolor="#F6F5F4" style="margin:0;padding:0;background:#F6F5F4;color:#252222;font-family:Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="mail-bg" bgcolor="#F6F5F4" style="background:#F6F5F4;width:100%"><tr><td class="outer-pad" align="center" style="padding:36px 16px">
<!--[if mso]><table role="presentation" width="540" align="center" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" class="mail-card" width="100%" cellpadding="0" cellspacing="0" border="0" align="center" bgcolor="#FFFFFF" style="width:100%;max-width:540px;background:#FFFFFF;border:1px solid #E8E4E2;border-radius:20px;border-collapse:separate;overflow:hidden">
<tr><td bgcolor="#FA3F38" height="5" style="background:#FA3F38;height:5px;font-size:1px;line-height:5px;border-radius:19px 19px 0 0">&nbsp;</td></tr>
<tr><td class="card-pad" align="center" style="padding:30px 34px 0"><table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:0 auto"><tr><td valign="middle"><img src="cid:${EMAIL_LOGO_CID}" width="48" height="48" alt="" style="display:block;width:48px;height:48px;border:0;outline:none"/></td><td class="brand-wordmark" valign="middle" style="padding-left:12px;color:#252222;font-family:Arial,Helvetica,sans-serif;font-size:32px;font-weight:700;letter-spacing:-1.4px;line-height:38px">fajify</td></tr></table></td></tr>
<tr><td class="card-pad" align="center" style="padding:18px 34px 0">
<h1 class="heading" style="margin:0;color:#252222;font-size:28px;line-height:35px;font-weight:700;letter-spacing:-0.6px">${escape(title)}</h1>
<p class="copy" style="margin:13px 0 0;color:#4E4947;font-size:15px;line-height:24px">${escape(body)}</p>
</td></tr>
${action||challenge?`<tr><td class="card-pad" align="center" style="padding:24px 34px 0">${action}${action&&challenge?'<div style="height:20px;line-height:20px">&nbsp;</div>':''}${challenge}</td></tr>`:''}
<tr><td class="card-pad" style="padding:24px 34px 28px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="security-panel" bgcolor="#F8F7F6" style="background:#F8F7F6;border:1px solid #EDE9E7;border-radius:10px;padding:14px 16px"><p class="muted" style="margin:0;color:#66615F;font-size:13px;line-height:20px">${escape(note)}</p></td></tr></table>
</td></tr>
<tr><td class="card-pad footer-rule" align="center" style="padding:17px 34px;border-top:1px solid #EDE9E7"><p class="muted" style="margin:0;color:#66615F;font-size:12px;line-height:18px">Fajify &middot; Account security</p></td></tr>
</table><!--[if mso]></td></tr></table><![endif]-->
</td></tr></table>
</body></html>`;
 return {subject,text,html,attachments:[emailLogoAttachment()]};
}
