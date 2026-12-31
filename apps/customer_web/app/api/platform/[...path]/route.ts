import { platformProxy } from '@faji/web-ui/server';
import type { NextRequest } from 'next/server';
import {registrationAccessRejection} from '../../../../unified/business-registration-access';
export const dynamic='force-dynamic';
const handler=async(request:NextRequest)=>await registrationAccessRejection(request,'platform')??platformProxy(request,'unified');
export {handler as GET,handler as POST,handler as PATCH,handler as PUT,handler as DELETE};
