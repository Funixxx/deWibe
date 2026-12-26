export type Person={name:string,bio:string,photo:string,cover?:string,year:number}
const key='deWibe.profile.v1'
export function initialPerson():Person{
 try{const p=JSON.parse(localStorage.getItem(key)||'null');if(p)return p}catch{}
 return {name:'Слушатель',photo:'',bio:'',year:new Date().getFullYear()}
}
function open(){
 return new Promise<IDBDatabase>((ok,fail)=>{
  const req=indexedDB.open('deWibe.profile',1)
  req.onupgradeneeded=()=>req.result.createObjectStore('profiles')
  req.onerror=()=>fail(req.error)
  req.onsuccess=()=>ok(req.result)
 })
}
export async function loadPerson(){
 const db=await open()
 return new Promise<Person>((ok,fail)=>{
  const r=db.transaction('profiles').objectStore('profiles').get(key)
  r.onsuccess=()=>ok(r.result||initialPerson())
  r.onerror=()=>fail(r.error)
  db.close()
 })
}
export async function savePerson(p:Person){
 const db=await open()
 return new Promise<void>((ok,fail)=>{
  const t=db.transaction('profiles','readwrite')
  t.objectStore('profiles').put(p,key)
  t.oncomplete=()=>{window.dispatchEvent(new Event('profile-saved'));ok()}
  t.onabort=()=>fail(t.error)
  db.close()
 })
}
export async function picture(file:File){
 const src=await new Promise<string>((ok,fail)=>{
  const reader=new FileReader()
  reader.onload=()=>ok(String(reader.result))
  reader.onerror=()=>fail(reader.error)
  reader.readAsDataURL(file)
 })
 const img=new Image()
 img.src=src
 await img.decode()
 return src
}
export async function chatIdentity(){
 const {name,photo}=await loadPerson().catch(initialPerson)
 if(!photo)return {name,photo:''}
 const img=new Image()
 img.src=photo
 await img.decode()
 const canvas=document.createElement('canvas')
 canvas.width=canvas.height=112
 const s=Math.min(img.naturalHeight,img.naturalWidth)
 canvas.getContext('2d')!.drawImage(img,(img.naturalWidth-s)/2,(img.naturalHeight-s)/2,s,s,0,0,112,112)
 return {name,photo:canvas.toDataURL('image/jpeg',.86)}
}
