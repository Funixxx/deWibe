import {ios} from './ios'
import {Haptics,ImpactStyle} from '@capacitor/haptics'
let last=-Infinity
let label:HTMLLabelElement|undefined
export function tick(){
 const now=performance.now()
 if(now-last<45)return
 last=now
 if(ios){void Haptics.impact({style:ImpactStyle.Light}).catch(()=>{});return}
 try{
  if(typeof navigator.vibrate==='function'){navigator.vibrate(9);return}
  // Older WebKit versions provide tactile feedback for native switches.
  if(!('switch' in HTMLInputElement.prototype))return
  if(!label){
   const input=document.createElement('input')
   input.type='checkbox'
   input.setAttribute('switch','')
   input.tabIndex=-1
   label=document.createElement('label')
   label.setAttribute('aria-hidden','true')
   label.style.cssText='position:fixed;left:-100px;top:0;opacity:0;pointer-events:none'
   label.append(input)
   document.body.append(label)
  }
  label.click()
 }catch{/* Haptics are optional. */}
}
