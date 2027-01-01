import type {Metadata} from 'next';
import '@faji/web-ui/ticket-storefront.css';
import './ticket.css';
export const metadata:Metadata={title:'Fajify Tickets',description:'Find your event, choose your tickets and enjoy the experience.',referrer:'no-referrer'};
export default function Layout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}</body></html>}
