self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(version)
 await Promise.all(files.map(async path=>{
   const response=await fetch(path,{cache:'reload',redirect:'error'})
   if(!response.ok || (path!=='/' && response.headers.get('content-type')?.includes('text/html'))) throw Error(path)
   await cache.put(path,response)
 }))
 await self.skipWaiting()
})()))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith('dewibe-')&&key!==version)await caches.delete(key)
 await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
 const req=event.request,u=new URL(req.url)
 if(req.method!=='GET'||u.origin!==location.origin||u.search||!files.includes(u.pathname))return
 event.respondWith((async()=>{
   const cache=await caches.open(version)
   const hit=await cache.match(req)
   if(!hit)return fetch(req)
   return u.pathname==="/wibe.mp3"?ranged(req,hit):hit
 })())
})
self.addEventListener('message',event=>{
 if(event.data?.type==='check' && event.data.entry?.startsWith('/assets/')){
   event.source?.postMessage({type:'release',changed:!files.includes(event.data.entry)})
 }
})

async function ranged(req,response){
 const bytes=req.headers.get('range')?.match(/^bytes=(\d+)-(\d*)$/)
 if(!bytes||response.status!==200)return response
 const data=await response.arrayBuffer(),n=data.byteLength
 const start=Number(bytes[1]),end=bytes[2]?Math.min(n-1,Number(bytes[2])):n-1
 if(start>end)return new Response(null,{status:416,headers:{'content-range':'bytes */'+n}})
 return new Response(data.slice(start,end+1),{status:206,headers:{'content-type':'audio/mpeg','accept-ranges':'bytes','content-length':String(end-start+1),'content-range':'bytes '+start+'-'+end+'/'+n}})
}
