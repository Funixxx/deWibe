export type Song={title:string}
export class Suggestions{
 private seen=new Set<string>()
 private previous=''
 private steps=0
 private first=0
 private last=-Infinity
 private until=0
 reset(){this.steps=0;this.last=-Infinity}
 browse(now:number){
   if(now<this.until)return false
   if(now-this.last>5000)this.reset()
   if(!this.steps)this.first=now
   this.last=now
   return ++this.steps>=20
 }
 delay(now:number){return Math.max(0,8000-(now-this.first))}
 choose(now:number,tracks:Song[],center:number){
   if(this.steps<20||now-this.last>5000||this.delay(now)>0)return
   const other=tracks.map((_,i)=>i).filter(i=>tracks[i].title!==tracks[center]?.title)
   const eligible=other.filter(i=>tracks[i].title!==this.previous)
   if(!eligible.length)return
   let pool=eligible.filter(i=>!this.seen.has(tracks[i].title))
   if(!pool.length){this.seen.clear();pool=eligible}
   const index=pool[Math.floor(Math.random()*pool.length)]
   this.previous=tracks[index].title
   this.seen.add(this.previous)
   this.until=now+45000
   this.reset()
   return index
 }
}
