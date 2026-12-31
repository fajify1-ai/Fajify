'use client';
import {usePathname} from 'next/navigation';
import LoadingFallback from '../connected/LoadingFallback';
import BusinessAuthPending from '../unified/BusinessAuthPending';

// Used by non-business page segments. Keep this boundary out of the shared
// layout so authentication can retain its screen until the owned draft is ready.
export default function Loading(){
 const path=usePathname();
 return path==='/business'||path?.startsWith('/business/')?<BusinessAuthPending/>:<LoadingFallback/>;
}
