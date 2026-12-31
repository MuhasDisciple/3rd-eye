'use strict';
const fs=require('node:fs'),path=require('node:path');
const {eye,mark,font}=require('./art.cjs');
const {localDate,suggestTerms}=require('../src/intake.cjs');
const root=path.join(__dirname,'..');
const load=f=>fs.readFileSync(path.join(__dirname,f),'utf8').replace(/\r\n/g,'\n');
const demo=fs.readFileSync(path.join(root,'Third-Eye-Morning.html'),'utf8').replace(/&/g,'&amp;').replace(/"/g,'&quot;');
const icon=encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -4 44 42" color="#1d7a78">'+mark+'</svg>');
const app=['"use strict";',localDate,suggestTerms,load('app.js')].map(String).join('\n');
if(/<\/script/i.test(app))throw Error('Unexpected script terminator.');
// The small eye on dark or light ground, with a pupil that can move.
const small='<path class="lid" d="M2 17Q20 -7 38 17Q20 39 2 17Z" fill="#fff8e6" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/><g class="ball"><circle cx="20" cy="16.5" r="7.5" fill="#f4743b"/><circle cx="20" cy="16.5" r="2.8" fill="#0b2a2c"/></g>';
let page=load('index.html');
for(const [slot,value] of [['/*STYLE*/',font+load('style.css')],['<!--EYE-->',eye('e',{live:true})],['<!--LAST-->',eye('z',{live:true})],['<!--MARK-->',mark],['<!--WALK-->',small],['<!--WALK2-->',small],['/*ICON*/',icon],['/*DEMO*/',demo],['/*APP*/',app]]){
  if(page.split(slot).length!==2)throw Error('Expected one '+slot);
  page=page.replace(slot,()=>value);
}
fs.writeFileSync(path.join(root,'docs','index.html'),page);

const memoDir=path.join(root,'docs','memo');
fs.mkdirSync(memoDir,{recursive:true});
const memo=load('memo.html').replace('/*FONT*/',()=>font).replace('/*ICON*/',()=>icon)
  .replace('<!--MARK-->',()=>mark).replace('<!--EYE-->',()=>eye('memo',{style:false}));
fs.writeFileSync(path.join(memoDir,'index.html'),memo);

// The README picture tells the same story. GitHub plays CSS animation inside an SVG picture.
const row=(y,a,b,bold='')=>`<text x="1050" y="${y}" ${bold}>${a}</text><text x="1312" y="${y}" text-anchor="end" ${bold}>${b}</text>`;
fs.writeFileSync(path.join(root,'docs','banner.svg'),`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1440 760" role="img" aria-label="You waived $150. Their invoice still says $150. An eye reads the message, then finds the fee still on the invoice."><style>
${font}text{font-family:"Familjen Grotesk","Segoe UI",sans-serif}
.b-look{transform:translate(95px,14px);animation:glance 3s cubic-bezier(.6,0,.2,1) .9s backwards}
@keyframes glance{0%,20%{transform:none}38%,62%{transform:translate(-100px,-4px)}}
.ring{stroke-dasharray:1;animation:ring .6s ease-out 3.5s backwards}
@keyframes ring{from{stroke-dashoffset:1}}
@media(prefers-reduced-motion:reduce){.b-look,.ring{animation:none}}
</style><rect width="1440" height="760" rx="28" fill="#0b2a2c"/>
<g transform="translate(64 46) scale(1.15)" color="#fff">${mark}</g><text x="124" y="78" fill="#fff" font-weight="700" font-size="34" letter-spacing="-1">3rd Eye</text>
<g fill="#fff" font-weight="650" font-size="82" letter-spacing="-2.4"><text x="64" y="190">You waived $150.</text><text x="64" y="276">Their invoice still says $150.</text></g>
<g transform="translate(162 318) scale(.775)">${eye('b',{wide:false})}</g>
<rect x="64" y="392" width="350" height="142" rx="22" fill="#fff"/><path d="M96 520V566L146 528Z" fill="#fff"/>
<g fill="#0c2b2c" font-size="28"><text x="92" y="432" font-size="20" fill="#48605f">What you told John</text><text x="92" y="470">I waived the $150</text><text x="92" y="506">installation fee.</text></g>
<g transform="translate(36)"><rect x="1022" y="420" width="318" height="250" rx="16" fill="#fff"/><path d="M1050 484H1312M1050 602H1312" stroke="#c9d8d4" stroke-width="2"/>
<g fill="#0c2b2c" font-size="25">${row(463,'Invoice A-104','Draft','font-weight="650"')}${row(526,'Water filter','$280')}${row(576,'Installation fee','$150')}${row(642,'Total','$430','font-weight="650"')}</g>
<path class="ring" pathLength="1" transform="translate(1240 541) scale(1.02 1.02)" d="M62 5C30 0 5 11 5 25S28 45 52 43 88 33 86 20 58 3 34 8" fill="none" stroke="#e0481f" stroke-width="5" stroke-linecap="round"/></g></svg>
`);
