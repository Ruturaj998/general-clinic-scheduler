// Installed only in the isolated test server. The fake provider rejects
// confirmation emails and accepts reminders without sending anything.
import {appendFileSync} from 'node:fs';
const original=globalThis.fetch;
globalThis.fetch=(url,init)=>{
 if(String(url)!=='https://api.resend.com/emails')return original(url,init);
 const mail=JSON.parse(init.body);
 appendFileSync(process.env.TEST_MAIL_CAPTURE,JSON.stringify(mail)+'\n');
 return Promise.resolve(new Response('{}',{status:/reminder|management link/.test(mail.subject)?200:503}));
};
