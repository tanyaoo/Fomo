'use strict';
// Import the SVG collection supplied by its designer; use requires the owner's authorization.
const fs=require('node:fs');
const input=fs.readFileSync(process.argv[2],'utf8');
const section=input.slice(input.indexOf('<h3>People</h3>'),input.indexOf('<p class="copyright">'));
const result=[];let category='';
for(const match of section.matchAll(/<h3>([^<]+)<\/h3>|<svg id="([a-z0-9-]+)" viewBox="0 0 64 64">([\s\S]*?)<\/svg>/g)){
 if(match[1]){category=match[1];continue;}
 const body=match[3];if(!/^(?:<path d="[^"]+"(?: fill-rule="(?:evenodd|nonzero)")?(?: clip-rule="(?:evenodd|nonzero)")?><\/path>\s*)+$/.test(body))throw Error('Unexpected SVG markup: '+match[2]);
 result.push({id:match[2],category,body});
}
if(result.length!==876||new Set(result.map(x=>x.id)).size!==876)throw Error('Unexpected icon inventory: '+result.length);
fs.writeFileSync('dist/notion-icons.js','/* Notion icons, © 2023 Notion Labs. */\nwindow.FomoNotionIcons='+JSON.stringify(result)+';\n');
