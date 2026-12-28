// Adapted from Tilt Card by @JurreHoutkamp for touch and mouse input.
import * as React from 'react'
import {motion,useMotionTemplate,useReducedMotion,useSpring,useTransform} from 'framer-motion'

type Props={
 image:{src:string,alt:string}
 onClose:()=>void
 tiltFactor?:number
 glareIntensity?:number
 glareSize?:number
 perspective?:number
 borderRadius?:number
}
export function InteractiveTiltCard({image,onClose,tiltFactor=15,glareIntensity=.21,glareSize=67,perspective=900,borderRadius=5}:Props){
 const gesture=React.useRef<{id:number,x:number,y:number,moved:boolean}|null>(null)
 const reduced=useReducedMotion()
 const spring={stiffness:335,damping:28,mass:.74}
 const x=useSpring(0,spring),y=useSpring(0,spring),shine=useSpring(0,spring)
 const rotateX=useTransform(y,n=>-n*tiltFactor)
 const rotateY=useTransform(x,n=>n*tiltFactor)
 const glareX=useTransform(x,n=>50+n*39)
 const glareY=useTransform(y,n=>50+n*39)
 const shadowX=useTransform(x,n=>-n*11)
 const shadowY=useTransform(y,n=>16-n*8)
 const light=useMotionTemplate`radial-gradient(ellipse 37% 23% at ${glareX}% ${glareY}%, rgba(255,255,255,${glareIntensity}), transparent 100%),
   radial-gradient(ellipse 62% 50% at calc(100% - ${glareX}%) calc(100% - ${glareY}%),#baddff29,transparent),
   radial-gradient(ellipse 72% 112% at ${glareX}% -32%,transparent 40%,#fff2 ${glareSize}%,transparent 81%)`
 const shadow=useMotionTemplate`${shadowX}px ${shadowY}px 30px -9px rgba(11,19,32,.32),0 2px 6px #10192a17`
 function reset(){x.set(0);y.set(0);shine.set(0)}
 function move(e:React.PointerEvent<HTMLDivElement>){
  const g=gesture.current
  if(g && e.pointerId!==g.id)return
  if(!g && e.pointerType!=='mouse')return
  if(g && Math.hypot(e.clientX-g.x,e.clientY-g.y)>6)g.moved=true
  if(reduced)return
  const rect=e.currentTarget.getBoundingClientRect()
  const clamp=(n:number)=>Math.max(-1,Math.min(1,n))
  x.set(clamp((e.clientX-rect.left)*2/rect.width-1))
  y.set(clamp((e.clientY-rect.top)*2/rect.height-1))
  shine.set(1)
 }
 function end(e:React.PointerEvent<HTMLDivElement>){
  const g=gesture.current
  if(!g||g.id!==e.pointerId)return
  gesture.current=null
  reset()
  if(e.type==='pointerup'&&!g.moved&&Math.hypot(e.clientX-g.x,e.clientY-g.y)<=6)onClose()
 }
 return <div className="tilt-target" style={{perspective}} onContextMenu={e=>e.preventDefault()}
   onPointerDown={e=>{
    e.stopPropagation()
    if(!e.isPrimary||e.button!==0)return
    gesture.current={id:e.pointerId,x:e.clientX,y:e.clientY,moved:false}
    e.currentTarget.setPointerCapture(e.pointerId)
    move(e)
   }}
   onPointerMove={move} onPointerLeave={()=>{if(!gesture.current)reset()}}
   onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>
   <motion.div className="tilt-face" style={{rotateX,rotateY,borderRadius,boxShadow:shadow}}>
    <img src={image.src} alt={image.alt} draggable={false}/>
    <motion.div className="tilt-light" style={{background:light,opacity:shine}}/>
   </motion.div>
 </div>
}
