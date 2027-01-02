// Treat the event only as a hint. Every resulting read goes back through
// the authenticated platform proxy and the current scoped resource hook.
export function subscribeBranchChanges(
 path:string,refresh:()=>void,visibility:Document=document,
 connect:(url:string)=>EventSource=url=>new EventSource(url),
){
 let stream:EventSource|undefined;
 const update=()=>{
  stream?.close();
  stream=undefined;
  if(visibility.hidden)return;
  const current=connect('/api/platform/'+path+'/changes');
  stream=current;
  current.onmessage=event=>{
   if(stream===current&&!visibility.hidden&&event.data==='changed')refresh();
  };
 };
 update();
 visibility.addEventListener('visibilitychange',update);
 return ()=>{
  visibility.removeEventListener('visibilitychange',update);
  stream?.close();
  stream=undefined;
 };
}
