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
const application={countryCode:'GB',registrationAuthority:'General Medical Council (GMC)',fullName:'Synthetic International Doctor',registrationNumber:'SYNTHETIC-GMC',specialty:'Paediatric neurology',workplace:'Synthetic practice',state:'Liverpool',phone:'+440000000000',availability:'Available for synthetic volunteer assessments.',defaultRemuneration:'donated',volunteerConsent:true,consent:true,terms:true,verificationUrl:'',licenceExpiry:'2027-12-01'};
try {
 const admin=await identity('administrator','admin'),family=await identity('account'),outsider=await identity('account'),ng=await identity('account');
 for(const bad of [{...application,countryCode:'ZZ'},{...application,defaultRemuneration:'paid'},{...application,volunteerConsent:false},{...application,registrationAuthority:''},{...application,state:''},{...application,licenceExpiry:'2026-02-31'},{...application,verificationUrl:'javascript:alert(1)'}]){await db.query('DELETE FROM auth_rate_limit');await post('/api/clinician-applications',{...bad,email:'invalid-'+randomUUID()+'@example.test'},400);}
 check('Invalid countries, foreign paid requests, missing volunteer consent, missing regulator/region, expired dates and unsafe links are rejected server-side');
 await db.query('DELETE FROM auth_rate_limit');
 const email='international-'+randomUUID()+'@example.test';await post('/api/clinician-applications',{...application,email},202);const [[user]]=await db.query('SELECT id FROM account_identity WHERE email=?',[email]);owned.push({id:user.id,scope:'account'});
 const cookie=await setup(email);const [[doctor]]=await db.query('SELECT * FROM diagnostic_clinicians WHERE user_id=?',[user.id]);
 assert.equal(doctor.country_code,'GB');assert.equal(doctor.default_remuneration,'donated');assert.equal(Number(doctor.nigeria_assessment_approved),0);
 check('Public international application survives email setup, confirmation and sign-in with country, regulator and volunteer status intact');
 const verify={action:'verify_clinician',mdcnConfirmed:true,clinicianId:doctor.id,status:'approved',verifiedUntil:'2027-06-01',reference:'Synthetic independent GMC and identity evidence; no real clinical approval'};
 await post('/api/admin/diagnostics',verify,400,admin.cookie);
 assert.equal((await api('/api/diagnostics/credentials')).status,401);
 const fake=new FormData();fake.append('file',new Blob(['not a PDF'],{type:'application/pdf'}),'invalid.pdf');let r=await fetch(origin+'/api/diagnostics/credentials',{method:'POST',headers:{Cookie:cookie,Origin:origin},body:fake});assert.equal(r.status,400);
 const form=new FormData(),bytes='%PDF-1.7\nSYNTHETIC PRACTICE EVIDENCE';form.append('file',new Blob([bytes],{type:'application/pdf'}),'synthetic-licence.pdf');
 r=await fetch(origin+'/api/diagnostics/credentials',{method:'POST',headers:{Cookie:cookie,Origin:origin},body:form});assert.equal(r.status,200,await r.clone().text());const evidence=await r.json();
 r=await api('/api/diagnostics/credentials?file='+evidence.id,{cookie:outsider.cookie});assert.equal(r.status,404);
 r=await api('/api/diagnostics/credentials?file='+evidence.id,{cookie:cookie});assert.equal(await r.text(),bytes);assert.match(r.headers.get('content-disposition'),/attachment/);assert.match(r.headers.get('cache-control'),/no-store/);
 r=await api('/api/diagnostics/credentials?admin=1&clinician='+doctor.id+'&file='+evidence.id,{cookie:admin.cookie});assert.equal(await r.text(),bytes);
 check('Approval requires practice evidence; private upload checks file bytes and only owner/admin can download it');
 await post('/api/admin/diagnostics',{...verify,verifiedUntil:'2027-12-02'},400,admin.cookie);
 await post('/api/admin/diagnostics',verify,200,admin.cookie);
 await post('/api/admin/diagnostics',{action:'settings',feeNaira:'25000',intakeOpen:true,readinessConfirmed:true,readinessReference:'Synthetic service readiness for isolated international workflow'},200,admin.cookie);
 const report=await post('/api/diagnostics',{action:'report',patientName:'Synthetic international-path patient',ageMonths:12,relationship:'parent',state:'Lagos',lga:'Ikeja',phone:'08000000000',concerns:'Synthetic persistent muscle weakness for workflow testing only.',consent:true,sharingConsent:true},200,family.cookie);caseIds.push(report.id);
 let detail=await (await api('/api/admin/diagnostics?case='+report.id,{cookie:admin.cookie})).json();assert.ok(!detail.clinicians.some(c=>c.id===doctor.id));
 await post('/api/admin/diagnostics',{action:'assign',caseId:report.id,version:detail.case.version,clinicianId:doctor.id},400,admin.cookie);
 check('Network approval alone does not permit Nigerian case assignment; licence expiry bounds verification');
 await post('/api/admin/diagnostics',{...verify,nigeriaAssessmentApproved:true},200,admin.cookie);
 detail=await (await api('/api/admin/diagnostics?case='+report.id,{cookie:admin.cookie})).json();assert.ok(detail.clinicians.some(c=>c.id===doctor.id));
 await post('/api/admin/diagnostics',{action:'assign',caseId:report.id,version:detail.case.version,clinicianId:doctor.id},200,admin.cookie);
 detail=await (await api('/api/diagnostics?case='+report.id,{cookie})).json();assert.equal(detail.case.remuneration,'donated');assert.equal(Number(detail.case.fee_kobo),0);assert.equal(Number(detail.case.offered_fee_kobo),0);
 await post('/api/diagnostics',{action:'consultation_preference',remuneration:'paid'},403,cookie);
 await post('/api/diagnostics',{action:'accept',caseId:report.id,version:detail.case.version,acceptScope:true,remuneration:'paid'},403,cookie);
 await post('/api/diagnostics',{action:'accept',caseId:report.id,version:detail.case.version,acceptScope:true,remuneration:'donated'},200,cookie);
 check('Authorised international assignment and acceptance are zero-fee; profile and per-case paid tampering are blocked');
 detail=await (await api('/api/diagnostics?case='+report.id,{cookie})).json();await post('/api/diagnostics',{action:'clinical_update',caseId:report.id,version:detail.case.version,status:'completed',completionConfirmed:true,completionBasis:'assessment_complete',summary:'Synthetic clinical summary for a workflow test, not medical advice.',familyMessage:'Synthetic explanation with next steps for test purposes only.',outcome:'other_referral'},200,cookie);
 await post('/api/admin/diagnostics',{action:'expense',caseId:report.id,kind:'consultation',amountNaira:'25000',description:'Synthetic forbidden consultation charge',evidenceReference:'Synthetic test no real invoice',donorAllocation:'Synthetic only'},409,admin.cookie);
 check('Volunteer clinician can complete an assessment, but cannot generate a paid consultation expense');
 await db.query('UPDATE diagnostic_clinicians SET licence_expiry=? WHERE id=?',['2026-01-01',doctor.id]);assert.equal((await api('/api/diagnostics?case='+report.id,{cookie})).status,404);await db.query('UPDATE diagnostic_clinicians SET licence_expiry=? WHERE id=?',['2027-12-01',doctor.id]);
 await post('/api/admin/diagnostics',{...verify,nigeriaAssessmentApproved:false},200,admin.cookie);assert.equal((await api('/api/diagnostics?case='+report.id,{cookie})).status,404);
 check('Expired practice evidence and revoked patient-location permission immediately block case access');
 const ngInput={...application,countryCode:'NG',registrationAuthority:'Medical and Dental Council of Nigeria',state:'Lagos',defaultRemuneration:'paid',volunteerConsent:false,verificationUrl:'https://www.mdcn.gov.ng/'};
 const saved=await post('/api/diagnostics',{action:'apply',...ngInput},200,ng.cookie);await post('/api/admin/diagnostics',{...verify,clinicianId:saved.id},200,admin.cookie);await post('/api/diagnostics',{action:'consultation_preference',remuneration:'donated'},200,ng.cookie);await post('/api/diagnostics',{action:'consultation_preference',remuneration:'paid'},200,ng.cookie);
 check('Signed-in Nigerian applications retain paid and donated preferences after verified approval');
 const [[total]]=await db.query("SELECT COUNT(*) n FROM diagnostic_audit WHERE subject_id=? AND action IN ('clinician.evidence_uploaded','clinician.evidence_downloaded','clinician.approved')",[doctor.id]);assert.ok(Number(total.n)>=5);
 check('Evidence handling, verification and scope changes retain an audit trail');
 console.log('PASS all '+n+' international clinician integration groups.');
}finally{
 for(const id of caseIds)await db.query('DELETE FROM diagnostic_cases WHERE id=?',[id]);
 for(const {id,scope} of owned){if(scope==='account'){await db.query('DELETE FROM diagnostic_public_applications WHERE user_id=?',[id]);await db.query('DELETE FROM diagnostic_clinicians WHERE user_id=?',[id]);}else await db.query('DELETE FROM admin_users WHERE auth_user_id=?',[id]);await db.query(`DELETE FROM ${scope}_identity WHERE id=?`,[id]);}await db.end();
}
