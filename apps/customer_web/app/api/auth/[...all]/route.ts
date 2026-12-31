import {proxyAuth} from '@faji/web-auth/proxy';
import type {NextRequest} from 'next/server';
import {registrationAccessRejection} from '../../../../unified/business-registration-access';
import {requiresDeferredDelivery,permitsBusinessRegistrationOtp,permitsBusinessPasswordRecovery} from '../../../../unified/delivery-policy';
async function handler(request:NextRequest){
 if(request.headers.get('x-faji-auth-audience')==='admin')return Response.json({code:'INVALID_AUDIENCE',message:'Choose a supported sign-in page.'},{status:400,headers:{'cache-control':'no-store'}});
 if(requiresDeferredDelivery(request.nextUrl.pathname)&&!await permitsBusinessRegistrationOtp(request,process.env.FAJI_BUSINESS_REGISTRATION_V2==='true')&&!await permitsBusinessPasswordRecovery(request,process.env.FAJI_BUSINESS_REGISTRATION_V2==='true',process.env.FAJI_WEB_ORIGIN))return Response.json({code:'DELIVERY_DEFERRED',message:'Email and SMS delivery are currently disabled. No message was sent.'},{status:503,headers:{'cache-control':'no-store'}});
 const denied=await registrationAccessRejection(request,'auth');if(denied)return denied;
 return proxyAuth(request);
}
export {handler as GET,handler as POST};
