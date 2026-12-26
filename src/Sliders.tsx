import {useEffect,useState,type RefObject} from 'react'
type Props={audio:RefObject<HTMLAudioElement|null>}
function time(t:number){
  return Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')
}
export function Timeline({audio}:Props){
  const [pos,setPos]=useState(0)
  const [duration,setDuration]=useState(0)
  useEffect(()=>{
    const el=audio.current!
    const update=()=>{
      setDuration(Number.isFinite(el.duration)?el.duration:0)
      setPos(el.currentTime||0)
    }
    const events=['timeupdate','durationchange','emptied','loadedmetadata','seeking']
    events.forEach(e=>el.addEventListener(e,update))
    update()
    return ()=>events.forEach(e=>el.removeEventListener(e,update))
  },[audio])
  return <TimeRail pos={pos} duration={duration} seek={next=>{setPos(next);audio.current!.currentTime=next}}/>
}

export function TimeRail({pos,duration,seek}:{pos:number,duration:number,seek:(next:number)=>void}){
  return <div className="timeline">
    <span>{time(pos)}</span>
    <input type="range" aria-label="Перемотка" disabled={!duration} min={0} max={duration||1} step="0.1"
      aria-valuetext={time(pos)+' из '+time(duration)} value={pos}
      style={{backgroundSize:(duration?pos/duration*100:0)+'% 3px,100% 3px'}}
      onKeyDown={e=>{
        if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
          e.preventDefault()
          seek(Math.min(duration,Math.max(0,pos+(e.key==='ArrowRight'?5:-5))))
        }
      }}
      onChange={e=>seek(e.target.valueAsNumber)}/>
    <span>−{time(Math.max(0,Math.ceil(duration-pos)))}</span>
  </div>
}
