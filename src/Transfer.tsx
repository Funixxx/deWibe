import {ios,native} from './ios'
import {useRef} from 'react'
import {Download,Upload} from 'lucide-react'
import {listKey,readLocalLists} from './flowLists'
import {linkKey,readLists} from './playlistLink'
import {mixKey,readMix} from './sound'
import {loadPerson,savePerson} from './profileStorage'

const counts='deWibe.listens.v1'
export function Transfer(){
 const picker=useRef<HTMLInputElement>(null)
 async function save(){
  const data={version:1,profile:await loadPerson(),lists:readLocalLists(),youtube:readLists(),mix:readMix(),plays:JSON.parse(localStorage.getItem(counts)||'{}')}
  if(ios)return native.exportProfile({json:JSON.stringify(data)})
  const file=new File([JSON.stringify(data)],'deWibe.json',{type:'application/json'})
  if(navigator.canShare?.({files:[file]})){await navigator.share({files:[file]});return}
  const link=document.createElement('a')
  link.download=file.name;link.href=URL.createObjectURL(file);link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),30000)
 }
 async function restore(file:File){
  if(file.size>30000000)throw Error()
  const {version,profile,lists,youtube,mix,plays}=JSON.parse(await file.text())
  if(version!==1||typeof profile?.name!=='string'||typeof profile.bio!=='string'||!Number.isInteger(profile.year)
    ||![profile.photo,profile.cover??''].every(v=>typeof v==='string'&&(!v||/^data:image\/(png|jpeg|gif|webp);base64,/i.test(v)))
    ||!Array.isArray(lists)||!lists.every(l=>typeof l?.name==='string'&&Array.isArray(l.keys)&&l.keys.every((k:unknown)=>typeof k==='string'))
    ||!Array.isArray(youtube)||!youtube.every(l=>typeof l?.name==='string'&&typeof l.id==='string'&&/^[-\w]{10,128}$/.test(l.id))
    ||!plays||typeof plays!=='object'||!Object.values(plays).every(n=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0)
    ||!Array.isArray(mix?.levels)||mix.levels.length!==3||!mix.levels.every(Number.isFinite))throw Error()
  if(!confirm('Заменить профиль, настройки звука, счётчики и плейлисты на устройстве? Аудиофайлы и серверная коллекция сохранятся.'))return
  const entries:[string,unknown][]=[[listKey,lists],[linkKey,youtube],[mixKey,mix],[counts,plays]]
  const old=entries.map(([key])=>localStorage.getItem(key))
  try{
   entries.forEach(([key,value])=>localStorage.setItem(key,JSON.stringify(value)))
   await savePerson(profile)
  }catch(e){entries.forEach(([k],i)=>old[i]===null?localStorage.removeItem(k):localStorage.setItem(k,old[i]!));throw e}
  location.reload()
 }
 return <>
  <button className="mix-row" onClick={()=>save().catch(e=>{if(e.name!=='AbortError')alert('Не удалось сохранить копию')})}><Download/>Экспорт профиля и плейлистов</button>
  <input hidden ref={picker} type="file" accept=".json" onChange={e=>{
    const f=e.target.files?.[0];e.target.value=''
    if(f)void restore(f).catch(()=>alert('Не удалось импортировать копию deWibe'))
  }}/>
  <button className="mix-row" onClick={()=>picker.current?.click()}><Upload/>Импорт из файла</button>
 </>
}
