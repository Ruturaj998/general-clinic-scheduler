import {DatabaseSync} from 'node:sqlite';
import {randomBytes,createHash,argon2Sync,timingSafeEqual} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
export const db=new DatabaseSync(process.env.CLINIC_DB||fileURLToPath(new URL('./clinic.sqlite',import.meta.url)));
db.exec('PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON; PRAGMA secure_delete=ON');
export const all=(sql,...args)=>db.prepare(sql).all(...args);
export const one=(sql,...args)=>db.prepare(sql).get(...args);
export const run=(sql,...args)=>db.prepare(sql).run(...args);
export function tx(fn){db.exec('BEGIN IMMEDIATE');try{const value=fn();db.exec('COMMIT');return value}catch(e){db.exec('ROLLBACK');throw e}}
export const secret=()=>randomBytes(32).toString('hex');
export const hash=s=>createHash('sha256').update(s).digest('hex');
function derive(password,salt){return argon2Sync('argon2id',{message:password,nonce:Buffer.from(salt,'hex'),memory:19456,passes:2,parallelism:1,tagLength:32})}
export const validNewPassword=p=>typeof p==='string' && p.trim().length>=12 && p.length<=256;
export function passwordHash(password){const salt=randomBytes(16).toString('hex');return salt+':'+derive(password,salt).toString('hex')}
export function verify(password,stored){const [salt,digest]=stored.split(':');return timingSafeEqual(derive(password,salt),Buffer.from(digest,'hex'))}
export const defaults={name:'General Clinic',contact:'[Clinic contact pending]',location:'[Clinic address pending]',urgent:'[Urgent contact pending]',zone:'Asia/Kolkata',opens:540,closes:1020,noticeHours:2};
export const settings=()=>JSON.parse(one('SELECT settings FROM clinic').settings);
export const reference=()=>randomBytes(8).toString('hex').toUpperCase();
export function epoch(day,minute,zone){const date=Temporal.PlainDate.from(day).add({days:Math.floor(minute/1440)});return Temporal.ZonedDateTime.from({timeZone:zone,year:date.year,month:date.month,day:date.day,hour:Math.floor(minute%1440/60),minute:minute%60},{disambiguation:'reject'}).epochMilliseconds}
export function sampleDoctors(){for(const [id,name] of [['demo-sen','Dr. A. Sen (fictional)'],['demo-rao','Dr. N. Rao (fictional)']])run("INSERT OR IGNORE INTO users(id,name,role) VALUES(?,?,'doctor')",id,name)}
tx(()=>{
 if(one('PRAGMA user_version').user_version>=1)return;
 db.exec(readFileSync(new URL('./migrations/001.sql',import.meta.url),'utf8'));
 run('INSERT INTO clinic VALUES(1,?)',JSON.stringify(defaults));
 for(const [s,d] of [['Dental check-up',30],['Cleaning & polishing',45],['Tooth filling',60],['Braces consultation',45]])run('INSERT INTO services(name,duration) VALUES(?,?)',s,d);
 if(one("SELECT name FROM sqlite_master WHERE type='table' AND name='visits'")){
  sampleDoctors();
  const doctor=name=>name==='Dr. A. Sen'?'demo-sen':'demo-rao';
  for(const v of all('SELECT * FROM visits')){
   const start=epoch(v.day,v.start,defaults.zone),end=epoch(v.day,v.end,defaults.zone),ref=reference();
   run("INSERT INTO bookings(ref,name,phone,email,concern,doctor,service,start,end,digest,expires) VALUES(?,?,'','','',?,?,?,?,?,?)",ref,v.name,doctor(v.dentist),one('SELECT id FROM services WHERE name=?',v.service).id,start,end,hash(v.token),Math.max(Date.now(),end)+86400000);
   run('INSERT INTO audit(ref,actor,changes,at) VALUES(?,?,?,?)',ref,'migration','Imported legacy booking',Date.now());
  }
  for(const h of all('SELECT * FROM hours'))run('INSERT INTO days VALUES(?,?,?,?)',doctor(h.dentist),h.day,h.start,h.end);
  db.exec('DROP TABLE visits; DROP TABLE hours');
 }
 db.exec('PRAGMA user_version=1');
});

tx(()=>{
 if(one('PRAGMA user_version').user_version>=2)return;
 db.exec(readFileSync(new URL('./migrations/002.sql',import.meta.url),'utf8'));
 db.exec('PRAGMA user_version=2');
});

tx(()=>{
 if(one('PRAGMA user_version').user_version>=3)return;
 db.exec(readFileSync(new URL('./migrations/003.sql',import.meta.url),'utf8'));
 db.exec('PRAGMA user_version=3');
});

tx(()=>{if(one('PRAGMA user_version').user_version<4){db.exec(readFileSync(new URL('./migrations/004.sql',import.meta.url),'utf8'));db.exec('PRAGMA user_version=4')}});

tx(()=>{
 if(one('PRAGMA user_version').user_version>=5)return;
 db.exec(readFileSync(new URL('./migrations/005.sql',import.meta.url),'utf8'));
 db.exec('PRAGMA user_version=5');
});
