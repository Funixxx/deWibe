export type LocalList={name:string,keys:string[]}
export const listKey='deWibe.profile.v1.music'
export function readLocalLists():LocalList[]{
 try{
  const data=JSON.parse(localStorage.getItem(listKey)||'[]')
  return Array.isArray(data)?data.filter(l=>typeof l?.name==='string'&&Array.isArray(l.keys)):[]
 }catch{return []}
}
export function localLists(ids:string[],saved:LocalList[]){
 const byId=new Map(ids.map((id,i)=>[id,i]))
 const all=ids.map((_,i)=>i)
 return [
  {name:'Все треки',order:all},
  ...saved.map(l=>({name:l.name,order:l.keys.flatMap(key=>byId.has(key)?[byId.get(key)!]:[])}))
 ]
}
export function videoCards(ids:string[]){
 return ids.map((id,i)=>({title:'YouTube · '+(i+1),src:'https://i.ytimg.com/vi/'+id+'/hqdefault.jpg'}))
}
