const wedge='M1 4.5 Q1 .5 4.5 2.5 L17 10 Q20.5 12 17 14 L4.5 21.5 Q1 23.5 1 19.5 Z'

export function TransportIcon({kind}:{kind:'next'|'previous'|'play'|'pause'}){
 const pair=kind==='next'||kind==='previous'
 return <svg aria-hidden="true" focusable="false" data-kind={kind} viewBox={pair?'0 0 36 24':'0 0 24 24'} fill="currentColor">
  {pair?<g transform={kind==='previous'?'translate(36 0) scale(-1 1)':undefined}>
    <path d={wedge}/><path d={wedge} transform="translate(16 0)"/>
  </g>:<>
    <g className="pause-glyph">
    <rect x="3.5" y="1.5" width="6.8" height="21" rx="2.1"/>
    <rect x="13.7" y="1.5" width="6.8" height="21" rx="2.1"/>
    </g>
    <g className="play-glyph"><path d={wedge} transform="translate(3 0)"/></g>
  </>}
 </svg>
}
