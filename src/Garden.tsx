import {memo,useEffect,useState} from 'react'
import {Check} from 'lucide-react'
import './garden.css'

const key='deWibe.garden'
const landscapeKey='deWibe.landscape'
type Landscape='glass'|'summer'|'garden'
const names={auto:'Авто',day:'День',gold:'Закат',dusk:'Сумерки',night:'Ночь',plain:'Серый'}
type Theme=keyof typeof names
function light():Exclude<Theme,'auto'|'plain'>{
 const h=new Date().getHours()
 return h<6||h>=22?'night':h<8||h>=20?'dusk':h>=17?'gold':'day'
}
export function useGarden(){
 const [theme,choose]=useState<Theme>(()=>{
   try{const id=localStorage.getItem(key);if(id&&Object.hasOwn(names,id))return id as Theme}catch{}
   return 'day'
 })
 const [landscape,setLandscape]=useState<Landscape>(()=>{
   try{const saved=localStorage.getItem(landscapeKey);if(saved==='summer'||saved==='garden')return saved}catch{}
   return 'glass'
 })
 useEffect(()=>{
   try{localStorage.setItem(landscapeKey,landscape)}catch{}
 },[landscape])
 const [period,setPeriod]=useState(light)
 useEffect(()=>{
   if(theme!=='auto')return
   const update=()=>setPeriod(light())
   update()
   const timer=setInterval(update,60000)
   document.addEventListener('visibilitychange',update)
   return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',update)}
 },[theme])
 const scene=theme==='auto'?period:theme
 useEffect(()=>{
   try{localStorage.setItem(key,theme)}catch{}
   const meta=document.querySelector('meta[name=theme-color]')
   const color=landscape==='glass'&&scene!=='plain'?(scene==='night'?'#102951':'#e7f4ff'):landscape==='summer'&&scene==='day'?'#99c7e9':{day:'#adcfee',gold:'#cfdae5',dusk:'#bcb6db',night:'#16172b',plain:'#f4f4f5'}[scene]
   meta?.setAttribute('content',color)
   return ()=>meta?.setAttribute('content','#f4f4f5')
 },[theme,scene,landscape])
 return {scene,theme,choose,landscape,setLandscape}
}
export type GardenState=ReturnType<typeof useGarden>
export function GardenPicker({theme,scene,choose,landscape,setLandscape}:GardenState){
 function pick(id:Landscape){
   setLandscape(id)
   if(theme==='plain')choose(id==='glass'?'day':'auto')
 }
 return <><h3>Фон</h3>
 <div className="garden-picker landscapes" role="group" aria-label="Пейзаж">
  <button aria-pressed={theme!=='plain'&&landscape==='glass'} onClick={()=>pick('glass')}>Стекло</button>
  <button aria-pressed={theme!=='plain'&&landscape==='summer'} onClick={()=>pick('summer')}>Японское лето</button>
  <button aria-pressed={theme!=='plain'&&landscape==='garden'} onClick={()=>pick('garden')}>Сад</button>
 </div>
 <div className="garden-picker" role="group" aria-label="Фон плеера">
 {(Object.keys(names) as Theme[]).map(id=>
   <button key={id} onClick={()=>choose(id)} aria-pressed={theme===id}>
     <span data-scene={id==='auto'?scene:id}>{theme===id&&<Check size={17}/>}</span>{names[id]}
   </button>)}
 </div></>
}

// Two meadow edges, with smaller, softer clusters near the horizon.
const plants=[
 // sprite, centre (%), bottom (%), height (%), lean, focus plane
 [1,21,-1,18,6,'far'],[0,77,-2,20,-7,'far'],
 [0,32,-5,17,5,'far'],[1,65,-5,17,-6,'far'],
 [1,5,-3,25,5,'middle'],[0,95,-3,24,-4,'middle'],
 [0,5,-7,34,-3,'near'],[1,100,-8,36,5,'near']
] as const
const grasses=Array.from({length:5},(_,row)=>
 Array.from({length:36},(_,i)=>{
   const x=(i*79+row*23)%440-20,y=18+(i*47+row*21)%119,dx=24*Math.sin(i*4+row)
   return <path key={i} opacity={.3+.6*(i%7)/7} d={`M${x} 153 Q${x+dx} ${y+10} ${x+dx*2} ${y} Q${x+dx+5} ${y+20} ${x+2} 153`}/>
 }))
const stars=Array.from({length:110},(_,i)=>
 <circle key={i} cx={(i*137.1)%400} cy={(i*73.9+i*i*3.1)%600} r={i%9===0?1.12:.64} opacity={.35+.6*(i%7)/7}/>)
function SummerSky(){
 return <>
   <div className="summer-view"/>
   <div className="summer-light"/>
   <div className="summer-clouds"/>
   <div className="evening">
    <svg className="stars" viewBox="0 0 400 650" preserveAspectRatio="none" fill="white">{stars}</svg>
    <div className="moon"/>
    {[0,1].map(i=><div key={i} className="tower"><i/></div>)}
   </div>
   <div className="flight">
    <div className="jet">
      <svg viewBox="0 0 28 24" fill="currentColor">
       <path d="M27 12Q26 10 23 10L17 10 9 1H6L10 10 4 11 1 7H0L1 12 0 17H1L4 13 10 14 6 23H9L17 14 23 14Q26 14 27 12Z"/>
      </svg>
    </div>
   </div>
 </>
}
export const Garden=memo(function Garden({scene,playing,landscape}:{scene:GardenState['scene'],playing:boolean,landscape:Landscape}){
 if(scene==='plain')return null
 return <div className="garden" data-landscape={landscape} data-scene={scene} data-playing={playing} aria-hidden="true">
   {landscape==='glass'?<div className="ice-view"><i/><i/><i/><i/></div>:landscape==='summer'?<SummerSky/>:<>
   <div className="hills"/>
   <div className="sunlight"/>
   <div className="flowers">
     {plants.map(([kind,x,bottom,height,lean,plane],i)=>
       <div key={i} className={'wildflower '+plane} style={{
         left:x+'%',bottom:bottom+'%',height:height+'%',transform:'translateX(-50%) rotate('+lean+'deg)'
       }}>
         <div style={{backgroundPosition:kind*100+'% center',animationDuration:6+i%4*.83+'s',animationDelay:-x*.019-i*.074+'s'}}/>
       </div>)}
   </div>
   {grasses.map((row,i)=><svg key={i} className="meadow" viewBox="0 0 400 150" preserveAspectRatio="none"
     style={{height:8+i*1.6+'%',animationDelay:-i*.61+'s',animationDuration:5+i*.38+'s'}}>{row}</svg>)}
   </>}
 </div>
})
