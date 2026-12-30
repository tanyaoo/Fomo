'use strict';
const defaults=Object.freeze({font:null,width:680,line:null,letter:.1,paragraph:.75,family:'inherit',light:'',dark:''});
const numeric=(v,min,max,fallback)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max?v:fallback;
const color=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v)?v.toLowerCase():'';
function normalizeWritingDisplay(value){
 const v=value&&typeof value==='object'?value:{};
 return {font:numeric(v.font,13,32,null),width:numeric(v.width===708?680:v.width,540,960,680),line:numeric(v.line,1.4,2.2,null),letter:numeric(v.letter,0,1.5,.1),paragraph:numeric(v.paragraph,.4,1.5,.75),family:['inherit','default','harmony','source-han','system','serif'].includes(v.family)?v.family:'inherit',light:color(v.light),dark:color(v.dark)};
}
module.exports={defaults,normalizeWritingDisplay};
