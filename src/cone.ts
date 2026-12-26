// Low-poly mesh with independent rings for the two reflective collars.
// Rasterize to a small depth buffer so pixels stay sharp even without WebGL.
type V=[number,number,number]
type Face=[V,V,V,number]
const faces:Face[]=[]
const orange=0xff570c, plastic=0xff701e, white=0xf5f6ef, rubber=0x34313a
function ring(r:number,y:number):V[]{
 return Array.from({length:16},(_,i)=>[r*Math.cos(i*Math.PI/8),y,r*Math.sin(i*Math.PI/8)])
}
function base(r:number,y:number):V[]{
 const b=r-.075
 return [[r,y,b],[b,y,r],[-b,y,r],[-r,y,b],[-r,y,-b],[-b,y,-r],[b,y,-r],[r,y,-b]]
}
function strip(a:V[],b:V[],color:number){
 for(let i=0;i<a.length;i++){
  const j=(i+1)%a.length
  faces.push([a[i],b[i],a[j],color],[a[j],b[i],b[j],color])
 }
}
function cap(loop:V[],color:number,top:boolean){
 for(let i=1;i<loop.length-1;i++)
  faces.push([loop[0],loop[top?i+1:i],loop[top?i:i+1],color])
}
const sole=base(.59,-1)
cap(sole,0x211e27,false)
strip(sole,base(.625,-.968),rubber)
strip(base(.625,-.968),base(.625,-.916),0x242129)
strip(base(.625,-.916),base(.625,-.85),orange)
strip(base(.625,-.85),base(.584,-.806),plastic)
cap(base(.584,-.806),orange,true)
strip(ring(.514,-.806),ring(.498,-.76),0xee4207)
strip(ring(.498,-.76),ring(.465,-.735),plastic)
const radius=(y:number)=>.465-(y+.735)*.211
for(const [lo,hi,col] of [[-.735,-.33,orange],[-.33,-.065,white],[-.065,.255,orange],[.255,.495,white],[.495,.94,orange]]){
 strip(ring(radius(lo),lo),ring(radius(hi),hi),col)
}
strip(ring(radius(.94),.94),ring(.117,.982),plastic)
strip(ring(.117,.982),ring(.102,1),orange)
strip(ring(.102,1),ring(.062,1),0xff8e36)
strip(ring(.062,1),ring(.062,.85),0x702508)
cap(ring(.062,.85),0x291913,true)
strip(ring(.39,-1.001),ring(.395,-1.025),rubber)
strip(ring(.395,-1.025),ring(.32,-1.025),0x433e46)
strip(ring(.32,-1.025),ring(.32,-1.001),rubber)
const n=168
export function drawCone(canvas:HTMLCanvasElement,yaw:number,pitch:number){
 const ctx=canvas.getContext('2d')!
 const image=ctx.createImageData(n,n), data=image.data
 const depth=new Float32Array(n*n).fill(-Infinity)
 const a=Math.sin(yaw),b=Math.cos(yaw),c=Math.sin(pitch),d=Math.cos(pitch)
 function rotate([x,y,z]:V):V{
  const w=z*b-x*a
  return [x*b+z*a,y*d-w*c,w*d+y*c]
 }
 function project([x,y,z]:V):V{
  const k=60/(1-z*.085)
  return [84+x*k,82-y*k,z]
 }
 for(const [v0,v1,v2,color] of faces){
  const A=rotate(v0),B=rotate(v1),C=rotate(v2)
  const [x,y,z]=project(A),[u,v,w]=project(B),[p,q,r]=project(C)
  const det=(u-x)*(q-y)-(v-y)*(p-x)
  if(det>=-1e-6)continue
  const dx=B[0]-A[0],dy=B[1]-A[1],dz=B[2]-A[2],ex=C[0]-A[0],ey=C[1]-A[1],ez=C[2]-A[2]
  const nx=dy*ez-dz*ey,ny=dz*ex-dx*ez,nz=dx*ey-dy*ex
  const len=Math.hypot(nx,ny,nz)
  const light=(-.58*nx+.62*ny+.52*nz)/len
  const shine=Math.pow(Math.max(0,(-.31*nx+.28*ny+.908*nz)/len),24)
  const power=.78+.36*light
  for(let j=Math.max(0,Math.ceil(Math.min(y,v,q)));j<=Math.min(n-1,Math.max(y,v,q));j++)
   for(let i=Math.max(0,Math.ceil(Math.min(x,u,p)));i<=Math.min(n-1,Math.max(x,u,p));i++){
    const s=((i-x)*(q-y)-(j-y)*(p-x))/det,t=((j-y)*(u-x)-(i-x)*(v-y))/det
    if(s<-.00001||t<-.00001||s+t>1.00001)continue
    const id=j*n+i,h=z+s*(w-z)+t*(r-z)
    if(depth[id]>=h)continue
    depth[id]=h
    const grain=((i*71+j*97+i*j*13)%17-8)*.72
    for(let k=0;k<3;k++){
      const channel=(color>>(16-k*8))&255
      data[id*4+k]=Math.round((power*channel+shine*44+grain)/8)*8
    }
    data[id*4+3]=255
   }
 }
 ctx.putImageData(image,0,0)
}
