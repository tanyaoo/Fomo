'use strict';
const fs=require('node:fs');const input=fs.readFileSync(process.argv[2],'utf8');let category='';const rows=[];
for(const line of input.split(/\r?\n/)){const group=/^# group: (.+)/.exec(line);if(group){category=group[1];continue;}const match=/^([0-9A-F ]+)\s*; fully-qualified\s*#\s*(\S+)\s+E[\d.]+\s+(.+)$/.exec(line);if(match)rows.push({emoji:match[2],name:match[3],category});}
if(rows.length<3000)throw Error('Incomplete Unicode emoji list');fs.writeFileSync('dist/emoji-list.js','/* Unicode Emoji data: https://www.unicode.org/license.txt */\nwindow.FomoEmojiList='+JSON.stringify(rows)+';\n');
