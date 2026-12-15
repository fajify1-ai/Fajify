import {useSyncExternalStore} from 'react'

export type ThemeMode = 'light' | 'dark'
const key='fajify:customer-theme'
const listeners=new Set<()=>void>()
let mode:ThemeMode='dark'
let transition:ReturnType<typeof setTimeout>|undefined
function subscribe(callback:()=>void){
 listeners.add(callback)
 return ()=>{listeners.delete(callback)}
}
function apply(next:ThemeMode,animate=true){
 mode=next
 const root=document.documentElement
 if(animate){
  root.setAttribute('data-customer-transition','true')
  clearTimeout(transition)
  transition=setTimeout(()=>root.removeAttribute('data-customer-transition'),650)
 }
 root.setAttribute('data-dark',String(mode==='dark'))
 listeners.forEach(listener=>listener())
}
function setMode(next:ThemeMode){
 try{localStorage.setItem(key,next)}catch{ /* Keep this session's choice. */ }
 apply(next)
}
if(typeof window!=='undefined'){
 try{mode=localStorage.getItem(key)==='light'?'light':'dark'}catch{ /* Storage disabled. */ }
 apply(mode,false)
 window.addEventListener?.('storage',event=>{
  if(event.key===key)apply(event.newValue==='light'?'light':'dark')
 })
}
export function useDarkMode(){
 const current=useSyncExternalStore(subscribe,()=>mode,()=>'dark' as const)
 return {dark:current==='dark',mode:current,setMode,toggle:()=>setMode(current==='dark'?'light':'dark')}
}
