import {Capacitor,registerPlugin,type PluginListenerHandle} from '@capacitor/core'
import {Directory,Filesystem} from '@capacitor/filesystem'
import type {Mix} from './sound'
export const ios=Capacitor.getPlatform()==='ios'
export const nativeAudio=ios && localStorage.getItem('deWibe.webAudio')!=='1'
export type Song={id:string,title:string,artist:string,file?:File,remote?:string,radio?:boolean}
export type State={id:string,token:number,playing:boolean,time:number,duration:number,completed?:string,error?:string}
interface Player{
 cacheKey(data:{id:string}):Promise<{key:string}>
 exportProfile(data:{json:string}):Promise<void>
 queue(data:{items:object[],id:string,token:number,repeatMode:number,play:boolean}):Promise<void>
 command(data:{action:string,time?:number,id?:string}):Promise<void>
 configure(mix:Mix):Promise<void>
 artwork(data:{id:string,base64:string}):Promise<void>
 addListener(event:'state',callback:(state:State)=>void):Promise<PluginListenerHandle>
 login():Promise<void>
 request(data:{path:string,body?:string}):Promise<{status:number,body:string}>
}
export const native=registerPlugin<Player>('WibeAudio')
export function control(action:string,time?:number){
 return native.command({action,time}).catch(()=>{})
}
export async function server(path:string,options:RequestInit={}){
 if(!ios||!path.startsWith('/api/'))return fetch(path,options)
 const result=await native.request({path,body:typeof options.body==='string'?options.body:undefined})
 if(options.signal?.aborted)throw new DOMException('Aborted','AbortError')
 return new Response(result.body,{status:result.status,headers:{'content-type':'application/json'}})
}
const directory=Directory.Cache
const pending=new Map<File,Promise<string>>()
const prefix='dewibe-audio/'
const base64=(b:Blob)=>new Promise<string>((resolve,reject)=>{
 const reader=new FileReader()
 reader.onload=()=>resolve(String(reader.result).split(',')[1])
 reader.onerror=()=>reject(reader.error)
 reader.readAsDataURL(b)
})
async function cache(file:File,id:string){
 const {key}=await native.cacheKey({id})
 const name=key+'.'+(file.name.match(/\.([a-z0-9]{1,6})$/i)?.[1]||'mp3')
 const path=prefix+name
 if((await Filesystem.stat({directory,path}).catch(()=>null))?.size===file.size)return name
 const tmp=path+'.part'
 try{
  for(let offset=0;offset<file.size;offset+=524288){
   const data=await base64(file.slice(offset,offset+524288))
   if(offset===0)await Filesystem.writeFile({directory,path:tmp,data,recursive:true})
   else await Filesystem.appendFile({directory,path:tmp,data})
  }
  await Filesystem.rename({directory,from:tmp,to:path})
  return name
 }catch(e){await Filesystem.deleteFile({directory,path:tmp}).catch(()=>{});throw e}
}
export function stage(file:File,id:string){
 const task=pending.get(file)??cache(file,id).finally(()=>pending.delete(file))
 pending.set(file,task)
 return task
}
export async function purge(){
 await Promise.allSettled([...pending.values()])
 await Filesystem.rmdir({directory,path:'dewibe-audio',recursive:true}).catch(()=>{})
}
export function cover(id:string,src:string){
 const image=new Image()
 image.crossOrigin='anonymous'
 image.onload=()=>{
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=420
  try{
   canvas.getContext('2d')!.drawImage(image,0,0,420,420)
   void native.artwork({id,base64:canvas.toDataURL('image/jpeg',.84).split(',')[1]}).catch(()=>{})
  }catch{/* Remote images may not allow canvas export. */}
 }
 image.src=src
}
