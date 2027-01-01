import {ForbiddenException,ServiceUnavailableException} from '@nestjs/common';
import {createHmac,timingSafeEqual} from 'node:crypto';
import {normalizeAuthenticationOrigins} from '../auth/auth-origins';

type StaffLinkPurpose='invitation'|'password-reset';
export function staffLinkOrigin(origin:string|undefined){
 if(!origin||origin.length>255||!normalizeAuthenticationOrigins(process.env.FAJI_WEB_ORIGINS??'').includes(origin))
  throw new ForbiddenException('Use the Fajify Admin page');
 return origin;
}

function signature(purpose:StaffLinkPurpose,id:string){
 const secret=process.env.BETTER_AUTH_SECRET;
 if(!secret||secret.length<32)throw new ServiceUnavailableException('Staff account links are unavailable');
 return createHmac('sha256',secret).update('fajify:admin-staff-'+purpose+':v1:'+id).digest();
}

export function staffLinkToken(purpose:StaffLinkPurpose,id:string){
 return id+'.'+signature(purpose,id).toString('base64url');
}

export function verifiedStaffLinkId(purpose:StaffLinkPurpose,token:string):string|null{
 const [id,proof]=token.split('.');
 if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(id)||!proof)return null;
 const supplied=Buffer.from(proof,'base64url'),expected=signature(purpose,id);
 return supplied.length===expected.length&&timingSafeEqual(supplied,expected)?id:null;
}
