// Low-poly mesh with independent rings for the two reflective collars.
// Rasterize to a small depth buffer so pixels stay sharp even without WebGL.
type V=[number,number,number]
type Face=[V,V,V,number]
const cone:Face[]=[]
const orange=0xff570c, plastic=0xff701e, white=0xf5f6ef, rubber=0x34313a
function ring(r:number,y:number):V[]{
 return Array.from({length:16},(_,i)=>[r*Math.cos(i*Math.PI/8),y,r*Math.sin(i*Math.PI/8)])
}
function base(r:number,y:number):V[]{
 const b=r-.075
 return [[r,y,b],[b,y,r],[-b,y,r],[-r,y,b],[-r,y,-b],[-b,y,-r],[b,y,-r],[r,y,-b]]
}
function strip(a:V[],b:V[],color:number,faces=cone){
 for(let i=0;i<a.length;i++){
  const j=(i+1)%a.length
  faces.push([a[i],b[i],a[j],color],[a[j],b[i],b[j],color])
 }
}
function cap(loop:V[],color:number,top:boolean){
 for(let i=1;i<loop.length-1;i++)
  cone.push([loop[0],loop[top?i+1:i],loop[top?i:i+1],color])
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
// Hammered steel sphere with inset bosses and tapered, eight-sided spikes.
function morningStar(){
 const faces:Face[]=[]
 let previous:V[]=[]
 for(let i=0;i<=12;i++){
   const latitude=(i/12-.5)*Math.PI
   const row=ring(.69*Math.cos(latitude),.69*Math.sin(latitude))
   if(i)strip(previous,row,0x8997af,faces)
   previous=row
 }
 function spike(latitude:number,azimuth:number){
   const a=Math.sin(azimuth),b=Math.cos(azimuth),s=Math.sin(latitude),c=Math.cos(latitude)
   // Orthonormal frame along the surface normal.
   const point=(h:number,x:number,z:number):V=>[-a*c*h+b*x-a*s*z,s*h-c*z,b*c*h+a*x+b*s*z]
   const loop=(h:number,r:number)=>Array.from({length:8},(_,j)=>
     point(h,r*Math.cos(j*Math.PI/4),r*Math.sin(j*Math.PI/4)))
   const root=loop(.64,.19),rim=loop(.707,.183),neck=loop(.746,.137)
   strip(root,rim,0x323949,faces)
   strip(rim,neck,0xc7d4e5,faces)
   const tip=point(1.195,0,0)
   for(let j=0;j<8;j++)faces.push([neck[j],tip,neck[(j+1)%8],0xadbcd3])
 }
 // Six normals of an octahedron.
 spike(Math.PI/2,0)
 spike(-Math.PI/2,0)
 for(let i=0;i<4;i++)spike(0,i*Math.PI/2)
 return faces
}
const n=168
function renderer(faces:Face[],metal=false){
const vertices=Array.from(new Set(faces.flatMap(([a,b,c])=>[a,b,c])))
const mesh=faces.map(([a,b,c,color])=>[vertices.indexOf(a),vertices.indexOf(b),vertices.indexOf(c),color])
const points=()=>vertices.map(():V=>[0,0,0])
const buffers=new WeakMap<HTMLCanvasElement,{image:ImageData;depth:Float32Array;world:V[];screen:V[]}>()
return function draw(canvas:HTMLCanvasElement,yaw:number,pitch:number){
 const ctx=canvas.getContext('2d')!
 let cache=buffers.get(canvas)
 if(!cache){
   cache={image:ctx.createImageData(n,n),depth:new Float32Array(n*n),world:points(),screen:points()}
   buffers.set(canvas,cache)
 }
 const {image,depth,world,screen}=cache
 const data=image.data
 data.fill(0)
 depth.fill(-Infinity)
 const a=Math.sin(yaw),b=Math.cos(yaw),c=Math.sin(pitch),d=Math.cos(pitch)
 for(let i=0;i<vertices.length;i++){
   const [x,y,z]=vertices[i],v=world[i],pixel=screen[i]
   const w=z*b-x*a
   v[0]=x*b+z*a;v[1]=y*d-w*c;v[2]=w*d+y*c
   const k=60/(1-v[2]*.085)
   pixel[0]=84+v[0]*k;pixel[1]=82-v[1]*k;pixel[2]=v[2]
 }
 for(const [i0,i1,i2,color] of mesh){
  const A=world[i0],B=world[i1],C=world[i2]
  const [x,y,z]=screen[i0],[u,v,w]=screen[i1],[p,q,r]=screen[i2]
  const det=(u-x)*(q-y)-(v-y)*(p-x)
  if(det>=-1e-6)continue
  const dx=B[0]-A[0],dy=B[1]-A[1],dz=B[2]-A[2],ex=C[0]-A[0],ey=C[1]-A[1],ez=C[2]-A[2]
  const nx=dy*ez-dz*ey,ny=dz*ex-dx*ez,nz=dx*ey-dy*ex
  const len=Math.hypot(nx,ny,nz)
  const light=(-.58*nx+.62*ny+.52*nz)/len
  const shine=Math.pow(Math.max(0,(-.31*nx+.28*ny+.908*nz)/len),24)
  // Quantised studio reflections preserve the pixel-art silhouette as it turns.
  const horizon=ny/len
  const rim=1-Math.abs(nz/len)
  const power=metal ? .42+.4*light+.36*rim+.42*Math.abs(horizon)
    +.55*Math.exp(-((horizon-.37)**2)/.022)+.25*Math.exp(-((horizon+.51)**2)/.012)
    : .78+.36*light
  const reflection=shine*(metal?165:44)
  const left=Math.max(0,Math.ceil(Math.min(x,u,p))),right=Math.min(n-1,Math.max(x,u,p))
  const bottom=Math.min(n-1,Math.max(y,v,q))
  for(let j=Math.max(0,Math.ceil(Math.min(y,v,q)));j<=bottom;j++)
   for(let i=left;i<=right;i++){
    const s=((i-x)*(q-y)-(j-y)*(p-x))/det,t=((j-y)*(u-x)-(i-x)*(v-y))/det
    if(s<-.00001||t<-.00001||s+t>1.00001)continue
    const id=j*n+i,h=z+s*(w-z)+t*(r-z)
    if(depth[id]>=h)continue
    depth[id]=h
    const grain=((i*71+j*97+i*j*13)%17-8)*.72
    for(let k=0;k<3;k++){
      const channel=(color>>(16-k*8))&255
      data[id*4+k]=Math.round((power*channel+reflection+grain)/8)*8
    }
    data[id*4+3]=255
   }
 }
 ctx.putImageData(image,0,0)
}
}
export const drawCone=renderer(cone)
export const drawStar=renderer(morningStar(),true)
