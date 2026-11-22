'use client';
import { useState } from 'react';
import { nameArtBackground, NAME_ART_DEDICATION } from '@/lib/nameArt/config';
import styles from './name-art.module.css';
// A rough wrap by character count, for the live preview only. The finished poster is drawn
// by the renderer, which measures the real type.
function previewLines(text, perLine) {
  const lines = []; let current = '';
  for (const word of text.split(' ')) {
    const trial = current ? `${current} ${word}` : word;
    if (!current || trial.length <= perLine) current = trial; else { lines.push(current); current = word; }
  }
  if (current) lines.push(current);
  return lines.slice(0, NAME_ART_DEDICATION.lines);
}
export default function NamePoster({ name = '', background = '', image, motion = 'none', drift = false }) {
  const [readyImage,setReadyImage]=useState(null);
  const ready=readyImage===image;
  const item=nameArtBackground(background), arabic=/\p{Script=Arabic}/u.test(name);
  const text=arabic?name:name.toUpperCase(), label=arabic?NAME_ART_DEDICATION.label.ar:NAME_ART_DEDICATION.label.en;
  const lines=previewLines(text,text.length>40?24:text.length>18?18:14), longest=Math.max(1,...lines.map(line=>line.length));
  const labelSize=arabic?62:38, gap=26, leading=1.3;
  const size=Math.min(arabic?118:104,1024*item.width/(longest*(arabic?.5:.68)),(2048*(item.bottom-item.top)-labelSize-gap)/(lines.length*leading));
  const start=2048*(item.top+item.bottom)/2-(labelSize+gap+lines.length*size*leading)/2;
  const type={fontFamily:arabic?'NameArtArabic':'NameArtSerif',fontWeight:arabic?700:600};
  // The finished poster is laid over the artwork across the dedication band only (see .resultLayer).
  const band={'--na-top':`${(item.top-.02)*100}%`,'--na-bottom':`${(1-item.bottom-.02)*100}%`};
  return <div className={styles.poster} data-motion={ready?motion:'none'} data-drift={drift} style={band}>
    <img className={styles.background} src={item.src} alt="UAE National Day artwork with the landmarks of Bahrain and the United Arab Emirates" />
    {image ? <img key={image} className={styles.resultLayer} src={image} onLoad={()=>setReadyImage(image)} style={{opacity:ready?1:0}} alt={`Dedication poster: ${name}`} /> : name && <svg className={styles.namePreview} viewBox="0 0 1024 2048" role="img" aria-label={`${label} ${name}`}>
      <defs><linearGradient id={`name-green-${item.id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#264331"/><stop offset=".5" stopColor="#092b20"/><stop offset="1" stopColor="#163d2b"/></linearGradient><filter id={`name-shadow-${item.id}`} x="-20%" y="-50%" width="140%" height="200%"><feDropShadow dx="2" dy="4" stdDeviation="2" floodColor="#443018" floodOpacity=".4"/></filter></defs>
      <text x="512" y={start+labelSize/2} dy=".32em" textAnchor="middle" direction={arabic?'rtl':'ltr'} style={{...type,fontSize:labelSize}} fill="#9a7430">{label}</text>
      {lines.map((line,index)=><text key={index} x="512" y={start+labelSize+gap+size*leading*(index+.5)} dy=".32em" textAnchor="middle" direction={arabic?'rtl':'ltr'} style={{...type,fontSize:size}} stroke="#bf9952" strokeWidth="1.7" paintOrder="stroke" fill={`url(#name-green-${item.id})`} filter={`url(#name-shadow-${item.id})`}>{line}</text>)}
    </svg>}
  </div>;
}
