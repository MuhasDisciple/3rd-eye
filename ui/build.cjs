'use strict';
const fs=require('node:fs'),path=require('node:path');
const {read}=require('../scripts/connect.cjs');
const sources=['book','core','bridge','audit','gate','connect','compare','brief'].flatMap(name=>Object.values(require('../src/'+name+'.cjs')));
sources.push(require('../src/hub.cjs').report);
const load=file=>fs.readFileSync(path.join(__dirname,file),'utf8').replace(/\r\n/g,'\n');
const app=['"use strict";','const templates='+JSON.stringify(read()).replace(/</g,'\\u003c')+';',
  ...sources.map(f=>f.toString()),load('app.js')].join('\n');
if(/<\/script/i.test(app))throw Error('Unsafe script terminator.');
fs.writeFileSync(path.join(__dirname,'..','3rd-Eye.html'),load('shell.html').replace('/*CSS*/',()=>load('style.css')).replace('/*APP*/',()=>app));
