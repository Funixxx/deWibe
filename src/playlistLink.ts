export type SavedList={id:string,name:string}
const allowed=new Set(['music.youtube.com','youtube.com','www.youtube.com','m.youtube.com','youtu.be'])
const valid=/^[a-zA-Z0-9_-]{10,128}$/
export const linkKey='deWibe.youtube.links.v1'
export function playlistId(input:string){
 try{
  const raw=input.trim()
  const url=new URL(/^https?:\/\//i.test(raw)?raw:'https://'+raw)
  if(!['https:','http:'].includes(url.protocol)||!allowed.has(url.hostname)||url.username||url.password||url.port)return null
  const path=url.pathname.replace(/\/$/,'')
  if(url.hostname==='youtu.be'?!/^\/[\w-]{11}$/.test(path):!['/playlist','/watch','/embed/videoseries'].includes(path))return null
  const id=url.searchParams.get('list')||''
  return valid.test(id)?id:null
 }catch{return null}
}
export function readLists():SavedList[]{
 try{
  const saved=JSON.parse(localStorage.getItem(linkKey)||'[]')
  return Array.isArray(saved)?saved.filter(v=>typeof v?.id==='string'&&valid.test(v.id)&&typeof v.name==='string'):[]
 }catch{return []}
}
export function addList(lists:SavedList[],id:string){
 if(lists.some(item=>item.id===id))return lists
 let n=lists.length+1
 while(lists.some(item=>item.name==='Плейлист '+n))n++
 return [{id,name:'Плейлист '+n},...lists]
}
