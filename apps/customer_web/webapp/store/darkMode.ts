import {useSyncExternalStore} from 'react'

export type ThemeMode = 'light' | 'dark'
const key='fajify:customer-theme'
const listeners=new Set<()=>void>()
const defaultMode:ThemeMode='light'
const resolveMode=(value:string|null):ThemeMode=>value==='dark'?'dark':defaultMode
let mode:ThemeMode=defaultMode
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
 try{mode=resolveMode(localStorage.getItem(key))}catch{ /* Storage disabled. */ }
 apply(mode,false)
 window.addEventListener?.('storage',event=>{
  if(event.storageArea===localStorage){
   if(event.key===key)apply(resolveMode(event.newValue))
   else if(event.key===null)apply(defaultMode)
  }
 })
}
export function useDarkMode(){
 const current=useSyncExternalStore(subscribe,()=>mode,()=>defaultMode)
 return {dark:current==='dark',mode:current,setMode,toggle:()=>setMode(current==='dark'?'light':'dark')}
}
