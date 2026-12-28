import {ios} from './ios'
import {filmGrain} from "./grain"
import mark from "./deWibe.png"
import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './style.css'

const favicon=document.createElement("link")
favicon.rel="icon"
favicon.href=mark
document.head.appendChild(favicon)
filmGrain()

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode><App /></React.StrictMode>
)
if(!ios && import.meta.env.PROD && 'serviceWorker' in navigator){
 const sw=navigator.serviceWorker
 let pending=false,loading=false
 const entry=new URL(import.meta.url).pathname
 function apply(){
   if(!pending||loading||document.hidden||document.querySelector('[data-hold-update="true"]'))return
   if(Array.from(document.querySelectorAll('audio')).some(el=>!el.paused))return
   loading=true
   location.reload()
 }
 function compare(){
   sw.controller?.postMessage({type:'check',entry})
 }
 sw.addEventListener('message',e=>{
   if(e.source!==sw.controller||e.data?.type!=='release')return
   pending=e.data.changed
   apply()
 })
 sw.addEventListener('controllerchange',compare)
 window.addEventListener('load',async()=>{
   try{
     const reg=await sw.register('/sw.js',{updateViaCache:'none'})
     function check(){
       if(document.hidden)return
       compare()
       reg.update().catch(()=>{})
     }
     document.addEventListener('visibilitychange',check)
     window.addEventListener('pageshow',check)
     window.addEventListener('online',check)
     window.setInterval(()=>{if(pending)apply()},3000)
     check()
   }catch{/* Still usable online if storage is unavailable. */}
 })
}
