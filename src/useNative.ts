import {useEffect,useRef,useSyncExternalStore,type MutableRefObject} from 'react'
import {control,cover,nativeAudio as ios,native,stage,type Song,type State} from './ios'
import {readMix} from './sound'

// Progress belongs to the timeline, not to the full player or its queue.
let progress:State|undefined
const observers=new Set<()=>void>()
function listen(fn:()=>void){observers.add(fn);return ()=>{observers.delete(fn)}}
function publish(value?:State){
 progress=value
 observers.forEach(fn=>fn())
}
export function useClock(id:string){
 const current=useSyncExternalStore(listen,()=>progress)
 return current?.id===id?current:undefined
}

type Options={
 items:Song[],id:string,art:string,repeat:number,shuffle:boolean,order:MutableRefObject<number[]>,
 resume:MutableRefObject<boolean>,playing:(v:boolean)=>void,select:(id:string)=>void,
 finished:(id:string)=>void,fail:(message:string)=>void
}
export function useNative(options:Options){
 const latest=useRef(options)
 latest.current=options
 const token=useRef(0)

 const {items,id,art,repeat,shuffle}=options
 const key=JSON.stringify(items.map(s=>[s.id,s.title,s.artist,s.remote,!!s.file]))
 useEffect(()=>{
  if(!ios)return
  let alive=true
  const listener=native.addListener('state',s=>{
   if(!alive||s.token!==token.current)return
   const o=latest.current
   if(s.completed)o.finished(s.completed)
   if(s.error)o.fail(s.error)
   if(s.id!==o.id)o.select(s.id)
   o.resume.current=s.playing
   o.playing(s.playing)
   publish(s)
  })
  const sync=()=>{if(!document.hidden)void control('sync')}
  document.addEventListener('visibilitychange',sync)
  return ()=>{alive=false;void listener.then(l=>l.remove());document.removeEventListener('visibilitychange',sync)}
 },[])
 useEffect(()=>{
  if(!ios)return
  const generation=++token.current
  const valid=()=>generation===token.current
  if(!id){void control('stop');publish();return}
  const entries=(shuffle?options.order.current.map(i=>items[i]):items).filter(s=>s&&(s.file||s.remote||s.radio))
  const paths=new Map<string,string>()
  const push=()=>native.queue({token:generation,id,repeatMode:repeat,play:options.resume.current,
   items:entries.filter(s=>!s.file||paths.has(s.id)).map(({id,title,artist,remote,radio})=>({id,title,artist,remote,radio,path:paths.get(id)}))})
  async function prepare(){
   const selected=entries.find(s=>s.id===id)
   if(!selected)return
   if(selected.file){
    await native.command({action:'hold',id})
    paths.set(id,await stage(selected.file,id))
   }
   if(!valid())return
   await native.configure(readMix())
   if(!valid())return
   await push()
   if(valid())cover(id,latest.current.art)
   // Cache in playback order, without loading the complete library into JS memory.
   const i=entries.indexOf(selected)
   let dirty=false
   for(let j=1;j<entries.length&&valid();j++){
    const song=entries[(i+j)%entries.length]
    if(!song.file)continue
    try{paths.set(song.id,await stage(song.file,song.id))}catch{continue}
    dirty=true
    if(valid()&&(j<3||(j&(j-1))===0)){await push();dirty=false}
   }
   if(valid()&&dirty)await push()
  }
  void prepare().catch(()=>{if(valid()){options.resume.current=false;options.playing(false);options.fail('Не удалось подготовить аудио')}})
  return ()=>{token.current++}
 },[id,key,repeat,shuffle])
 useEffect(()=>{if(ios&&id&&art)cover(id,art)},[id,art])

}
