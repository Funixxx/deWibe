const reduced=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches
const motions=new WeakMap<HTMLDialogElement,Animation>()

export function openPlaylists(dialog:HTMLDialogElement|null,button:HTMLButtonElement){
 if(!dialog||dialog.open)return
 const origin=button.getBoundingClientRect()
 dialog.showModal()
 if(reduced()||!dialog.animate)return
 const panel=dialog.getBoundingClientRect()
 const x=origin.left+origin.width/2-panel.left-panel.width/2
 const y=origin.top+origin.height/2-panel.top-panel.height/2
 const scale=Math.max(.56,Math.min(.83,origin.width/panel.width))
 const motion=dialog.animate([
  {opacity:0,transform:`translate(${x}px,${y}px) scale(${scale},.42)`,easing:'cubic-bezier(.19,.8,.25,1)'},
  {opacity:1,transform:'translate(0,3px) scale(1.012)',offset:.74,easing:'ease-out'},
  {opacity:1,transform:'none'}
 ],{duration:350,fill:'both'})
 motions.set(dialog,motion)
}

export function closePlaylists(dialog:HTMLDialogElement|null,after?:()=>void){
 if(!dialog?.open||dialog.dataset.closing)return false
 dialog.dataset.closing='true'
 const motion=motions.get(dialog)
 function finish(){
  if(!dialog)return
  motions.delete(dialog)
  if(dialog.open)dialog.close()
  motion?.cancel()
  delete dialog.dataset.closing
  after?.()
 }
 if(!motion||reduced()||!motion.currentTime)finish()
 else{
  // Reverse from the current frame even when the opening was interrupted.
  motion.playbackRate=-1.55
  motion.play()
  motion.finished.then(finish,finish)
 }
 return true
}
