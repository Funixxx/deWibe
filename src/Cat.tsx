import {useEffect,useState,useRef,type PointerEvent} from 'react'
import cat from './cat.png'
import {pressFeedback} from './feedback'
import {catShape} from './catShape'
const edge='data:image/svg+xml,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet" viewBox="0 0 1448 1086">${catShape}</svg>`)
const startledFace='data:image/svg+xml,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1448 1086">
  <defs><radialGradient id="shade"><stop offset=".76" stop-color="#0d0d0e"/><stop offset="1" stop-color="#0d0d0e" stop-opacity="0"/></radialGradient></defs>
  ${[556,892].map(x=>`<g transform="translate(${x} 592)">
    <ellipse rx="159" ry="138" fill="url(#shade)"/>
    <ellipse rx="68" ry="104" fill="white"/>
  </g>`).join('')}
</svg>`)
export default function Cat({launching,speak,impatient,busy,welcome}:{launching:boolean,welcome:boolean,busy:boolean,speak:(woke:boolean)=>void,impatient:boolean}){
  const [asleep,sleep]=useState(false)
  const [startled,startle]=useState(false)
  useEffect(()=>{
    if(!startled)return
    const timeout=window.setTimeout(()=>startle(false),1850)
    return ()=>clearTimeout(timeout)
  },[startled])
  const mouth=useRef<SVGPathElement>(null)
  const speech=useRef(0)
  useEffect(()=>()=>cancelAnimationFrame(speech.current),[])
  function talk(){
    cancelAnimationFrame(speech.current)
    if(matchMedia('(prefers-reduced-motion: reduce)').matches)return
    const began=performance.now()
    const beats=[[0,190,.7],[195,220,1],[440,175,.6],[740,240,.9],[990,160,.55],[1160,210,.87],[1390,170,.63],[1680,210,1],[1910,205,.74],[2140,190,.52],[2360,290,.94]]
    function syllable(now:number){
      const shape=mouth.current
      if(!shape)return
      const t=now-began
      const beat=beats.find(([start,duration])=>t>=start&&t<start+duration)
      const open=beat?Math.sin((t-beat[0])/beat[1]*Math.PI)**2*beat[2]:0
      shape.setAttribute('d',`M686 744 Q723 648 761 744 Q723 ${648+200*open} 686 744Z`)
      shape.style.opacity=open>0?'1':'0'
      if(t<2650)speech.current=requestAnimationFrame(syllable)
    }
    speech.current=requestAnimationFrame(syllable)
  }
  useEffect(()=>{if(welcome)talk()},[welcome])
  const button=useRef<HTMLButtonElement>(null)
  const shadow=useRef<SVGSVGElement>(null)
  useEffect(()=>{
    if(!impatient)return
    talk()
    if(matchMedia('(prefers-reduced-motion: reduce)').matches)return
    const shake=button.current?.animate?.([
      {transform:'none'},
      {transform:'translate(-3px,-2px) rotate(-8deg)',offset:.18},
      {transform:'translate(3px,0) rotate(7deg)',offset:.38},
      {transform:'translate(-2px,0) rotate(-4deg)',offset:.55},
      {transform:'translateY(-3px) rotate(4deg)',offset:.78},
      {transform:'none'}
    ],{duration:940,easing:'ease-in-out'})
    return ()=>shake?.cancel()
  },[impatient])
  const target=useRef([0,0,0,0])
  const wake=useRef(()=>{})
  useEffect(()=>{
    const el=button.current!
    const reduced=matchMedia('(prefers-reduced-motion: reduce)')
    const pos=[0,0,0,0], velocity=[0,0,0,0]
    let frame=0,last=0
    function step(now:number){
      const dt=Math.min(.032,(now-last)/1000)
      last=now
      let moving=false
      for(let i=0;i<4;i++){
        const d=target.current[i]-pos[i]
        const gentle=target.current[3] || pos[3]>.05
        velocity[i]+=(gentle ? d*125-velocity[i]*19 : d*330-velocity[i]*23)*dt
        pos[i]+=velocity[i]*dt
        if(Math.abs(d)+Math.abs(velocity[i])>.001)moving=true
        else pos[i]=target.current[i]
      }
      const [x,y,z,idle]=pos
      const scale=el.clientHeight
      const css=el.style
      css.setProperty('--tilt',`translate(${x*idle*6}%,${y*idle*7}%) rotateZ(${x*idle*8}deg) translateZ(${-scale*z*.22}px) rotateX(${-y*17}deg) rotateY(${x*20}deg)`)
      css.setProperty('--shine',`radial-gradient(ellipse at ${28-x*40}% ${18-y*37}%,rgb(220 234 255 / ${Math.max(0,z*.2)}),transparent 54%)`)
      if(shadow.current)shadow.current.style.transform=`translate(${-x*3}px,${-scale*.05*z-y*2}px) scale(${1-.08*z})`
      frame=moving?requestAnimationFrame(step):0
    }
    wake.current=()=>{
      if(frame || reduced.matches)return
      last=performance.now()
      frame=requestAnimationFrame(step)
    }
    return ()=>cancelAnimationFrame(frame)
  },[])
  useEffect(()=>{
    const reduced=matchMedia('(prefers-reduced-motion: reduce)')
    const pointers=new Set<number>()
    let timer=0, side=Math.random()<.5?-1:1
    function look(x:number,y:number){
      target.current=[x,y,.42,1]
      wake.current()
    }
    function rest(){
      clearTimeout(timer)
      if(target.current[3])reset()
      if(busy || document.hidden || reduced.matches || pointers.size)return
      timer=window.setTimeout(()=>{
        look(side*.21,.65)
        timer=window.setTimeout(()=>{
          look(side*.83,.9)
          timer=window.setTimeout(()=>{
            side*=-1
            look(side*.72,.78)
            timer=window.setTimeout(rest,900+Math.random()*800)
          },1100+Math.random()*650)
        },400)
      },16500+Math.random()*9000)
    }
    let nap=0
    function postpone(){
      clearTimeout(nap)
      sleep(false)
      if(!busy && !document.hidden && !pointers.size){
        nap=window.setTimeout(()=>{
          clearTimeout(timer)
          reset()
          sleep(true)
        },30000)
      }
    }
    function activity(e:Event){
      if(button.current?.dataset.asleep==='true' && (e.type==='pointermove' || button.current.contains(e.target as Node)))return
      if(e instanceof window.PointerEvent){
        if(e.type==='pointerdown')pointers.add(e.pointerId)
        if(e.type==='pointerup'||e.type==='pointercancel')pointers.delete(e.pointerId)
      }
      if(document.hidden)pointers.clear()
      postpone()
      rest()
    }
    const events=['pointerdown','pointerup','pointercancel','pointermove','wheel','keydown','visibilitychange']
    for(const event of events)document.addEventListener(event,activity,{capture:true,passive:true})
    postpone()
    reduced.addEventListener('change',rest)
    rest()
    return ()=>{
      clearTimeout(timer)
      clearTimeout(nap)
      if(target.current[3])reset()
      for(const event of events)document.removeEventListener(event,activity,true)
      reduced.removeEventListener('change',rest)
    }
  },[busy])
  function point(e:PointerEvent<HTMLButtonElement>){
    if(asleep)return
    const box=e.currentTarget.getBoundingClientRect()
    const clamp=(v:number)=>Math.max(-1,Math.min(1,v))
    target.current=[clamp(2*(e.clientX-box.left)/box.width-1),clamp(2*(e.clientY-box.top)/box.height-1),e.buttons?1.32:1,0]
    wake.current()
  }
  function reset(){target.current=[0,0,0,0];wake.current()}
  const wokeOnDown=useRef(false)
  function greet(){
    startle(asleep)
    sleep(false)
    if(asleep && !matchMedia('(prefers-reduced-motion: reduce)').matches){
      const rest=button.current!.querySelector<HTMLElement>('.cat-rest')!
      const breath=rest.querySelector<HTMLElement>('.cat-breath')!
      // Sample both sleeping layers before React removes the sleeping styles.
      const base=getComputedStyle(rest).transform
      const pose=base==='none'?new DOMMatrix():new DOMMatrix(base)
      const bob=getComputedStyle(breath).transform
      if(bob!=='none')pose.multiplySelf(new DOMMatrix(bob))
      rest.animate([
        {transform:pose.toString(),easing:'cubic-bezier(.16,.76,.35,1)'},
        {transform:'translateY(-13%) rotate(-8deg) scale(1.08)',offset:.32,easing:'cubic-bezier(.42,0,.68,1)'},
        {transform:'translateY(1.5%) rotate(2deg) scale(.985)',offset:.72,easing:'cubic-bezier(.25,0,.35,1)'},
        {transform:'translateY(0) rotate(0deg) scale(1)'}
      ],{duration:650,id:'wake'})
    }
    speak(asleep)
    talk()
  }
  return <>
  <svg ref={shadow} className="cat-cast" viewBox="0 0 120 48" preserveAspectRatio="none" aria-hidden="true">
    <defs><radialGradient id="cat-shadow">
      <stop stopColor="#182239" stopOpacity=".14"/>
      <stop offset=".45" stopColor="#182239" stopOpacity=".055"/>
      <stop offset="1" stopColor="#182239" stopOpacity="0"/>
    </radialGradient></defs>
    <ellipse cx="60" cy="24" rx="49" ry="17" fill="url(#cat-shadow)"/>
  </svg>
  <button ref={button} className="companion" data-asleep={asleep} data-startled={startled} aria-label={asleep?'Разбудить кота':'Поговорить с котом'} onClick={e=>{
      if(!wokeOnDown.current || e.detail===0){
        if(!asleep && !startled)pressFeedback(e)
        greet()
      }
      wokeOnDown.current=false
    }}
    onPointerEnter={point} onPointerMove={point} onPointerDown={e=>{
      wokeOnDown.current=asleep
      if(asleep){e.preventDefault();greet()}
      else point(e)
    }}
    onPointerUp={e=>e.pointerType==='touch'?reset():point(e)}
    onPointerLeave={reset} onPointerCancel={reset} onBlur={reset}>
    <span className="cat-rest"><span className="cat-breath"><span className="cat-body">
      {Array.from({length:9},(_,i)=><span key={i} style={{maskImage:'url("'+edge+'")',transform:'translateZ(-'+(9-i)*.78+'px)',background:'rgb('+[12+i*2,13+i*2,16+i*2].join(',')+')'}}/>)}
      <img src={cat} alt="" draggable={false}/>
      <svg className="mouth" viewBox="0 0 1448 1086" aria-hidden="true">
        {(launching||asleep) && <g className="sleep-eyes">
          <defs><radialGradient id="lids"><stop offset=".64" stopColor="#0d0d0e"/><stop offset="1" stopColor="#0d0d0e" stopOpacity="0"/></radialGradient></defs>
          <ellipse cx="558" cy="605" rx="162" ry="127" fill="url(#lids)"/>
          <ellipse cx="890" cy="605" rx="162" ry="127" fill="url(#lids)"/>
          <path d="M491 605 Q556 655 621 605 M827 605 Q892 655 957 605" stroke="white" strokeWidth="27" strokeLinecap="round" fill="none"/>
        </g>}
        <path ref={mouth} fill="white" stroke="white" strokeWidth="26" strokeLinejoin="round" opacity="0"/>
      </svg>
      <img className="surprise-face" src={startledFace} alt="" draggable={false} data-visible={startled}/>
      <span className="cat-glint" style={{maskImage:'url("'+edge+'")'}}/>
    </span></span></span>
    {asleep && <i className="cat-snores" aria-hidden="true"><b>z</b><b>Z</b></i>}
  </button></>
}
