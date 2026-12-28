import {useLayoutEffect,useEffect,useRef,useState} from 'react'
import {LockKeyhole,ArrowDown,Check} from 'lucide-react'
import {drawCone,drawStar} from './cone'
import {identity} from './library'
import './achievements.css'

const key='deWibe.listens.v1'
const prizes=[
 {name:'конус',title:'Прослушать одну песню 100 раз',draw:drawCone},
 {name:'моргенштерн',title:'Коллекционер',draw:drawStar}
]
const collectorKey='deWibe.collector.v1'
export function useCollector(count:number,guest:boolean,inform:(s:string)=>void){
 const [earned,setEarned]=useState(()=>{
   try{return localStorage.getItem(collectorKey)==='1'}catch{return false}
 })
 useEffect(()=>{
   if(guest||earned||count<100)return
   setEarned(true)
   try{localStorage.setItem(collectorKey,'1')}catch{ /* Session only */ }
   inform('Ачивка получена! Коллекционер')
 },[count,guest,earned])
 return guest?0:earned?100:Math.min(count,100)
}
type Counts=Record<string,number>
function load():Counts{
 try{return JSON.parse(localStorage.getItem(key)||'{}')||{}}catch{return {}}
}
export function useListens(){
 const [counts,set]=useState(load)
 function record(file:File,audio?:HTMLAudioElement){
   if(audio){
   const d=audio.duration
   if(!Number.isFinite(d)||!d)return false
   let length=0
   for(let i=0;i<audio.played.length;i++)length+=audio.played.end(i)-audio.played.start(i)
   if(length<d-Math.min(.25,d*.02))return false
   }
   const counts=load()
   const id=identity(file),next=(counts[id]||0)+1
   const data={...counts,[id]:next}
   set(data)
   try{localStorage.setItem(key,JSON.stringify(data))}catch{ /* Session only */ }
   return next===100 && !Object.values(counts).some(v=>v>=100)
 }
 return {record,total:Object.values(counts).reduce((a,b)=>a+b,0),best:Object.values(counts).reduce((a,b)=>Math.max(a,b),0)}
}

const poses=[[-.48,.26],[-Math.PI/4,Math.asin(1/Math.sqrt(3))]]
export default function Achievements({best,collected,focus,back}:{best:number;collected:number;focus:number;back:()=>void}){
 const [selected,select]=useState(focus)
 const [inspect,open]=useState(false)
 const [position,setPosition]=useState(focus)
 const rail=useRef({x:focus,goal:focus,velocity:0,frame:0})
 function glide(goal:number){
   const r=rail.current
   r.goal=goal
   if(r.frame)return
   let last=performance.now()
   function advance(now:number){
     const dt=Math.max(0,Math.min(.05,(now-last)/1000))
     last=now
     const rate=start.current?42:19
     const delta=r.x-r.goal,k=r.velocity+rate*delta,decay=Math.exp(-rate*dt)
     r.x=r.goal+(delta+k*dt)*decay
     r.velocity=(r.velocity-rate*k*dt)*decay
     if((Math.abs(r.x-r.goal)<.0005&&Math.abs(r.velocity)<.01)||matchMedia('(prefers-reduced-motion: reduce)').matches){
       r.x=r.goal;r.velocity=0;r.frame=0
     }else r.frame=requestAnimationFrame(advance)
     setPosition(r.x)
   }
   r.frame=requestAnimationFrame(advance)
 }
 useLayoutEffect(()=>()=>cancelAnimationFrame(rail.current.frame),[])
 const models=useRef<(HTMLCanvasElement|null)[]>([])
 const prize=prizes[selected]
 const initial=poses[selected]
 const angles=useRef(poses.map(current=>({current})))
 const angle=angles.current[selected]
 const target=useRef(poses[focus])
 const restore=useRef(false)
 useLayoutEffect(()=>{
   models.current.forEach((canvas,i)=>{
     if(canvas)prizes[i].draw(canvas,poses[i][0],poses[i][1])
   })
 },[])
 const stage=useRef<HTMLDivElement>(null)
 const start=useRef<{x:number;y:number;id:number;time:number}|null>(null)
 const moved=useRef(false)
 const frame=useRef(0)
 function turn(x:number,y:number){
   target.current=[x,y]
   if(frame.current)return
   let last=performance.now()
   function follow(now:number){
     const weight=1-Math.exp(-Math.max(0,now-last)/36)
     last=now
     const [a,b]=angle.current,[u,v]=target.current
     const done=Math.hypot(u-a,v-b)<.001
     angle.current=done?target.current:[a+(u-a)*weight,b+(v-b)*weight]
     const canvas=models.current[selected]
     if(canvas)prize.draw(canvas,angle.current[0],angle.current[1])
     frame.current=done?0:requestAnimationFrame(follow)
   }
   frame.current=requestAnimationFrame(follow)
 }
 function close(){
   start.current=null
   restore.current=true
   open(false)
 }
 function choose(index:number){
   const next=Math.max(-1,Math.min(prizes.length,index))
   select(next)
   glide(next)
 }
 function step(dir:number){choose(selected+dir)}
 useLayoutEffect(()=>{
   function stop(){cancelAnimationFrame(frame.current);frame.current=0}
   const canvas=models.current[selected]
   if(inspect||!prize||!canvas)return stop
   const motion=matchMedia('(prefers-reduced-motion: reduce)')
   const from=angle.current
   const delta=(restore.current?initial:from).map((target,i)=>Math.atan2(Math.sin(target-from[i]),Math.cos(target-from[i])))
   let elapsed=restore.current?0:520,previous=0
   restore.current=false
   function spin(now:number){
     if(!canvas)return
     if(previous&&!start.current)elapsed+=Math.min(64,now-previous)
     previous=now
     // Restore the viewing angle along the shortest arc, then coast at one turn per 10s.
     if(!start.current){
       const t=Math.min(1,elapsed/520)
       const ease=t*t*(3-2*t)
       const yaw=Math.max(0,elapsed-520)/1000
       angle.current=[from[0]+delta[0]*ease+(yaw-.32*(1-Math.exp(-yaw/.32)))*Math.PI/5,
                      from[1]+delta[1]*ease]
       prize.draw(canvas,angle.current[0],angle.current[1])

     }
     frame.current=requestAnimationFrame(spin)
   }
   function sync(){
     stop()
     previous=0
     if(document.hidden)return
     if(motion.matches){
       angle.current=initial
       prize.draw(canvas!,initial[0],initial[1])
       elapsed=520
     }else frame.current=requestAnimationFrame(spin)
   }
   sync()
   document.addEventListener('visibilitychange',sync)
   motion.addEventListener('change',sync)
   return ()=>{
     stop()
     document.removeEventListener('visibilitychange',sync)
     motion.removeEventListener('change',sync)
   }
 },[inspect,selected])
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
    if(inspect)turn(target.current[0]+x*.24,target.current[1]+y*.20)
    else if(x)step(x)
   }
   el.addEventListener('wheel',wheel,{passive:false})
   window.addEventListener('keydown',keyDown)
   return ()=>{el.removeEventListener('wheel',wheel);window.removeEventListener('keydown',keyDown)}
 },[inspect,back,selected])
 const amount=selected===1?collected:Math.min(100,best)
 return <section className={'awards'+(inspect?' inspecting':'')} aria-label="Достижения">
   <div ref={stage} className="gallery" role="region" aria-label="Карусель достижений"
    onPointerDown={e=>{
      if(!e.isPrimary||e.button!==0)return
      moved.current=false
      start.current={x:e.clientX,y:e.clientY,id:e.pointerId,time:e.timeStamp}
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
       turn(target.current[0]+x*.012,target.current[1]+y*.012)
       s.x=e.clientX;s.y=e.clientY
      }else glide(selected-Math.min(1,Math.max(-1,x/Math.min(300,window.innerWidth*.46))))
    }}
    onPointerUp={e=>{
      const s=start.current
      if(!s||s.id!==e.pointerId)return
      const dx=e.clientX-s.x
      if(!inspect&&Math.abs(dx)>Math.min(56,window.innerWidth*.13))step(dx<0?1:-1)
      else if(!inspect)glide(selected)
      start.current=null
    }}
    onPointerCancel={()=>{start.current=null;glide(selected)}}
   >
    {[-1,0,1,2].map(i=>{
      const item=prizes[i]
      const off=i-position, distance=Math.abs(off)
      const center=i===selected
      return <button key={i} className={'prize'+(!item?' locked':'')} disabled={inspect&&!center} aria-hidden={(inspect&&!center)||distance>=1.5}
        aria-current={center?'true':undefined}
        aria-label={!item?'Будущая ачивка '+(i>0?'справа':'слева'):inspect?'Вращать '+item.name+' стрелками или перетаскиванием':center?'Рассмотреть '+item.name:item.title}
        style={{transform:`translate3d(calc(var(--spread) * ${off}),0,0) scale(${1-Math.min(distance,1)*.43})`,
          opacity:Math.max(0,1-distance*(item ? .54 : .74))*Math.min(1,Math.max(0,3-2*distance)),zIndex:distance<.5?2:1,visibility:distance>=1.5?'hidden':'visible'}}
        onClick={e=>{
          if(moved.current&&e.detail)return
          if(!center)choose(i)
          else if(item&&!inspect){cancelAnimationFrame(frame.current);frame.current=0;target.current=angle.current;open(true)}
        }}>
        {!item?<LockKeyhole strokeWidth={1.4}/>:<canvas width="168" height="168" ref={el=>{models.current[i]=el}}/>}
      </button>
    })}
   </div>
   <div className="award-copy" aria-live="polite">
    {inspect?<button className="leave" aria-label="К ачивкам" onClick={close}><ArrowDown size={22} strokeWidth={2.3}/></button>:<>
      <div className="award-title">
      <h2>{prize?.title??'Скоро'}</h2>
      </div>
      {selected===1&&<span className="collector-goal">Собрать 100 треков в библиотеке</span>}
      {prize&&<div className="meter"><progress value={amount} max={100} aria-label={selected===1?"Треков в коллекции":"Лучший результат"}/>{amount===100?<><Check size={16}/>Получено</>:amount+' / 100'}</div>}
    </>}
   </div>
 </section>
}
