import {run,passwordHash,sampleDoctors,validNewPassword} from './db.mjs';
const [command,id]=process.argv.slice(2);
if(command==='demo'){sampleDoctors();console.log('Fictional providers added (no login passwords).')}
else if(command==='create-admin'&&/^[\w.-]{3,64}$/.test(id||'')&&validNewPassword(process.env.CLINIC_ADMIN_PASSWORD)){
 run("INSERT INTO users(id,name,role,password) VALUES(?,?,'admin',?)",id,id,passwordHash(process.env.CLINIC_ADMIN_PASSWORD));console.log('Administrator created.');
}else if(command!=='migrate'){console.error('Use migrate, demo, or create-admin <id> with CLINIC_ADMIN_PASSWORD (12+ characters).');process.exitCode=1}
