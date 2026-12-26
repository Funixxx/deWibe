import {useRef, type SyntheticEvent, type MouseEvent} from 'react'

export function usePlayerDialog(){
 const ref=useRef<HTMLDialogElement>(null)
 function dismiss(){
  const dialog=ref.current
  if(!dialog?.open || dialog.dataset.closing)return false
  if(matchMedia('(prefers-reduced-motion: reduce)').matches || !dialog.animate){
   dialog.close()
   return true
  }
  dialog.dataset.closing='true'
  const timing:KeyframeAnimationOptions={duration:210,easing:'cubic-bezier(.4,0,.2,1)',fill:'forwards'}
  const animations=Array.from(dialog.querySelectorAll(':scope > :not(.dialog-edge)'),layer=>{
   const style=getComputedStyle(layer)
   const start={opacity:style.opacity,transform:style.transform}
   const transform=layer.classList.contains('dialog-shade')?'none':'translateY(-14px) scale(.93)'
   return layer.animate([start,{opacity:0,transform}],timing)
  })
  Promise.allSettled(animations.map(a=>a.finished)).then(()=>{
   if(dialog.open)dialog.close()
   animations.forEach(a=>a.cancel())
   delete dialog.dataset.closing
  })
  return true
 }
 function onCancel(e:SyntheticEvent<HTMLDialogElement>){
  e.preventDefault()
  dismiss()
 }
 function onClick(e:MouseEvent<HTMLDialogElement>){
  if(e.target===e.currentTarget)dismiss()
 }
 return {dismiss,dialogProps:{ref,onCancel,onClick}}
}
