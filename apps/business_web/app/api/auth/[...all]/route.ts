import {proxyAuth} from '@faji/web-auth/proxy';
import type {NextRequest} from 'next/server';
import {registrationAccessRejection} from '../../../../lib/business-registration-access';
import {requiresDeferredDelivery,permitsBusinessRegistrationOtp,permitsBusinessPasswordRecovery} from '../../../../lib/delivery-policy';
async function handler(request:NextRequest){
 if(request.headers.get('x-faji-auth-audience')==='admin')return Response.json({code:'INVALID_AUDIENCE',message:'Choose a supported sign-in page.'},{status:400,headers:{'cache-control':'no-store'}});
 const recovery=await permitsBusinessPasswordRecovery(request,process.env.FAJI_BUSINESS_REGISTRATION_V2==='true',process.env.FAJI_WEB_ORIGIN);
 if(requiresDeferredDelivery(request.nextUrl.pathname)&&!await permitsBusinessRegistrationOtp(request,process.env.FAJI_BUSINESS_REGISTRATION_V2==='true')&&!recovery)return Response.json({code:'DELIVERY_DEFERRED',message:'Email and SMS delivery are currently disabled. No message was sent.'},{status:503,headers:{'cache-control':'no-store'}});
 // Password recovery changes no onboarding authority. It must remain usable
 // before the first verified business exists; validate the exact two routes above.
 if(!recovery){const denied=await registrationAccessRejection(request,'auth');if(denied)return denied;}
 return proxyAuth(request,'business');
}
export {handler as GET,handler as POST};
