import {notFound} from 'next/navigation';
import {validSlug} from '../../lib/paths';
import {PublicTicketStore} from '../../components/PublicTicketStore';
import {initialPublicStore} from '../../lib/storefrontServer';

export const dynamic='force-dynamic';
export default async function EventPage({params}:{params:Promise<{slug:string}>}){
 const {slug}=await params,normalized=slug.toLowerCase();
 if(!validSlug(normalized))notFound();
 const initial=await initialPublicStore(normalized);
 return <PublicTicketStore key={normalized} slug={normalized} {...initial}/>;
}
