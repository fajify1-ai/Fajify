import {notFound} from 'next/navigation';
import {uuidPattern} from '../../../lib/paths';
import {TicketReceipt} from '../../../components/TicketReceipt';
export default async function Page({params}:{params:Promise<{id:string}>}){const {id}=await params;if(!uuidPattern.test(id))notFound();return <TicketReceipt id={id}/>}
