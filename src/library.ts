const table='tracks'
export const identity=(file:File)=>JSON.stringify([file.name,file.lastModified,file.size])
const lastKey='pustyshka.lastTrack'
export function remember(file?:File){
  try{
    if(file)localStorage.setItem(lastKey,identity(file))
    else localStorage.removeItem(lastKey)
  }catch{ /* The browser may disable preference storage. */ }
}
export function lastIndex(files:File[]){
  try{return Math.max(0,files.findIndex(f=>identity(f)===localStorage.getItem(lastKey)))}
  catch{return 0}
}

function openDB(){
  return new Promise<IDBDatabase>((resolve,reject)=>{
    const req=indexedDB.open('pustyshka.library',1)
    req.onupgradeneeded=()=>{
      const store=req.result.createObjectStore(table,{autoIncrement:true})
      store.createIndex('identity','key',{unique:true})
    }
    req.onerror=()=>reject(req.error)
    req.onblocked=()=>reject(new Error('blocked'))
    req.onsuccess=()=>resolve(req.result)
  })
}
async function transact<T>(mode:IDBTransactionMode,run:(store:IDBObjectStore)=>IDBRequest<T>){
  const db=await openDB()
  try{
    return await new Promise<T>((resolve,reject)=>{
      const tx=db.transaction(table,mode)
      const req=run(tx.objectStore(table))
      tx.oncomplete=()=>resolve(req.result)
      tx.onabort=()=>reject(tx.error || req.error)
    })
  }finally{db.close()}
}
export async function restore(){
  const rows=await transact('readonly',s=>s.getAll())
  return rows.map((row:{file:File})=>row.file)
}
export async function save(file:File){
  // Take an independent snapshot, processing one file at a time.
  const copy=new File([await file.arrayBuffer()],file.name,{type:file.type,lastModified:file.lastModified})
  try{await transact('readwrite',s=>s.add({key:identity(file),file:copy}))}
  catch(error){
    if(!(error instanceof DOMException && error.name==='ConstraintError'))throw error
  }
}
export function clearLibrary(){return transact('readwrite',s=>s.clear())}
