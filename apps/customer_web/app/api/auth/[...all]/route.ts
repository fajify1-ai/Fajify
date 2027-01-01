import {proxyAuth} from '@faji/web-auth/proxy';
import type {NextRequest} from 'next/server';
import {requiresDeferredDelivery} from '../../../../unified/delivery-policy';
function handler(request:NextRequest){
 const audience=request.headers.get('x-faji-auth-audience');
 if(audience!==null&&audience!=='customer')return Response.json({code:'INVALID_AUDIENCE',message:'Choose a supported sign-in page.'},{status:400,headers:{'cache-control':'no-store'}});
 if(requiresDeferredDelivery(request.nextUrl.pathname))return Response.json({code:'DELIVERY_DEFERRED',message:'Email and SMS delivery are currently disabled. No message was sent.'},{status:503,headers:{'cache-control':'no-store'}});
 return proxyAuth(request,'customer');
}
export {handler as GET,handler as POST};
