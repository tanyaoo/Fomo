'use strict';
const {parentPort,workerData}=require('node:worker_threads');
try{const map=require('../dist/topic-map.js').build(workerData.notes,3000,workerData.vectors);parentPort.postMessage({ok:true,map});}catch(e){parentPort.postMessage({ok:false,message:String(e.message||e)});}
