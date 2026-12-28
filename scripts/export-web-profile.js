// Run in the inspector of your own existing deWibe tab or installed PWA.
// Local export only. No cookie, sign-in or audio data is included.
(async()=>{
 if(location.origin!=='https://dewibe-pocket.gooddance128.chatgpt.site')throw Error('Открой deWibe')
 const read=(key,fallback)=>JSON.parse(localStorage.getItem(key)??'null')??fallback
 const key='deWibe.profile.v1'
 const profile=await new Promise(resolve=>{
  const r=indexedDB.open('deWibe.profile')
  r.onupgradeneeded=()=>r.transaction.abort()
  r.onerror=()=>resolve(null)
  r.onsuccess=()=>{
   const db=r.result
   if(!db.objectStoreNames.contains('profiles')){db.close();resolve(null);return}
   const q=db.transaction('profiles').objectStore('profiles').get(key)
   q.onsuccess=()=>resolve(q.result)
   q.onerror=()=>resolve(null)
   db.close()
  }
 })||read(key,{name:'Слушатель',photo:'',bio:'',year:new Date().getFullYear()})
 const data={version:1,profile,lists:read(key+'.music',[]),youtube:read('deWibe.youtube.links.v1',[]),mix:read('deWibe.mix.v1',{scene:'clean',levels:[0,0,0]}),plays:read('deWibe.listens.v1',{})}
 const a=document.createElement('a')
 a.download='deWibe.json'
 a.href=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}))
 a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),30000)
})()
