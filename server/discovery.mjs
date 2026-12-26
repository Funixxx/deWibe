// Fixed metadata-only endpoint. Do not forward cookies, client headers or audio URLs.
async function discovery(req){
 if(!req.headers.get('oai-authenticated-user-id'))return fail(401)
 const q=new URL(req.url).searchParams.get('q')?.trim()
 if(req.method!=='GET'||!q||q.length<2||q.length>160)return fail(400)
 const c=new AbortController()
 const timer=setTimeout(()=>c.abort(),8000)
 try{
  const result=await fetch('https://api.deezer.com/search?q='+encodeURIComponent(q)+'&limit=25',{signal:c.signal,redirect:'error'})
  if(!result.ok)return fail(502)
  const {data}=await result.json()
  if(!Array.isArray(data))return fail(502)
  return reply({data:data.slice(0,25).map(t=>({id:t.id,title:t.title,artist:{name:t.artist?.name},album:{cover_medium:t.album?.cover_medium},duration:t.duration}))})
 }catch{return fail(502)}
 finally{clearTimeout(timer)}
}
