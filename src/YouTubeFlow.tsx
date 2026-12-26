import {useEffect,useRef,useState,useImperativeHandle,type Ref,type RefObject} from 'react'
import type {SavedList} from './playlistLink'
type Player={
 playVideo:()=>void
 pauseVideo:()=>void
 getCurrentTime:()=>number
 getDuration:()=>number
 seekTo:(value:number,allow:boolean)=>void
 getPlaylist:()=>string[]|null
 getVideoData?:()=>{video_id?:string,title?:string,author?:string}
 destroy:()=>void
}
type API={Player:new (host:HTMLElement,options:object)=>Player}
type YTWindow=Window & {YT?:API,onYouTubeIframeAPIReady?:()=>void}
let pending:Promise<API>|undefined
function youtube(){
 const w=window as YTWindow
 if(w.YT?.Player)return Promise.resolve(w.YT)
 if(!pending)pending=new Promise<API>((resolve,reject)=>{
  const tag=document.createElement('script')
  function fail(){clearTimeout(timer);tag.remove();pending=undefined;reject(Error())}
  const timer=setTimeout(fail,15000)
  w.onYouTubeIframeAPIReady=()=>{clearTimeout(timer);if(w.YT?.Player)resolve(w.YT);else fail()}
  tag.src='https://www.youtube.com/iframe_api'
  tag.onerror=fail
  document.head.appendChild(tag)
 })
 return pending
}
type Cache=Record<string,string[]>
const key='deWibe.youtube.cache.v1'
const valid=(v:string)=>typeof v==='string'&&/^[\w-]{11}$/.test(v)
function read():Cache{
 try{
  return Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem(key)||'{}')).filter(([,v])=>Array.isArray(v)&&v.every(valid))) as Cache
 }catch{return {}}
}
export function mergeVideos(links:SavedList[],cache:Cache,titles:Record<string,string>){
 const videos=new Map<string,{id:string,title:string,artist:string,art:string}>()
 for(const list of links){
  cache[list.id]?.forEach((id,i)=>{
   if(!videos.has(id))videos.set(id,{id,title:titles[id]||list.name+' · '+(i+1),artist:'YouTube',art:'https://i.ytimg.com/vi/'+id+'/hqdefault.jpg'})
  })
 }
 return Array.from(videos.values())
}
const options={width:'100%',height:'100%',host:'https://www.youtube-nocookie.com'}
export function useYoutubeLists(links:SavedList[]){
 const host=useRef<HTMLDivElement>(null)
 const [cache,save]=useState(read)
 const [titles,name]=useState<Record<string,string>>({})
 const [failed,fail]=useState<string[]>([])
 const [attempt,retry]=useState(0)
 const signature=links.map(l=>l.id).join(',')
 function title(id:string,text:string){name(v=>v[id]===text?v:{...v,[id]:text})}
 useEffect(()=>{
  const ids=signature.split(',').filter(Boolean)
  const root=host.current!
  let stopped=false,dispose=()=>{}
  fail([])
  if(!ids.length)return
  const next:Cache={}
  function load(i:number){
   if(stopped)return
   if(i===ids.length){
    save(previous=>{
     const fresh=Object.fromEntries(ids.flatMap(id=>next[id]||previous[id]?[[id,next[id]||previous[id]]]:[]))
     try{localStorage.setItem(key,JSON.stringify(fresh))}catch{}
     return fresh
    })
    return
   }
   const id=ids[i],node=document.createElement('div')
   root.replaceChildren(node)
   let p:Player|undefined,poll=0,done=false
   const timeout=window.setTimeout(()=>finish(),13500)
   dispose=()=>{done=true;clearTimeout(timeout);clearInterval(poll);p?.destroy();root.replaceChildren()}
   function finish(values?:string[]){
    if(done||stopped)return
    if(values?.length){next[id]=values;save(old=>old[id]?old:{...old,[id]:values})}
    else fail(old=>[...old,id])
    dispose()
    load(i+1)
   }
   function check(){
    if(done||!p)return
    const values=p.getPlaylist()?.filter(valid)
    if(values?.length){
     const data=p.getVideoData?.()
     if(data?.video_id&&data.title)title(data.video_id,data.title)
     finish(values)
    }
   }
   // Only cue the list for IDs. Never start playback in the catalogue reader.
   youtube().then(api=>{
    if(done||stopped)return
    p=new api.Player(node,{...options,playerVars:{autoplay:0,listType:'playlist',list:id,playsinline:1,origin:location.origin},
     events:{onReady:()=>{if(!done){poll=window.setInterval(check,350);check()}},onStateChange:check}})
   }).catch(()=>finish())
  }
  load(0)
  return ()=>{stopped=true;dispose()}
 },[signature,attempt])
 return {host,cache,titles,title,failed,reload:()=>retry(i=>i+1)}
}

import {TimeRail} from './Sliders'
export type Transport={
 play:()=>void,pause:()=>void,seek:(t:number)=>void,time:()=>number,length:()=>number
}
type VideoProps={id:string,active:boolean,transport:Ref<Transport>,title:(id:string,name:string,author?:string,duration?:number)=>void,blocked:(v:boolean)=>void,paused:()=>void,ended:()=>void,error:()=>void}
export function InlineVideo(props:VideoProps){
 const {id,active,transport}=props
 const host=useRef<HTMLDivElement>(null)
 const latest=useRef(props)
 latest.current=props
 const player=useRef<Player|null>(null)
 const ready=useRef(false)
 const start=useRef<()=>void>(()=>{})
 const pendingSeek=useRef<number|null>(null)
 useImperativeHandle(transport,()=>({
  play:()=>start.current(),
  pause:()=>player.current?.pauseVideo?.(),
  time:()=>pendingSeek.current??player.current?.getCurrentTime?.()??0,
  length:()=>player.current?.getDuration?.()||0,
  seek:t=>{
   if(ready.current&&latest.current.active)player.current?.seekTo(t,true)
   else pendingSeek.current=t
  }
 }),[])
 useEffect(()=>{
  const root=host.current!
  let dead=false,loading=false,failed=false,started=false,requested=false
  const fail=()=>{
   if(dead)return
   failed=true
   if(latest.current.active)latest.current.error()
  }
  function play(){
   if(dead||!latest.current.active||document.hidden||requested)return
   if(failed){fail();return}
   if(!loading){load();return}
   const p=player.current
   if(!ready.current||!p)return
   requested=true
   if(pendingSeek.current!==null){p.seekTo(pendingSeek.current,true);pendingSeek.current=null}
   p.playVideo()
  }
  function load(){
   if(dead||loading)return
   loading=true
   const node=document.createElement('div')
   root.replaceChildren(node)
   youtube().then(api=>{
    if(dead)return
    player.current=new api.Player(node,{...options,videoId:id,
     playerVars:{autoplay:0,controls:0,fs:0,iv_load_policy:3,playsinline:1,origin:location.origin},
     events:{
      onReady:()=>{
       if(dead)return
       ready.current=true
       const info=player.current?.getVideoData?.()
       if(info?.video_id===id&&info.title)latest.current.title(id,info.title,info.author,player.current?.getDuration?.())
       play()
      },
      onError:fail,
      onAutoplayBlocked:()=>{if(!dead){requested=false;latest.current.blocked(true)}},
      onStateChange:({data}:{data:number})=>{
       if(dead)return
       const p=player.current
       const info=p?.getVideoData?.()
       if(info?.video_id===id&&info.title)latest.current.title(id,info.title,info.author,p?.getDuration?.())
       if(data===1){
        if(!latest.current.active||document.hidden){p?.pauseVideo();return}
        latest.current.blocked(false);started=true
       }
       if(data===2){requested=false;if(started&&latest.current.active)latest.current.paused();started=false}
       if(data===0&&latest.current.active){requested=false;started=false;latest.current.ended()}
      }
     }})
   }).catch(fail)
  }
  start.current=()=>{if(!latest.current.active){requested=false;return};play()}
  // Cue only a settled selection. Never request playback while browsing.
  const timer=window.setTimeout(load,650)
  const hide=()=>{if(document.hidden&&latest.current.active){player.current?.pauseVideo?.();latest.current.paused()}}
  document.addEventListener('visibilitychange',hide)
  return ()=>{
   dead=true;clearTimeout(timer);document.removeEventListener('visibilitychange',hide)
   player.current?.destroy();player.current=null;ready.current=false;root.replaceChildren()
  }
 },[id])
 useEffect(()=>{if(active)start.current();else {start.current();if(ready.current)player.current?.pauseVideo()}},[active,id])
 return <div ref={host} className="inline-video" data-visible={active} inert={!active} aria-hidden={!active}/>
}
export function VideoRail({transport,active}:{transport:RefObject<Transport|null>,active:boolean}){
 const [pos,position]=useState(0)
 const [duration,length]=useState(0)
 useEffect(()=>{
  function sync(){
   const p=transport.current
   if(!p)return
   const total=p.length()
   if(total>0){length(total);position(p.time())}
  }
  sync()
  const timer=setInterval(sync,active?300:900)
  return ()=>clearInterval(timer)
 },[transport,active])
 return <TimeRail pos={pos} duration={duration} seek={t=>{position(t);transport.current?.seek(t)}}/>
}
