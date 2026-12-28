import {listKey,localLists,readLocalLists} from './flowLists'
import PlaylistLinks from './PlaylistLinks'
import {useEffect,useRef,useState} from 'react'
import {ArrowLeft,ArrowUpRight,Disc3,CalendarDays,Camera,Check,ChevronRight,Headphones,Pencil,Play,Pause,Plus} from 'lucide-react'
import {drawCone,drawStar} from './cone'
import cat from './cat.png'
import GlassFolder from './components/ui/glass-folder-cards'
import './profile.css'

type Track={title:string,artist:string,art:string}
type List={name:string,keys:string[]}
import {initialPerson,loadPerson,savePerson,picture} from './profileStorage'
type Props={linkPage:boolean,launch:(id:string)=>void,activeIndex:number,tracks:Track[],ids:string[],best:number,total:number,collected:number,awards:(i:number)=>void,choose:(order:number[]|null,index:number)=>void}
const key='deWibe.profile.v1'
function read<T,>(name:string,fallback:T):T{
 try{return JSON.parse(localStorage.getItem(name)||'null')??fallback}catch{return fallback}
}
const year=new Date().getFullYear()
function Portrait({photo}:{photo:string}){
 return <span className="portrait"><img src={photo||cat} className={photo?'':'default-cat'} alt=""/></span>
}
function Thumbnail({draw}:{draw:typeof drawCone}){
 const ref=useRef<HTMLCanvasElement>(null)
 useEffect(()=>{if(ref.current)draw(ref.current,-.48,.26)},[draw])
 return <canvas width={168} height={168} ref={ref}/>
}
function amount(n:number,forms:string[]){
 return n.toLocaleString('ru-RU')+' '+forms[n%100>=11&&n%100<=14?2:n%10===1?0:n%10>=2&&n%10<=4?1:2]
}
type Playlist={name:string,art:string,order:number[]}
function PlaylistFolder({list,tracks,expanded=false,onOpen,onPlay}:{list:Playlist,tracks:Track[],expanded?:boolean,onOpen?:()=>void,onPlay?:(i:number)=>void}){
 const ref=useRef<HTMLDivElement>(null)
 const [width,size]=useState(expanded?220:140)
 useEffect(()=>{
  const el=ref.current!
  const observer=new ResizeObserver(([entry])=>size(entry.contentRect.width))
  observer.observe(el)
  return ()=>observer.disconnect()
 },[])
 const front=list.order.slice(0,3)
 return <div ref={ref} className={expanded?'pf-folder expanded':'pf-folder'}>
  <GlassFolder key={front.length} label={list.name} meta={amount(list.order.length,['трек','трека','треков'])}
   width={width} image={list.art} tone="dark" action="none" defaultOpen={expanded}
   files={front.map(i=>({name:tracks[i].title,image:tracks[i].art}))}
   onOpenChange={open=>{if(open)onOpen?.()}} onFileSelect={(_,i)=>onPlay?.(i)}/>
 </div>
}
export default function Profile({linkPage,launch,activeIndex,tracks,ids,best,total,collected,awards,choose}:Props){
 const [person,setPerson]=useState(initialPerson)
 const [draft,setDraft]=useState(person)
 const [page,show]=useState<'home'|'edit'|'list'|'create'|'youtube'>(linkPage?'youtube':'home')
 const [error,warn]=useState('')
 const [loading,wait]=useState(false)
 const [selected,select]=useState(0)
 const [name,rename]=useState('')
 const [keys,mark]=useState<string[]>([])
 const [saved,save]=useState<List[]>(readLocalLists)
 const panel=useRef<HTMLElement>(null)
 const lists=localLists(ids,saved).map(list=>({...list,art:tracks[list.order[0]]?.art||'/covers/wibe.jpg'}))
 const indexes=lists[0].order
 const active=lists[selected]
 function write(k:string,value:unknown){
  try{localStorage.setItem(k,JSON.stringify(value));return true}
  catch{warn('Не удалось сохранить данные на устройстве');return false}
 }
 useEffect(()=>{
  let alive=true
  if(!read(key,null))write(key,initialPerson())
  loadPerson().then(p=>{if(alive)setPerson(p)}).catch(()=>warn('Хранилище профиля недоступно'))
  return ()=>{alive=false}
 },[])
 async function upload(f:File|undefined,part:'photo'|'cover'){
  if(!f)return
  wait(true);warn('')
  try{const src=await picture(f);setDraft(old=>({...old,[part]:src}))}
  catch{warn('Не удалось открыть изображение')}finally{wait(false)}
 }
 useEffect(()=>{panel.current?.scrollTo(0,0)},[page])
 function go(next:typeof page){warn('');show(next)}
 function openList(i:number){select(i);go('list')}
 const rows=page==='create'?indexes:active.order
 return <section className="profile" ref={panel} aria-label="Профиль">
 {page==='youtube'?<>
  <div className="pf-heading pf-back"><button aria-label="К профилю" className="pf-icon" onClick={()=>go('home')}><ArrowLeft size={18}/></button><h3>Медиатека</h3></div>
  <PlaylistLinks launch={launch}/>
 </>:page==='home'?<>
  <div className="identity" data-cover={!!person.cover}>
   {person.cover&&<img className="profile-art" alt="" src={person.cover}/>}
   <Portrait photo={person.photo}/>
   <button className="pf-icon edit-person" aria-label="Изменить профиль" onClick={()=>{setDraft(person);go('edit')}}><Pencil size={15}/></button>
   <h2>{person.name}</h2>
   {person.bio&&<p>{person.bio}</p>}
   <div className="pf-stats">
    <span><CalendarDays/>С {person.year} года</span>
    <span><Headphones/>{amount(total,['прослушивание','прослушивания','прослушиваний'])}</span>
   </div>
  </div>
  <div className="pf-heading"><h3>Плейлисты</h3><button className="pf-icon" aria-label="Создать плейлист" onClick={()=>{rename('');mark([]);go('create')}}><Plus size={19}/></button></div>
  <button className="yt-shortcut" onClick={()=>go('youtube')}><Disc3 size={22}/>YouTube Music<ChevronRight size={17}/></button>
  <div className="pf-lists">
   {lists.map((list,i)=><PlaylistFolder key={i} list={list} tracks={tracks} onOpen={()=>openList(i)}/>)}
  </div>
  <div className="pf-heading"><h3>Достижения</h3><button className="pf-icon" aria-label="Открыть достижения" onClick={()=>awards(0)}><ArrowUpRight size={18}/></button></div>
  <button className="pf-award" onClick={()=>awards(0)}>
   <Thumbnail draw={drawCone}/><span><strong>Прослушать одну песню 100 раз</strong>
    <span className="pf-progress"><progress value={Math.min(best,100)} max={100}/>{best>=100?'Получено':best+' / 100'}</span>
   </span><ChevronRight size={16}/>
  </button>
  <button className="pf-award collector" onClick={()=>awards(1)}>
   <Thumbnail draw={drawStar}/><span><strong>Коллекционер</strong>
    <span className="pf-progress"><progress aria-label="Собрать 100 треков" value={collected} max={100}/>{collected>=100?'Получено':collected+' / 100'}</span>
   </span><ChevronRight size={16}/>
  </button>
 </>:<>
  <div className="pf-heading pf-back"><button aria-label="К профилю" className="pf-icon" onClick={()=>go('home')}><ArrowLeft size={18}/></button>
   <h3>{page==='edit'?'Мой профиль':page==='create'?'Новый плейлист':active.name}</h3>
  </div>
  {page==='edit'?<form onSubmit={async e=>{
   e.preventDefault()
   if(loading)return
   const p={...draft,name:draft.name.trim(),bio:draft.bio.trim()}
   wait(true)
   try{await savePerson(p);setPerson(p);go('home')}
   catch{warn('Не удалось сохранить профиль. Проверь свободное место.')}finally{wait(false)}
  }}>
   <label className="cover-picker">
    {draft.cover&&<img className="profile-art" alt="" src={draft.cover}/>}
    <Camera size={22}/>{draft.cover?'Сменить обложку':'Добавить обложку'}
    <small>PNG · JPG · GIF</small>
    <input type="file" accept="image/*,.gif,.png,.jpg,.jpeg" hidden disabled={loading} onChange={e=>{upload(e.target.files?.[0],'cover');e.target.value=''}}/>
   </label>
   {draft.cover&&<button type="button" className="remove-cover" disabled={loading} onClick={()=>setDraft({...draft,cover:''})}>Убрать обложку</button>}
   <label className="pf-photo"><Portrait photo={draft.photo}/><Camera size={19}/>Сменить фото
   <input type="file" accept="image/*,.gif,.png,.jpg,.jpeg" hidden disabled={loading} onChange={e=>{upload(e.target.files?.[0],'photo');e.target.value=''}}/></label>
   <label>Имя<input required maxLength={32} value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/></label>
   <label>О себе<input maxLength={80} value={draft.bio} onChange={e=>setDraft({...draft,bio:e.target.value})}/></label>
   <label>Год регистрации<input type="number" inputMode="numeric" min={1900} max={year} required value={draft.year||''} onChange={e=>setDraft({...draft,year:Number(e.target.value)})}/></label>
   <button className="pf-save" disabled={loading||!draft.name.trim()}>Сохранить</button>
  </form>:<>
   {page==='list'&&<PlaylistFolder expanded list={active} tracks={tracks} onPlay={i=>choose(selected===0?null:rows,i)}/>}
   {page==='create'&&<div className="pf-create"><input placeholder="Название плейлиста" aria-label="Название плейлиста" maxLength={36} value={name} onChange={e=>rename(e.target.value)}/>
    <button className="pf-save" disabled={!keys.length||!name.trim()} onClick={()=>{
     const next=[...saved,{name:name.trim(),keys}]
     if(write(listKey,next)){save(next);openList(lists.length)}
    }}>Создать</button></div>}
   {page==='list'&&selected>0&&<button className="pf-delete" onClick={()=>{
    if(!confirm('Удалить плейлист? Треки останутся в медиатеке.'))return
    const next=saved.filter((_,i)=>i!==selected-1)
    if(write(listKey,next)){save(next);select(0);go('home')}
   }}>Удалить плейлист</button>}
   {rows.length===0&&<p>Треки этого плейлиста отсутствуют в медиатеке.</p>}
   {rows.map((n,i)=><button className="pf-song" aria-current={page==='list'&&n===activeIndex?true:undefined} aria-label={page==='list'?(n===activeIndex?'Пауза · ':'Играть · ')+tracks[n].title:undefined} key={ids[n]} aria-pressed={page==='create'?keys.includes(ids[n]):undefined} onClick={()=>{
    if(page==='list')choose(selected===0?null:rows,i)
    else mark(old=>old.includes(ids[n])?old.filter(k=>k!==ids[n]):[...old,ids[n]])
   }}>
    <img alt="" src={tracks[n].art}/><span><strong>{tracks[n].title}</strong><small>{tracks[n].artist}</small></span>
    {page==='list'?(n===activeIndex?<Pause size={16} fill="currentColor"/>:<Play size={16}/>):keys.includes(ids[n])?<Check size={18}/>:<Plus size={16}/>}
   </button>)}
  </>}
 </>}
 {error&&<p role="alert">{error}</p>}
 </section>
}
