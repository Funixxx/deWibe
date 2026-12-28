import {server} from './ios'
import {normalizeName,searchCatalog,songInfo,type Entry} from './catalog'
type Recording={title:string,artist:string,art:string,duration?:number}
type Service='Apple Music'|'Deezer'
export type Reference=Recording & {service:Service,embed:string,url:string}
export type Result=Recording & {local?:number,audio?:Entry,refs?:Reference[]}
const edits=/(?:^| )(?:type beat|free for non profit|free for profit|free beat|beat remake|instrumental|karaoke|cover|remix|rework|mashup|slowed|reverb|sped up|nightcore|flip|bootleg|кавер|ремикс|минус|минусовка|караоке|тайп бит)(?: |$)/
export const names=['Apple Music','Deezer','Audius'] as const
const letters=Object.fromEntries(Array.from('абвгдеёжзийклмнопрстуфхцчшщъыьэюя').map((c,i)=>[c,'a b v g d e e zh z i y k l m n o p r s t u f kh ts ch sh shch _ y _ e yu ya'.split(' ')[i]]))
function searchKey(value:string){
 return normalizeName(value).replace(/[а-яё]/g,c=>letters[c]==='_'?'':letters[c])
}
export async function lookup(service:typeof names[number],term:string,signal:AbortSignal):Promise<Result[]>{
 if(service==='Audius')return (await searchCatalog(term,signal)).map(audio=>({...audio,audio}))
 const query=encodeURIComponent(term)
 const apple=service==='Apple Music'
 const country=/[а-яё]/i.test(term)?'ru':'us'
 const response=await server(apple?'https://itunes.apple.com/search?term='+query+'&media=music&entity=song&country='+country+'&limit=25':'/api/deezer?q='+query,{signal,credentials:apple?'omit':'same-origin',referrerPolicy:'no-referrer'})
 if(!response.ok)throw Error(service)
 const json=await response.json()
 const rows=apple?json.results:json.data
 if(!Array.isArray(rows))throw Error(service)
 const out:Result[]=[]
 for(const t of rows){
  const id=apple?t.trackId:t.id
  const title=apple?t.trackName:t.title,artist=apple?t.artistName:t.artist?.name
  if(!Number.isSafeInteger(id)||!artist||!title)continue
  if(apple&&!Number.isSafeInteger(t.collectionId))continue
  const art=(apple?t.artworkUrl100:t.album?.cover_medium)||'/covers/wibe.jpg'
  const duration=apple?Math.round(t.trackTimeMillis/1000):t.duration
  const path=apple&&typeof t.trackViewUrl==='string'&&t.trackViewUrl.startsWith('https://music.apple.com/')?
   t.trackViewUrl.slice('https://music.apple.com'.length).split('&')[0]:'/'+country+'/album/'+t.collectionId+'?i='+id
  const embed=apple?'https://embed.music.apple.com'+path:'https://widget.deezer.com/widget/dark/track/'+id+'?tracklist=false'
  const url=apple?'https://music.apple.com'+path:'https://www.deezer.com/track/'+id
  out.push({artist,title,art,duration,refs:[{service,embed,url,title,artist,art,duration}]})
 }
 return out
}
export function localResults(tracks:Recording[]):Result[]{
 return tracks.map((track,local)=>{
  const parsed=track.artist==='YouTube'?songInfo(track.title):null
  return {...track,...parsed,local}
 })
}
export function rank(term:string,rows:Result[],includeEdits=false){
 const q=searchKey(term)
 if(!q)return []
 const words=q.split(' ')
 const groups=new Map<string,{item:Result,score:number}>()
 for(const row of rows){
  const a=searchKey(row.artist),t=searchKey(row.title)
  const text=a+' '+t
  const tokens=text.split(' ')
  if(!words.every(w=>tokens.some(token=>token.startsWith(w))))continue
  const version=edits.test(normalizeName(row.title))&&!edits.test(normalizeName(term))
  if(version&&!includeEdits&&q!==t&&q!==text)continue
  const score=(a===q?120:q===text||q===t+' '+a?115:t===q?100:a.startsWith(q+' ')?85:words.every(w=>a.split(' ').includes(w))?75:t.startsWith(q+' ')?60:30)
   +(row.local!=null?6:row.audio?4:0)-(version?20:0)
  const uid=(row.local!=null&&includeEdits?'local:'+row.local:a+'\n'+t)
  const existing=groups.get(uid)
  if(!existing){groups.set(uid,{item:{...row,refs:row.refs?.slice()},score});continue}
  const item=existing.item
  if(row.refs){
   item.refs??=[]
   for(const ref of row.refs)if(!item.refs.some(x=>x.service===ref.service))item.refs.push(ref)
  }
  if(row.audio&&!item.audio)item.audio=row.audio
  if(row.local!=null&&item.local==null)item.local=row.local
  existing.score=Math.max(existing.score,score)
 }
 const sorted=[...groups.values()].sort((a,b)=>b.score-a.score).map(v=>v.item)
 const artist=sorted.some(v=>searchKey(v.artist)===q)
 return artist&&!includeEdits?sorted.filter(v=>searchKey(v.artist)===q||searchKey(v.title)===q||v.artist.split(/\s*(?:,|&| feat\.? | x )\s*/i).some(s=>searchKey(s)===q)):sorted
}
