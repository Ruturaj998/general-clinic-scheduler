const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);

let cfg,patientKey=location.pathname==='/manage'?location.hash.slice(1):'',rows=[],admin,filter={period:'Today',day:'',status:''},slotRun=0;
const msg=s=>{$('message').textContent=s};
const button=(s,action,id='')=>`<button type="button" data-action="${action}" data-id="${esc(id)}">${esc(s)}</button>`;
const link=(s,url,primary=false)=>`<a class="btn ${primary?'primary':''}" href="${esc(url)}">${esc(s)}</a>`;
const field=(title,name,type='text',val='',attrs='required')=>`<label>${title}<input name="${name}" type="${type}" value="${esc(val)}" ${attrs}></label>`;
const opts=(items,selected)=>items.map(([k,s])=>`<option value="${esc(k)}" ${String(k)===String(selected)?'selected':''}>${esc(s)}</option>`).join('');
const select=(title,name,items,value)=>`<label>${title}<select name="${name}">${opts(items,value)}</select></label>`;
const formData=f=>Object.fromEntries(new FormData(f));
const shell=(title,body,narrow=false)=>{$('main').innerHTML=`<div class="stack ${narrow?'narrow':''}"><h1>${esc(title)}</h1>${body}</div>`};
const panel=(title,body)=>`<article><h2>${esc(title)}</h2>${body}</article>`;
function date(ms){return new Intl.DateTimeFormat('en-CA',{timeZone:cfg.clinic.zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(ms)}
function when(ms){return new Intl.DateTimeFormat('en-IN',{timeZone:cfg.clinic.zone,dateStyle:'medium',timeStyle:'short'}).format(ms)}
function clock(ms){return new Intl.DateTimeFormat('en-IN',{timeZone:cfg.clinic.zone,timeStyle:'short'}).format(ms)}
const hm=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
const mins=v=>v==='24:00'?1440:Number(v.slice(0,2))*60+Number(v.slice(3));
async function api(path,data,token=''){const headers={};if(data){headers['Content-Type']='application/json';headers['X-CSRF-Token']=cfg.csrf}if(token)headers['X-Management-Token']=token;
 const r=await fetch('/api/'+path,{method:data?'POST':'GET',headers,body:data?JSON.stringify(data):undefined});const value=await r.json();if(!r.ok)throw Object.assign(Error(value.error||'Request failed.'),{status:r.status});return value}
async function setup(){cfg=await api('setup');$('brand').textContent=cfg.clinic.name;document.title=cfg.clinic.name+' · Appointments';
const nav=$('nav');nav.innerHTML=cfg.user?link('My workspace','/'+cfg.user.role)+button('Sign out','logout'):'<div id="menu-links"><a href="/">Home</a>'+(cfg.services.length?'<a href="/#services">Services</a>':'')+(cfg.doctors.some(d=>d.published)?'<a href="/#doctors">Doctors</a>':'')+'<a href="/#contact">Contact</a><a href="/doctor/login">Doctor Login</a></div>'+link('Book Appointment','/book',true)+'<button id="menu-toggle" aria-controls="menu-links" aria-expanded="false">Menu</button>';if($('menu-toggle')){$('menu-toggle').onclick=()=>{const open=nav.classList.toggle('open');$('menu-toggle').setAttribute('aria-expanded',String(open))};$('menu-links').onclick=()=>{nav.classList.remove('open');$('menu-toggle').setAttribute('aria-expanded','false')}}}
function present(v){return v&&!String(v).startsWith('[')?v:''}
function telephone(v){return present(v)?.match(/\+?\d[\d ().-]{5,}\d/)?.[0].replace(/[^\d+]/g,'')||''}
function directions(){const address=present(cfg.clinic.location);return address?link('Get directions','https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(address)):''}
function policy(){return `Online cancellation and rescheduling close ${cfg.clinic.noticeHours} hours before your visit.`}
function home(){
 const c=cfg.clinic,phone=telephone(c.contact),hours=hm(c.opens)+' – '+hm(c.closes);
 const services=cfg.services.map(s=>`<article><small>${s.duration} minutes</small><h3>${esc(s.name)}</h3><p>${esc(s.description)}</p><a href="/book?service=${s.id}">Book this service →</a></article>`).join('');
 const doctors=cfg.doctors.filter(d=>d.published).map(d=>`<article>${d.photo?`<img class="portrait" alt="" src="${esc(d.photo)}">`:''}<h3>${esc(d.name)}</h3>${d.qualifications?`<p>${esc(d.qualifications)}</p>`:''}${d.practice?`<p>${esc(d.practice)}</p>`:''}<a href="/book?doctor=${encodeURIComponent(d.id)}">Book with this doctor →</a></article>`).join('');
 const qa=[['How do I book my first visit?','Choose a service and an available time, add your contact details, then confirm. You can book without an account.'],['Can I walk in?','Please contact reception to check same-day availability before travelling.'],['Can I cancel or change my visit?',policy()+' Use the private link from your confirmation.'],['What if my concern is urgent?',present(c.urgent)||'For an urgent scheduling question, contact the clinic directly. Online bookings are for scheduled visits.']];
 $('main').innerHTML=`<div class="landing"><section class="lead"><div><h1>Primary care,<br><em>on your schedule.</em></h1><p>Choose your visit, find a doctor and reserve a time that works for you.</p><div class="actions">${link('Book Appointment','/book',true)}${phone?link('Call Clinic','tel:'+phone):''}</div></div><aside class="hours"><span aria-hidden="true">✳</span><h2>Plan your visit</h2><dl><dt>Clinic hours</dt><dd>${hours}</dd><dt>Time zone</dt><dd>${esc(c.zone)}</dd>${present(c.location)?`<dt>Location</dt><dd>${esc(c.location)}</dd>`:''}</dl><a href="/manage">Manage an appointment →</a></aside></section>${services?`<section id="services"><h2>Clinic services</h2><div class="cards">${services}</div></section>`:''}${doctors?`<section id="doctors"><h2>Meet your doctors</h2><div class="cards">${doctors}</div></section>`:''}<section class="faq"><div><h2>Before your visit</h2><ol><li>Choose your visit and time.</li><li>Enter your contact details.</li><li>Review and confirm.</li></ol></div><div>${qa.map(([q,a])=>`<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div></section><section id="contact"><h2>Contact & hours</h2><p>${esc([present(c.location),present(c.contact),hours+' · '+c.zone].filter(Boolean).join(' · '))}</p>${directions()}</section><footer>${link('Manage Appointment','/manage')}${link('Doctor Login','/doctor/login')}<details><summary>Privacy notice</summary>${privacy()}</details><details><summary>Cancellation policy</summary><p>${esc(policy())}</p></details></footer></div>`}
function privacy(){return '<p>We collect your contact details to arrange your appointment and send visit updates. Only authorised clinic staff and your assigned doctor can access the scheduling information you provide.</p>'}
function login(role){shell(role==='admin'?'Admin Portal':'Doctor Login',`<form class="panel" id="login">${field(role==='doctor'?'Doctor ID':'Admin ID','id','text','','required autocomplete="username"')}${field('Password','password','password','','required autocomplete="current-password"')}<button type="submit">Sign in</button></form>`,true);

 $('login').onsubmit=submit(async f=>{
   const credentials={...formData(f),role};
   // Another tab may have signed in or out since this form was opened.
   cfg.csrf=(await api('setup')).csrf;
   await api('login',credentials);
   location.replace('/'+role);
 })}
function submit(fn){return async e=>{e.preventDefault();msg('');const f=e.currentTarget,b=f.querySelector('[type=submit]');if(b)b.disabled=true;try{await fn(f)}catch(err){msg(err.message)}finally{if(b)b.disabled=false}}}
function booking(old=null,staff=false,initial={}){
 const q=new URLSearchParams(location.search),preferred=old?.doctor||initial.doctor||q.get('doctor')||'any';
 const docs=cfg.user?.role==='doctor'?cfg.doctors.filter(d=>d.id===cfg.user.id):cfg.doctors;
 const allows=(doc,service)=>!doc?.services||doc.services.includes(Number(service));
 const day0=date(Date.now()),requestId=crypto.randomUUID();
 const plus=(d,n)=>new Date(Date.parse(d+'T12:00:00Z')+86400000*n).toISOString().slice(0,10);
 shell(old?'Reschedule your visit':staff?'New appointment':'Book an appointment',`<div class="progress" id="steps"></div><form id="booking" class="panel" novalidate><section id="visit"><h2>Choose a visit</h2><div class="grid">${select('Doctor preference','doctor',[...(cfg.user?.role==='doctor'?[]:[['any','Any available doctor']]),...docs.map(d=>[d.id,d.name])],preferred)}${select('Clinic service','service',[])}</div>${field('Appointment date','day','date',initial.day|| (old?date(old.start):day0),`required min="${day0}" max="${plus(day0,cfg.clinic.windowDays??365)}"`)}<h3>Available times · ${esc(cfg.clinic.zone)}</h3><div class="slots" id="slots" aria-live="polite"></div><button type="button" id="next-day" hidden>Find next available date</button><button type="submit">Continue</button></section><section id="details" hidden><h2>Patient details</h2><p id="detail-error" class="warn" role="alert" hidden></p>${field('Full name','name','text','','required maxlength="120" autocomplete="name"')}${field('Mobile number','phone','tel','','required maxlength="25" autocomplete="tel"')}${field('Email address','email','email','','required maxlength="254" autocomplete="email"')}<label>Reason for visit (optional)<textarea name="concern" maxlength="500"></textarea></label><small>Share only what is necessary to schedule your visit.</small>${staff?select('Booking source','source',[['Phone','Phone'],['Walk-in','Walk-in']]):''}${privacy()}<div class="actions"><button type="button" id="back-visit">Back</button><button type="submit">Review appointment</button></div></section><section id="review" hidden><h2>Review your visit</h2><div id="summary"></div><div class="actions"><button type="button" id="edit-visit">Edit visit</button>${old?'':'<button type="button" id="edit-details">Edit patient details</button>'}</div><p>${esc(policy())}</p><button type="submit">${old?'Confirm new time':'Confirm Appointment'}</button></section></form>`,true);
 const f=$('booking'),el=f.elements;let step='visit',slot=null,busy=false;
 function show(k){$('detail-error').hidden=true;step=k;for(const id of ['visit','details','review'])$(id).hidden=k!==id;$('steps').innerHTML=(old?['visit','review']:['visit','details','review']).map((x,i)=>`<${x===k?'strong':'span'}>${i+1}. ${{visit:'Visit',details:'Details',review:'Review'}[x]}</${x===k?'strong':'span'}>`).join('');$(k).querySelector('h2').tabIndex=-1;$(k).querySelector('h2').focus();msg('')}
 function services(value){const d=docs.find(x=>x.id===el.doctor.value);el.service.innerHTML=opts(cfg.services.filter(s=>allows(d,s.id)).map(s=>[s.id,s.name+' · '+s.duration+' min']),value)}
 async function refresh(next=false){const version=++slotRun;slot=null;const area=$('slots');area.textContent='Checking availability…';$('next-day').hidden=true;
 try{if(!el.service.value||!el.day.validity.valid){area.textContent='Choose an available service and a date within the booking window.';return}
 const params=new URLSearchParams({service:el.service.value,doctor:el.doctor.value,day:el.day.value,details:'1'});if(old)params.set('ref',old.ref);if(next)params.set('next','1');
 const r=await api('slots?'+params,null,patientKey);if(version!==slotRun||!area.isConnected)return;const slots=next?r.slots:r;if(next)el.day.value=r.day;
 area.textContent=slots.length?'':'No appointments are available on this day.';$('next-day').hidden=!!slots.length||el.day.value>=el.day.max;
 for(const item of slots){const b=document.createElement('button');b.type='button';b.textContent=clock(item.start);b.setAttribute('aria-pressed','false');b.onclick=()=>{slot=item;for(const a of area.children)a.setAttribute('aria-pressed',String(a===b));msg('')};area.append(b);if(initial.start===item.start&&initial.doctor===item.doctor){b.click();delete initial.start}}
 }catch(e){if(version===slotRun)area.textContent=e.message}}
 services(old?.service||initial.service||q.get('service'));el.doctor.onchange=()=>{services(el.service.value);refresh()};el.service.onchange=el.day.onchange=()=>refresh();$('next-day').onclick=()=>refresh(true);$('back-visit').onclick=$('edit-visit').onclick=()=>show('visit');if($('edit-details'))$('edit-details').onclick=()=>show('details');
 function review(){const doc=docs.find(d=>d.id===slot.doctor);$('summary').innerHTML=`<h3>${esc(el.service.selectedOptions[0].text)}</h3><p>${esc(doc?.name)} · ${esc(when(slot.start))} (${esc(cfg.clinic.zone)})</p><p>${esc(old?.name||el.name.value)}<br>${esc(old?.phone||el.phone.value)}<br>${esc(old?.email||el.email.value)}</p>`;show('review')}
 f.onsubmit=async e=>{e.preventDefault();if(busy)return;
 if(step==='visit'){if(!slot){msg('Choose an available appointment time.');return}old?review():show('details');return}
 if(step==='details'){el.name.setCustomValidity(el.name.value.trim()?'':'Enter your full name.');const digits=el.phone.value.replace(/\D/g,'');el.phone.setCustomValidity(/^[+\d() .-]+$/.test(el.phone.value)&&digits.length>=7&&digits.length<=15?'':'Enter a mobile number with 7–15 digits.');for(const i of [el.name,el.phone,el.email])if(!i.reportValidity())return;review();return}
 busy=true;const submitter=$('review').querySelector('[type=submit]');submitter.disabled=true;
 try{const r=await api('appointment',{...formData(f),doctor:slot.doctor,service:slot.service,start:slot.start,ref:old?.ref,action:old?'reschedule':'book',requestId},patientKey);confirmation(r)}catch(err){if(err.status===409){show('visit');await refresh()}else if(err.status===400&&!old){show('details');$('detail-error').textContent=err.message;$('detail-error').hidden=false;const field=/phone|mobile/i.test(err.message)?el.phone:/email/i.test(err.message)?el.email:/concern/i.test(err.message)?el.concern:el.name;field.focus()}msg(err.message)}finally{busy=false;submitter.disabled=false}};
 show('visit');refresh()
}
function info(b){return `<div class="grid"><p><strong>${esc(b.serviceName)}</strong><br>${esc(b.doctorName)}</p><p>${esc(when(b.start))}<br>${esc(cfg.clinic.zone)}</p></div><p>Reference <b>${esc(b.ref)}</b> · ${esc(b.status)}</p>`}
function confirmation(r){shell(r.appointment.status==='Confirmed'?'Appointment confirmed':'Appointment updated',panel('Visit details',info(r.appointment)+'<p>'+esc([present(cfg.clinic.contact),present(cfg.clinic.location)].filter(Boolean).join(' · '))+'</p>'+directions()+'<p>Notification: '+esc(r.appointment.notice)+'</p>'+(r.link?'<p>Keep this private link to change your appointment.</p><a class="reference" href="'+esc(r.link)+'">Manage Appointment</a>':'')+(cfg.user?link('Back to workspace','/'+cfg.user.role):link('Clinic homepage','/'))),true)}
async function manage(){if(!patientKey){shell('Manage appointment','<form class="panel" id="code">'+field('Booking code or private link','code')+'<button type="submit">Find appointment</button></form>'+panel('Resend my private link','<form id="resend">'+field('Booking reference','ref')+field('Booking email','email','email')+'<button type="submit">Email management link</button></form>'),true);$('resend').onsubmit=submit(async f=>{await api('resend',formData(f));msg('If those details match an active appointment, we will email its management link.')});$('code').onsubmit=submit(async f=>{patientKey=f.elements.code.value.trim().split('#').pop();await manage()});return}
 const requestedKey = patientKey;
 let b;
 try {
   b = await api('manage',null,requestedKey);
 } catch (error) {
   if (requestedKey !== patientKey) return;
   if (error.status !== 404) throw error;
   patientKey = '';
   rows = [];
   history.replaceState(null, '', '/manage');
   await manage();
   msg('This link is invalid or expired. Enter your booking reference and email to request a new link.');
   $('resend').elements.ref.focus();
   return;
 }
 if (requestedKey !== patientKey) return;
 shell('My appointment',panel('Visit details',info(b)+'<p>Online changes close '+cfg.clinic.noticeHours+' hours before your visit.'+(present(cfg.clinic.contact)?' Contact '+esc(cfg.clinic.contact)+' for assistance.':'')+'</p><div class="actions">'+button('Reschedule','reschedule',b.ref)+button('Cancel appointment','cancel',b.ref)+'</div>'),true);rows=[b]}
async function workspace(){
 await setup();const role=location.pathname.split('/')[1];if(cfg.user?.role!==role){location.replace('/'+role+'/login');return}
 rows=await api('calendar?summary=1');admin=role==='admin'?await api('admin'):null;
 const today=date(Date.now()),dayRows=rows.filter(b=>date(b.start)===today),next=dayRows.find(b=>b.status==='Confirmed'&&b.end>Date.now());
 const counts=admin?[['Today',dayRows.length],['Upcoming',rows.filter(b=>b.status==='Confirmed'&&b.start>=Date.now()).length],['Cancelled',rows.filter(b=>b.status==='Cancelled').length],['No-show',rows.filter(b=>b.status==='No-show').length],['Conflicts',rows.filter(b=>b.conflict).length]]:[['Today',dayRows.length],['Completed',dayRows.filter(b=>b.status==='Completed').length],['Remaining',dayRows.filter(b=>b.status==='Confirmed'&&b.end>Date.now()).length]];
 const sidebar=admin?`<aside class="staffnav"><strong>Management</strong><a href="/admin">Dashboard</a><a href="#agenda">Calendar</a><a href="#list">Appointments</a>${[['Doctors','doctor'],['Services','service'],['Availability','hours'],['Clinic settings','clinic']].map(([v,k])=>`<button type="button" data-settings="${k}">${v}</button>`).join('')}${button('Appointment history','history')}</aside>`:'';
 shell(admin?'Clinic dashboard':'Today’s schedule',`<div class="workgrid ${admin?'withnav':''}">${sidebar}<div class="stack">${admin?'<div class="actions">'+button('New appointment','book')+'</div>':''}<div class="stats" id="stats">${counts.map(([k,v])=>`<span>${k} <b>${v}</b></span>`).join('')}</div>${!admin&&next?panel('Next appointment',esc(clock(next.start)+' · '+next.name+' · '+next.serviceName)+button('Open appointment','detail',next.ref)):''}<section class="panel" id="agenda"><h2>Calendar</h2><div class="filters">${field('Starting date','calendarDate','date',today)}${select('View','span',[['1','Day'],['7','Week']])}${admin?select('Calendar doctor','calendarDoctor',[['','All doctors'],...admin.accounts.map(d=>[d.id,d.name])]):''}</div><div id="calendar-days"></div></section><section class="panel" id="list"><h2>Appointments</h2><div class="filters">${field(admin?'Name, phone or reference':'Patient name','search','search','','')}${select('Period','period',['Today','Upcoming','Previous','All'].map(s=>[s,s]),filter.period)}${field('Date','date','date',filter.day,'')}${select('Status','status',[['','All statuses'],...['Confirmed','Cancelled','Completed','No-show'].map(s=>[s,s])],filter.status)}${admin?select('Doctor','doctor',[['','All doctors'],...admin.accounts.map(d=>[d.id,d.name])]):''}</div><div id="appointments"></div></section></div></div>`);
 document.querySelectorAll('[data-settings]').forEach(b=>b.onclick=()=>{settingsPage();$(b.dataset.settings).closest('details').open=true;$(b.dataset.settings).scrollIntoView()});
 function row(b){return `<div class="detail-row"><div><strong>${esc(b.name)}</strong> · ${esc(b.status)}<p>${esc(when(b.start))} · ${esc(b.serviceName)} · ${esc(b.doctorName)}</p>${b.conflict?'<strong class="warn">Schedule conflict</strong>':''}${admin&&/failed|unavailable/i.test(b.notice+' '+b.reminder_notice)?'<p class="warn">Email needs attention</p>':''}</div>${button('Open visit','detail',b.ref)}</div>`}
 const controls=$('list').querySelector('.filters');let searchVersion=0;async function render(){const version=++searchVersion;const q=controls.querySelector('[name=search]').value.trim().toLowerCase(),doc=controls.querySelector('[name=doctor]')?.value;
 let source=rows;if(admin&&q){try{source=await api('calendar/search',{search:q});if(version!==searchVersion)return}catch(e){msg(e.message);return}}
 const result=source.filter(b=>(!doc||doc===b.doctor)&&(admin||!q||b.name.toLowerCase().includes(q))&&(!filter.day||date(b.start)===filter.day)&&(!filter.status||b.status===filter.status)&&(filter.period==='All'||(filter.period==='Today'?date(b.start)===today:filter.period==='Upcoming'?b.start>=Date.now():b.start<Date.now())));
 $('appointments').innerHTML=result.map(row).join('')||'No appointments match your filters.'}
 controls.oninput=e=>{filter[e.target.name==='date'?'day':e.target.name]=e.target.value;if(e.target.name==='date'&&filter.day){filter.period='All';controls.querySelector('[name=period]').value='All'}render()};
 const agenda=$('agenda');function calendar(){const start=agenda.querySelector('[name=calendarDate]').value;if(!start)return;const doc=agenda.querySelector('[name=calendarDoctor]')?.value||'';const span=Number(agenda.querySelector('[name=span]').value);
 $('calendar-days').innerHTML=Array.from({length:span},(_,i)=>{const d=new Date(Date.parse(start+'T12:00:00Z')+i*86400000).toISOString().slice(0,10),visits=rows.filter(b=>date(b.start)===d&&(!doc||doc===b.doctor));return `<section class="daylist"><h3>${esc(d)}</h3>${visits.map(row).join('')||'<p>No appointments.</p>'}${admin?`<button type="button" data-day="${d}">Find available slot</button>`:''}</section>`}).join('');agenda.querySelectorAll('[data-day]').forEach(b=>b.onclick=async()=>{const day=b.dataset.day,section=b.parentElement;b.hidden=true;const wrap=document.createElement('div');section.append(wrap);wrap.innerHTML=select('Service for new appointment','slotService',cfg.services.map(s=>[s.id,s.name]))+'<div class="slots" aria-live="polite"></div>';const picker=wrap.querySelector('select'),area=wrap.querySelector('.slots');let revision=0;async function lookup(){const v=++revision;area.textContent='Checking availability…';try{const service=picker.value,slots=await api('slots?'+new URLSearchParams({day,service,details:'1',doctor:doc||'any'}));if(v!==revision)return;area.textContent=slots.length?'':'No available times.';for(const slot of slots){const btn=document.createElement('button');btn.type='button';btn.textContent=clock(slot.start);btn.onclick=()=>booking(null,true,{...slot,day});area.append(btn)}}catch(e){area.textContent=e.message}}picker.onchange=lookup;lookup()})}
 agenda.querySelector('.filters').onchange=calendar;
 calendar();
 render()
}
async function showDetail(ref){const b=await api('detail?ref='+encodeURIComponent(ref));shell('Appointment details',link('Back to dashboard','/'+cfg.user.role)+panel(b.name,info(b)+`<p>${esc(b.phone)} · ${esc(b.email)}</p><p>Scheduling concern · ${esc(b.concern||'None provided')}</p><p>Source · ${esc(b.source)}</p><p>Latest update · ${esc(b.notice)}<br>Reminder · ${esc(b.status==='Confirmed'?b.reminder_notice:'Closed')}</p><div class="actions">${b.status==='Confirmed'?button('Reschedule','reschedule',ref)+button('Cancel appointment','cancel',ref)+(b.start<=Date.now()?button('Completed','complete',ref)+button('No-show','absent',ref):''):''}</div>`)+panel('Appointment history',historyList(b.history)),true)}
function historyList(entries){return entries.map(h=>{let change=h.changes;try{const item=JSON.parse(change);change=(item.action==='book'?'Booked':'Rescheduled')+' · '+[item.from,item.to].filter(Boolean).map(v=>when(v[2])+' · '+v[0]).join(' → ')}catch{}return `<p>${esc(change)}<br><small>${esc(h.actor)} · ${esc(when(h.at))} · ${esc(h.ref||'')}</small></p>`}).join('')||'No changes yet.'}
async function refreshSettings(id,p={}){
 await setup();
 admin=await api('admin');
 settingsPage();
 const form=$(id);
 form.closest('details').open=true;
 if(id==='service'||id==='doctor'){
   const picker=id==='doctor'?form.elements.pick:form.elements.id;
   picker.value=id==='doctor'?p.id:(p.id??admin.services.find(s=>s.name===p.name)?.id??'');
   picker.dispatchEvent(new Event('change'));
 }else if((id==='hours'||id==='block')&&p.day){
   for(const name of ['day','doctor','opens','closes'])form.elements[name].value=p[name]??'';
 }
 form.querySelector('[type=submit]').focus();
}
function editPanel(title,id,body){return `<details class="panel"><summary>${esc(title)}</summary><form id="${id}">${body}<button type="submit">Save</button></form></details>`}
const hourFields=(start=540,end=1020)=>'<div class="grid">'+field('From (HH:MM)','opens','text',hm(start),'required pattern="([01][0-9]|2[0-3]):[0-5][0-9]"')+field('Until (HH:MM, 24:00 for midnight)','closes','text',hm(end),'required pattern="(([01][0-9]|2[0-3]):[0-5][0-9]|24:00)"')+'</div>';
function extraSettings(){
 const doctors=admin.accounts.map(d=>[d.id,d.name]),week=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
 return editPanel('Public doctor profile & services','profile',select('Doctor','doctor',doctors)+field('Verified qualifications','qualifications','text','','maxlength="300"')+field('Areas of practice','practice','text','','maxlength="300"')+field('Approved photo URL','photo','url','','maxlength="500"')+select('Show profile on homepage','published',[['yes','Yes'],['no','No']])+select('Service eligibility','restricted',[['no','All active services'],['yes','Selected services only']])+`<fieldset><legend>Assigned services</legend>${admin.services.map(s=>`<label class="check"><input type="checkbox" name="assigned" value="${s.id}">${esc(s.name)}</label>`).join('')}</fieldset>`)+editPanel('Recurring hours & weekly breaks','weekly',select('Rule','kind',[['hours','Working hours'],['break','Break']])+select('Doctor','doctor',[['','Entire clinic (breaks only)'],...doctors])+select('Day of week','weekday',week.map((d,i)=>[i+1,d]))+hourFields()+`<ul>${[...admin.recurring,...admin.weeklyBreaks].map(r=>`<li>${esc(r.doctor||'Clinic')} · ${week[r.weekday-1]} · ${hm(r.start)}–${hm(r.end)} <button type="button" data-rule="${esc(JSON.stringify({id:r.id,isBreak:r.id!=null,doctor:r.doctor,weekday:r.weekday}))}">Remove</button></li>`).join('')}</ul>`)
}
function bindExtraSettings(){
 const pf=$('profile');function fill(){const id=pf.elements.doctor.value,p=admin.profiles.find(p=>p.doctor===id);for(const n of ['qualifications','practice','photo'])pf.elements[n].value=p?.[n]||'';pf.elements.published.value=p&&!p.published?'no':'yes';pf.elements.restricted.value=p?.restricted?'yes':'no';for(const c of pf.querySelectorAll('[name=assigned]'))c.checked=admin.eligibility.some(a=>a.doctor===id&&a.service===Number(c.value))}
 pf.elements.doctor.onchange=fill;fill();pf.onsubmit=submit(async f=>{const p=formData(f);await api('admin/profile',{...p,published:p.published==='yes',restricted:p.restricted==='yes',services:new FormData(f).getAll('assigned').map(Number)});await refreshSettings('profile');$('profile').elements.doctor.value=p.doctor;$('profile').elements.doctor.dispatchEvent(new Event('change'));msg('Doctor profile saved.')});
 $('weekly').onsubmit=submit(async f=>{const p=formData(f);await api('admin/weekly',{doctor:p.doctor,isBreak:p.kind==='break',weekday:Number(p.weekday),start:mins(p.opens),end:mins(p.closes)});await refreshSettings('weekly');msg('Weekly availability saved. Check the dashboard for affected visits.')});
 for(const b of $('weekly').querySelectorAll('[data-rule]'))b.onclick=async()=>{try{await api('admin/remove-weekly',JSON.parse(b.dataset.rule));await refreshSettings('weekly')}catch(e){msg(e.message)}}
}
function settingsPage(){
 const c=cfg.clinic, doctors=admin.accounts.map(d=>[d.id,d.name]);
 shell('Clinic settings','<div class="actions">'+link('Back to calendar','/admin')+button('New appointment','book')+'</div>'+
 extraSettings()+editPanel('Public details & booking policy','clinic',field('Clinic name','name','text',c.name)+field('Public contact details','contact','text',c.contact)+field('Clinic location','location','text',c.location)+field('Urgent contact','urgent','text',c.urgent)+field('IANA time zone','zone','text',c.zone)+hourFields(c.opens,c.closes)+field('Booking window (days)','windowDays','number',c.windowDays??365,'required min="1" max="730"')+field('Minimum notice for online changes (hours)','noticeHours','number',c.noticeHours,'required min="0" max="1440"'))+
 editPanel('Doctor accounts','doctor',select('Select account','pick',[['','Create an account'],...doctors])+field('Doctor ID','id')+field('Public name','name')+field('Password (12+ characters; leave blank to keep current)','password','password','','minlength="12" autocomplete="new-password"')+select('Account status','active',[['yes','Active'],['no','Inactive']]))+
 editPanel('Services & durations','service',select('Select service','id',[['','Create a service'],...admin.services.map(s=>[s.id,s.name])])+field('Service name','name')+field('Service description','description','text','','maxlength="400"')+field('Duration in minutes','duration','number',30,'required min="15" max="480" step="15"')+select('Available for booking','active',[['yes','Yes'],['no','No']]))+
 editPanel('Doctor hours on a date','hours',select('Doctor','doctor',doctors)+field('Date','day','date',date(Date.now()))+hourFields()+'<ul>'+admin.days.map(d=>'<li>'+esc(d.doctor+' · '+d.day+' · '+hm(d.start)+'–'+hm(d.end))+'</li>').join('')+'</ul>')+
 editPanel('Breaks & holidays','block',select('Applies to','doctor',[['','Entire clinic'],...doctors])+field('Date','day','date',date(Date.now()))+hourFields(0,1440)+'<p>Use 00:00–24:00 for a full-day closure.</p>')+
 panel('Blocked times',admin.blocks.map(b=>'<p>'+esc((b.doctor||'Entire clinic')+' · '+b.day+' · '+hm(b.start)+'–'+hm(b.end))+' '+button('Remove','unblock',b.id)+'</p>').join('')||'No blocked times.'));
 bindExtraSettings();const df=$('doctor'),sf=$('service');
 df.elements.pick.onchange=()=>{const d=admin.accounts.find(x=>x.id===df.elements.pick.value);df.elements.id.value=d?.id||'';df.elements.id.readOnly=!!d;df.elements.name.value=d?.name||'';df.elements.active.value=d&&!d.active?'no':'yes';df.elements.password.value=''};
 sf.elements.id.onchange=()=>{const s=admin.services.find(x=>x.id===Number(sf.elements.id.value));sf.elements.name.value=s?.name||'';sf.elements.description.value=s?.description||'';sf.elements.duration.value=s?.duration||30;sf.elements.active.value=s&&!s.active?'no':'yes'};
 for(const id of ['clinic','doctor','service','hours','block'])$(id).onsubmit=submit(async f=>{const p=formData(f);
 if(p.opens){const start=mins(p.opens),end=mins(p.closes);Object.assign(p,id==='clinic'?{opens:start,closes:end}:{start,end})}
 if(id==='clinic'){p.noticeHours=Number(p.noticeHours);p.windowDays=Number(p.windowDays)}if(id==='service'){p.duration=Number(p.duration);if(p.id)p.id=Number(p.id);else delete p.id}
 if('active' in p)p.active=p.active==='yes';await api('admin/'+id,p);await refreshSettings(id,p);msg('Settings saved. Review any flagged appointments in the calendar.')})
}
document.addEventListener('click',async e=>{const b=e.target.closest('[data-action]');if(!b)return;
 const action=b.dataset.action,id=b.dataset.id;msg('');b.disabled=true;
 try{if(action==='detail')return await showDetail(id);
 if(action==='logout'){await api('logout',{});location.assign('/');return}
 if(action==='book')return booking(null,true);if(action==='settings')return settingsPage();
 if(action==='history'){shell('Appointment history','<div class="actions">'+link('Back to calendar','/admin')+button('New appointment','book')+'</div>'+panel('Change log',historyList(admin.history)));return}
 if(action==='unblock'){await api('admin/unblock',{id:Number(id)});await refreshSettings('block');msg('Block removed.');return}
 const old=rows.find(row=>row.ref===id);if(action==='reschedule')return booking(cfg.user?await api('detail?ref='+encodeURIComponent(id)):old);
 if(!confirm(action==='cancel'?'Cancel this appointment and release its time?':'Apply this appointment change?'))return;
 const r=await api('appointment',{action,ref:id},patientKey);if(cfg.user&&!patientKey){await workspace();msg(r.appointment.status+' · '+r.appointment.notice)}else confirmation(r);
 }catch(err){msg(err.message)}finally{b.disabled=false}});
async function start(){await setup();const path=location.pathname;
 if(path==='/'){home();return}if(path==='/book'){booking();return}if(path==='/manage'){await manage();return}
 if(path.endsWith('/login')){const role=path.split('/')[1];if(cfg.user?.role===role)location.replace('/'+role);else login(role);return}
 await workspace()}
window.addEventListener('hashchange',()=>{if(location.pathname==='/manage'){patientKey=location.hash.slice(1);msg('');manage().catch(e=>msg(e.message))}});
start().catch(err=>{shell('Unable to open this page',link('Clinic homepage','/'));msg(err.message)});
