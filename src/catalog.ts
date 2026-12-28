import {server} from './ios'
import {useEffect,useState,useRef} from 'react'

export type Entry={uid:string,title:string,artist:string,art:string,duration:number}
export type Meta={title:string,artist:string,duration?:number}
const api='https://api.audius.co/v1'
export const stream=(track:Entry)=>api+'/tracks/'+encodeURIComponent(track.uid.slice(7))+'/stream?app_name=deWibe'
export async function searchCatalog(query:string,signal:AbortSignal):Promise<Entry[]>{
 const params=new URLSearchParams({query:query.trim(),limit:'25',app_name:'deWibe'})
 const response=await fetch(api+'/tracks/search?'+params,{signal,credentials:'omit',referrerPolicy:'no-referrer'})
 if(!response.ok)throw Error('catalog')
 const {data}=await response.json()
 if(!Array.isArray(data))throw Error('catalog')
 const found=new Map<string,Entry>()
 for(const t of data){
  if(!t?.id||!/^[-\w]{1,60}$/.test(t.id)||!t.title||!t.user?.name||t.is_delete||t.is_unlisted||t.is_streamable===false||t.is_stream_gated||t.stream_conditions||t.access?.stream===false)continue
  const image=t.artwork?.['480x480']||t.artwork?.['150x150']
  const uid='audius:'+t.id
  found.set(uid,{uid,title:t.title,artist:t.user.name,art:/^https:\/\//.test(image)?image:'/covers/wibe.jpg',duration:Number(t.duration)||0})
 }
 return [...found.values()]
}

export function songInfo(raw:string,author='',duration=0):Meta|null{
 const text=raw.replace(/[(\[]\s*(?:official\s+)?(?:music video|video|audio|visualizer|lyric video|lyrics|official)\s*[)\]]/gi,'').trim()
 const pair=text.match(/^(.+?)\s+[-–—]\s+(.+)$/)
 const artist=pair?.[1]||(/ - Topic$/i.test(author)?author.replace(/ - Topic$/i,''):'')
 const title=pair?.[2]||text
 return artist.trim()&&title.trim()?{artist:artist.trim(),title:title.trim(),duration}:null
}
export const normalizeName=(s:string)=>s.normalize('NFKC').toLowerCase().replace(/ё/g,'е').replace(/[À-ž]/g,c=>c.normalize('NFD').replace(/[\u0300-\u036f]/g,'')).replace(/[^\p{L}\p{N}]+/gu,' ').trim()
export function matchIndex(song:Meta,items:Meta[]){
 const artist=normalizeName(song.artist),title=normalizeName(song.title)
 if(!artist||!title)return -1
 const matches=items.flatMap((it,i)=>{
  if(normalizeName(it.artist)!==artist||normalizeName(it.title)!==title)return []
  if(song.duration&&it.duration&&Math.abs(song.duration-it.duration)>4)return []
  return [i]
 })
 return matches.length===1?matches[0]:-1
}
async function cloud(action:string,item?:Entry){
 const r=await server('/api/collection',{method:'POST',headers:{'content-type':'application/json','x-dewibe':'collection'},body:JSON.stringify({action,item})})
 if(!r.ok)throw Error('collection')
 return r.json()
}
export function useCollection(guest:boolean,inform:(s:string)=>void){
 const [saved,setSaved]=useState<Entry[]>([])
 const [busy,setBusy]=useState(false)
 const version=useRef(0)
 useEffect(()=>{
  if(guest){setSaved([]);return}
  let dead=false
  async function refresh(){
   const token=++version.current
   try{
    const rows=await cloud('list')
    if(!dead&&token===version.current&&Array.isArray(rows))setSaved(rows)
   }catch{if(!dead)inform('Не удалось обновить избранное Audius')}
  }
  void refresh()
  window.addEventListener('focus',refresh)
  return ()=>{dead=true;window.removeEventListener('focus',refresh)}
 },[guest])
 async function change(item:Entry){
  if(guest||busy)return
  const remove=saved.some(t=>t.uid===item.uid)
  setBusy(true);version.current++
  try{
   await cloud(remove?'remove':'add',item)
   version.current++
   setSaved(old=>remove?old.filter(t=>t.uid!==item.uid):[...old.filter(t=>t.uid!==item.uid),item])
  }catch{inform('Избранное не изменилось. Проверь подключение.')}
  finally{setBusy(false)}
 }
 return {saved,busy,change}
}

export function useMatches(enabled:boolean,id:string|undefined,info:Meta|null){
 const [hits,setHits]=useState<Record<string,Entry|null>>({})
 const title=info?.title,artist=info?.artist,duration=info?.duration
 useEffect(()=>{
  if(!enabled||!id||!artist||!title||hits[id]!==undefined)return
  const controller=new AbortController()
  const timer=setTimeout(async()=>{
   try{
    const results=await searchCatalog(artist+' '+title,controller.signal)
    const index=matchIndex({artist,title,duration},results)
    if(!controller.signal.aborted)setHits(old=>({...old,[id]:results[index]??null}))
   }catch{/* An unreachable catalogue does not interrupt the original source. */}
  },600)
  return ()=>{clearTimeout(timer);controller.abort()}
 },[enabled,id,artist,title,duration,hits])
 return hits
}
