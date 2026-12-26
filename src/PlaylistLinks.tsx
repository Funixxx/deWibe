import {useState} from 'react'
import {ArrowUpRight,Check,ChevronRight,Disc3,Link2,Pencil,Trash2,X} from 'lucide-react'
import {addList,linkKey,playlistId,readLists,type SavedList} from './playlistLink'
import './playlistLinks.css'

export default function PlaylistLinks({launch}:{launch:(id:string)=>void}){
 const [lists,setLists]=useState(readLists)
 const [selected,select]=useState('')
 const [link,type]=useState('')
 const [draft,edit]=useState<string|null>(null)
 const [message,tell]=useState('')
 const current=lists.find(l=>l.id===selected)
 function save(next:SavedList[]){
  try{localStorage.setItem(linkKey,JSON.stringify(next));setLists(next);tell('');return true}
  catch{tell('Не удалось сохранить список на устройстве. Проверь свободное место.');return false}
 }
 function open(id:string){
  if(id)document.querySelector('audio')?.pause()
  select(id);edit(null);tell('');type('')
 }
 return <div className="yt-links">
  <div className="yt-heading"><Disc3 size={28}/>YouTube Music</div>
  {current?<div className="yt-current">
   {draft===null?<div className="yt-line">
    <strong>{current.name}</strong>
    <button aria-label="Переименовать" onClick={()=>edit(current.name)}><Pencil size={16}/></button>
    <button aria-label="Закрыть плейлист" onClick={()=>open('')}><X size={19}/></button>
   </div>:<form className="yt-line" onSubmit={e=>{
    e.preventDefault()
    if(draft.trim()&&save(lists.map(l=>l.id===current.id?{...l,name:draft.trim()}:l)))edit(null)
   }}>
    <input autoFocus aria-label="Название плейлиста" maxLength={54} value={draft} onChange={e=>edit(e.target.value)}/>
    <button disabled={!draft.trim()} aria-label="Сохранить"><Check size={18}/></button>
    <button type="button" aria-label="Отменить" onClick={()=>edit(null)}><X size={18}/></button>
   </form>}
   <button className="yt-add" onClick={()=>launch(current.id)}><Disc3 size={18}/>Открыть в Cover Flow</button>
   <a className="yt-out" target="_blank" rel="noopener noreferrer" href={'https://music.youtube.com/playlist?list='+encodeURIComponent(current.id)}>Открыть в YouTube Music <ArrowUpRight size={17}/></a>
   <button className="yt-remove" onClick={()=>{
    if(confirm('Убрать ссылку из deWibe? Плейлист на YouTube сохранится.')&&save(lists.filter(l=>l.id!==selected)))open('')
   }}><Trash2 size={15}/>Убрать из deWibe</button>
  </div>:<>
   <p>В YouTube Music открой плейлист и выбери «Поделиться» → «Копировать ссылку».</p>
   <form onSubmit={e=>{
    e.preventDefault()
    const id=playlistId(link)
    if(!id){tell('Нужна ссылка YouTube на плейлист с параметром list. Проверь, что у него открыт доступ по ссылке.');return}
    const next=addList(lists,id)
    if(next===lists||save(next))launch(id)
   }}>
    <input aria-label="Ссылка на плейлист" inputMode="url" autoCapitalize="none" spellCheck={false} autoComplete="off"
     placeholder="music.youtube.com/playlist?list=…" value={link} onChange={e=>{type(e.target.value);tell('')}}/>
    <button className="yt-add" disabled={!link.trim()}><Link2 size={18}/>Добавить</button>
   </form>
   <p>Для открытых плейлистов и доступа по ссылке. Ссылки хранятся на этом устройстве.</p>
  </>}
  {message&&<p role="alert">{message}</p>}
  {lists.some(l=>l.id!==selected)&&<div className="yt-saved">
   {lists.filter(l=>l.id!==selected).map(l=><button key={l.id} onClick={e=>{
    open(l.id)
    e.currentTarget.closest('.yt-links')?.scrollIntoView({block:'start'})
   }}><Disc3 size={20}/><span>{l.name}</span><ChevronRight size={16}/></button>)}
  </div>}
 </div>
}
