import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
test('legacy booking codes and doctor hours survive an idempotent migration',()=>{
 const dir=mkdtempSync(join(tmpdir(),'clinic-migration-')),file=join(dir,'old.sqlite');
 const db=new DatabaseSync(file);
 try{
 db.exec('CREATE TABLE visits(token TEXT,name TEXT,dentist TEXT,service TEXT,day TEXT,start INTEGER,end INTEGER); CREATE TABLE hours(day TEXT,dentist TEXT,start INTEGER,end INTEGER)');
 db.prepare('INSERT INTO visits VALUES(?,?,?,?,?,?,?)').run('demo-legacy-code','Test patient','Dr. A. Sen','Dental check-up','2030-02-01',540,570);
 db.prepare('INSERT INTO hours VALUES(?,?,?,?)').run('2030-02-01','Dr. A. Sen',540,600);
 for(let i=0;i<2;i++){const result=spawnSync(process.execPath,['cli.mjs','migrate'],{env:{...process.env,CLINIC_DB:file}});assert.equal(result.status,0,result.stderr.toString())}
 const rows=db.prepare('SELECT * FROM bookings').all();assert.equal(rows.length,1);
 assert.equal(rows[0].digest,createHash('sha256').update('demo-legacy-code').digest('hex'));
 assert.equal(rows[0].start,Date.parse('2030-02-01T09:00:00+05:30'));
 assert.equal(db.prepare('SELECT end FROM days').get().end,600);
 assert.equal(db.prepare("SELECT name FROM sqlite_master WHERE name='visits'").get(),undefined);
 }finally{db.close();rmSync(dir,{force:true,recursive:true})}
});
