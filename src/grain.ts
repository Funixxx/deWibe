export function filmGrain(){
 const tile=document.createElement('canvas')
 tile.width=tile.height=256
 const ctx=tile.getContext('2d')
 if(!ctx)return
 const pixels=ctx.createImageData(256,256)
 const data=pixels.data
 let seed=73913
 for(let i=0;i<data.length;i+=4){
   seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5
   const v=(seed&1)*255
   data[i]=data[i+1]=data[i+2]=v
   data[i+3]=(seed>>>1)%21
 }
 ctx.putImageData(pixels,0,0)
 document.documentElement.style.setProperty('--grain','url('+tile.toDataURL()+')')
}
