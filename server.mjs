import {isIP} from 'node:net';
import http from 'node:http';
import {readFileSync} from 'node:fs';
import {tx,db,all,one,run,settings,secret,hash,passwordHash,verify,validNewPassword} from './db.mjs';
import {fail,text,number,interval,day,localDate,options,change,access,view,conflict} from './schedule.mjs';
const port=Number(process.env.PORT||5182),prod=process.env.NODE_ENV==='production';
const base=new URL(process.env.PUBLIC_ORIGIN||'http://127.0.0.1:'+port).origin;
if(prod&&!base.startsWith('https://'))throw Error('Production requires HTTPS PUBLIC_ORIGIN.');
const paths=['/','/book','/manage','/doctor/login','/doctor','/admin/login','/admin'];
function normalizeAddress(value) {
 if (!isIP(value) || value.includes('%')) return null;
 if (isIP(value) === 4) return value;
 return new URL('http://[' + value + ']').hostname;
}

const trustedProxies = new Set((process.env.TRUSTED_PROXY_IPS || '')
 .split(',').map(ip => ip.trim()).filter(Boolean).map(ip => {
   const address = normalizeAddress(ip);
   if (!address) throw Error('TRUSTED_PROXY_IPS requires comma-separated IP addresses.');
   return address;
 }));

function clientAddress(req) {
 const peer = normalizeAddress(req.socket.remoteAddress) || 'unknown';
 if (!trustedProxies.has(peer)) return peer;
 // The trusted edge must overwrite X-Real-IP with a single client address.
 return normalizeAddress(req.headers['x-real-ip'] || '') || peer;
}

const dummy=passwordHash(secret()),limits=new Map();
function limit(key,max){const now=Date.now();let v=limits.get(key);if(!v||v.until<=now){v={count:0,until:now+600000};limits.set(key,v)}if(++v.count>max)fail('Too many requests. Try again in ten minutes.',429)}
const cleanup=setInterval(()=>{for(const [k,v] of limits)if(v.until<Date.now())limits.delete(k);try{run('DELETE FROM sessions WHERE expires<?',Date.now())}catch{console.warn('Session cleanup deferred until next interval.')}},600000);cleanup.unref();
function session(res,user=null){const id=secret(),csrf=secret();run('INSERT INTO sessions VALUES(?,?,?,?)',hash(id),user,csrf,Date.now()+8*3600000);
 res.setHeader('Set-Cookie','clinic='+id+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800'+(prod?'; Secure':''));return csrf}
function requireRole(u,...roles){if(!u||!roles.includes(u.role))fail('Sign in with the correct portal.',403)}
function calendarRows(user,summary,query){const rows=all("SELECT * FROM bookings WHERE (?='admin' OR doctor=?) ORDER BY start",user.role,user.id);const search=String(query||'').toLowerCase().slice(0,120);return rows.filter(b=>!search||[b.name,...(user.role==='admin'?[b.phone,b.ref]:[])].some(v=>v.toLowerCase().includes(search))).map(b=>{const data={...view(b),conflict:conflict(b)};if(summary){delete data.phone;delete data.email;delete data.concern}return data})}
async function email(b,link,event){
 if(!process.env.RESEND_API_KEY||!process.env.MAIL_FROM||!b.email)return {notice:'Email unavailable',retry:false};
 const c=settings(),when=new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:c.zone}).format(b.start);
 try{const response=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+process.env.RESEND_API_KEY,'Content-Type':'application/json'},signal:AbortSignal.timeout(8000),body:JSON.stringify({from:process.env.MAIL_FROM,to:[b.email],subject:c.name+' appointment '+event,text:[c.name,'Appointment '+event,'Reference: '+b.ref,when+' ('+c.zone+')','Contact: '+c.contact,link?'Manage your appointment: '+link:''].filter(Boolean).join('\n')})});return {notice:response.ok?'Email sent':'Email failed',retry:response.status>=500||[408,425,429].includes(response.status)}}catch{return {notice:'Email failed',retry:true}}
}
let reminding=false;
async function reminders(){if(reminding||!process.env.RESEND_API_KEY||!process.env.MAIL_FROM)return;reminding=true;try{
 const now=Date.now();
 for(const b of all("SELECT * FROM bookings WHERE status='Confirmed' AND reminded=0 AND reminder_attempts<3 AND next_reminder<=? AND start>? AND start<=? ORDER BY start,ref LIMIT 20",now,now,now+Number(process.env.REMINDER_HOURS||24)*3600000)){
 const {notice,retry}=await email(b,null,'reminder');
 const attempts=b.reminder_attempts+1;
 const next=Date.now()+5*60000*2**b.reminder_attempts;
 run("UPDATE bookings SET reminded=?,reminder_notice=?,reminder_attempts=?,next_reminder=? WHERE ref=? AND start=? AND status='Confirmed' AND digest IS ?",notice==='Email sent'?1:0,notice,retry?attempts:3,next,b.ref,b.start,b.digest);
 }}finally{reminding=false}}
setInterval(()=>reminders().catch(()=>{}),60000).unref();
const server=http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' https:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
 const json=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(data))};
 try{const url=new URL(req.url,base),path=url.pathname,q=Object.fromEntries(url.searchParams);
 if(req.method==='GET'&&['/admin/dashboard','/doctor/dashboard'].includes(path)){res.writeHead(302,{Location:path.split('/dashboard')[0]});return res.end()}
 if(req.method==='GET'&&(paths.includes(path)||['/app.js','/style.css'].includes(path))){const file=paths.includes(path)?'index.html':path.slice(1);
 res.setHeader('Content-Type',({'index.html':'text/html','app.js':'text/javascript','style.css':'text/css'})[file]+'; charset=utf-8');return res.end(readFileSync(new URL('./public/'+file,import.meta.url)))}
 const cookie=(req.headers.cookie||'').match(/(?:^|; *)clinic=([0-9a-f]{64})(?:;|$)/)?.[1];
 const sess=cookie&&one('SELECT * FROM sessions WHERE digest=? AND expires>?',hash(cookie),Date.now());
 const user=sess?.user&&one('SELECT id,name,role FROM users WHERE id=? AND active=1',sess.user);
 const token=req.headers['x-management-token']||'';
 if(req.method==='GET'){
 if(path==='/api/setup'){if(!sess)limit('session:'+clientAddress(req),60);const csrf=sess?.csrf||session(res);return json(200,{csrf,user:user||null,clinic:settings(),doctors:all("SELECT id,name,qualifications,practice,photo,coalesce(published,1) AS published,restricted FROM users LEFT JOIN profiles ON profiles.doctor=users.id WHERE active=1 AND role='doctor' AND (?=0 OR name NOT LIKE '%(fictional)%')",prod?1:0).map(d=>({...d,services:d.restricted?all('SELECT service FROM eligibility WHERE doctor=?',d.id).map(x=>x.service):null})),services:all('SELECT * FROM services WHERE active=1')})}
 if(path==='/api/slots'){if(q.ref)access(q.ref,user,token);let slots=options(q,q.ref);
 if(q.next==='1'){let d=Temporal.PlainDate.from(q.day);const end=Temporal.PlainDate.from(localDate(Date.now())).add({days:settings().windowDays??365});for(let i=0;i<31&&!slots.length&&Temporal.PlainDate.compare(d,end)<0;i++){d=d.add({days:1});slots=options({...q,day:d.toString()},q.ref)}return json(200,{day:d.toString(),slots})}
 return json(200,q.details==='1'?slots:slots.map(x=>x.start))}
 if(path==='/api/manage'){const b=token&&one('SELECT ref FROM bookings WHERE digest=? AND expires>?',hash(token),Date.now());if(!b)fail('This link is invalid or expired.',404);return json(200,view(access(b.ref,null,token)))}
 if(path==='/api/detail'){requireRole(user,'doctor','admin');const b=access(q.ref,user,null);return json(200,{...view(b),history:all('SELECT actor,changes,at FROM audit WHERE ref=? ORDER BY id DESC',b.ref)})}
 if(path==='/api/calendar'){requireRole(user,'doctor','admin');return json(200,calendarRows(user,q.summary==='1',''))}
 if(path==='/api/admin'){requireRole(user,'admin');return json(200,{profiles:all('SELECT * FROM profiles'),eligibility:all('SELECT * FROM eligibility'),recurring:all('SELECT * FROM recurring'),weeklyBreaks:all('SELECT * FROM weekly_breaks'),accounts:all("SELECT id,name,active FROM users WHERE role='doctor'"),services:all('SELECT * FROM services'),blocks:all('SELECT * FROM blocks ORDER BY day'),days:all('SELECT * FROM days ORDER BY day'),history:all('SELECT * FROM audit ORDER BY id DESC')})}
 fail('Not found.',404)}
 if(req.method!=='POST')fail('Method unavailable.',405);
 if(req.headers.origin!==base||!sess||req.headers['x-csrf-token']!==sess.csrf||req.headers['content-type']!=='application/json')fail('Refresh the page before submitting.',403);
 let chunks=[],size=0;for await(const chunk of req){size+=chunk.length;if(size>16384)fail('Form too large.',413);chunks.push(chunk)}
 let p;try{p=JSON.parse(Buffer.concat(chunks).toString())}catch{fail('Invalid JSON.')}if(!p||Array.isArray(p)||typeof p!=='object')fail('Invalid form.');
 if(path==='/api/login'){limit('login:'+clientAddress(req),15);const id=text(p.id,'ID',64),pass=p.password;if(typeof pass!=='string'||pass.length>256||!pass.length)fail('Invalid password.',401);const u=one('SELECT * FROM users WHERE id=? AND active=1',id);
 if(!verify(pass,u?.password||dummy)||!u||u.role!==p.role)fail('Incorrect ID or password.',401);
 run('DELETE FROM sessions WHERE digest=?',sess.digest);return json(200,{csrf:session(res,u.id)})}
 if(path==='/api/logout'){run('DELETE FROM sessions WHERE digest=?',sess.digest);return json(200,{csrf:session(res)})}
 if(path==='/api/calendar/search'){requireRole(user,'admin');return json(200,calendarRows(user,true,p.search))}
 if(path==='/api/resend'){
 limit('resend:'+clientAddress(req),8);
 const b=one("SELECT * FROM bookings WHERE ref=? AND lower(email)=lower(?) AND status='Confirmed' AND expires>?",String(p.ref||'').trim().toUpperCase(),String(p.email||'').trim(),Date.now());
 if(b){const fresh=secret();email(b,base+'/manage#'+fresh,'management link').then(({notice})=>{if(notice==='Email sent')run("UPDATE bookings SET digest=? WHERE ref=? AND digest IS ? AND status='Confirmed'",hash(fresh),b.ref,b.digest);else run('UPDATE bookings SET notice=? WHERE ref=? AND digest IS ?',notice,b.ref,b.digest)}).catch(()=>{})}
 return json(200,{ok:true})}
 if(path==='/api/appointment'){if(!user)limit('booking:'+clientAddress(req),40);
 const result=change(p,user,token),b=result.appointment;
 const link=result.linkToken?base+'/manage#'+result.linkToken:null;
 const {notice}=await email(b,link,p.action==='reschedule'?'rescheduled':b.status.toLowerCase());
 run('UPDATE bookings SET notice=? WHERE ref=? AND status=? AND start=? AND digest IS ?',notice,b.ref,b.status,b.start,result.linkToken?hash(result.linkToken):null);
 return json(200,{appointment:{...b,notice},link})}
 requireRole(user,'admin');
 if(path==='/api/admin/clinic'){const c={windowDays:number(p.windowDays??settings().windowDays??365,1,730)};for(const k of ['name','contact','location','urgent','zone'])c[k]=text(p[k],k,300);
 try{new Intl.DateTimeFormat('en',{timeZone:c.zone})}catch{fail('Invalid IANA time zone.')}
 c.opens=p.opens;c.closes=p.closes;interval({start:c.opens,end:c.closes});c.noticeHours=number(p.noticeHours,0,1440);
 run('UPDATE clinic SET settings=?',JSON.stringify(c))}
 else if(path==='/api/admin/profile'){
 const id=text(p.doctor,'doctor ID',64);if(!one("SELECT 1 FROM users WHERE id=? AND role='doctor'",id))fail('Unknown doctor.');
 const ids=Array.isArray(p.services)?p.services:[];for(const sid of ids)if(!one('SELECT 1 FROM services WHERE id=?',Number(sid)))fail('Unknown service.');
 const photo=p.photo?text(p.photo,'photo URL',500):'';if(photo&&!/^https:\/\//i.test(photo))fail('Enter an HTTPS photo URL.');
 const profile=[id,p.qualifications?text(p.qualifications,'qualifications',300):'',p.practice?text(p.practice,'areas of practice',300):'',photo,p.published?1:0,p.restricted?1:0];
 tx(()=>{run('INSERT OR REPLACE INTO profiles VALUES(?,?,?,?,?,?)',...profile);run('DELETE FROM eligibility WHERE doctor=?',id);for(const sid of new Set(ids))run('INSERT INTO eligibility VALUES(?,?)',id,Number(sid))})}
 else if(path==='/api/admin/weekly'){const weekday=number(p.weekday,1,7);interval(p);if((p.doctor||!p.isBreak)&&!one("SELECT 1 FROM users WHERE id=? AND role='doctor'",p.doctor||''))fail('Unknown doctor.');
 if(p.isBreak)run('INSERT INTO weekly_breaks(doctor,weekday,start,end) VALUES(?,?,?,?)',p.doctor||null,weekday,p.start,p.end);else run('INSERT OR REPLACE INTO recurring VALUES(?,?,?,?)',p.doctor,weekday,p.start,p.end)}
 else if(path==='/api/admin/remove-weekly'){if(p.isBreak)run('DELETE FROM weekly_breaks WHERE id=?',number(p.id,1,2147483647));else run('DELETE FROM recurring WHERE doctor=? AND weekday=?',text(p.doctor,'doctor ID'),number(p.weekday,1,7))}
 else if(path==='/api/admin/doctor'){const id=text(p.id,'Doctor ID',64);if(['any','patient'].includes(id.toLowerCase()))fail('Doctor ID is reserved.');if(!/^[\w.-]{3,64}$/.test(id))fail('Use 3–64 letters, numbers, dots, dashes or underscores.');
 const name=text(p.name,'doctor name');const existing=one('SELECT role FROM users WHERE id=?',id);if(existing&&existing.role!=='doctor')fail('ID unavailable.');
 let pass=null;if(p.password||!existing){if(!validNewPassword(p.password))fail('Use at least 12 characters.');pass=passwordHash(p.password)}
 run("INSERT INTO users VALUES(?,?,'doctor',?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,password=coalesce(excluded.password,users.password),active=excluded.active",id,name,pass,p.active===false?0:1);
 run('DELETE FROM sessions WHERE user=?',id)}
 else if(path==='/api/admin/service'){const name=text(p.name,'service');const duration=number(p.duration,15,480);if(duration%15)fail('Use a multiple of 15 minutes.');
 const description=p.description?text(p.description,'service description',400):'';if(Object.hasOwn(p,'id')){const id=number(p.id,1,2147483647);const result=run('UPDATE services SET name=?,duration=?,active=?,description=coalesce(?,description) WHERE id=?',name,duration,p.active===false?0:1,'description' in p?description:null,id);if(!result.changes)fail('Service not found.',404)}else run('INSERT INTO services(name,duration,active,description) VALUES(?,?,?,?)',name,duration,p.active===false?0:1,description)}
 else if(path==='/api/admin/hours'||path==='/api/admin/block'){day(p.day);interval(p);
 if(p.doctor&&!one("SELECT id FROM users WHERE id=? AND role='doctor'",p.doctor))fail('Unknown doctor.');
 if(path.endsWith('hours')){if(!p.doctor)fail('Choose a doctor.');run('INSERT OR REPLACE INTO days VALUES(?,?,?,?)',p.doctor,p.day,p.start,p.end)}
 else run('INSERT INTO blocks(doctor,day,start,end) VALUES(?,?,?,?)',p.doctor||null,p.day,p.start,p.end)}
 else if(path==='/api/admin/unblock')run('DELETE FROM blocks WHERE id=?',number(p.id,1,2147483647));
 else fail('Not found.',404);json(200,{ok:true})
 }catch(e){json(e.status||500,{error:e.status?e.message:(e.code==='ERR_SQLITE_ERROR'?'Cannot save this change. Check for duplicate values.':'Clinic service unavailable.')})}
});
server.listen(port,process.env.HOST||'127.0.0.1');
