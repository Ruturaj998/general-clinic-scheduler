import {one,all,run,tx,settings,secret,hash,reference,epoch} from './db.mjs';
export function fail(message,status=400){throw Object.assign(Error(message),{status})}
export function text(value,label,max=120){if(typeof value!=='string'||!value.trim()||value.length>max)fail('Enter a valid '+label+'.');return value.trim()}
export function number(value,min,max){if(!Number.isInteger(value)||value<min||value>max)fail('Number outside the allowed range.');return value}
export function day(value){try{if(typeof value!=='string'||!/^\d{4}-\d\d-\d\d$/.test(value)||Temporal.PlainDate.from(value).toString()!==value)throw Error()}catch{fail('Choose a valid date.')}return value}
export function interval(p){number(p.start,0,1439);number(p.end,p.start,1440);if(p.start%15||p.end%15)fail('Hours must use 15-minute intervals.')}
export function localDate(ms,zone=settings().zone){return Temporal.Instant.fromEpochMilliseconds(ms).toZonedDateTimeISO(zone).toPlainDate().toString()}
const weekday=date=>Temporal.PlainDate.from(date).dayOfWeek;
export function eligible(id,service){return !one('SELECT 1 FROM profiles WHERE doctor=? AND restricted=1',id)||!!one('SELECT 1 FROM eligibility WHERE doctor=? AND service=?',id,service)}
function openRange(id,date,c){return one('SELECT start,end FROM days WHERE doctor=? AND day=?',id,date)||one("SELECT start,end FROM recurring WHERE doctor=? AND weekday=?",id,weekday(date))||{start:c.opens,end:c.closes}}
export function fits(id,date,start,end,c){const hours=openRange(id,date,c);return !one("SELECT 1 FROM weekly_breaks WHERE weekday=? AND (doctor IS NULL OR doctor=?) AND start<? AND end>?",weekday(date),id,end,start)&&start>=hours.start&&end<=hours.end&&!one('SELECT 1 FROM blocks WHERE day=? AND (doctor IS NULL OR doctor=?) AND start<? AND end>?',date,id,end,start)}
export function options(p,skip=''){
 const date=day(p.day),c=settings(),s=one('SELECT * FROM services WHERE id=? AND active=1',Number(p.service)||0);
 if(!s)fail('Choose an active service.');
 const doctors=all("SELECT id FROM users WHERE active=1 AND role='doctor' AND (?=0 OR name NOT LIKE '%(fictional)%') AND (?='any' OR id=?) ORDER BY id",process.env.NODE_ENV==='production'?1:0,p.doctor||'any',p.doctor||'any');
 const today=Temporal.PlainDate.from(localDate(Date.now(),c.zone));
 if(date<today.toString()||date>today.add({days:c.windowDays??365}).toString())return [];
 const result=new Map();
 for(const {id} of doctors){if(!eligible(id,s.id))continue;const h=openRange(id,date,c);
  const taken=all("SELECT start,end FROM bookings WHERE doctor=? AND status='Confirmed' AND ref<>? AND start<? AND end>?",id,skip,epoch(date,1440,c.zone),epoch(date,0,c.zone));
  for(let t=h.start;t+s.duration<=h.end;t+=15){let start,end;try{start=epoch(date,t,c.zone);end=epoch(date,t+s.duration,c.zone)}catch{continue}
   if(start<=Date.now()||end-start!==s.duration*60000||result.has(start)||!fits(id,date,t,t+s.duration,c)||taken.some(b=>b.start<end&&b.end>start))continue;
   result.set(start,{start,end,doctor:id,service:s.id});
  }
 }return [...result.values()].sort((a,b)=>a.start-b.start)
}
export function view(b){const {digest,expires,reminded,reminder_attempts,next_reminder,request_hash,...rest}=b;return {...rest,doctorName:one('SELECT name FROM users WHERE id=?',b.doctor).name,serviceName:one('SELECT name FROM services WHERE id=?',b.service).name}}
export function access(ref,user,token){const b=one('SELECT * FROM bookings WHERE ref=?',ref);
 if(!b||!(user?.role==='admin'||(user?.role==='doctor'&&user.id===b.doctor)||(!user&&token&&b.expires>Date.now()&&hash(token)===b.digest)))fail('Appointment unavailable.',404);return b}
export function change(p,user,token){
 return tx(()=>{
 const old=p.ref?access(p.ref,user,token):null,act=p.action||'book',actor=user?.id||'patient';
 if(!old&&act!=='book'||old&&act==='book')fail('Invalid action.');
 if(!old&&user?.role==='doctor')fail('Booking requires patient or admin access.',403);
 if(old&&old.status!=='Confirmed')fail('Appointment already closed.',409);
 if(old&&!user&&old.start-Date.now()<settings().noticeHours*3600000)fail('Online change window has closed. Contact the clinic.',409);
 const ref=old?.ref||reference();let linkToken=null,summary;
 if(act==='book'||act==='reschedule'){
  if(user?.role==='doctor'&&p.doctor!==user.id)fail('Choose your own schedule.',403);
  const key=!old&&p.requestId?hash(text(p.requestId,'request identifier',100)):null;
  if(key&&one('SELECT 1 FROM bookings WHERE request_hash=?',key))fail('This booking request was already received. Check your email or use Manage Appointment.',409);
  const slot=options(p,ref).find(x=>x.start===p.start);if(!slot)fail('That slot is no longer available. Choose a new time.',409);
  linkToken=secret();const expire=slot.end+86400000;
  if(old){run("UPDATE bookings SET doctor=?,service=?,start=?,end=?,digest=?,expires=?,reminded=0,reminder_attempts=0,next_reminder=0,reminder_notice='Pending',notice='Pending' WHERE ref=?",slot.doctor,slot.service,slot.start,slot.end,hash(linkToken),expire,ref)}
  else{const name=text(p.name,'full name'),phone=text(p.phone,'phone',25),email=text(p.email,'email',254),concern=p.concern?text(p.concern,'brief scheduling concern',500):'';
   if(!/^[+\d() .-]+$/.test(phone)||phone.replace(/\D/g,'').length<7||phone.replace(/\D/g,'').length>15)fail('Enter a valid mobile number (7–15 digits).');
   if(!/^\S+@[^@\s]+\.[^@\s]+$/.test(email))fail('Enter a valid email address.');
   run("INSERT INTO bookings(ref,name,phone,email,concern,doctor,service,start,end,digest,expires,notice) VALUES(?,?,?,?,?,?,?,?,?,?,?,'Pending')",ref,name,phone,email,concern,slot.doctor,slot.service,slot.start,slot.end,hash(linkToken),expire);
   run('UPDATE bookings SET source=?,request_hash=? WHERE ref=?',user?.role==='admin'?(p.source==='Walk-in'?'Walk-in':'Phone'):'Online',key,ref);}
  summary=JSON.stringify({action:act,from:old&&[old.doctor,old.service,old.start],to:[slot.doctor,slot.service,slot.start]});
 }else{
  const status={cancel:'Cancelled',complete:'Completed',absent:'No-show'}[act];
  if(!status||(!user&&act!=='cancel'))fail('Action unavailable.',403);
  if(act!=='cancel'&&old.start>Date.now())fail('Visit has not started.');
  run("UPDATE bookings SET status=?,digest=NULL,notice='Pending' WHERE ref=?",status,ref);summary='Confirmed → '+status;
 }
 run('INSERT INTO audit(ref,actor,changes,at) VALUES(?,?,?,?)',ref,actor,summary,Date.now());
 return {appointment:view(one('SELECT * FROM bookings WHERE ref=?',ref)),linkToken};
 })
}
export function conflict(b){if(b.status!=='Confirmed')return false;const c=settings(),z=Temporal.Instant.fromEpochMilliseconds(b.start).toZonedDateTimeISO(c.zone),t=z.hour*60+z.minute;
 return !one('SELECT 1 FROM users WHERE id=? AND active=1',b.doctor)||!eligible(b.doctor,b.service)||!fits(b.doctor,z.toPlainDate().toString(),t,t+(b.end-b.start)/60000,c)}
