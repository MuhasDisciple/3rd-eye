'use strict';
const fs=require('node:fs'),path=require('node:path');
const {eye,mark}=require('./art.cjs');
const root=path.join(__dirname,'..');
const load=f=>fs.readFileSync(path.join(__dirname,f),'utf8').replace(/\r\n/g,'\n');
const demo=fs.readFileSync(path.join(root,'Third-Eye-Morning.html'),'utf8').replace(/&/g,'&amp;').replace(/"/g,'&quot;');
const icon=encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -4 44 42" color="#1d7a78">'+mark+'</svg>');
let page=load('index.html');
for(const [slot,value] of [['/*STYLE*/',load('style.css')],['<!--EYE-->',eye('e')],['<!--MARK-->',mark],['/*ICON*/',icon],['/*DEMO*/',demo]]){
  if(page.split(slot).length!==2)throw Error('Expected one '+slot);
  page=page.replace(slot,()=>value);
}
fs.writeFileSync(path.join(root,'docs','index.html'),page);
// GitHub plays CSS animation inside an SVG picture.
fs.writeFileSync(path.join(root,'docs','banner.svg'),'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1440 570" role="img" aria-label="3rd Eye. An eye opens onto a sunrise."><rect width="1440" height="570" rx="28" fill="#0b2a2c"/>'+
  '<g transform="translate(180 150) scale(.75)">'+eye('b')+'</g>'+
  '<text x="720" y="112" text-anchor="middle" fill="#fff" font-family="Segoe UI,Helvetica Neue,Arial,sans-serif" font-weight="700" font-size="84" letter-spacing="-3">3rd Eye</text></svg>\n');
