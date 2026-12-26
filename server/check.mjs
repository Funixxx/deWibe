import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import worker from '../dist/server/index.js'
const db=new DatabaseSync(':memory:')
db.exec(readFileSync('drizzle/0000_light_photon.sql','utf8'))
const env={DB:{prepare(q){return {bind(...args){const s=db.prepare(q);return {first:()=>s.get(...args),run:()=>s.run(...args),all:()=>({results:s.all(...args)})}}}}}}
const call=(name,action,params={})=>worker.fetch(new Request('https://test/api/chat',{method:'POST',headers:{'x-dewibe':'chat','content-type':'application/json','oai-authenticated-user-id':name},body:JSON.stringify({action,...params})}),env).then(r=>r.json())
assert.equal((await call('','sync')).error,401)
assert.equal((await call('A','sync')).joined,false)
for(const name of ['A','B','C'])assert.equal((await call(name,'join',{name,photo:''})).joined,true)
assert.equal((await call('A','send',{peer:2,body:'test'})).messages[0].mine,true)
assert.equal((await call('B','sync')).users[0].unread,1)
assert.equal((await call('C','sync',{peer:2})).messages.length,0)
assert.equal((await call('B','sync',{peer:1})).messages[0].body,'test')
assert.equal((await call('B','sync')).users[0].unread,0)
await call('A','away')
assert.equal((await call('B','sync')).users[0].online,false)
for(const path of ['/','/sw.js','/covers/wibe.jpg','/wibe.mp3']){
 const r=await worker.fetch(new Request('https://test'+path),env)
 assert.equal(r.status,200)
 assert.deepEqual(Buffer.from(await r.arrayBuffer()),readFileSync('dist'+(path==='/'?'/index.html':path)))
}
const range=await worker.fetch(new Request('https://test/wibe.mp3',{headers:{range:'bytes=0-1'}}),env)
assert.equal(range.status,206)
assert.equal((await range.arrayBuffer()).byteLength,2)
console.log('PASS')
db.exec(readFileSync('drizzle/0001_fuzzy_virginia_dare.sql','utf8'))
const music=(user,action,item)=>worker.fetch(new Request('https://test/api/collection',{method:'POST',headers:{'oai-authenticated-user-id':user,'content-type':'application/json','x-dewibe':'collection'},body:JSON.stringify({action,item})}),env).then(r=>r.json())
const testSong={uid:'audius:abc',title:'Track',artist:'Test',duration:99,art:'/covers/wibe.jpg'}
assert.equal((await music('','list')).error,401)
assert.equal((await music('A','add',{...testSong,uid:'../path'})).error,400)
assert.equal((await music('A','add',testSong)).ok,true)
await music('A','add',testSong)
assert.deepEqual(await music('A','list'),[testSong])
assert.deepEqual(await music('B','list'),[])
await music('B','remove',testSong)
assert.deepEqual(await music('A','list'),[testSong])
await music('A','remove',testSong)
assert.deepEqual(await music('A','list'),[])
console.log('PASS collection isolation, validation, save, dedup and deletion')
const lookupRequest=(user,term)=>worker.fetch(new Request('https://test/api/deezer?q='+encodeURIComponent(term),{headers:{'oai-authenticated-user-id':user}}),env)
assert.equal((await lookupRequest('', 'artist')).status,401)
assert.equal((await lookupRequest('A','')).status,400)
const originalFetch=globalThis.fetch
try{
 globalThis.fetch=async url=>{
  assert.equal(new URL(url).hostname,'api.deezer.com')
  assert.equal(new URL(url).searchParams.get('q'),'Test & Artist')
  return Response.json({data:[{id:234,title:'Test',artist:{name:'Artist'},duration:90,preview:'private'}]})
 }
 const {data}=await (await lookupRequest('A','Test & Artist')).json()
 assert.equal(data[0].artist.name,'Artist')
 assert.equal(data[0].preview,undefined)
}finally{globalThis.fetch=originalFetch}
console.log('PASS metadata-only search')
