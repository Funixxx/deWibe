const reply=(data,status=200)=>Response.json(data,{status,headers:{'cache-control':'private, no-store'}})
const fail=(status)=>reply({error:status},status)
export async function chat(req,db){
 const user=req.headers.get('oai-authenticated-user-id')
 if(!user)return fail(401)
 if(req.method!=='POST'||req.headers.get('content-type')!=='application/json'||req.headers.get('x-dewibe')!=='chat')return fail(403)
 if(Number(req.headers.get('content-length'))>180000)return fail(413)
 const data=await req.json().catch(()=>null)
 if(!data)return fail(400)
 const {action,peer}=data, now=Date.now()
 const sql=(q,...values)=>db.prepare(q).bind(...values)
 if(action==='join'){
  const {name,photo}=data
  if(typeof name!=='string'||!name.trim()||name.length>32||typeof photo!=='string'||photo.length>160000||(photo&&!/^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(photo)))return fail(400)
  await sql('INSERT INTO people(account,name,photo,seen) VALUES(?,?,?,?) ON CONFLICT(account) DO UPDATE SET name=excluded.name,photo=excluded.photo,seen=excluded.seen',user,name.trim(),photo,now).run()
 }
 const me=await sql('SELECT id,seen FROM people WHERE account=?',user).first()
 if(!me)return action==='sync'?reply({joined:false,users:[],messages:[]}):fail(403)
 const id=me.id
 if(action==='away'){
  await sql('UPDATE people SET seen=0 WHERE id=?',id).run()
  return reply({ok:true})
 }
 if(!['sync','send','join'].includes(action))return fail(400)
 if(peer!=null&&(!Number.isSafeInteger(peer)||peer===id||peer<=0))return fail(400)
 if(now-me.seen>16000)await sql('UPDATE people SET seen=? WHERE id=?',now,id).run()
 if(action==='send'){
  if(!peer||typeof data.body!=='string'||!data.body.trim()||data.body.length>2000)return fail(400)
  if(!await sql('SELECT id FROM people WHERE id=?',peer).first())return fail(404)
  await sql('INSERT INTO messages(sender,recipient,body,sent) VALUES(?,?,?,?)',id,peer,data.body.trim(),now).run()
 }
 let messages=[],more=false
 if(peer){
  const before=Number.isSafeInteger(data.before)?data.before:Number.MAX_SAFE_INTEGER
  const rows=await sql('SELECT id,sender,body,sent FROM messages WHERE ((sender=? AND recipient=?) OR (sender=? AND recipient=?)) AND id<? ORDER BY id DESC LIMIT 81',id,peer,peer,id,before).all()
  messages=rows.results.slice(0,80).reverse().map(m=>({id:m.id,mine:m.sender===id,body:m.body,sent:m.sent}))
  more=rows.results.length>80
  if(data.before)return reply({messages,more})
  if(messages.length)await sql('UPDATE messages SET opened=? WHERE sender=? AND recipient=? AND opened IS NULL AND id<=?',now,peer,id,messages.at(-1).id).run()
 }
 const rows=await sql(`SELECT p.id,p.name,p.photo,p.seen,m.body AS last,m.sent,
 (SELECT count(*) FROM messages WHERE recipient=? AND sender=p.id AND opened IS NULL) AS unread
 FROM people p LEFT JOIN messages m ON m.id=(SELECT id FROM messages WHERE (sender=? AND recipient=p.id) OR (recipient=? AND sender=p.id) ORDER BY id DESC LIMIT 1)
 WHERE p.id<>? ORDER BY m.id DESC,p.seen DESC`,id,id,id,id).all()
 const users=rows.results.map(({seen,...u})=>({...u,online:seen>now-55000}))
 return reply({joined:true,users,messages,more})
}
