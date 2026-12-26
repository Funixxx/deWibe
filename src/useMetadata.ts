import {catStamp} from "./catShape"
import {useEffect,useRef,useState} from 'react'
import {parseBlob,selectCover} from 'music-metadata'

type Track = {title:string;artist:string;art:string;duration?:number}

function fallback(f:File):Track {
  const name=f.name.replace(/\.[^.]+$/,'') || f.name
  const pair=name.match(/^(.+?)\s+[-–—]\s+(.+)$/)
  const hue=195+Array.from(name).reduce((n,c)=>n+c.charCodeAt(0),0)%45
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">
    <defs><linearGradient id="sky" x2="1" y2="1"><stop stop-color="#f0f8ff"/><stop offset="1" stop-color="hsl(${hue},74%,68%)"/></linearGradient></defs>
    <rect width="400" height="400" fill="url(#sky)"/>
    <g fill="none" stroke="#fff" stroke-opacity=".5">${Array.from({length:14},(_,i)=>`<circle cx="200" cy="200" r="${70+i*7}"/>`).join('')}</g>
    ${catStamp}
  </svg>`
  return {title:pair?.[2]||name,artist:pair?.[1]||'',art:'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)}
}

async function readTags(file:File,base:Track){
  const track={...base}
  try {
    const {common,format}=await parseBlob(file,{duration:false,skipPostHeaders:false})
    track.duration=format.duration
    track.title=common.title?.trim() || base.title
    track.artist=common.artist?.trim() || common.artists?.join(', ') || common.albumartist?.trim() || base.artist
    const front=selectCover(common.picture)
    const pictures=common.picture || []
    for(const pic of front?[front,...pictures.filter(p=>p!==front)]:pictures){
      if(!pic.data.length)continue
      const url=URL.createObjectURL(new Blob([new Uint8Array(pic.data)],{type:pic.format}))
      try{
        const image=new Image()
        image.src=url
        await image.decode()
        track.art=url
        break
      }catch{URL.revokeObjectURL(url)}
    }
  }catch{ /* Untagged or damaged audio remains available by filename. */ }
  return track
}

export function useMetadata(files:File[]){
  const [results,setResults]=useState<Map<File,Track>>(new Map())
  const cache=useRef(new Map<File,Track>())
  useEffect(()=>()=>{
    for(const track of cache.current.values())if(track.art.startsWith('blob:'))URL.revokeObjectURL(track.art)
    cache.current.clear()
  },[])
  useEffect(()=>{
    if(!files.length){
      for(const track of cache.current.values())if(track.art.startsWith('blob:'))URL.revokeObjectURL(track.art)
      cache.current.clear()
      setResults(new Map())
      return
    }
    let stopped=false
    async function scan(){
      let batch=0
      for(const file of files){
        if(cache.current.has(file))continue
        const track=await readTags(file,fallback(file))
        if(stopped){
          if(track.art.startsWith('blob:'))URL.revokeObjectURL(track.art)
          return
        }
        cache.current.set(file,track)
        if(++batch===1 || batch%10===0)setResults(new Map(cache.current))
      }
      if(!stopped && batch>1)setResults(new Map(cache.current))
    }
    void scan()
    return ()=>{stopped=true}
  },[files])
  return files.map(file=>results.get(file) || fallback(file))
}
