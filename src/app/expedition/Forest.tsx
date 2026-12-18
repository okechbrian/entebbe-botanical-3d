const leaves = Array.from({ length: 13 }, (_, i) => i);

export function Colobus() {
  return <svg viewBox="0 0 240 170" role="img" aria-label="Black-and-white colobus">
    <path d="M102 74 Q42 69 54 115 T8 149" fill="none" stroke="#fff9dd" strokeWidth="13" strokeLinecap="round"/>
    <path fill="#122526" d="M80 89 Q86 36 151 49 L173 82 205 100 200 107 158 98 142 78 119 81 97 105 69 105Z"/>
    <path fill="#fff9dd" d="M78 86 Q98 32 153 49 L155 64 Q107 55 80 98Z"/>
    <circle cx="164" cy="45" r="26" fill="#122526"/>
    <ellipse cx="174" cy="48" rx="18" ry="19" fill="#fff9dd"/>
    <ellipse cx="177" cy="48" rx="14" ry="14" fill="#15282b"/>
    <circle cx="181" cy="44" r="2.5" fill="#ffcf69"/>
  </svg>;
}

export function Forest({ running }: { running: boolean }) {
  return <svg className="forest" viewBox="0 0 1200 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="mist" x2="0" y2="1">
        <stop stopColor="#63b6a2"/><stop offset=".46" stopColor="#fbe9a5"/><stop offset="1" stopColor="#367a66"/>
      </linearGradient>
      <g id="fan">{leaves.map(i => <path key={i} transform={`rotate(${i*14-84})`} fill="currentColor" d="M0 0 Q-26 -59 0 -125 Q25 -66 0 0"/>)}</g>
      <g id="woods">{leaves.map(i => <g key={i} transform={`translate(${i*100} ${540+i%3*24}) scale(${.75+i%5*.15})`}>
        <path fill="currentColor" d="M-49 10 Q0 -39 -28 -530 L6 -550 Q-5 -365 75 -400 Q-6 -330 12 -40 L48 15Z"/>
        <use href="#fan" y="-380" transform="scale(1.4 1)"/>
        <use href="#fan" transform="scale(.84)"/>
      </g>)}</g>
    </defs>
    <path fill="url(#mist)" d="M0 0H1200V800H0Z"/>
    <circle cx="665" cy="273" r="104" fill="#fff4c5"/>
    <use href="#woods" color="#629e84" opacity=".38"/>
    <use href="#woods" color="#27695a" transform="translate(-60 63) scale(1.15 .94)" opacity=".65"/>
    <path fill="#18554a" d="M0 500 Q320 611 711 548 T1200 508V800H0Z"/>
    <path fill="#d19256" d="M0 566 Q510 592 1200 557V671Q710 611 0 683Z"/>
    <path fill="#f6c77b" d="M0 588 L930 578 470 595 1070 616 0 629Z"/>
    <g color="#103f39" className={running ? 'moving' : ''}>
      {[0,1200].map(x=><g key={x} transform={`translate(${x} 0)`}>
        {[65,329,940,1150].map((p,i)=><g key={p} transform={`translate(${p} 568) scale(${i%2?-1:1} 1)`}>
          <path fill="currentColor" d="M-120 0 Q-22 -43 -65 -650H67 Q-50 -210 178 -359 Q124 -275 24 -271 Q14 -57 92 0Z"/>
          <use href="#fan"/><use href="#fan" transform="translate(0 -568) scale(2 -1.7)"/>
        </g>)}
      </g>)}
    </g>
    <path fill="#092e2b" d="M0 695 Q600 610 1200 684V800H0Z"/>
    {leaves.map(i=><use key={i} href="#fan" color={i%2?'#0d453b':'#082925'} transform={`translate(${i*100} 810) scale(${1+i%4*.28})`}/>)}
  </svg>;
}
