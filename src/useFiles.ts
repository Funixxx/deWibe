import {ios,purge} from './ios'
import {restore,save,identity,lastIndex,clearLibrary,remember} from './library'
import {useEffect,useRef,useState} from 'react'

const isClip=(file:File)=>/\.(mp4|webm|mov)$/i.test(file.name)
export const stem=(file:File)=>file.name.replace(/\.[^.]+$/,'').normalize().toLowerCase()

export function useFiles(onFirst:(index:number)=>void){
  const [clips,setClips]=useState<File[]>([])
  const [files,setFiles]=useState<File[]>([])
  const [over,setOver]=useState(false)
  const [notice,setNotice]=useState('')
  const picker=useRef<HTMLInputElement>(null)
  const known=useRef(new Set<string>())
  const timer=useRef(0)
  function inform(message:string){
    clearTimeout(timer.current)
    setNotice(message)
    timer.current=window.setTimeout(()=>setNotice(''),4200)
  }
  const [busy,setBusy]=useState('Восстанавливаю медиатеку…')
  const [unsaved,setUnsaved]=useState(0)
  const queue=useRef(Promise.resolve())
  const pending=useRef(0)
  const clearing=useRef(false)
  const storage=useRef(true)
  useEffect(()=>{
    let cancelled=false
    queue.current=restore().then(saved=>{
      if(cancelled)return
      known.current=new Set(saved.map(identity))
      setClips(saved.filter(isClip))
      const songs=saved.filter(f=>!isClip(f))
      if(songs.length){onFirst(lastIndex(songs));setFiles(songs)}
    }).catch(()=>{
      if(cancelled)return
      storage.current=false
      inform('Хранилище недоступно. Новые треки останутся только до закрытия.')
    }).finally(()=>{if(!cancelled && !pending.current)setBusy('')})
    return ()=>{cancelled=true}
  },[])
  async function clear(){
    if(pending.current || clearing.current || !window.confirm('Очистить медиатеку в этом браузере? Исходные файлы останутся на устройстве.'))return
    clearing.current=true
    try{
      if(storage.current)await clearLibrary()
      if(ios)void purge()
      remember()
      known.current.clear()
      setFiles([]);setClips([])
      setUnsaved(0)
      onFirst(0)
      inform('Медиатека очищена')
    }catch{inform('Не удалось очистить медиатеку')}
    finally{clearing.current=false}
  }
  function add(list:FileList){
    if(clearing.current)return
    const input=Array.from(list)
    pending.current++
    setBusy('Добавляю музыку…')
    queue.current=queue.current.then(()=>importBatch(input)).finally(()=>{
      if(!--pending.current)setBusy('')
    })
  }
  async function importBatch(list:File[]){

    const first=known.current.size===0
    const fresh:File[]=[]
    let duplicates=0, skipped=0
    const names=new Set(list.filter(f=>!isClip(f)&&f.size).map(stem))
    for(const f of Array.from(list)){
      if(isClip(f)&&f.size&&f.size<=40*1024*1024&&names.has(stem(f))){
        if(!known.current.has(identity(f))){known.current.add(identity(f));fresh.push(f)}
        continue
      }
      if(!f.size || !(f.type.startsWith('audio/') || /\.(mp3|wav|flac|m4a|aac|ogg|opus|weba)$/i.test(f.name))){
        skipped++
        continue
      }
      const key=identity(f)
      if(known.current.has(key)){duplicates++;continue}
      known.current.add(key)
      fresh.push(f)
    }
    const songs=fresh.filter(f=>!isClip(f))
    if(first && songs.length)onFirst(0)
    if(songs.length)setFiles(old=>old.concat(songs))
    if(fresh.some(isClip))setClips(old=>old.concat(fresh.filter(isClip)))
    let failed=0
    for(const [i,file] of fresh.entries()){
      setBusy('Сохраняю '+(i+1)+' из '+fresh.length+'…')
      try{
        if(storage.current)await save(file)
        else failed++
      }catch{failed++}
    }
    setUnsaved(n=>n+failed)
    inform([failed && 'Только в этой вкладке: '+failed,
      fresh.length>failed && 'Сохранено: '+(fresh.length-failed), duplicates && 'Уже есть: '+duplicates,
      skipped && 'Пропущено: '+skipped].filter(Boolean).join(' · ') || 'Выбери аудиофайлы')
  }
  useEffect(()=>{
    let depth=0
    function enter(e:DragEvent){
      if(!e.dataTransfer?.types.includes('Files'))return
      e.preventDefault()
      depth++
      setOver(true)
    }
    function drag(e:DragEvent){
      e.preventDefault()
      if(e.dataTransfer)e.dataTransfer.dropEffect='copy'
    }
    function clear(){depth=0;setOver(false)}
    function leave(e:DragEvent){if(--depth<=0 || !e.relatedTarget && e.target===document.documentElement)clear()}
    function drop(e:DragEvent){
      e.preventDefault()
      clear()
      if(e.dataTransfer)add(e.dataTransfer.files)
    }
    window.addEventListener('dragenter',enter)
    window.addEventListener('dragover',drag)
    window.addEventListener('dragleave',leave)
    window.addEventListener('drop',drop)
    window.addEventListener('dragend',clear)
    return ()=>{
      clearTimeout(timer.current)
      window.removeEventListener('dragenter',enter)
      window.removeEventListener('dragover',drag)
      window.removeEventListener('dragleave',leave)
      window.removeEventListener('drop',drop)
      window.removeEventListener('dragend',clear)
    }
  },[])
  return {clips,busy,unsaved,clear,files,over,notice,inform,add,picker}
}
