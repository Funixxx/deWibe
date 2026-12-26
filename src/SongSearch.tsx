import {usePlayerDialog} from './usePlayerDialog'
import {type Entry,normalizeName} from './catalog'
import {localResults,lookup,names,rank,type Result,type Reference} from './discovery'
import {useEffect,useRef,useState} from 'react'
import {Search,X,Heart,ChevronDown,ArrowUpRight} from 'lucide-react'

type Props={
 tracks:{title:string,artist:string,art:string}[]
 choose:(index:number)=>void
 onOpen:()=>void
 listen:(item:Entry)=>void
 saved:Entry[]
 change?:(item:Entry)=>void
 busy:boolean
 auto:boolean
 setAuto:(v:boolean)=>void
}
export default function SongSearch({tracks,choose,onOpen,listen,saved,change,busy,auto,setAuto}:Props){
 const {dismiss,dialogProps}=usePlayerDialog()
 const modal=dialogProps.ref
 const field=useRef<HTMLInputElement>(null)
 const [query,update]=useState('')
 const [online,show]=useState(false)
 const [found,setFound]=useState<{query:string,sets:Record<string,Result[]>,errors:string[]}>({query:'',sets:{},errors:[]})
 const [retry,again]=useState(0)
 const [more,expand]=useState(false)
 const [preview,open]=useState<Reference|null>(null)
 const term=query.trim().slice(0,160)
 const searching=online&&term.length>=2
 useEffect(()=>{
  open(null);expand(false)
  if(!searching)return
  let dead=false
  const requests=names.map(()=>new AbortController())
  setFound({query:term,sets:{},errors:[]})
  const timer=setTimeout(()=>{
   names.forEach(async(name,i)=>{
    const request=requests[i]
    const limit=setTimeout(()=>request.abort(),12000)
    try{
     const rows=await lookup(name,term,request.signal)
     if(!dead)setFound(old=>({...old,sets:{...old.sets,[name]:rows}}))
    }catch{if(!dead)setFound(old=>({...old,errors:[...old.errors,name]}))}
    finally{clearTimeout(limit)}
   })
  },480)
  return ()=>{dead=true;clearTimeout(timer);requests.forEach(c=>c.abort())}
 },[searching,term,retry])
 const current=found.query===term
 const loading=searching&&(!current||Object.keys(found.sets).length+found.errors.length<names.length)
 const local=localResults(tracks)
 const results=term?rank(term,local,true):local
 const all=[...local,...(current?names.flatMap(n=>found.sets[n]||[]):[])]
 const items:Result[]=searching?rank(term,all,more):saved.map(audio=>({...audio,audio}))
 const exactArtist=items.some(item=>normalizeName(item.artist)===normalizeName(term))
 const hasMore=searching&&!more&&rank(term,all,true).length>items.length
 function chooseProvider(ref:Reference){
  field.current?.blur()
  document.querySelector('audio')?.pause()
  open(ref)
 }
 function pick(item:Result){
  if(item.local!=null){select(item.local);return}
  if(item.audio){if(dismiss())listen(item.audio);return}
  if(item.refs?.length){
   if(preview&&item.refs.some(ref=>ref.url===preview.url))open(null)
   else chooseProvider(item.refs[0])
  }
 }
 function select(index:number){
  if(dismiss())choose(index)
 }
 return <>
  <button className="search-trigger" aria-label="Поиск песен" aria-haspopup="dialog" onClick={()=>{
   onOpen()
   modal.current?.showModal()
   field.current?.focus({preventScroll:true})
  }}><Search size={20} strokeWidth={2.2}/></button>
  <dialog onKeyDown={e=>e.stopPropagation()} {...dialogProps} className="player-dialog" aria-label="Поиск песен" onClose={()=>{open(null);update('');show(false)}}>
   <div className="dialog-shade" aria-hidden="true"/>
   <div className="dialog-edge" aria-hidden="true"/>
   <div className="song-search">
   <div className="search-content">
    <form onSubmit={e=>{e.preventDefault();field.current?.blur();if(!online&&term&&!results.length)show(true)}}>
     <Search size={19}/>
     <input maxLength={160} ref={field} type="search" enterKeyHint="search" placeholder="Песня или исполнитель" aria-label="Песня или исполнитель" autoComplete="off" value={query} onChange={e=>{
      open(null);update(e.target.value)
      modal.current?.querySelector('.search-results')?.scrollTo(0,0)
     }}/>
     <button type="button" aria-label="Закрыть поиск" onClick={dismiss}><X size={20}/></button>
    </form>
    <div className="catalog-tabs">
     <button aria-pressed={!online} onClick={()=>show(false)}>Медиатека</button>
     <button aria-pressed={online} onClick={()=>show(true)}>Каталоги</button>
    </div>
    {online?<div className="search-results">
     {!searching&&<>
      {change&&<label className="auto-source"><input type="checkbox" checked={auto} onChange={e=>setAuto(e.target.checked)}/><span>Автоподбор для YouTube<small>Искать в Audius по исполнителю и названию</small></span></label>}
      <p>{saved.length?'Избранное Audius':'Поиск в Apple Music, Deezer и Audius'}</p>
     </>}
     {searching&&<div className="lookup-note" role="status">{loading?'Ищу в каталогах…':!items.length?found.errors.length===3?'Каталоги недоступны':'Точных совпадений нет':exactArtist&&!more?'Песни исполнителя':'Результаты поиска'}</div>}
     {items.map(item=>{
      const liked=item.audio&&saved.some(t=>t.uid===item.audio?.uid)
      const active=preview&&item.refs?.some(ref=>ref.url===preview.url)
      const label=item.local!=null?'Медиатека':item.audio?'Audius':item.refs?.map(r=>r.service).join(' · ')
      return <div key={item.artist+'|'+item.title+'|'+(item.local??item.audio?.uid??'')}>
       <div className="catalog-hit">
        <button onClick={()=>pick(item)}>
         <img alt="" loading="lazy" src={item.art}/><span><strong>{item.title}</strong><small>{item.artist} · {label}</small></span>
         {item.local==null&&!item.audio&&<ChevronDown size={16} style={{transform:active?'rotate(180deg)':''}}/>}
        </button>
        {change&&item.audio&&<button disabled={busy} aria-pressed={!!liked} aria-label={(liked?'Убрать из избранного · ':'В избранное · ')+item.title} onClick={()=>change(item.audio!)}><Heart size={20} fill={liked?'currentColor':'none'}/></button>}
       </div>
       {active&&preview&&<div className="provider-preview">
        <div>{item.refs?.map(ref=><button key={ref.service} aria-pressed={preview.url===ref.url} onClick={()=>chooseProvider(ref)}>{ref.service}</button>)}
         <button aria-label="Закрыть прослушивание" onClick={()=>open(null)}><X size={16}/></button></div>
        <iframe title={preview.service+' · '+preview.title} src={preview.embed} allow="encrypted-media; autoplay" height={preview.service==='Deezer'?180:175}/>
        <a href={preview.url} target="_blank" rel="noopener noreferrer">Открыть в {preview.service}<ArrowUpRight size={14}/></a>
       </div>}
      </div>
     })}
     {hasMore&&<button className="more-matches" onClick={()=>expand(true)}>Показать другие версии и совпадения</button>}
     {current&&searching&&!loading&&!!found.errors.length&&<button className="more-matches" onClick={()=>again(i=>i+1)}>Повторить поиск · {found.errors.join(', ')}</button>}
    </div>:<div className="search-results">
     {!!term&&<button className="more-matches" onClick={()=>show(true)}><Search size={16}/>Искать в каталогах</button>}
     {!results.length&&<p role="status">В медиатеке ничего не найдено</p>}
     {results.map(track=><button key={track.local} onClick={()=>select(track.local!)}>
      <img alt="" loading="lazy" src={track.art}/>
      <span><strong>{track.title}</strong><small>{track.artist}</small></span>
     </button>)}
    </div>}
   </div>
    </div>
  </dialog>
 </>
}
