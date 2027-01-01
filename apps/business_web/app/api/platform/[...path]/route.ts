import { platformProxy } from '@faji/web-ui/server';
import type { NextRequest } from 'next/server';
import {registrationAccessRejection} from '../../../../lib/business-registration-access';
export const dynamic='force-dynamic';
const handler=async(request:NextRequest)=>await registrationAccessRejection(request,'platform')??platformProxy(request,'business');
export {handler as GET,handler as POST,handler as PATCH,handler as PUT,handler as DELETE};
