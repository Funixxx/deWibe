import {server} from '../../ios'
import {usePlayerDialog} from '../../usePlayerDialog'
// Adapted from Chat Bubble by @kavikatiyar for deWibe's private messages.
import {useEffect,useRef,useState} from 'react'
import {motion,AnimatePresence} from 'framer-motion'
import {MessageCircle,X,ChevronLeft,Send} from 'lucide-react'
import {chatIdentity} from '../../profileStorage'
import './chat.css'
type Person={id:number,name:string,photo:string,online:boolean,unread:number,last?:string}
type Message={id:number,mine:boolean,body:string,sent:number}
type Data={joined:boolean,users:Person[],messages:Message[],more:boolean}
async function request(action:string,params:object={}):Promise<Data>{
 const r=await server('/api/chat',{method:'POST',headers:{'content-type':'application/json','x-dewibe':'chat'},body:JSON.stringify({action,...params}),keepalive:action==='away'})
 if(!r.ok||!r.headers.get('content-type')?.includes('application/json'))throw Error()
 return r.json()
}
function Avatar({user}:{user:Person}){
 return <span className="chat-avatar" data-live={user.online} title={user.name}>{user.photo?<img alt="" src={user.photo}/>:Array.from(user.name)[0].toUpperCase()}</span>
}
const clock=new Intl.DateTimeFormat('ru',{hour:'2-digit',minute:'2-digit'})
export function ChatBubble({onOpen,hidden}:{onOpen:()=>void,hidden:boolean}){
 const {dismiss,dialogProps}=usePlayerDialog()
 const log=useRef<HTMLDivElement>(null)
 const [open,setOpen]=useState(false)
 const [joined,join]=useState<boolean|null>(null)
 const [users,list]=useState<Person[]>([])
 const [peer,setPeer]=useState<number|null>(null)
 const [messages,show]=useState<Message[]>([])
 const [more,setMore]=useState(false)
 const [draft,write]=useState('')
 const [busy,work]=useState(false)
 const [error,warn]=useState('')
 const [refresh,check]=useState(0)

 const active=users.find(u=>u.id===peer)
 const online=users.filter(u=>u.online)
 const count=users.reduce((n,u)=>n+u.unread,0)
 const retry=()=>check(n=>n+1)
 function select(id:number|null){setPeer(id);show([]);setMore(false);write('');warn('')}
 useEffect(()=>{
  let dead=false, timer=0,sequence=0
  async function sync(){
   clearTimeout(timer)
   const current=++sequence
   if(document.hidden){
    if(joined)request('away').catch(()=>{})
    return
   }
   try{
    const d=await request('sync',{peer})
    if(dead||current!==sequence)return
    join(d.joined);list(d.users);warn('')
    if(peer){
     show(old=>{
      if(!old.length)return d.messages
      const extra=d.messages.filter(m=>m.id>old[old.length-1].id)
      return extra.length?[...old,...extra]:old
     })
     if(!log.current?.querySelector('[data-message]'))setMore(d.more)
    }
   }catch{
    if(!dead&&current===sequence){warn('Нет связи с чатом');list(old=>old.map(u=>({...u,online:false})))}
   }finally{
    if(!dead&&current===sequence&&(open||joined!==false))timer=window.setTimeout(sync,peer?3200:open?7000:22000)
   }
  }
  sync()
  document.addEventListener('visibilitychange',sync)
  window.addEventListener('online',sync)
  return ()=>{dead=true;clearTimeout(timer);document.removeEventListener('visibilitychange',sync);window.removeEventListener('online',sync)}
 },[peer,open,joined,refresh])
 useEffect(()=>{
  if(!joined)return
  const update=()=>{chatIdentity().then(p=>request('join',p)).then(retry).catch(()=>warn('Не удалось обновить профиль чата'))}
  const leave=()=>{request('away').catch(()=>{})}
  window.addEventListener('profile-saved',update)
  window.addEventListener('pagehide',leave)
  return ()=>{leave();window.removeEventListener('profile-saved',update);window.removeEventListener('pagehide',leave)}
 },[joined])
 const newest=messages.at(-1)?.id
 useEffect(()=>{
  const el=log.current
  if(el)el.scrollTop=el.scrollHeight
 },[newest])
 async function connect(){
  work(true)
  try{const d=await request('join',await chatIdentity());join(true);list(d.users);warn('')}
  catch{warn('Не удалось подключиться')}
  finally{work(false)}
 }
 async function send(){
  if(!peer||!draft.trim()||busy)return
  work(true)
  try{await request('send',{peer,body:draft.trim()});write('');retry()}
  catch{warn('Сообщение не отправлено')}
  finally{work(false)}
 }
 async function history(){
  const el=log.current
  if(!el||busy)return
  const height=el.scrollHeight
  work(true)
  try{
   const d=await request('sync',{peer,before:messages[0].id})
   show(old=>[...d.messages,...old]);setMore(d.more)
   requestAnimationFrame(()=>{el.scrollTop+=el.scrollHeight-height})
  }catch{warn('Не удалось загрузить историю')}
  finally{work(false)}
 }
 return <>
 {!hidden&&<button className="chat-trigger" aria-haspopup="dialog" aria-label={'Сообщения, в сети '+online.length+', непрочитанных '+count} onClick={()=>{
  onOpen();setOpen(true);dialogProps.ref.current?.showModal()
 }}>
  <span className="chat-symbol"><MessageCircle size={18}/>{count>0&&<b>{Math.min(99,count)}</b>}</span>
  <AnimatePresence>{online.slice(0,2).map(u=><motion.span key={u.id} initial={{opacity:0,scale:.7}} animate={{opacity:1,scale:1}} exit={{opacity:0,scale:.7}}><Avatar user={u}/></motion.span>)}</AnimatePresence>
  {online.length>2&&<small>+{online.length-2}</small>}
 </button>}
 <dialog {...dialogProps} className="player-dialog" aria-label="Сообщения" onKeyDown={e=>e.stopPropagation()} onClose={()=>{setOpen(false);select(null)}}>
   <div className="dialog-shade" aria-hidden="true"/>
   <div className="dialog-edge" aria-hidden="true"/>
   <div className="chat-box">
  {open&&<div className="chat-wrap">
   <div className="chat-top">
    {active&&<button aria-label="Все сообщения" disabled={busy} onClick={()=>select(null)}><ChevronLeft/></button>}
    {active&&<Avatar user={active}/>}
    <div><h2>{active?.name||'Сообщения'}</h2><small>{active?(active.online?'В сети':'Не в сети'):joined?'В сети · '+online.length:'deWibe'}</small></div>
    <button aria-label="Закрыть сообщения" onClick={dismiss}><X size={20}/></button>
   </div>
   {error&&<button className="chat-status" onClick={retry}>{error} · Повторить</button>}
   {joined===null&&!error&&<p>Загрузка…</p>}
   {joined===false&&<div className="chat-empty"><MessageCircle size={34}/><h3>Чат с друзьями</h3><p>Участники чата с доступом к deWibe увидят твоё имя, аватар и статус. Переписка видна только вам двоим.</p><button disabled={busy} onClick={connect}>Подключить чат</button></div>}
   {joined&&!active&&<div className="chat-people">
    {!users.length&&!error&&<div className="chat-empty"><MessageCircle size={34}/><h3>Здесь пока тихо</h3><p>Друзья появятся здесь, когда получат доступ к deWibe и подключат чат.</p></div>}
    {users.map(u=><button key={u.id} onClick={()=>select(u.id)}><Avatar user={u}/><span><strong>{u.name}</strong><small>{u.last||(u.online?'В сети':'Не в сети')}</small></span>{u.unread>0&&<b>{u.unread}</b>}</button>)}
   </div>}
   {active&&<>
    <div className="chat-log" ref={log}>
     {more&&messages.length>0&&<button disabled={busy} onClick={history}>Предыдущие сообщения</button>}
     {messages.map(m=><div key={m.id} data-message={m.mine?'mine':'other'}>{m.body}<time title={new Date(m.sent).toLocaleString('ru')}>{clock.format(m.sent)}</time></div>)}
    </div>
    <form onSubmit={e=>{e.preventDefault();send()}}>
     <input type="text" aria-label="Сообщение" maxLength={2000} placeholder="Сообщение" value={draft} onChange={e=>write(e.target.value)} readOnly={busy}/>
     <button aria-label="Отправить" disabled={busy||!draft.trim()}><Send size={18}/></button>
    </form>
   </>}
  </div>}
   </div>
  </dialog>
 </>
}
