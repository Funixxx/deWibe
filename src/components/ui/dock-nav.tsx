import profile from "../../profile.png"
import trophy from "../../achievements.png"
import equalizer from "../../equalizer.svg?inline"
import logo from "../../deWibe.png"
import mark from "../../cubes.png"
// Dock Nav by @soralabs, adapted to the player's React tabs.
import {motion,useReducedMotion} from 'framer-motion'
import {tick} from '../../haptics'
import {useRef,useState,useLayoutEffect} from 'react'
const icons:Record<string,string>={profile,achievements:trophy,music:logo,equalizer,settings:mark}
// The rail owns the tile transform. Only move artwork within its clipped bounds.
const gestures:Record<string,{origin:string;pose:(v:number)=>string}>={
 profile:{origin:'50% 32%',pose:v=>`translateY(${-2*v}%) rotate(${-12*v}deg)`},
 achievements:{origin:'13% 86%',pose:v=>`translate(${6*v}%,${-4*v}%) rotate(${-12*v}deg)`},
 music:{origin:'50% 55%',pose:v=>`scale(${1-.06*v},${1+.11*v}) rotate(${-4*v}deg)`},
 equalizer:{origin:'50% 100%',pose:v=>`scaleY(${1+.23*v})`},
 settings:{origin:'80% 80%',pose:v=>`translate(${-11*v}%,${-11*v}%) rotate(${35*v}deg)`}
}
function animateGlyph(tile:Element,id:string){
 const symbol=tile.querySelector<HTMLImageElement>('.glyph')
 if(!symbol?.animate)return
 const {origin,pose}=gestures[id]
 const active=symbol.getAnimations().find(a=>a.id==='glyph')
 if(active)return
 symbol.style.transformOrigin=origin
 // One continuous pulse, with zero velocity at both ends.
 const frames=Array.from({length:41},(_,i)=>{
   const t=i/40
   const v=Math.sin(Math.PI*t)**2*Math.sin(2*Math.PI*t+.92)*-1.1
   return {transform:pose(v)}
 })
 symbol.animate(frames,{duration:580,id:'glyph'})
}
type Props={onImport:()=>void,items:{id:string,label:string}[],value:string,onChange:(id:string)=>void}
// Keep the outer centres fixed. Share the remaining space between gaps.
function offsets(growth:number[]){
 const last=growth.length-1
 const gaps=growth.slice(1).map((w,i)=>(growth[i]+w)/2)
 const mean=gaps.reduce((a,b)=>a+b,0)/last
 let shift=0
 return growth.map((_,i)=>{
   if(i===0 || i===last)return 0
   shift+=gaps[i-1]-mean
   return shift
 })
}

// Continuous, critically damped tracking. All tiles share one clock so
// neither the last pointer event nor release restarts an individual tween.
function useRailMotion(target:number|null,active:number,count:number,reduced:boolean){
 const rail=useRef<HTMLUListElement>(null)
 const state=useRef<number[][]>([])
 const clock=useRef(0)
 useLayoutEffect(()=>{
   const tiles=rail.current!.querySelectorAll<HTMLElement>('.tile')
   const weights=Array.from({length:count},(_,i)=>target===null?0:Math.exp(-1.65*(i-target)**2))
   const growth=weights.map((w,i)=>target===null?(i===active ? .075 : 0):.34*w)
   const shifts=target===null?weights:offsets(growth)
   const goals=growth.map((w,i)=>[shifts[i],target===null?(i===active ? .09 : 0):.36*weights[i],w])
   const cur=state.current
   let frame=0
   function step(now:number){
     const dt=Math.max(0,Math.min(.05,(now-(clock.current||now))/1000))
     clock.current=now
     const rate=target===null?17:34
     const decay=Math.exp(-rate*dt)
     let moving=false
     tiles.forEach((tile,i)=>{
       const goal=goals[i]
       const v=cur[i]??=[...goal,0,0,0]
       for(let j=0;j<3;j++){
         const delta=v[j]-goal[j],speed=v[j+3]
         const c=speed+rate*delta
         if(reduced || Math.abs(delta)+Math.abs(speed)/rate<.0002){
           v[j]=goal[j];v[j+3]=0
         }else{
           v[j]=goal[j]+(delta+c*dt)*decay
           v[j+3]=(speed-c*dt*rate)*decay
           moving=true
         }
       }
       tile.style.transform='translate3d('+v[0]*100+'%,'+(-v[1]*100)+'%,0) scale('+(1+v[2])+')'
     })
     if(moving)frame=requestAnimationFrame(step)
     else clock.current=0
   }
   step(performance.now())
   return ()=>cancelAnimationFrame(frame)
 },[target,active,count,reduced])
 return rail
}
export default function DockNav({items,value,onChange,onImport}:Props){
 const [hover,setHover]=useState<number|null>(null)
 const [focus,setFocus]=useState<number|null>(null)
 const [finger,setFinger]=useState<number|null>(null)
 const gesture=useRef<{id:number,index:number,started:number,stationary:boolean,left:number,step:number,top:number,bottom:number}|null>(null)
 const reduced=useReducedMotion()
 function track(e:React.PointerEvent<HTMLUListElement>){
  const g=gesture.current
  if(!g||g.id!==e.pointerId)return
  const x=(e.clientX-g.left)/g.step
  const outside=x<-.35||x>items.length+.35||e.clientY<g.top-70||e.clientY>g.bottom+40
  const pos=Math.min(items.length-1,Math.max(0,x-.5))
  const next=outside?-1:Math.round(pos)
  if(next!==g.index&&next>=0)tick()
  if(g.index!==-1 && g.index!==next)g.stationary=false
  g.index=next
  setFinger(outside?null:pos)
 }
 function reset(e:React.PointerEvent){
  if(e.pointerId!==gesture.current?.id)return
  gesture.current=null
  setFinger(null)
 }
 const lastTouch=useRef(-Infinity)
 const target=finger??hover??focus
 const railRef=useRailMotion(target,items.findIndex(item=>item.id===value),items.length,!!reduced)
 function activate(index:number){
   const id=items[index].id
   const tile=railRef.current?.children[index]
   if(tile&&!reduced)animateGlyph(tile,id)
   onChange(id)
 }
 const spring=reduced?{duration:0}:{type:'spring' as const,stiffness:finger===null?410:850,damping:finger===null?30:40,mass:.65}
 return <nav className="dock" aria-label="Разделы">
  <ul ref={railRef} className="rail"
    onPointerDown={e=>{
     if(e.pointerType==='mouse'||!e.isPrimary||e.button!==0||gesture.current)return
     const rail=e.currentTarget
     const first=rail.children[0].getBoundingClientRect()
     rail.setPointerCapture(e.pointerId)
     gesture.current={id:e.pointerId,index:-1,started:e.timeStamp,stationary:true,left:first.left,step:first.width,top:first.top,bottom:first.bottom}
     setHover(null);setFocus(null);track(e)
    }}
    onPointerMove={track}
    onPointerCancel={reset} onLostPointerCapture={reset}
    onPointerUp={e=>{
     const g=gesture.current
     if(!g||g.id!==e.pointerId)return
     lastTouch.current=e.timeStamp
     track(e);reset(e)
     if(g.index>=0){
       const id=items[g.index].id
       activate(g.index)
       if(id==='music'&&g.stationary&&e.timeStamp-g.started>=500)onImport()
     }
    }} onPointerLeave={()=>setHover(null)}>
   {items.map(({label,id},i)=>{
    const selected=id===value
    return <li key={id} style={{width:'1em'}}
      onPointerEnter={e=>{if(e.pointerType==='mouse')setHover(i)}}>
     <button aria-pressed={selected} aria-label={label} title={id==='music'?'Удерживай для добавления музыки':undefined}
      onContextMenu={e=>e.preventDefault()}
      onClick={e=>{
        if(e.detail && (e.timeStamp-lastTouch.current<400 && (e.nativeEvent as PointerEvent).pointerType!=="mouse"))return
        activate(i)
        if(id==='music'&&e.detail===0)onImport()
      }}
      onFocus={e=>{if(e.currentTarget.matches(':focus-visible'))setFocus(i)}} onBlur={()=>setFocus(null)}>
      <span className="tile brand"><span className="glyph-window">
       {id==='profile'&&<img className="shoulders" alt="" draggable={false} src={profile}/>}
       <img className={'glyph '+id+'-glyph'} alt="" draggable={false} src={icons[id]}/>
      </span></span>
     </button>
     <motion.span aria-hidden className="tip" initial={false} transition={spring}
      animate={{opacity:i===target?1:0,y:i===target?'-130%':'-75%'}}>{label}</motion.span>
    </li>
   })}
  </ul>
 </nav>
}
