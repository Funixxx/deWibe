import type {MouseEvent} from 'react'

export function pressFeedback(event:MouseEvent<HTMLElement>){
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return
  const button=(event.target as Element).closest('button')
  if(!button)return
  const cat=button.classList.contains('companion')
  const icon=cat?button:button.querySelector('.repeat-symbol,svg')
  if(!icon?.animate)return
  const direction=Number(button.classList.contains('next'))-Number(button.classList.contains('previous'))
  const spin=button.classList.contains('repeat')?17:button.classList.contains('mode')?-9:cat?-3:0
  const previous=icon.getAnimations().find(a=>a.id==='press')
  // Continue rapid taps from the current pose instead of restarting at a fixed scale.
  const from=previous?getComputedStyle(icon).transform:'scale(1)'
  previous?.cancel()
  const transform=(amount:number,x:number,y:number)=>
    `translate(${direction*3.4*amount}px,${cat?-4.5*amount:0}px) rotate(${spin*amount}deg) scale(${x},${y})`
  icon.animate([
    {transform:from,easing:'ease-out'},
    {transform:transform(-.1,cat?1.04:.95,.9),offset:.14,easing:'cubic-bezier(.2,.6,.35,1)'},
    {transform:transform(1,direction?1.1:1.04,cat?1.1:1.045),offset:.41,easing:'ease-in-out'},
    {transform:transform(-.12,.99,1),offset:.81,easing:'ease-out'},
    {transform:transform(0,1,1)}
  ],{id:'press',duration:cat?440:direction?295:320})
}
