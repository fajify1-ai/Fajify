const paths = {
 QR: 'M3 3h6v6H3z M15 3h6v6h-6z M3 15h6v6H3z M15 15h6v6h-6z',
 Menu: 'M12 4v16M4 12h16',
 Finance: 'M20 10V6H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h15v-5M4 6l12-3v3M21 10h-5a2.5 2.5 0 0 0 0 5h5z',
 clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l3 2',
 order: 'M5 10v11h14V10M3 8l2-5h14l2 5-2 3H5z',
 next: 'M9 6l6 6-6 6',
 star: 'M12 2l3 6.5 7 1-5 5 1.2 7L12 18l-6.2 3.5 1.2-7-5-5 7-1z',
};
export default function DashboardIcon({name}:{name:keyof typeof paths}){
 return <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill={name==='star'?'currentColor':'none'} stroke="currentColor" strokeWidth={name==='star'?1:2} strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>;
}
