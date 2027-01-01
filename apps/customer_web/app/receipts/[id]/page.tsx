import {requireIdentity} from '@faji/web-auth/server';
import {notFound} from 'next/navigation';
import {ReceiptPage} from '../../../connected/Receipt';
import {customerReceiptLoginPath, customerReceiptPath} from '../../../unified/return-to';

export const dynamic = 'force-dynamic';
export const metadata = {
 title: 'Payment receipt | Fajify',
 robots: {index: false, follow: false},
 referrer: 'no-referrer',
};

export default async function Page({params}: {params: Promise<{id: string}>}) {
 const {id} = await params;
 const path = customerReceiptPath(id);
 if (!path) notFound();
 await requireIdentity(customerReceiptLoginPath(path), 'customer', 'https://business.fajify.com/business/dashboard');
 return <ReceiptPage key={id} payment={id}/>;
}
