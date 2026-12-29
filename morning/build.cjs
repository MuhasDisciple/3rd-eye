'use strict';
const fs=require('node:fs'),path=require('node:path');
const {sampleReport}=require('./sample.cjs');
const {morning}=require('../src/morning.cjs');
const load=name=>fs.readFileSync(path.join(__dirname,name),'utf8').replace(/\r\n/g,'\n');
const sample=[0,1,2].map(sampleReport);
const script=['"use strict";','const ownerName="Anthony";','const sample='+JSON.stringify(sample).replace(/</g,'\\u003c')+';',
  morning.toString(),load('app.js')].join('\n');
if(/<\/script/i.test(script))throw Error('Unexpected script terminator.');
const html=load('index.html').replace('/*STYLE*/',()=>load('style.css')).replace('/*APP*/',()=>script);
fs.writeFileSync(path.join(__dirname,'..','Third-Eye-Morning.html'),html);
