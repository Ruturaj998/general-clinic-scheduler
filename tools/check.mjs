import {spawnSync} from 'node:child_process';
import {readdirSync} from 'node:fs';
for(const dir of ['.','./public','./tools','./test']){
 for(const name of readdirSync(dir).filter(f=>/\.m?js$/.test(f))){
 const r=spawnSync(process.execPath,['--check',dir+'/'+name],{stdio:'inherit'});if(r.status!==0)process.exit(1)
 }}
console.log('JavaScript syntax checks passed.');
