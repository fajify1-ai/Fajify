import Link from 'next/link';
export default function Home(){return <main className="ticket-shell"><div className="ticket-panel"><h1>Fajify Tickets</h1><p>Open the event link shared by your event host to get tickets.</p><Link href="/my-tickets">My tickets</Link></div></main>}
