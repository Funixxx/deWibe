async function collection(req,db){
 const account=req.headers.get('oai-authenticated-user-id')
 if(!account)return fail(401)
 if(req.method!=='POST'||req.headers.get('content-type')!=='application/json'||req.headers.get('x-dewibe')!=='collection')return fail(403)
 if(Number(req.headers.get('content-length'))>4096)return fail(413)
 const body=await req.json().catch(()=>null)
 if(!body)return fail(400)
 const {action,item}=body
 if(action==='list'){
  const rows=await db.prepare('SELECT info FROM collection WHERE account=? ORDER BY added,track').bind(account).all()
  return reply(rows.results.map(r=>JSON.parse(r.info)))
 }
 if(typeof item?.uid!=='string'||!/^audius:[a-zA-Z0-9_-]{1,60}$/.test(item.uid))return fail(400)
 if(action==='remove'){
  await db.prepare('DELETE FROM collection WHERE account=? AND track=?').bind(account,item.uid).run()
 }else if(action==='add'){
  const {uid,title,artist,art,duration}=item
  if(![title,artist].every(v=>typeof v==='string'&&v.trim()&&v.length<=250)||typeof art!=='string'||art.length>1024||!(art==='/covers/wibe.jpg'||/^https:\/\/[\w.-]+\//.test(art))||!Number.isFinite(duration)||duration<0)return fail(400)
  await db.prepare('INSERT INTO collection(account,track,info,added) VALUES(?,?,?,?) ON CONFLICT(account,track) DO UPDATE SET info=excluded.info').bind(account,uid,JSON.stringify({uid,title,artist,art,duration}),Date.now()).run()
 }else return fail(400)
 return reply({ok:true})
}
