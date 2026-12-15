import {proxyAuth} from '@faji/web-auth/proxy';
import type {NextRequest} from 'next/server';
const handler=(request:NextRequest)=>proxyAuth(request);
export {handler as GET,handler as POST};
