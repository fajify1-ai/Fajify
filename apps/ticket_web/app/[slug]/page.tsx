import {notFound} from 'next/navigation';
import {validSlug} from '../../lib/paths';
import {PublicTicketStore} from '../../components/PublicTicketStore';
export default async function EventPage({params}:{params:Promise<{slug:string}>}){const {slug}=await params;if(!validSlug(slug.toLowerCase()))notFound();return <PublicTicketStore slug={slug.toLowerCase()}/>}
