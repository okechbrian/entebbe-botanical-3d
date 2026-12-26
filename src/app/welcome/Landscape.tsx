// Original vector plates. Reuse the same plants at different scales for depth.
function Frond({ x, y, tilt, size = 1, color }: {
  x: number; y: number; tilt: number; size?: number; color: string;
}) {
  return <g transform={`translate(${x} ${y}) rotate(${tilt}) scale(${size})`} fill={color}>
    <path d="M0 0Q-54-76 0-167Q51-80 0 0" />
    <path d="M0 0V-154" stroke="#b7c78a" opacity=".6" strokeWidth="2"/>
    {[1,2,3,4,5].map(n=><path key={n} d={`M-20 ${-23*n-17}l20 18 22-21`} fill="none" stroke="#f1d798" opacity=".4"/>)}
  </g>;
}

function Tree({ x, y, size, color }: {x:number; y:number; size:number; color:string}) {
  return <g transform={`translate(${x} ${y}) scale(${size})`}>
    <path fill="#283f32" d="M-39 0Q-5-14-12-75L-25-116-95-151-122-183-83-155-33-139-64-201-47-191-14-137 0-163 14-237 12-149 72-185 121-191 65-168 13-129Q-10-15 33 0Z"/>
    {[[0,-221,94],[-69,-205,81],[83,-196,68],[-127,-179,65],[126,-175,58],[-30,-182,70],[40,-193,71]].map(([cx,cy,rx],n)=>
      <g key={n}>
        <ellipse cx={cx} cy={cy} rx={rx} ry={rx*.4} fill={color}/>
        <ellipse cx={cx+6} cy={cy-12} rx={rx*.84} ry={rx*.26} fill="#dcdb72" opacity=".19"/>
      </g>)}
  </g>;
}

export function Landscape({plate}:{plate:'lawn'|'forest'|'shore'}) {
  const forest=plate==='forest', lake=plate==='shore';
  return <svg viewBox="0 0 540 420" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id={plate} x2="0" y2="1">
        <stop stopColor={forest?'#569985':lake?'#eba477':'#89c1b7'}/>
        <stop offset=".67" stopColor="#ffe7ad"/>
      </linearGradient>
    </defs>
    <rect width="540" height="420" fill={`url(#${plate})`}/>
    <circle cx={forest?258:354} cy={lake?175:124} r={lake?65:51} fill="#fff1be"/>
    <path d="M0 245 Q98 133 202 201 T394 195 T555 206 V310H0" fill="#91af87"/>
    <path d="M0 220 Q76 230 132 214 T332 228 Q394 246 546 185V310H0" fill="#508574"/>
    {lake ? <>
      <path d="M0 258H540V420H0Z" fill="#458e8a"/>
      {Array.from({length:26},(_,j)=><path key={j} d={`M${(j*137)%499} ${264+j*6}h${27+j%6*12}`} stroke="#acccc0" strokeWidth="2"/>)}
      {[118,87,130,72,88,52,60,36].map((w,j)=><path key={j} d={`M${354-w/2} ${263+j*9}h${w}`} stroke="#ffde9e" strokeWidth="5"/>)}
      {[[23,112],[86,157],[151,240],[456,239],[503,164]].map(([x,y])=><g key={x} transform={`translate(${x} ${y})`}>
        <path d="M0 0Q-17 90 7 330" stroke="#103f38" strokeWidth="6" fill="none"/>
        {Array.from({length:21},(_,j)=><path key={j} d="M0 0Q-13-59 6-78Q-3-54 0 0" transform={`rotate(${j*9-90})`} fill="#184a3d"/>)}
      </g>)}
    </> : <>
      <path d="M0 263Q238 238 540 269V420H0" fill={forest?'#639857':'#b5c663'}/>
      <path d="M0 329Q272 356 540 267V420H0" fill={forest?'#28694b':'#80a348'}/>
      <path d="M229 254C472 284 115 318 377 425H188C109 324 428 287 229 254" fill="#efc182"/>
      {forest ? <>
        {[12,72,145,390,456,515].map((x,j)=><g key={x} transform={`translate(${x} ${330-j%3*31})`}>
          <path d="M-43 0Q-12-23-20-385H25Q-8-52 41 0L4-17Z" fill={j%2?'#214939':'#316649'}/>
          <path d="M0-240Q83-45 105-343" fill="none" stroke="#285838" strokeWidth="4"/>
        </g>)}
        <path d="M0 0H540V140Q446 184 375 100T239 76Q101 159 0 132Z" fill="#103e34"/>
        <path d="M0 0H230L322 328H256Z" fill="#ffe69a" opacity=".14"/>
      </> : <>
        <Tree x={459} y={268} size={.48} color="#336549"/>
        <ellipse cx={136} cy={310} rx={141} ry={13} fill="#527d44"/>
        <Tree x={156} y={310} size={1.04} color="#165039"/>
      </>}
    </>}
    {!forest && [[312,93],[355,71],[396,100]].map(([x,y])=><path key={x} transform={`translate(${x} ${y})`} d="M-14-5Q-4-5 0 2Q5-6 15-7" stroke="#1d4841" strokeWidth="3" fill="none"/>)}
    <path d="M0 364Q90 393 177 421H375Q468 360 540 352V420H0" fill="#103f37"/>
    {[0,540].map(x=><g key={x} transform={`translate(${x} 427) scale(${x?-1:1} 1)`}>
      {[6,29,51,73].map((tilt,i)=><Frond key={i} x={i*12} y={0} tilt={tilt} size={(forest?1.6:1)-i*.1} color={['#18523d','#387a49','#0d443a','#659746'][i]}/>)}
    </g>)}
  </svg>;
}
