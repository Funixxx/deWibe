export type Scene='clean'|'hall'|'wall'|'tape'
export type Mix={levels:number[],scene:Scene}
export const neutral:Mix={levels:[0,0,0],scene:'clean'}
export const mixKey='deWibe.mix.v1'
export function readMix():Mix{
 try{
  const saved=JSON.parse(localStorage.getItem(mixKey)||'null')
  if(['clean','hall','wall','tape'].includes(saved?.scene)&&Array.isArray(saved.levels)&&
    saved.levels.length===3&&saved.levels.every((n:number)=>Number.isFinite(n)&&Math.abs(n)<=12))return saved
 }catch{}
 return neutral
}

// One graph per audio element. Changes crossfade without restarting the song.
export function makeMixer(el:HTMLAudioElement){
 const ctx=new AudioContext()
 try{
  function filter(type:BiquadFilterType,hz:number){
   const f=ctx.createBiquadFilter()
   f.type=type
   f.frequency.value=hz
   return f
  }
  const eq=[filter('lowshelf',210),filter('peaking',1000),filter('highshelf',4100)]
  eq[1].Q.value=.62
  const out=ctx.createGain(), direct=ctx.createGain(), wall=ctx.createGain(), tape=ctx.createGain()
  const send=ctx.createGain(), echo=ctx.createGain()
  for(const node of [wall,tape,send,echo])node.gain.value=0
  const limiter=ctx.createDynamicsCompressor()
  limiter.threshold.value=-3
  limiter.knee.value=5
  limiter.ratio.value=15
  limiter.attack.value=.002
  limiter.release.value=.15
  out.connect(limiter).connect(ctx.destination)
  const signal=eq[0].connect(eq[1]).connect(eq[2])
  signal.connect(direct).connect(out)
  signal.connect(filter('lowpass',210)).connect(filter('lowpass',295)).connect(wall).connect(out)

  // Vary the tape travel time at two speeds for slow wow and faster flutter.
  const transport=ctx.createDelay(.04)
  transport.delayTime.value=.012
  for(const [hz,depth] of [[.61,.00155],[5.3,.00008]]){
   const motor=ctx.createOscillator(), amount=ctx.createGain()
   motor.frequency.value=hz
   amount.gain.value=depth
   motor.connect(amount).connect(transport.delayTime)
   motor.start()
  }
  const warmth=filter('peaking',410)
  warmth.gain.value=3.5
  const saturation=ctx.createWaveShaper()
  saturation.curve=Float32Array.from({length:4097},(_,i)=>.59*Math.tanh(2.4*(i/2048-1)))
  saturation.oversample='2x'
  signal.connect(filter('highpass',105)).connect(warmth).connect(saturation)
   .connect(filter('lowpass',3400)).connect(transport).connect(tape).connect(out)

  // Roll off bass in the reflections to keep the delayed beats distinct.
  signal.connect(filter('highpass',155)).connect(send)
  for(const [seconds,level,decay] of [[.057,.27,.39],[.149,.32,.49],[.298,.52,.62]]){
   const delay=ctx.createDelay(), feedback=ctx.createGain(),tap=ctx.createGain()
   delay.delayTime.value=seconds
   tap.gain.value=level
   feedback.gain.value=decay
   const damp=filter('lowpass',4200)
   damp.Q.value=-3
   send.connect(delay).connect(damp).connect(tap).connect(echo)
   damp.connect(feedback).connect(delay)
  }
  echo.connect(out)
  ctx.createMediaElementSource(el).connect(eq[0])
  let previous:Mix|undefined
  function apply({levels,scene}:Mix){
   const last=previous
   previous={levels,scene}
   const smooth=(p:AudioParam,n:number)=>{
    p.cancelScheduledValues(ctx.currentTime)
    p.setTargetAtTime(n,ctx.currentTime,.009)
   }
   eq.forEach((f,i)=>{if(levels[i]!==last?.levels[i])smooth(f.gain,levels[i])})
   smooth(out.gain,10**(-Math.max(0,...levels)*.23/20))
   if(last?.scene===scene)return
   smooth(direct.gain,scene==='hall'?.68:scene==='clean'?1:0)
   smooth(send.gain,scene==='hall'?1:0)
   smooth(echo.gain,scene==='hall'?1:0)
   smooth(wall.gain,scene==='wall'?.62:0)
   smooth(tape.gain,scene==='tape'?.76:0)
  }
  return {ctx,apply}
 }catch(error){void ctx.close();throw error}
}
