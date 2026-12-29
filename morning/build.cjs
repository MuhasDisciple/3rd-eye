'use strict';
const fs=require('node:fs'),path=require('node:path');
const {sampleReport,sampleRecords,sampleMessage}=require('./sample.cjs');
const {morning}=require('../src/morning.cjs');
const {schema,configure}=require('../src/book.cjs');
const {zoned,localDate,suggestTerms,buildJob}=require('../src/intake.cjs');
const load=name=>fs.readFileSync(path.join(__dirname,name),'utf8').replace(/\r\n/g,'\n');
const sample=[0,1,2].map(sampleReport);
const script=['"use strict";','const ownerName='+JSON.stringify(process.env.THIRD_EYE_NAME||'').replace(/</g,'\\u003c')+';','const sample='+JSON.stringify(sample).replace(/</g,'\\u003c')+';',
  'const sampleRecords='+JSON.stringify(sampleRecords()).replace(/</g,'\\u003c')+', sampleMessage='+JSON.stringify(sampleMessage)+';',
  ...[morning,schema,configure,zoned,localDate,suggestTerms,buildJob].map(String),load('app.js'),load('intake.js')].join('\n');
if(/<\/script/i.test(script))throw Error('Unexpected script terminator.');
const {eye,mark,font}=require('../site/art.cjs');
const html=load('index.html').replace('<!--MARK-->',()=>mark).replace('<!--EYE-->',()=>eye('m')).replace('/*STYLE*/',()=>font+load('style.css')).replace('/*APP*/',()=>script);
fs.writeFileSync(path.join(__dirname,'..','Third-Eye-Morning.html'),html);
