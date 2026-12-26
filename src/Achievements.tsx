import {useEffect,useRef,useState} from 'react'
import {LockKeyhole,ArrowDown,Check} from 'lucide-react'
import {drawCone} from './cone'
import {identity} from './library'
import './achievements.css'

const key='deWibe.listens.v1'
const title='Прослушать одну песню 100 раз'
type Counts=Record<string,number>
function load():Counts{
 try{return JSON.parse(localStorage.getItem(key)||'{}')||{}}catch{return {}}
}
export function useListens(){
 const [counts,set]=useState(load)
 function record(file:File,audio:HTMLAudioElement){
   const d=audio.duration
   if(!Number.isFinite(d)||!d)return false
   let length=0
   for(let i=0;i<audio.played.length;i++)length+=audio.played.end(i)-audio.played.start(i)
   if(length<d-Math.min(.25,d*.02))return false
   const id=identity(file),next=(counts[id]||0)+1
   const data={...counts,[id]:next}
   set(data)
   try{localStorage.setItem(key,JSON.stringify(data))}catch{ /* Session only */ }
   return next===100 && !Object.values(counts).some(v=>v>=100)
 }
 return {record,total:Object.values(counts).reduce((a,b)=>a+b,0),best:Object.values(counts).reduce((a,b)=>Math.max(a,b),0)}
}

const initial=[-.48,.26]
export default function Achievements({best,back}:{best:number;back:()=>void}){
 const [selected,select]=useState(0)
 const [inspect,open]=useState(false)
 const [drag,shift]=useState(0)
 const [held,hold]=useState(false)
 const canvas=useRef<HTMLCanvasElement>(null)
 const stage=useRef<HTMLDivElement>(null)
 const angle=useRef(initial)
 const start=useRef<{x:number;y:number;id:number;time:number}|null>(null)
 const moved=useRef(false)
 const frame=useRef(0)
 function turn(x:number,y:number){
   angle.current=[x,y]
   if(!frame.current)frame.current=requestAnimationFrame(()=>{
    frame.current=0
    if(canvas.current)drawCone(canvas.current,angle.current[0],angle.current[1])
   })
 }
 function close(){
   start.current=null
   hold(false)
   open(false)
   cancelAnimationFrame(frame.current)
   const from=angle.current
   const delta=initial.map((target,i)=>{
     const diff=target-from[i]
     return Math.atan2(Math.sin(diff),Math.cos(diff))
   })
   const since=performance.now()
   const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
   function settle(now:number){
     const t=reduced?1:Math.max(0,Math.min(1,(now-since)/520))
     const k=1-(1-t)**3*(1+3*t)
     angle.current=t===1?initial:from.map((value,i)=>value+k*delta[i])
     if(canvas.current)drawCone(canvas.current,angle.current[0],angle.current[1])
     frame.current=t<1?requestAnimationFrame(settle):0
   }
   frame.current=requestAnimationFrame(settle)
 }
 function step(dir:number){select(i=>Math.max(-1,Math.min(1,i+dir)))}
 useEffect(()=>{
   drawCone(canvas.current!,initial[0],initial[1])
   return ()=>{cancelAnimationFrame(frame.current);frame.current=0}
 },[])
 useEffect(()=>{
   const el=stage.current!
   let last=-Infinity,total=0
   function wheel(e:WheelEvent){
    if(inspect||e.ctrlKey)return
    e.preventDefault()
    const delta=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY
    if(e.timeStamp-last<250)return
    total+=delta*(e.deltaMode===1?20:1)
    if(Math.abs(total)>=24){step(Math.sign(total));last=e.timeStamp;total=0}
   }
   function keyDown(e:KeyboardEvent){
    if(e.altKey||e.metaKey||e.ctrlKey||e.defaultPrevented)return
    if(e.key==='Escape'){if(inspect)close();else back();return}
    const x=Number(e.key==='ArrowRight')-Number(e.key==='ArrowLeft')
    const y=Number(e.key==='ArrowDown')-Number(e.key==='ArrowUp')
    if(!x&&!y)return
    e.preventDefault()
    if(inspect)turn(angle.current[0]+x*.24,angle.current[1]+y*.20)
    else if(x)step(x)
   }
   el.addEventListener('wheel',wheel,{passive:false})
   window.addEventListener('keydown',keyDown)
   return ()=>{el.removeEventListener('wheel',wheel);window.removeEventListener('keydown',keyDown)}
 },[inspect,back])
 const amount=Math.min(100,best)
 return <section className={'awards'+(inspect?' inspecting':'')} aria-label="Достижения">
   <div ref={stage} className={'gallery'+(held?' held':'')} role="region" aria-label="Карусель достижений"
    onPointerDown={e=>{
      if(!e.isPrimary||e.button!==0)return
      moved.current=false
      start.current={x:e.clientX,y:e.clientY,id:e.pointerId,time:e.timeStamp}
      hold(true)
      const node=(e.target as Element).closest('button')||e.currentTarget
      node.setPointerCapture(e.pointerId)
    }}
    onPointerMove={e=>{
      const s=start.current
      if(!s||s.id!==e.pointerId)return
      const x=e.clientX-s.x,y=e.clientY-s.y
      if(!moved.current&&Math.hypot(x,y)<4)return
      moved.current=true
      if(inspect){
       turn(angle.current[0]+x*.012,angle.current[1]+y*.012)
       s.x=e.clientX;s.y=e.clientY
      }else shift(Math.min(1,Math.max(-1,x/Math.min(300,window.innerWidth*.46))))
    }}
    onPointerUp={e=>{
      const s=start.current
      if(!s||s.id!==e.pointerId)return
      const dx=e.clientX-s.x
      if(!inspect&&Math.abs(dx)>Math.min(56,window.innerWidth*.13))step(dx<0?1:-1)
      start.current=null;hold(false);shift(0)
    }}
    onPointerCancel={()=>{start.current=null;hold(false);shift(0)}}
   >
    {[-1,0,1].map(i=>{
      const off=i-selected+drag, distance=Math.abs(off)
      const center=i===selected
      return <button key={i} className={'prize'+(i?' locked':'')} disabled={inspect&&!!i}
        aria-current={center?'true':undefined}
        aria-label={i?'Будущая ачивка '+(i===1?'справа':'слева'):inspect?'Вращать конус стрелками или перетаскиванием':'Рассмотреть конус'}
        style={{transform:`translateX(calc(var(--spread) * ${off})) rotateY(${off*-40}deg) scale(${inspect&&i===0?1.32:1-Math.min(distance,1)*.43})`,
          opacity:inspect&&i?0:Math.max(0,1-distance*.74),zIndex:center?2:1,visibility:distance>1.5?'hidden':'visible'}}
        onClick={e=>{
          if(moved.current&&e.detail)return
          if(!center)select(i)
          else if(!i&&!inspect){cancelAnimationFrame(frame.current);frame.current=0;open(true)}
        }}>
        {i?<LockKeyhole strokeWidth={1.4}/>:<canvas width="168" height="168" ref={canvas}/>}
      </button>
    })}
   </div>
   <div className="award-copy" aria-live="polite">
    {inspect?<button className="leave" aria-label="К ачивкам" onClick={close}><ArrowDown size={22} strokeWidth={2.3}/></button>:<>
      <div className="award-title">
      <h2>{selected?'Скоро':title}</h2>
      </div>
      {!selected&&<div className="meter"><progress value={amount} max={100} aria-label="Лучший результат"/>{amount===100?<><Check size={16}/>Получено</>:amount+' / 100'}</div>}
    </>}
   </div>
 </section>
}
