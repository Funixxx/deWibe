export default {
 async fetch(req,env){
  const path=new URL(req.url).pathname
  if(path==='/api/deezer')return discovery(req)
  if(path==='/api/chat')return chat(req,env.DB)
  if(path==='/api/collection')return collection(req,env.DB)
  const item=assets[path==='/'?'/index.html':path]
  if(!item||!['GET','HEAD'].includes(req.method))return new Response('Not found',{status:404})
  const [type,data,binary]=item
  const body=req.method==='HEAD'?null:binary?decode(data):data
  const response=new Response(body,{headers:{'content-type':type,'cache-control':path.startsWith('/assets/')?'private,max-age=31536000,immutable':'private,no-cache'}})
  if(type!=='audio/mpeg')return response
  response.headers.set('accept-ranges','bytes')
  return ranged(req,response)
 }
}
function decode(data){
 const raw=atob(data),buffer=new Uint8Array(raw.length)
 for(let i=0;i<raw.length;i++)buffer[i]=raw.charCodeAt(i)
 return buffer
}
