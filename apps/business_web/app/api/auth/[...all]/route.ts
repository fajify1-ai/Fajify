import {proxyAuth} from '@faji/web-auth/proxy';
import type {NextRequest} from 'next/server';
const handler=(request:NextRequest)=>proxyAuth(request,'business');
export {handler as GET,handler as POST};
