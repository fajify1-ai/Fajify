'use client';
import {usePathname} from 'next/navigation';
import LoadingFallback from '../connected/LoadingFallback';
import BusinessAuthPending from '../unified/BusinessAuthPending';

export default function Loading(){
 const path=usePathname();
 return path==='/business'||path?.startsWith('/business/')?<BusinessAuthPending/>:<LoadingFallback/>;
}
