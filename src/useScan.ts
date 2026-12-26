import {useEffect,useRef,useState,type PointerEvent,type MouseEvent} from 'react'
import {tick} from './haptics'

// Movement starts on contact. This threshold only distinguishes taps from holds.
const TAP_MS=155

export function useScan(count:number,index:number,enabled:boolean,select:(i:number)=>void,move:(step:number,previewed?:boolean)=>void){
 const [scan,start]=useState<{since:number,direction:1|-1}|null>(null)
 const [preview,show]=useState<number|null>(null)
 const pointer=useRef<number|null>(null)
 const pressedAt=useRef(0)
 const consumed=useRef(false)
 const choice=useRef<number|null>(null)
 function clear(){
   pointer.current=null
   choice.current=null
   start(null)
   show(null)
 }
 useEffect(()=>{
   clear()
   const hide=()=>{if(document.hidden)clear()}
   window.addEventListener('blur',clear)
   document.addEventListener('visibilitychange',hide)
   return ()=>{
     window.removeEventListener('blur',clear)
     document.removeEventListener('visibilitychange',hide)
   }
 },[count,index,enabled])
 function onScan(i:number){
   if(pointer.current===null||choice.current===i)return
   choice.current=i
   show(i)
   tick()
 }
 const handlers=(direction:1|-1)=>({
   onPointerDown(e:PointerEvent<HTMLButtonElement>){
     if(!e.isPrimary||e.button!==0)return
     consumed.current=false
     if(!enabled||count<2)return
     pointer.current=e.pointerId
     e.currentTarget.setPointerCapture(e.pointerId)
     pressedAt.current=e.timeStamp
     start({since:performance.now(),direction})
   },
   onPointerUp(e:PointerEvent<HTMLButtonElement>){
     if(pointer.current!==e.pointerId)return
     const selected=choice.current
     const held=e.timeStamp-pressedAt.current>=TAP_MS
     consumed.current=true
     clear()
     if(held && selected!==null)select(selected)
     else move(direction,selected!==null)
   },
   onLostPointerCapture(e:PointerEvent<HTMLButtonElement>){
     if(e.pointerId===pointer.current)clear()
   },
   onPointerCancel:clear,
   onClick(e:MouseEvent<HTMLButtonElement>){
     if(!consumed.current||e.detail===0)move(direction)
     consumed.current=false
   },
   onContextMenu(e:MouseEvent<HTMLButtonElement>){e.preventDefault()}
 })
 return {since:scan?.since??null,direction:scan?.direction,preview,onScan,handlers}
}
