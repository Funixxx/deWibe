import {nativeAudio as ios,control,type Song} from './ios'
import {useNative,useClock} from './useNative'
import {TimeRail} from './Sliders'
import {Garden,useGarden} from './Garden'
import './launch.css'
import {useCollection,matchIndex,songInfo,stream,useMatches,type Entry,type Meta} from './catalog'
import {openPlaylists,closePlaylists} from './playlistMotion'
import {localLists,readLocalLists} from './flowLists'
import {readLists} from './playlistLink'
import {useYoutubeLists,mergeVideos,InlineVideo,VideoRail,type Transport} from './YouTubeFlow'
import {ListMusic,ChevronDown,Check,Plus,X,FolderPlus,RefreshCw} from 'lucide-react'
import {ChatBubble} from './components/ui/chat-bubble'
import SongSearch from './SongSearch'
import DockPanel from './DockPanel'
import {version} from '../package.json'
import {Suggestions} from './suggestions'
import {useScan} from './useScan'
import {pressFeedback} from './feedback'
import Achievements,{useListens,useCollector} from './Achievements'
import Cat from "./Cat"
import {useMediaSession} from './useMediaSession'
import Profile from './Profile'
import {identity,remember} from './library'
import {useMetadata} from './useMetadata'
import {flushSync} from 'react-dom'
import {Timeline} from './Sliders'
import {Repeat,Repeat1,Shuffle} from 'lucide-react'
import DockNav from './components/ui/dock-nav'
import CoverFlow from './CoverFlow'
import { useMemo, useCallback, useEffect, useRef, useState } from 'react'
import { Trash2, FolderDown } from 'lucide-react'
import {TransportIcon} from "./TransportIcon"

import {stem,useFiles} from './useFiles'

const sourceKey='deWibe.source.v1'
const radioBase=import.meta.env.VITE_RADIO_BASE||''
const radio={title:'радиоWibe',artist:'',art:radioBase+'/covers/wibe.jpg'}
const tabs = [
  { id: 'profile', label: 'Профиль' },
  { id: 'achievements', label: 'Ачивки' },
  { id: 'music', label: 'Музыка' },
  { id: 'equalizer', label: 'Эквалайзер' },
  { id: 'settings', label: 'Настройки' },
]
const wrap = (n: number, length: number) => (n % length + length) % length

export default function App() {
  return <Player/>
}

function NativeTimeline({id}:{id:string}){
 const clock=useClock(id)
 return <TimeRail duration={clock?.duration||0} pos={clock?.time||0} seek={time=>void control('seek',time)}/>
}

function Player() {
  const [launching,showIntro]=useState(true)
  useEffect(()=>{
    if(!launching)return
    const skip=()=>showIntro(false)
    const timeout=setTimeout(skip,2200)
    window.addEventListener('keydown',skip)
    return ()=>{clearTimeout(timeout);window.removeEventListener('keydown',skip)}
  },[launching])
  const [index, setIndex] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [source,setSource]=useState(()=>{
    try{return localStorage.getItem(sourceKey)||'all'}catch{return 'all'}
  })
  const [queuedIds,queueIds]=useState<string[]|null>(null)
  const {clips,busy,clear,unsaved,files,over,notice,inform,add,picker}=useFiles(i=>{setQueue(null);setIndex(i)})
  function openLibrary(){
    picker.current?.click()
  }
  const audio=useRef<HTMLAudioElement>(null)
  const unlockMix=useRef<(() => void)|null>(null)
  const resume=useRef(false)
  const local=files.length>0
  const artwork=useMemo(()=>new Map(clips.map(f=>[stem(f),f])),[clips])
  const library=useMetadata(files).map((song,i)=>({...song,clip:artwork.get(stem(files[i]))}))
  const garden=useGarden()
  const [tab, setTab] = useState('music')
  const [linkPage,showLinks]=useState(false)
  const [guest,setGuest]=useState(()=>{try{return localStorage.getItem('deWibe.guest')==='1'}catch{return false}})
  const links=guest?[]:readLists()
  const remote=links.find(l=>source==='yt:'+l.id)
  const yt=useYoutubeLists(links)
  const [details,describe]=useState<Record<string,Meta>>({})
  const videos=useMemo(()=>mergeVideos(links,yt.cache,yt.titles).map(v=>{
    const song=details[v.id]
    return song?{...v,...song}:v
  }),[JSON.stringify(links),yt.cache,yt.titles,details])
  const collection=useCollection(guest,inform)
  const [awardFocus,focusAward]=useState(0)
  // Use library identities, never playlist positions, radio or unsaved search hits.
  const count=useMemo(()=>new Set([
    ...files.map(identity),...videos.map(v=>'yt:'+v.id),...collection.saved.map(t=>t.uid)
  ]).size,[files,videos,collection.saved])
  const collected=useCollector(count,guest,inform)
  const [picked,pick]=useState<Entry|null>(null)
  const [auto,setAuto]=useState(()=>{try{return localStorage.getItem('deWibe.match')==='1'}catch{return false}})
  const [failedSource,skip]=useState('')
  const [view,setView]=useState(false)
  const cloud=picked&&!collection.saved.some(t=>t.uid===picked.uid)?[...collection.saved,picked]:collection.saved
  const offset=library.length+1
  const cloudStart=offset+videos.length
  const catalog=[...library,radio,...videos,...cloud]
  const ids=[...files.map(identity),'radioWibe',...videos.map(v=>'yt:'+v.id),...cloud.map(t=>t.uid)]
  const lists=localLists(ids,guest?[]:readLocalLists())
  const positions=new Map(ids.map((id,i)=>[id,i]))
  const localQueue=useMemo(()=>queuedIds?.flatMap(id=>positions.has(id)?[positions.get(id)!]:[])??null,[queuedIds,JSON.stringify(ids)])
  function setQueue(order:number[]|null){queueIds(order?.map(i=>ids[i])??null)}
  const onlineList=source==='audius'&&cloud.length>0
  const queue=remote?(yt.cache[remote.id]||[]).map(id=>positions.get('yt:'+id)!):onlineList?cloud.map((_,i)=>cloudStart+i):localQueue
  const tracks=queue?queue.map(i=>catalog[i]).filter(Boolean):catalog
  const previous=useRef({source,index,id:''})
  const prior=previous.current
  const keep=prior.source===source&&prior.index===index&&prior.id.startsWith('audius:')?positions.get(prior.id):undefined
  const retained=keep===undefined?-1:queue?queue.indexOf(keep):keep
  const safeIndex=retained>=0?retained:index>=tracks.length?0:index
  useEffect(()=>{
    previous.current={source,index:safeIndex,id:ids[queue?.[safeIndex]??safeIndex]||''}
    if(retained>=0&&safeIndex!==index)setIndex(safeIndex)
  })
  const at=queue?.[safeIndex]??safeIndex
  const original=videos[at-offset]
  const info=original&&(details[original.id]||songInfo(yt.titles[original.id]||''))
  const localHit=info?matchIndex(info,library):-1
  const savedHit=info?matchIndex(info,cloud):-1
  const hits=useMatches(auto&&!guest&&localHit<0&&savedHit<0,!view?original?.id:undefined,info)
  const substitute=original&&!view&&failedSource!==original.id
  const localCopy=substitute?files[localHit]:undefined
  const alternate=substitute&&!localCopy?(cloud[savedHit]||(auto&&!guest&&hits[original.id])||undefined):undefined
  const online=cloud[at-cloudStart]||alternate
  const video=localCopy||online?undefined:original
  const current=files[at]||localCopy
  const station=tracks[safeIndex]===radio
  const covers=useMemo(()=>tracks.map(song=>({title:song.title,subtitle:song.artist,src:song.art,clip:"clip" in song&&song.clip instanceof File?song.clip:undefined})),[tracks])
  function metadata(id:string,text:string,author?:string,duration?:number){
    yt.title(id,text)
    const result=songInfo(text,author,duration)
    if(result)describe(prev=>JSON.stringify(prev[id])===JSON.stringify(result)?prev:{...prev,[id]:result})
  }
  function listen(item:Entry){
    quiet()
    const n=collection.saved.findIndex(t=>t.uid===item.uid)
    resume.current=true
    setView(false)
    previous.current.id=''
    flushSync(()=>{pick(item);setSource('audius');setQueue(null);setIndex(n<0?collection.saved.length:n)})
    try{localStorage.removeItem(sourceKey)}catch{}
    if(ios||audio.current?.paused)setPlayback(true)
  }
  const transport=useRef<Transport|null>(null)
  const [blocked,setBlocked]=useState(false)
  const [retry,reload]=useState(0)
  function stopVideo(){
    transport.current?.pause()
    resume.current=false
    setView(false)
    setBlocked(false)
  }
  const menu=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    setBlocked(false)
    if(!video||tab!=='music')setView(false)
    else if(resume.current)setView(true)
  },[video?.id,tab])
  const streaming=!!remote&&tab==='music'
  const fullPanel=tab==='profile'||tab==='settings'||tab==='equalizer'
  function switchSource(value:string){
    stopVideo()
    quiet()
    resume.current=false
    ios?void control('pause'):audio.current?.pause()
    setPlaying(false)
    const list=lists.find((_,i)=>value==='local:'+i)
    setQueue(list?.order.length?list.order:null)
    setIndex(0)
    setSource(value)
    try{
      if(value.startsWith('yt:'))localStorage.setItem(sourceKey,value)
      else localStorage.removeItem(sourceKey)
    }catch{}
    back()
  }
  useEffect(()=>{
    if(tab==='music'&&source.startsWith('yt:')&&!remote)switchSource('all')
  },[tab,source,remote?.id])
  const matches=(i:number)=>queue&&lists[i]?.order.length===queue.length&&lists[i].order.every((v,j)=>queue[j]===v)
  const chosen=Number(source.split(':')[1])
  const activeList=source.startsWith('local:')&&matches(chosen)?chosen:lists.findIndex((_,i)=>i>0&&matches(i))
  const flowValue=onlineList||remote?source:activeList>0?'local:'+activeList:'all'
  const flowName=onlineList?'Audius':remote?.name||(activeList>0?lists[activeList].name:'Все треки')
  const launch=(id:string)=>switchSource('yt:'+id)
  function changeGuest(value:boolean){
    if(value){stopVideo();pick(null);setSource("all");setQueue(null);setIndex(0);try{localStorage.removeItem(sourceKey)}catch{}}
    setGuest(value)
    try{localStorage.setItem('deWibe.guest',value?'1':'0')}catch{inform('Режим изменён только до перезапуска')}
  }
  const awards=tab!=='music'
  const {record,best,total}=useListens()
  const back=useCallback(()=>setTab('music'),[])
  const [speech,say]=useState<{song?:number,woke?:boolean,welcome?:boolean,visible:boolean}>({visible:false})
  const suggestions=useRef(new Suggestions())
  const wait=useRef<number|undefined>(undefined)
  const hide=useRef<number|undefined>(undefined)
  const latest=useRef({tracks,center:safeIndex})
  function quiet(){
    clearTimeout(wait.current)
    clearTimeout(hide.current)
    suggestions.current.reset()
    say(old=>old.visible?{...old,visible:false}:old)
  }
  function speak(song?:number,woke=false,welcome=false){
    quiet()
    say({song,woke,welcome,visible:true})
    hide.current=window.setTimeout(()=>say(old=>old.visible?{...old,visible:false}:old),song===undefined?4000:6500)
  }
  function browse(){
    if(awards||tracks.length<2||document.hidden)return
    const session=suggestions.current
    const now=performance.now()
    if(!session.browse(now))return
    clearTimeout(wait.current)
    wait.current=window.setTimeout(()=>{
      if(document.hidden)return
      const {tracks,center}=latest.current
      const song=session.choose(performance.now(),tracks,center)
      if(song!==undefined)speak(song)
    },session.delay(now)+25)
  }
  useEffect(()=>{
    quiet()
    const onHide=()=>{if(document.hidden)quiet()}
    document.addEventListener('visibilitychange',onHide)
    return ()=>{
      clearTimeout(wait.current)
      clearTimeout(hide.current)
      document.removeEventListener('visibilitychange',onHide)
    }
  },[tab,local,tracks.length])
  useEffect(()=>{
    if(launching)return
    const greet=()=>{if(!document.hidden)speak(undefined,false,true)}
    const timer=window.setTimeout(greet,180)
    function cancel(){clearTimeout(timer)}
    window.addEventListener('pointerdown',cancel,{once:true})
    return ()=>{cancel();window.removeEventListener('pointerdown',cancel)}
  },[launching])
  function chooseSuggestion(){
    const i=speech?.song
    if(i===undefined||!tracks[i])return
    quiet()
    selectTrack(i)
  }

  function play(el:HTMLAudioElement){
    unlockMix.current?.()
    el.play().catch(err=>{
      if(err.name==='AbortError' || !el.src || el.error)return
      resume.current=false
      setPlaying(false)
      inform('Не удалось воспроизвести файл. Попробуй другой трек')
    })
  }
  useEffect(()=>{
    const el=audio.current
    if(ios){if(current)remember(current);return}
    if(!el || (!current && !station && !online)){setPlaying(false);return}
    if(current)remember(current)
    const url=current?URL.createObjectURL(current):online?stream(online):radioBase+"/wibe.mp3"
    el.preload=online?'none':'metadata'
    if(online)el.crossOrigin='anonymous'
    else el.removeAttribute('crossorigin')
    const onFailure=()=>{
      if(!online)return
      if(alternate&&original){skip(original.id);inform('Запись Audius недоступна. Возвращаю YouTube')}
      else{resume.current=false;setPlaying(false);inform('Audius не смог открыть запись')}
    }
    el.addEventListener('error',onFailure)
    el.src=url
    if(resume.current)play(el)
    return ()=>{
      el.removeEventListener('error',onFailure)
      el.pause()
      el.removeAttribute('src')
      el.load()
      if(current)URL.revokeObjectURL(url)
    }
  },[current,station,online?.uid,original?.id])
  const setPlayback=useCallback((active:boolean)=>{
    const el=audio.current
    if(ios){resume.current=active;void control(active?'play':'pause');return}
    if(!el || !el.src)return
    resume.current=active
    if(active)play(el)
    else el.pause()
  },[])
  function playFromCatalog(order:number[]|null,i:number){
    const group=order?lists.findIndex((l,k)=>k>0&&l.order.length===order.length&&order.every((v,j)=>v===l.order[j])):-1
    setSource(group>0?'local:'+group:'all')
    try{localStorage.removeItem(sourceKey)}catch{}
    const file=files[order?.[i]??i]
    quiet()
    const slot=order?.[i]??i
    resume.current=true
    if(videos[slot-offset])back()
    setView(false)
    if(slot===at&&video)setView(true)
    if(slot===at&&(online||localCopy))setPlayback(true)
    setQueue(order)
    if(order===queue)selectTrack(i)
    else setIndex(i)
    if(tab!=='profile')back()
    if(file||catalog[order?.[i]??i]===radio){
      resume.current=true
      if(file===current&&(file||station))setPlayback(true)
    }
  }
  function searchSelect(i:number){
    if(remote&&queue?.includes(i)){quiet();selectTrack(queue.indexOf(i));resume.current=true;if(i===at){if(video)setView(true);else setPlayback(true)}return}
    const position=queue?.indexOf(i)??-1
    if(position>=0)playFromCatalog(queue,position)
    else playFromCatalog(null,i)
  }
  function audition(){
    if(current||station||online){toggle();return}
    if(remote){setSource('all');try{localStorage.removeItem(sourceKey)}catch{}}
    quiet()
    resume.current=true
    setQueue(null)
    setIndex(library.length)
  }
  function toggle(){
    if(video){
      quiet()
      if(view&&!blocked){stopVideo();return}
      resume.current=true
      flushSync(()=>{setView(true);setBlocked(false)})
      transport.current?.play()
      return
    }
    quiet()
    const el=audio.current
    if(!el || (!current && !station && !online)){openLibrary();return}
    setPlayback(ios?!resume.current:el.paused)
  }
  const [repeat,setRepeat]=useState(0)
  const [shuffle,setShuffle]=useState(false)
  const modes=['Повтор выключен','Повтор списка','Повтор трека']
  const order=useRef<number[]>([])
  const cursor=useRef(0)
  const makeOrder=useCallback((start:number)=>{
    const rest=Array.from({length:tracks.length},(_,i)=>i).filter(i=>i!==start)
    for(let i=rest.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1))
      ;[rest[i],rest[j]]=[rest[j],rest[i]]
    }
    order.current=[start,...rest]
    cursor.current=0
  },[tracks.length])
  useEffect(()=>{
    if(shuffle)makeOrder(safeIndex)
  },[shuffle,makeOrder,local,localQueue,source])
  function selectTrack(next:number){
    if(shuffle && next!==safeIndex)makeOrder(next)
    setIndex(next)
  }
  const move=useCallback((step:number)=>{
    if(!tracks.length)return
    if(tracks.length===1){transport.current?.seek(0);if(ios)void control('seek',0);else if(audio.current)audio.current.currentTime=0;return}
    if(!shuffle){setIndex(i=>wrap(i+step,tracks.length));return}
    cursor.current=wrap(cursor.current+step,tracks.length)
    setIndex(order.current[cursor.current])
  },[tracks.length,shuffle])
  function ended(){
    quiet()
    if(!guest && current && audio.current && record(current,audio.current))inform('Ачивка получена! 100 прослушиваний одной песни')
    const last=(shuffle?cursor.current:safeIndex)===tracks.length-1
    if(repeat===2 || (tracks.length===1 && repeat===1)){
      const el=audio.current!
      el.load()
      play(el)
    }else if(!last || repeat===1)move(1)
    else{resume.current=false;setPlaying(false);audio.current?.load()}
  }
  useEffect(() => {
    if(awards)return
    const onKey = (event:KeyboardEvent) => {
      if(menu.current?.open||event.target instanceof HTMLInputElement || event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey) return
      if (event.key === 'ArrowRight') move(1)
      if (event.key === 'ArrowLeft') move(-1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [move,awards])
  const scan=useScan(tracks.length,safeIndex,!awards&&!view,selectTrack,(step,previewed)=>{if(!previewed)browse();move(step)})
  const displayIndex=scan.preview??safeIndex
  const audible=video?view&&!blocked:playing
  latest.current={tracks,center:displayIndex}
  const track = displayIndex===safeIndex&&(localCopy||alternate)?(localCopy?library[localHit]:alternate):tracks[displayIndex]??tracks[safeIndex]
  const nativeItems:Song[]=ios?tracks.map((song,i)=>{
    const slot=queue?.[i]??i
    const file=files[slot]||(i===safeIndex?localCopy:undefined)
    const item=cloud[slot-cloudStart]||(i===safeIndex?alternate:undefined)
    return {id:ids[slot],title:song.title,artist:song.artist,file,remote:item?stream(item):undefined,radio:song===radio}
  }):[]
  useNative({items:nativeItems,id:video?'':ids[at]||'',art:tracks[safeIndex]?.art,repeat,shuffle,order,resume,playing:setPlaying,
    select:id=>{
      const i=nativeItems.findIndex(x=>x.id===id)
      if(i<0)return
      if(shuffle)cursor.current=order.current.indexOf(i)
      setIndex(i)
    },
    finished:id=>{
      const f=nativeItems.find(x=>x.id===id)?.file
      if(!guest&&f&&record(f))inform('Ачивка получена! 100 прослушиваний одной песни')
    },
    fail:message=>{if(alternate&&original)skip(original.id);inform(message)}
  })
  const timeline=ios?<NativeTimeline id={ids[at]||''}/>:null
  useMediaSession({audio,track:!ios&&(current||station||online)?track:undefined,move,setPlayback})

  return (
    <>
    <Garden landscape={garden.landscape} scene={garden.scene} playing={audible&&!fullPanel}/>
    {launching&&<button className="launch" aria-label="deWibe · Пропустить заставку"
      onClick={()=>showIntro(false)}
      onAnimationEnd={e=>{if(e.target===e.currentTarget)showIntro(false)}}>
      <span className="launch-wave"/><span className="launch-wave"/>
      <span className="launch-name">deWibe</span>
    </button>}
    <main data-night={garden.scene==='night'} inert={launching} data-launch={launching} data-profile={fullPanel} data-hold-update={!!busy||!!unsaved||scan.since!==null} className={awards?'app-shell show-awards':'app-shell'}>
      <input hidden ref={picker} type="file" multiple accept="audio/*,.mp3,.flac,.wav,.m4a,.aac,.ogg,.opus,.mp4,.mov,.webm" onChange={e=>{
        if(e.target.files?.length){if(queue)switchSource('all');add(e.target.files)}
        e.target.value=''
      }}/>
      <audio loop={station} ref={audio} preload="metadata" onPlaying={()=>setPlaying(true)}
        onPause={()=>setPlaying(false)} onEnded={ended}/>
      {!streaming && (local || busy) && <div className="storage" role="status">
        <span>{busy || (unsaved ? 'Не сохранено: '+unsaved : 'В медиатеке: '+files.length)}</span>
        {local && !busy && <button aria-label="Очистить медиатеку" title="Очистить медиатеку" onClick={clear}><Trash2 size={16}/></button>}
      </div>}
      {over && <div className="drop"><FolderDown size={48}/><strong>Отпусти, чтобы добавить</strong>Файлы останутся на этом устройстве</div>}
      <div role="status" className="notice">{notice}</div>
      {!guest&&<ChatBubble hidden={tab!=='music'} onOpen={()=>{quiet();if(view)stopVideo()}}/>}
      {tab==='music'&&<SongSearch listen={listen} saved={collection.saved} change={guest?undefined:collection.change} busy={collection.busy} auto={auto&&!guest} setAuto={v=>{
        if(guest){inform('Вернись в профиль, чтобы включить автоподбор');return}
        setAuto(v);try{localStorage.setItem('deWibe.match',v?'1':'0')}catch{}
      }} tracks={catalog} choose={searchSelect} onOpen={()=>{quiet();if(view)stopVideo()}}/>}
      <header className="top" inert={fullPanel}>
        <Cat launching={launching} welcome={!!speech.welcome&&speech.visible} busy={launching || fullPanel || speech.visible || !!scan.since} speak={woke=>speak(undefined,woke)} impatient={speech.visible&&speech.song!==undefined}/>
        <div className="companion-bubble" role="status" aria-hidden={!speech.visible} inert={!speech.visible}>
          {speech?.song!==undefined?<span>Выбери уже что-нибудь! Как насчёт <button onClick={chooseSuggestion}>«{tracks[speech.song]?.title}»</button>?</span>:speech.welcome?'С возвращением!':speech.woke?'Я что, заснул?':'какое сегодня музыкальное настроение?'}
        </div>
      </header>

      <div inert aria-hidden className="catalog-reader" ref={yt.host}/>
      {!awards&&<button className="flow-select" aria-label={'Плейлист Cover Flow · '+flowName} aria-haspopup="dialog" onClick={e=>{quiet();if(view)stopVideo();openPlaylists(menu.current,e.currentTarget)}}>
       <ListMusic size={16}/><span>{flowName}</span><ChevronDown size={14}/>
      </button>}
      <dialog ref={menu} className="glass-panel" aria-label="Плейлисты" onCancel={e=>{e.preventDefault();closePlaylists(menu.current)}} onClick={e=>{if(e.target===e.currentTarget)closePlaylists(menu.current)}}>
       <section>
        <header><strong>Плейлисты</strong><button aria-label="Закрыть" onClick={()=>closePlaylists(menu.current)}><X size={19}/></button></header>
        <div className="glass-lists">
         {[...lists.flatMap((l,i)=>i===0||l.order.length?[{value:i?'local:'+i:'all',name:l.name,count:l.order.length,art:catalog[l.order[0]]?.art}]:[]),
           ...(cloud.length?[{value:'audius',name:'Audius',count:cloud.length,art:cloud[0].art}]:[]),
           ...links.map(l=>({value:'yt:'+l.id,name:l.name,count:yt.cache[l.id]?.length,art:videos.find(v=>v.id===yt.cache[l.id]?.[0])?.art}))].map(row=>
          <button key={row.value} aria-pressed={row.value===flowValue} onClick={()=>closePlaylists(menu.current,()=>{if(row.value!==flowValue)switchSource(row.value)})}>
           {row.art?<img alt="" src={row.art}/>:<ListMusic/>}<span>{row.name}</span><small>{row.count??(yt.failed.includes(row.value.slice(3))?'—':'…')}</small>
           {row.value===flowValue&&<Check size={18}/>}
          </button>)}
        </div>
        {!!yt.failed.length&&<button onClick={yt.reload}><RefreshCw size={18}/>Повторить загрузку плейлистов</button>}
        {!guest&&<button onClick={()=>closePlaylists(menu.current,()=>{showLinks(true);setTab('profile')})}><Plus size={19}/>Добавить плейлист YouTube</button>}
        <button onClick={()=>{if(closePlaylists(menu.current))openLibrary()}}><FolderPlus size={19}/>Добавить файлы</button>
       </section>
      </dialog>
      <section className="player" inert={awards}>
        <div className="flow">
          {tracks.length>0?<CoverFlow key={source+tracks.length+String(local)} items={covers} index={safeIndex} scanSince={scan.since} scanDirection={scan.direction} onScan={i=>{scan.onScan(i);browse()}} onIndexChange={i=>{if(view)stopVideo();browse();selectTrack(i)}}
            centerMedia={video&&!awards&&<InlineVideo key={video.id+':'+retry} id={video.id} transport={transport} active={view}
           title={metadata} paused={()=>{resume.current=false;setView(false);setBlocked(false)}}
           blocked={setBlocked} error={()=>{stopVideo();reload(v=>v+1);inform('YouTube не смог воспроизвести этот трек')}}
           ended={()=>{
             if(repeat===2||tracks.length===1&&repeat===1){transport.current?.seek(0);transport.current?.play();return}
             if(repeat===0&&(shuffle?cursor.current:safeIndex)===tracks.length-1){stopVideo();return}
             resume.current=true
             move(1)
           }}/>}
            inspectCovers={!awards&&!view} showCaptions={false}
            loop wheel sway={0} showReflection stageColor={{plain:'#f4f4f5',night:'#19182f',day:'#e6e1ef',gold:'#f2dbc5',dusk:'#c3b4df'}[garden.scene]} pageColor="transparent"
            ariaLabel="Карусель песен" accent="#2979ff" style={{minHeight:0,aspectRatio:'auto'}} />:
           <div className="list-status" role="status">{remote&&yt.failed.includes(remote.id)?<button onClick={yt.reload}>Повторить загрузку</button> : 'Загружаю плейлист…'}</div>}
        </div>

        <div className="track-info">
          {track&&<div className="track-title" title={[track.artist,track.title].filter(Boolean).join(' — ')}>{track.artist && track.artist+' — '}{track.title}</div>}
        </div>
        {original&&(alternate||localCopy)?<div className="paired-rail">
          <button onClick={()=>{stopVideo();ios?void control('pause'):audio.current?.pause();skip(original.id)}} title="Вернуться к YouTube">{localCopy?'На устройстве':'Audius'} · Вернуться к YouTube</button>
          {timeline??<Timeline audio={audio}/>}
        </div>:video?<VideoRail key={video.id} transport={transport} active={view}/>:(timeline??<Timeline audio={audio}/>)}
        <div className="controls" inert={!tracks.length} onClickCapture={pressFeedback}>
          <button className="mode" aria-label="Перемешать" aria-pressed={shuffle} title="Перемешать" onClick={()=>setShuffle(s=>!s)}><Shuffle/></button>
          <button className="previous" data-scanning={scan.direction===-1} {...scan.handlers(-1)} aria-label="Предыдущий трек"><TransportIcon kind="previous"/></button>
          <button className="play" onClick={toggle} aria-label={audible ? 'Пауза' : 'Играть'}>
            <TransportIcon kind={audible?"pause":"play"}/>
          </button>
          <button className="next" data-scanning={scan.direction===1} {...scan.handlers(1)} aria-label="Следующий трек"><TransportIcon kind="next"/></button>
          <button className="mode repeat" aria-label={modes[repeat]} title={modes[repeat]} aria-pressed={repeat!==0}
            onClick={()=>{const next=(repeat+1)%3;setRepeat(next);inform(modes[next])}}>
            <span className="repeat-symbol" data-single={repeat===2}><Repeat/><Repeat1/></span>
          </button>
        </div>
      </section>

      {tab==='achievements'&&<Achievements focus={awardFocus} collected={collected} best={guest?0:best} back={back}/>}
      {!guest&&tab==='profile'&&<Profile linkPage={linkPage} key={String(local)} tracks={catalog}
        ids={ids} launch={launch} best={best} total={total} collected={collected}
        awards={i=>{focusAward(i);setTab('achievements')}} activeIndex={playing?(queue?.[safeIndex]??safeIndex):-1} choose={(order,i)=>{
          if(playing&&(order?.[i]??i)===(queue?.[safeIndex]??safeIndex))setPlayback(false)
          else playFromCatalog(order,i)
        }}/>}
      <DockPanel garden={garden} unlock={unlockMix} audition={audition} playing={playing} radio={!current&&!online} guest={guest} change={changeGuest} tab={tab} title={tabs.find(item=>item.id===tab)!.label} audio={audio} open={openLibrary} launch={launch}/>
      <DockNav onImport={()=>openLibrary()} items={tabs} value={tab} onChange={next=>{if(video&&next!=='music')stopVideo();showLinks(false);if(next==='achievements')focusAward(0);setTab(next)}} />
      <small className="app-version">deWibe v{version}</small>
    </main>
    </>
  )
}
