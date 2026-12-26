import {useEffect, type RefObject} from 'react'

type Info={title:string;artist:string;art:string}
type Controls={
  audio:RefObject<HTMLAudioElement|null>
  track:Info|undefined
  move:(step:number)=>void
  setPlayback:(active:boolean)=>void
}

export function useMediaSession({audio,track,move,setPlayback}:Controls){
  const active=!!track
  useEffect(()=>{
    const session=navigator.mediaSession
    if(!session || !track || typeof MediaMetadata==='undefined')return
    const metadata={title:track.title,artist:track.artist}
    try{
      session.metadata=new MediaMetadata({...metadata,artwork:[{src:track.art}]})
    }catch{
      session.metadata=new MediaMetadata(metadata)
    }
    return ()=>{ session.metadata=null }
  },[track?.title,track?.artist,track?.art])

  useEffect(()=>{
    const el=audio.current
    if(!el || !active)return
    const session=navigator.mediaSession
    const seek=(t:number)=>{
      if(Number.isFinite(t) && Number.isFinite(el.duration))
        el.currentTime=Math.max(0,Math.min(el.duration,t))
    }
    function stop(){
      setPlayback(false)
      seek(0)
    }
    const actions:Partial<Record<MediaSessionAction,MediaSessionActionHandler>>={
      play:()=>setPlayback(true),pause:()=>setPlayback(false),stop,
      nexttrack:()=>move(1),previoustrack:()=>move(-1),
      seekto:details=>seek(details.seekTime??NaN),
      seekforward:details=>seek(el.currentTime+(details.seekOffset??10)),
      seekbackward:details=>seek(el.currentTime-(details.seekOffset??10))
    }
    const registered:MediaSessionAction[]=[]
    if(session){
      for(const key of Object.keys(actions) as MediaSessionAction[]){
        try{
          session.setActionHandler(key,actions[key]!)
          registered.push(key)
        }catch{ /* Available actions vary by browser. */ }
      }
    }
    function sync(){
      if(!session || !el)return
      session.playbackState=el.paused?'paused':'playing'
      if(!session.setPositionState)return
      const d=el.duration
      if(!Number.isFinite(d)||d<=0){session.setPositionState();return}
      session.setPositionState({duration:d,position:Math.min(d,Math.max(0,el.currentTime)),playbackRate:el.playbackRate})
    }
    const events=['playing','pause','seeked','durationchange','emptied','ended','ratechange']
    events.forEach(name=>el.addEventListener(name,sync))
    sync()
    // Some keyboards deliver DOM keys instead of system actions.
    function onKey(e:KeyboardEvent){
      if(!el || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey)return
      if(e.code==='Space' && e.target instanceof Element &&
        e.target.closest('button,input,textarea,select,a,[contenteditable],[role="region"]'))return
      switch(e.key){
        case ' ':case 'MediaPlayPause': if(!e.repeat)setPlayback(el.paused); break
        case 'MediaPlay':setPlayback(true);break
        case 'MediaPause':setPlayback(false);break
        case 'MediaStop':stop();break
        case 'MediaTrackNext':if(!e.repeat)move(1);break
        case 'MediaTrackPrevious':if(!e.repeat)move(-1);break
        default:return
      }
      e.preventDefault()
    }
    window.addEventListener('keydown',onKey)
    return ()=>{
      events.forEach(name=>el.removeEventListener(name,sync))
      window.removeEventListener('keydown',onKey)
      if(session){
        for(const key of registered)session.setActionHandler(key,null)
        session.playbackState='none'
        session.setPositionState?.()
      }
    }
  },[audio,active,move,setPlayback])
}
