import {cpSync,existsSync,lstatSync,mkdtempSync,readdirSync,renameSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url));
const dist=join(root,'dist');
if(existsSync(dist)){
  if(!lstatSync(dist).isDirectory())throw Error('Expected dist to be a build directory.');
  const runtimeFiles=readdirSync(dist).filter(name=>name==='.env'||name==='.staff-key'||/\.sqlite(?:$|-)/i.test(name));
  if(runtimeFiles.length)throw Error('Move runtime data outside dist before rebuilding: '+runtimeFiles.join(', '));
}
const stage=mkdtempSync(join(root,'.clinic-build-'));
const previous=stage+'-previous';
try{
  for(const item of ['public','migrations','server.mjs','schedule.mjs','db.mjs','cli.mjs','.env.example','README.md']){
    cpSync(join(root,item),join(stage,item),{recursive:true});
  }
  if(existsSync(dist))renameSync(dist,previous);
  try{renameSync(stage,dist)}catch(error){
    if(existsSync(previous))renameSync(previous,dist);
    throw error;
  }
  if(existsSync(previous))rmSync(previous,{recursive:true});
}finally{
  if(existsSync(stage))rmSync(stage,{recursive:true});
}
console.log('Production runtime assembled in dist/.');
