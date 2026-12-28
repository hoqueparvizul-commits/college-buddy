'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm');
function read(src){const html=fs.readFileSync(src,'utf8');let i=html.indexOf("case 'help':openDialog("),j=html.indexOf(";break;",i);assert(i>=0&&j>i);let dialog;
 const c={openDialog:(title,body)=>dialog={title,body}};vm.runInNewContext(html.slice(i+"case 'help':".length,j),c);assert.equal(dialog.title,'AttendWise user manual');return dialog.body;
}
const old=read(process.argv[2]),now=read('index.html');assert.match(old,/Guest records save to your browser. If configured/);assert.doesNotMatch(old,/Google sign-in is required/);
assert.match(now,/Google sign-in is required/);assert.match(now,/Older device records stay on the device until you explicitly choose to import them into an empty account/);assert.match(now,/Export a private backup from Settings/);assert.match(now,/not as background push alerts/);assert.doesNotMatch(now,/Guest records save|If configured/);
for(const key of ['Home','Subjects','Calendar','Stats'])assert.match(now,new RegExp('<b>'+key+':</b>'));
const html=fs.readFileSync('index.html','utf8');assert.match(html,/This export includes all saved semester workspaces/);assert.match(html,/current private Google workspace, including its saved semesters/);
console.log('PASS pinned v48 manual reproduced; Google-only help, explicit empty-account import, multi-semester export, no false push promises.');
