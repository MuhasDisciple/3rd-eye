'use strict';
// One picture for the whole project. The eye opens and the sun inside it is the iris.
// The resting state is the finished picture, so it still reads without animation.
function eye(id,{rays=true,style=true,wide=true,live=false}={}){
  // Extra parts that only the website moves. They sit still everywhere else.
  const cloud=(x,y,w,c)=>`<path class="${id}-cloud ${c}" d="M${x} ${y}q${w*.12}-22 ${w*.3}-14q${w*.14}-30 ${w*.34}-6q${w*.2}-12 ${w*.36} 20Z" fill="#fff3da" opacity=".55"/>`;
  const streaks=live?`<g class="${id}-streaks" stroke="#fff3cf" stroke-width="5" stroke-linecap="round" opacity=".55">${Array.from({length:28},(_,i)=>{const a=i*Math.PI/14,r=i%2?122:104;return `<path d="M${(720+78*Math.cos(a)).toFixed(1)} ${(292+78*Math.sin(a)).toFixed(1)}L${(720+r*Math.cos(a)).toFixed(1)} ${(292+r*Math.sin(a)).toFixed(1)}"/>`}).join('')}</g>`:'';
  const lid='M90 330Q720 -110 1350 330Q720 640 90 330Z';
  const lines=[[720,34,720,78],[560,50,574,92],[880,50,866,92],[408,96,432,134],[1032,96,1008,134],[272,166,304,198],[1168,166,1136,198]].slice(0,wide?7:5);
  return (style?`<style>
.${id}-open{transform-box:fill-box;transform-origin:50% 60%;animation:${id}-open 1.5s cubic-bezier(.2,.75,.2,1) .15s backwards}
.${id}-sun{animation:${id}-rise 1.7s cubic-bezier(.2,.7,.2,1) .35s backwards}
.${id}-ray{animation:${id}-ray .7s ease-out 1.3s backwards}
@keyframes ${id}-open{from{transform:scaleY(.015)}}
@keyframes ${id}-rise{from{transform:translateY(210px)}}
@keyframes ${id}-ray{from{opacity:0;transform:translateY(16px)}}
@media(prefers-reduced-motion:reduce){.${id}-open,.${id}-sun,.${id}-ray{animation:none}}
</style>`:'')+`<defs>
<linearGradient id="${id}-dawn" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#2c7a80"/><stop offset=".34" stop-color="#8fb9ab"/><stop offset=".56" stop-color="#ffd59a"/><stop offset=".8" stop-color="#ff9d6b"/></linearGradient>
<radialGradient id="${id}-iris"><stop offset=".3" stop-color="#ffe9b8"/><stop offset=".72" stop-color="#ffb24d"/><stop offset="1" stop-color="#f4743b"/></radialGradient>
<radialGradient id="${id}-glow"><stop stop-color="#fff1c9" stop-opacity=".95"/><stop offset="1" stop-color="#ffd59a" stop-opacity="0"/></radialGradient>
<clipPath id="${id}-lid"><path class="${id}-open" d="${lid}"/></clipPath></defs>
<g clip-path="url(#${id}-lid)">
<path d="M0-120H1440V700H0Z" fill="url(#${id}-dawn)"/>
${live?cloud(330,232,190,"c1")+cloud(930,206,230,"c2")+cloud(500,186,120,"c3"):""}<g class="${id}-sun"><circle class="${id}-glow" cx="720" cy="292" r="330" fill="url(#${id}-glow)"/><g class="${id}-look"><circle cx="720" cy="292" r="146" fill="url(#${id}-iris)"/>${streaks}
<circle class="${id}-pupil" cx="720" cy="292" r="58" fill="#0b2a2c"/><circle cx="744" cy="268" r="17" fill="#fff8e6"/></g></g>
<g class="${id}-hills"><path class="h1" d="M0 372Q210 322 420 366T860 372T1440 340V700H0Z" fill="#d97857"/>
<path class="h2" d="M0 412Q260 352 560 404T1080 398T1440 388V700H0Z" fill="#8a5a50"/>
<path class="h3" d="M0 452Q330 392 700 440T1440 424V700H0Z" fill="#265254"/>
<path class="h4" d="M0 500Q380 440 760 478T1440 470V700H0Z" fill="#143b3d"/></g>
</g>`+(rays?`<g class="${id}-ray" stroke="#ffc78a" stroke-width="7" stroke-linecap="round">${lines.map(l=>`<path d="M${l[0]} ${l[1]-34}L${l[2]} ${l[3]-34}"/>`).join('')}</g>`:'');
}
// Small mark for the header, tab icon and brief.
const mark='<path d="M2 17Q20 -7 38 17Q20 39 2 17Z" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/><circle cx="20" cy="16.5" r="7.5" fill="#f4743b"/><circle cx="20" cy="16.5" r="2.8" fill="#0b2a2c"/>';
const fs=require('node:fs'),path=require('node:path');
// Familjen Grotesk, SIL Open Font License. Built in so no page contacts a font server.
const font='@font-face{font-family:"Familjen Grotesk";font-weight:400 700;font-display:block;src:url(data:font/woff2;base64,'+
  fs.readFileSync(path.join(__dirname,'fonts','FamiljenGrotesk.woff2')).toString('base64')+') format("woff2")}\n';
module.exports={eye,mark,font};
