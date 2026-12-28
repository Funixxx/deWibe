import {ios,native,nativeAudio} from './ios'
import {Transfer} from './Transfer'
import {GardenPicker,type GardenState} from './Garden'
import PlaylistLinks from './PlaylistLinks'
import {useEffect,useRef,useState,type PointerEvent,type RefObject} from 'react'
import {Play,Pause,RotateCcw,AudioLines,BrickWall,CassetteTape,RadioTower,LibraryBig,ChevronRight,LogOut,UserRound,FolderPlus,ArrowLeft} from 'lucide-react'
import {makeMixer,neutral,readMix,mixKey,type Mix,type Scene} from './sound'
import {tick} from './haptics'
import './mix.css'

const bands=['Низкие','Средние','Высокие']
const modes=[
 ['clean','Чистый',AudioLines,'Только эквалайзер, без эффектов'],
 ['hall','Концерт',RadioTower,'Большой зал с долгим эхом'],
 ['wall','За стеной',BrickWall,'Глухой звук из соседней комнаты'],
 ['tape','Кассета',CassetteTape,'Мягкое искажение и лёгкое плавание ленты']
] as const
type Account={guest:boolean,change:(guest:boolean)=>void}
type SettingsProps=Account & {garden:GardenState,open:()=>void,launch:(id:string)=>void}
type Props=SettingsProps & {playing:boolean,radio:boolean,audition:()=>void,unlock:RefObject<(()=>void)|null>,tab:string,title:string,audio:RefObject<HTMLAudioElement|null>}

function Settings({garden,guest,change,open,launch}:SettingsProps){
 const [page,show]=useState<'main'|'service'|'exit'>('main')
 if(page!=='main')return <>
  <button className="mix-back" onClick={()=>show('main')}><ArrowLeft size={18}/>Настройки</button>
  {page==='service'?<>
   <h2>Медиатека</h2>
   {guest?<p>Для доступа к сохранённым ссылкам вернись в профиль.</p>:<PlaylistLinks launch={launch}/>}
   <button className="mix-row" onClick={open}><FolderPlus/>Добавить файлы<ChevronRight/></button>
  </>:<>
   <h2>Выйти из профиля?</h2>
   <p>На этом устройстве включится гостевой режим. Чат и профиль скроются. Музыка и плейлисты останутся на устройстве.</p>
   <button className="mix-row danger" onClick={()=>{change(true);show('main')}}><LogOut/>Выйти</button>
   <button className="mix-row" onClick={()=>show('main')}>Отмена</button>
  </>}
 </>
 return <>
  <div className="mix-heading"><h2>Настройки</h2><small>Бета</small></div>
  <GardenPicker {...garden}/>
  {ios&&<button className="mix-row" onClick={()=>native.login().then(()=>{change(false);window.dispatchEvent(new Event('focus'))}).catch(()=>alert('Не удалось подтвердить вход на сервер deWibe'))}><UserRound/>Войти на сервер deWibe<ChevronRight/></button>}
  {ios&&<button className="mix-row" onClick={()=>{
    if(!confirm('Переключить движок и перезапустить плеер? Для фонового режима выбери нативный звук. Для эффектов на онлайн-треках доступен Web Audio.'))return
    localStorage.setItem('deWibe.webAudio',nativeAudio?'1':'0')
    location.reload()
  }}><AudioLines/>{nativeAudio?'Звук iOS · фоновый режим':'Web Audio · эффекты онлайн'}<ChevronRight/></button>}
  <Transfer/>
  <h3>Музыка</h3>
  <button className="mix-row" onClick={()=>show('service')}><LibraryBig/>Подключить медиатеку<ChevronRight/></button>
  <button className="mix-row" onClick={open}><FolderPlus/>Добавить файлы<ChevronRight/></button>
  <h3>{guest?'Гостевой режим':'Профиль'}</h3>
  {guest?<button className="mix-row" onClick={()=>change(false)}><UserRound/>Вернуться в профиль</button>:
   <button className="mix-row danger" onClick={()=>show('exit')}><LogOut/>Выйти из профиля</button>}
 </>
}

function Wave({band}:{band:number}){
 return <svg width="48" height="22" viewBox="0 0 48 22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
 {Array.from({length:12},(_,i)=>{
  const h=2+7*Math.pow(Math.sin((i+.5)*(band+1)*Math.PI/12),2)
  return <path key={i} d={`M${2+i*4} ${11-h}v${2*h}`}/>
 })}
 </svg>
}

export default function DockPanel({tab,title,audio,playing,radio,audition,unlock,...settings}:Props){
 const chain=useRef<ReturnType<typeof makeMixer>|null>(null)
 const [mix,setMix]=useState(readMix)
 const [error,setError]=useState(false)
 const latest=useRef(mix)
 const pending=useRef(0)
 const changed=mix.scene!=='clean'||mix.levels.some(Boolean)
 function apply(next:Mix){
  if(nativeAudio){void native.configure(next).then(()=>setError(false),()=>setError(true));return}
  const el=audio.current
  if(!el)return
  try{
   const mixer=chain.current??=makeMixer(el)
   mixer.apply(next)
   setError(false)
   if(mixer.ctx.state!=='running')void mixer.ctx.resume().catch(()=>setError(true))
  }catch{setError(true)}
 }
 function save(){
  clearTimeout(pending.current)
  pending.current=0
  try{localStorage.setItem(mixKey,JSON.stringify(latest.current))}catch{}
 }
 useEffect(()=>{
  const el=audio.current
  function restore(){
   const value=latest.current
   if(chain.current||value.scene!=='clean'||value.levels.some(Boolean))apply(value)
  }
  function resume(){
   if(!el?.paused&&!document.hidden&&chain.current?.ctx.state!=='running')restore()
  }
  unlock.current=restore
  el?.addEventListener('playing',resume)
  document.addEventListener('visibilitychange',resume)
  window.addEventListener('pagehide',save)
  return ()=>{
   unlock.current=null
   el?.removeEventListener('playing',resume)
   document.removeEventListener('visibilitychange',resume)
   window.removeEventListener('pagehide',save)
   if(pending.current)save()
   void chain.current?.ctx.close()
  }
 },[audio,unlock])
 function adjust(next:Mix){
  latest.current=next
  apply(next)
  setMix(next)
  clearTimeout(pending.current)
  pending.current=window.setTimeout(save,180)
 }
 const drag=useRef<{id:number,left:number,width:number}|null>(null)
 function level(i:number,n:number){
  const current=latest.current
  if(n===current.levels[i])return
  adjust({...current,levels:current.levels.map((v,j)=>i===j?n:v)})
 }
 function slide(e:PointerEvent<HTMLInputElement>,i:number){
  const d=drag.current
  if(!d||d.id!==e.pointerId)return
  const n=Math.max(-12,Math.min(12,((e.clientX-d.left)/d.width-.5)*24))
  level(i,Math.abs(n)<.27?0:Math.round(n*10)/10)
 }
 function select(scene:Scene){tick();adjust({...mix,scene})}
 if(tab!=='equalizer'&&tab!=='settings'&&!(tab==='profile'&&settings.guest))return null
 return <section className={'mix-panel '+tab+'-panel'} key={tab} aria-label={title}>
 {tab==='settings'?<Settings {...settings}/>:tab==='profile'?<>
   <h2>Гостевой режим</h2><p>Вернись в локальный профиль, чтобы открыть плейлисты и чат.</p>
   <button className="mix-row" onClick={()=>settings.change(false)}><UserRound/>Вернуться в профиль</button>
 </>:<>
  <div className="mix-heading"><h2>{title}</h2>
   <button className="mix-reset listen" aria-label={playing?'Пауза':radio?'Слушать радиоWibe':'Слушать трек'} onClick={()=>{
    if(!playing)apply(latest.current)
    audition()
   }}>{playing?<Pause size={17} fill="currentColor"/>:<Play size={17} fill="currentColor"/>}</button>
   <button className="mix-reset" disabled={!changed} aria-label="Сбросить эквалайзер" onClick={()=>{tick();adjust(neutral)}}><RotateCcw size={19}/></button>
  </div>
  <div className="mix-bands">
   {bands.map((name,i)=>{
    const value=mix.levels[i]
    return <label className="mix-band" key={name}>
     <span className="mix-fill" style={{width:((value+12)/24*100)+'%'}}/>
     <strong>{name}</strong><Wave band={i}/>
     <span className="mix-value" aria-hidden="true">{value>0?'+':''}{value}<small>дБ</small></span>
     <input type="range" min="-12" max="12" step=".1" value={value} aria-label={name} aria-valuetext={value+' дБ'}
       onPointerDown={e=>{
        if(!e.isPrimary||e.button!==0)return
        e.preventDefault()
        const {left,width}=e.currentTarget.getBoundingClientRect()
        drag.current={id:e.pointerId,left,width}
        e.currentTarget.setPointerCapture(e.pointerId)
        slide(e,i)
       }}
       onPointerMove={e=>slide(e,i)}
       onPointerUp={e=>{slide(e,i);if(drag.current?.id===e.pointerId)drag.current=null}}
       onLostPointerCapture={e=>{if(drag.current?.id===e.pointerId)drag.current=null}}
       onChange={e=>{if(!drag.current)level(i,e.currentTarget.valueAsNumber)}}/>
    </label>
   })}
  </div>
  <h3>Звучание</h3>
  <div className="mix-scenes">
   {modes.map(([id,label,Icon])=><button key={id} aria-pressed={mix.scene===id} onClick={()=>select(id)}><Icon size={23} strokeWidth={1.7}/>{label}</button>)}
  </div>
  <p role="status">{error?'Обработка звука недоступна':modes.find(m=>m[0]===mix.scene)?.[3]}</p>
 </>}
 </section>
}
