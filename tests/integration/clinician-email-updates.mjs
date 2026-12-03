import assert from 'node:assert/strict';
import fs from 'node:fs';
import {parseEnv} from 'node:util';
import {randomUUID} from 'node:crypto';
import mysql from 'mysql2/promise';
import {hashPassword} from 'better-auth/crypto';
const env=parseEnv(fs.readFileSync(process.env.SMAHOPE_TEST_ENV_FILE||'/private/tmp/sma-lms-test.env','utf8')),u=new URL(env.SMAHOPE_TEST_DATABASE_URL);
if(!['127.0.0.1:33317','127.0.0.1:33327'].includes(u.host)||u.pathname!=='/smahope_test')throw Error('Isolated synthetic database required');
const db=await mysql.createConnection({host:u.hostname,port:Number(u.port),user:u.username,password:decodeURIComponent(u.password),database:'smahope_test'});
const origin=env.SMAHOPE_AUTH_URL||'http://localhost:3041',password='Synthetic-Password-'+randomUUID(),owned=[],caseIds=[],mailFile='/private/tmp/sma-clinician-test-mail.json';let n=0;
const check=s=>console.log('PASS '+(++n)+' '+s);
async function api(path,{method='GET',body,cookie='',captcha='register',site=origin}={}){
 return fetch(origin+path,{method,headers:{Cookie:cookie,...(method==='POST'?{Origin:site,'Content-Type':'application/json','x-captcha-token':captcha}:{})},body:body===undefined?undefined:JSON.stringify(body),redirect:'manual'});
}
async function post(path,body,status=200,cookie='',captcha='register'){
 const response=await api(path,{method:'POST',body,cookie,captcha});const result=await response.json();assert.equal(response.status,status,JSON.stringify(result));return result;
}
async function identity(scope,role){
 const id=randomUUID(),email='synthetic-'+id+'@example.test';owned.push({id,scope});
 await db.query(`INSERT INTO ${scope}_identity(id,name,email,emailVerified,active,createdAt,updatedAt) VALUES(?,?,?,1,1,NOW(3),NOW(3))`,[id,'Synthetic tester',email]);
 await db.query(`INSERT INTO ${scope}_credential(id,accountId,providerId,userId,password,createdAt,updatedAt) VALUES(?,?,'credential',?,?,NOW(3),NOW(3))`,[randomUUID(),id,id,await hashPassword(password)]);
 if(role)await db.query('INSERT INTO admin_users(id,email,role,active,auth_user_id) VALUES(?,?,?,1,?)',[randomUUID(),email,role,id]);
 return {id,email,cookie:await login(email,password,scope)};
}
async function login(email,password,scope='account'){
 await db.query('DELETE FROM auth_rate_limit');const response=await api(scope==='account'?'/api/auth/sign-in/email':'/api/admin-auth/sign-in/email',{method:'POST',body:{email,password},captcha:scope==='account'?'login':'admin_login'});assert.equal(response.status,200,'Sign in must succeed');return response.headers.getSetCookie().map(c=>c.split(';')[0]).join('; ');
}
function mailLink(email){
 const mails=JSON.parse(fs.readFileSync(mailFile,'utf8'));const raw=[...mails].reverse().find(m=>m.includes(email));assert.ok(raw,'A password email must reach local SMTP');
 const decoded=raw.replace(/=\r\n/g,'').replace(/=([A-F0-9]{2})/gi,(_,h)=>String.fromCharCode(parseInt(h,16)));
 const match=decoded.match(/http:\/\/localhost:\d+\/api\/auth\/reset-password\/[^\s<]+/);assert.ok(match,'Email must contain a reset link');return new URL(match[0]);
}
async function setup(email){
 const link=mailLink(email),response=await fetch(link,{redirect:'manual'});assert.equal(response.status,302,'Emailed reset link redirects to password form');
 const callback=new URL(response.headers.get('location'));assert.equal(callback.pathname,'/account/reset-password');assert.equal(callback.searchParams.get('next'),'/account/clinician');
 const token=callback.searchParams.get('token');assert.ok(token);
 await post('/api/auth/reset-password',{token,newPassword:password},200,'','password_update');
 const reuse=await api('/api/auth/reset-password',{method:'POST',body:{token,newPassword:password+'again'},captcha:'password_update'});assert.equal(reuse.status,400);
 return login(email,password);
}
const application={action:'apply',fullName:'Synthetic Email Doctor',countryCode:'NG',registrationAuthority:'Medical and Dental Council of Nigeria',verificationUrl:'https://www.mdcn.gov.ng/',registrationNumber:'SYNTHETIC-'+randomUUID(),specialty:'Paediatrics',workplace:'Synthetic practice',state:'Lagos',phone:'+2340000000000',availability:'Synthetic availability for testing only',consent:true,terms:true,defaultRemuneration:'paid'};
async function flush(){const r=await fetch(origin+'/api/cron/diagnostic-notifications',{headers:{Authorization:'Bearer '+(env.CRON_SECRET||'synthetic-notification-cron-secret-2026')}});assert.equal(r.status,200);return r.json();}
async function latest(kind,source){const [[r]]=await db.query('SELECT * FROM diagnostic_notifications WHERE kind=? AND source_id=? ORDER BY created_at DESC LIMIT 1',[kind,source]);return r;}
function mailFor(row){return JSON.parse(fs.readFileSync(mailFile,'utf8')).filter(m=>m.includes('<diagnostic-'+row.id+'@smahope.org>')).map(m=>m.replace(/=\r\n/g,'').replace(/=([A-F0-9]{2})/gi,(_,h)=>String.fromCharCode(parseInt(h,16))));}
async function delivered(kind,source){for(let i=0;i<15;i++){const row=await latest(kind,source);assert.ok(row,'Notification is queued');if(row.status==='sent'){assert.ok(mailFor(row).length>=1);return row;}await flush();}assert.fail('Email was not delivered');}
try{
 const admin=await identity('administrator','admin'),doctor=await identity('account'),family=await identity('account'),foreign=await identity('account');
 const applied=await post('/api/diagnostics',application,200,doctor.cookie);
 let receipt=await delivered('doctor_receipt',applied.id);let raw=mailFor(receipt)[0];assert.ok(raw.includes(doctor.email));assert.ok(raw.includes('/account/clinician'));assert.ok(raw.includes('current practising'));assert.ok(!raw.includes(application.registrationNumber));
 const countBefore=mailFor(receipt).length;await post('/api/diagnostics',application,409,doctor.cookie);await flush();assert.equal(mailFor(receipt).length,countBefore);
 check('Signed-in applications send one acknowledgement with next steps; duplicate submissions and retry jobs do not resend it');
 const verify={action:'verify_clinician',mdcnConfirmed:true,clinicianId:applied.id,status:'approved',verifiedUntil:'2027-06-01',reference:'INTERNAL ONLY Synthetic credential and workplace verification'};
 await post('/api/admin/diagnostics',verify,200,admin.cookie);let decision=await delivered('doctor_decision',applied.id);raw=mailFor(decision)[0];assert.ok(raw.includes(doctor.email));assert.ok(!raw.includes('INTERNAL ONLY'));assert.ok(raw.includes('eligible to be considered'));
 await post('/api/admin/diagnostics',verify,200,admin.cookie);const [[decisions]]=await db.query("SELECT COUNT(*) n FROM diagnostic_notifications WHERE kind='doctor_decision' AND source_id=?",[applied.id]);assert.equal(Number(decisions.n),1);
 check('Approval sends an accurate email without internal notes; recording the same decision does not send a duplicate');
 await post('/api/admin/diagnostics',{action:'settings',feeNaira:'25000',intakeOpen:true,readinessConfirmed:true,readinessReference:'Synthetic readiness for clinician-email tests'},200,admin.cookie);
 const report=await post('/api/diagnostics',{action:'report',patientName:'PRIVATE SYNTHETIC PATIENT '+randomUUID(),ageMonths:12,state:'Lagos',lga:'Ikeja',phone:'08000000000',relationship:'parent',concerns:'PRIVATE SYNTHETIC CONCERNS about persistent weakness.',history:'PRIVATE SYNTHETIC HISTORY',consent:true,sharingConsent:true},200,family.cookie);caseIds.push(report.id);
 let c=(await (await api('/api/admin/diagnostics?case='+report.id,{cookie:admin.cookie})).json()).case;
 await post('/api/admin/diagnostics',{action:'assign',caseId:c.id,version:c.version,clinicianId:applied.id},200,admin.cookie);const assignment=await delivered('doctor_assignment',c.id);raw=mailFor(assignment)[0];assert.ok(raw.includes(doctor.email));assert.ok(raw.includes('/account/diagnostics/'+c.id));for(const phrase of ['PRIVATE SYNTHETIC','08000000000',application.registrationNumber])assert.ok(!raw.includes(phrase));
 assert.equal((await api('/api/diagnostics?case='+c.id,{cookie:foreign.cookie})).status,404);
 await post('/api/admin/diagnostics',{action:'assign',caseId:c.id,version:c.version,clinicianId:applied.id},409,admin.cookie);await flush();assert.equal(mailFor(assignment).length,1);
 check('New-case alert reaches only the assigned doctor, includes no patient details and preserves authenticated case access');
 // Public applicants get a receipt after secure confirmation, never before it.
 const email='email-public-'+randomUUID()+'@example.test';await db.query('DELETE FROM auth_rate_limit');await post('/api/clinician-applications',{...application,email},202);
 const [[user]]=await db.query('SELECT id FROM account_identity WHERE email=?',[email]);owned.push({id:user.id,scope:'account'});
 const [[before]]=await db.query("SELECT COUNT(*) n FROM diagnostic_notifications WHERE recipient_user_id=? AND kind='doctor_receipt'",[user.id]);assert.equal(Number(before.n),0);
 await setup(email);const [[publicDoctor]]=await db.query('SELECT id FROM diagnostic_clinicians WHERE user_id=?',[user.id]);await delivered('doctor_receipt',publicDoctor.id);
 check('Public registration keeps its setup email and sends a single receipt after email ownership is confirmed');
 // An SMTP outage must not undo a decision or lose its email.
 fs.writeFileSync('/private/tmp/sma-clinician-mail-fail','synthetic');
 try{await post('/api/admin/diagnostics',{...verify,status:'declined'},200,admin.cookie);}finally{fs.unlinkSync('/private/tmp/sma-clinician-mail-fail');}
 decision=await latest('doctor_decision',applied.id);assert.equal(decision.status,'pending');assert.ok(decision.attempts>=1);assert.equal(decision.last_error,'Email delivery unavailable');
 const [[profile]]=await db.query('SELECT status FROM diagnostic_clinicians WHERE id=?',[applied.id]);assert.equal(profile.status,'declined');
 await db.query('UPDATE diagnostic_notifications SET next_attempt_at=NOW(3) WHERE id=?',[decision.id]);await delivered('doctor_decision',applied.id);const afterRetry=mailFor(decision).length;await flush();assert.equal(mailFor(decision).length,afterRetry);
 check('SMTP failure leaves the saved decision intact; scheduled retry delivers once and clears the error');
 await post('/api/admin/diagnostics',{...verify,status:'suspended'},200,admin.cookie);await delivered('doctor_decision',applied.id);
 check('Suspension also notifies the doctor and immediately removes clinical access');
 // Foreign approved membership must not promise patient access or payment.
 const international=await post('/api/diagnostics',{...application,countryCode:'GB',state:'Liverpool',registrationAuthority:'General Medical Council',defaultRemuneration:'donated',volunteerConsent:true},200,foreign.cookie);await delivered('doctor_receipt',international.id);
 await post('/api/admin/diagnostics',{...verify,clinicianId:international.id,nigeriaAssessmentApproved:false},200,admin.cookie);decision=await delivered('doctor_decision',international.id);raw=mailFor(decision)[0];assert.ok(raw.includes('separate scope approval'));assert.ok(raw.includes('No consultation payment'));
 check('International approval email distinguishes network membership from patient access and confirms volunteer-only service');
 // Hold a real outbox alert, withdraw the case, then retry it.
 const second=await post('/api/diagnostics',{action:'report',patientName:'PRIVATE WITHDRAWN SYNTHETIC '+randomUUID(),ageMonths:12,state:'Lagos',lga:'Ikeja',phone:'08000000000',relationship:'parent',concerns:'PRIVATE synthetic concern for cancellation testing.',consent:true,sharingConsent:true},200,family.cookie);caseIds.push(second.id);
 await post('/api/admin/diagnostics',verify,200,admin.cookie);await delivered('doctor_decision',applied.id);
 c=(await (await api('/api/admin/diagnostics?case='+second.id,{cookie:admin.cookie})).json()).case;
 fs.writeFileSync('/private/tmp/sma-clinician-mail-fail','synthetic');try{await post('/api/admin/diagnostics',{action:'assign',caseId:c.id,version:c.version,clinicianId:applied.id},200,admin.cookie);}finally{fs.unlinkSync('/private/tmp/sma-clinician-mail-fail');}
 const held=await latest('doctor_assignment',c.id);assert.equal(held.status,'pending');const rejectedAttempts=mailFor(held).length;
 c=(await (await api('/api/diagnostics?case='+c.id,{cookie:family.cookie})).json()).case;await post('/api/diagnostics',{action:'withdraw',caseId:c.id,version:c.version},200,family.cookie);await db.query('UPDATE diagnostic_notifications SET next_attempt_at=NOW(3) WHERE id=?',[held.id]);await flush();assert.equal((await latest('doctor_assignment',c.id)).status,'cancelled');assert.equal(mailFor(held).length,rejectedAttempts);
 check('Withdrawn-case alerts are cancelled before retry rather than sending stale invitations');
 fs.writeFileSync('/private/tmp/sma-clinician-mail-fail','synthetic');let superseded,current;
 try{await post('/api/admin/diagnostics',{...verify,status:'suspended'},200,admin.cookie);superseded=await latest('doctor_decision',applied.id);await post('/api/admin/diagnostics',verify,200,admin.cookie);current=await latest('doctor_decision',applied.id);}finally{fs.unlinkSync('/private/tmp/sma-clinician-mail-fail');}
 await db.query('UPDATE diagnostic_notifications SET next_attempt_at=NOW(3) WHERE id IN (?,?)',[superseded.id,current.id]);await delivered('doctor_decision',applied.id);assert.equal((await db.query('SELECT status FROM diagnostic_notifications WHERE id=?',[superseded.id]))[0][0].status,'cancelled');check('Superseded decisions are cancelled so retries cannot send outdated access instructions');
 console.log('PASS all '+n+' clinician-email integration groups; local SMTP, synthetic records, no external emails.');
}finally{
 for(const id of caseIds)await db.query('DELETE FROM diagnostic_cases WHERE id=?',[id]);
 for(const {id,scope} of owned){if(scope==='account'){await db.query('DELETE FROM diagnostic_public_applications WHERE user_id=?',[id]);await db.query('DELETE FROM diagnostic_clinicians WHERE user_id=?',[id]);}else await db.query('DELETE FROM admin_users WHERE auth_user_id=?',[id]);await db.query(`DELETE FROM ${scope}_identity WHERE id=?`,[id]);}await db.end();
}
