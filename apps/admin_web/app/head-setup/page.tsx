import {notFound} from 'next/navigation';
import HeadSetup from './HeadSetup';
export const dynamic='force-dynamic';
export default function Page(){
 if(process.env.FAJI_HEAD_BOOTSTRAP_ENABLED!=='true')notFound();
 return <HeadSetup/>;
}
