import assert from 'node:assert/strict';import fs from 'node:fs';import {parseEnv} from 'node:util';import {randomUUID} from 'node:crypto';import {createRequire} from 'node:module';import mysql from 'mysql2/promise';
const require=createRequire(import.meta.url);const {hashPassword}=require('better-auth/crypto');
const env=parseEnv(fs.readFileSync('/private/tmp/sma-payout-test.env','utf8')),u=new URL(env.SMAHOPE_TEST_DATABASE_URL),origin=env.SMAHOPE_AUTH_URL||'http://localhost:3041';if(!['127.0.0.1:33317','127.0.0.1:33327'].includes(u.host)||u.pathname!=='/smahope_test')throw Error('Isolated tests only');
const db=await mysql.createConnection({host:u.hostname,port:Number(u.port),user:u.username,password:decodeURIComponent(u.password),database:'smahope_test'}),password='Isolated-diag-'+randomUUID();const created=[],caseIds=[];let checks=0;
function check(message){console.log('PASS '+(++checks)+' '+message);}
async function api(path,{cookie='',method='GET',body,site=origin,raw=false}={}){return fetch(origin+path,{method,headers:{Cookie:cookie,...(method!=='GET'?{Origin:site,'Content-Type':raw?'application/octet-stream':'application/json','x-captcha-token':path.includes('admin-auth')?'admin_login':'login'}:{})},body:body===undefined?undefined:raw?body:JSON.stringify(body),redirect:'manual'});}
async function identity(scope,role){const id=randomUUID(),email='diagnostic-'+id+'@example.test';created.push({id,scope});await db.query(`INSERT INTO ${scope}_identity(id,name,email,emailVerified,active,createdAt,updatedAt) VALUES(?,?,?,1,1,NOW(3),NOW(3))`,[id,'Synthetic '+(role||'Family'),email]);await db.query(`INSERT INTO ${scope}_credential(id,accountId,providerId,userId,password,createdAt,updatedAt) VALUES(?,?,'credential',?,?,NOW(3),NOW(3))`,[randomUUID(),id,id,await hashPassword(password)]);if(role)await db.query('INSERT INTO admin_users(id,email,role,active,auth_user_id) VALUES(?,?,?,1,?)',[randomUUID(),email,role,id]);await db.query('DELETE FROM auth_rate_limit');const r=await api(scope==='administrator'?'/api/admin-auth/sign-in/email':'/api/auth/sign-in/email',{method:'POST',body:{email,password}});assert.equal(r.status,200,await r.text());return{id,cookie:r.headers.getSetCookie().map(s=>s.split(';')[0]).join('; ')};}
const familyBody={action:'report',patientName:'Synthetic Patient '+randomUUID(),ageMonths:18,state:'Lagos',lga:'Ikeja',phone:'08000000000',relationship:'parent',concerns:'Synthetic test concern: delayed sitting and persistent weakness.',history:'No previous laboratory test.',consent:true,sharingConsent:true,registryConsent:false};
async function post(cookie,body,status=200,admin=false){const r=await api(admin?'/api/admin/diagnostics':'/api/diagnostics',{cookie,method:'POST',body});const result=await r.json();assert.equal(r.status,status,JSON.stringify(result));return result;}
async function detail(cookie,id,admin=false){const r=await api((admin?'/api/admin/diagnostics':'/api/diagnostics')+'?case='+id,{cookie});assert.equal(r.status,200);return r.json();}


const body={action:'apply',fullName:'Dr Synthetic Completion',verificationUrl:'https://www.mdcn.gov.ng/',registrationNumber:'TEST-'+randomUUID(),specialty:'Paediatrics',workplace:'Synthetic Hospital',state:'Lagos',phone:'08000000000',availability:'Synthetic weekly availability',consent:true};
const complete={action:'clinical_update',status:'completed',completionConfirmed:true,completionBasis:'assessment_complete',summary:'Synthetic completed assessment for an isolated workflow verification.',familyMessage:'The next steps and follow-up have been explained to the synthetic family.',outcome:'other_referral'};
let doctorId;
try{
 const doctor=await identity('account'),family=await identity('account'),admin=await identity('administrator','admin');
 doctorId=(await post(doctor.cookie,body)).id;
 await post(admin.cookie,{action:'verify_clinician',clinicianId:doctorId,status:'approved',verifiedUntil:'2027-01-01',mdcnConfirmed:true,reference:'Synthetic professional verification evidence'},200,true);
 await db.query('UPDATE diagnostic_settings SET intake_open=1,consultation_fee_kobo=2500000 WHERE id=1');
 async function accepted(remuneration='paid'){
  const c=await post(family.cookie,{...familyBody,patientName:'Synthetic Completion '+randomUUID()});caseIds.push(c.id);
  let d=await detail(admin.cookie,c.id,true);await post(admin.cookie,{action:'assign',caseId:c.id,version:d.case.version,clinicianId:doctorId},200,true);
  d=await detail(doctor.cookie,c.id);await post(doctor.cookie,{action:'accept',caseId:c.id,version:d.case.version,acceptScope:true,remuneration});return (await detail(doctor.cookie,c.id)).case;
 }
 let c=await accepted();
 await post(doctor.cookie,{...complete,caseId:c.id,version:c.version,completionConfirmed:false},400);
 let [[count]]=await db.query("SELECT COUNT(*) n FROM diagnostic_finance WHERE case_id=?",[c.id]);assert.equal(count.n,0);check('Unconfirmed completion creates no expense');
 await post(doctor.cookie,{...complete,caseId:c.id,version:c.version,status:'testing_recommended'});c=(await detail(doctor.cookie,c.id)).case;
 await post(doctor.cookie,{...complete,caseId:c.id,version:c.version},409);
 await post(doctor.cookie,{...complete,caseId:c.id,version:c.version,completionBasis:'results_reviewed'},400);
 await post(doctor.cookie,{...complete,caseId:c.id,version:c.version,completionBasis:'agreed_handover',closureReason:'Too short'},400);check('Pending tests require reviewed report or a documented agreed handover');
 await post(doctor.cookie,{...complete,caseId:c.id,version:c.version,completionBasis:'agreed_handover',closureReason:'The synthetic family agreed to onward assessment and testing with the receiving clinical team.',outcome:'inconclusive'});
 let [[f]]=await db.query("SELECT * FROM diagnostic_finance WHERE case_id=? AND kind='consultation'",[c.id]);assert.equal(Number(f.amount_kobo),2500000);assert.equal(f.status,'proposed');assert.equal(f.created_by,doctor.id);assert.equal(f.donor_allocation,'');
 const [[evidence]]=await db.query('SELECT completion_review_json FROM diagnostic_cases WHERE id=?',[c.id]);assert.equal(JSON.parse(evidence.completion_review_json).basis,'agreed_handover');
 const privateData=await detail(doctor.cookie,c.id);assert.equal(privateData.consultationPayment.id,f.id);const familyData=await detail(family.cookie,c.id);assert.equal(familyData.consultationPayment,undefined);assert.equal(familyData.case.completion_review_json,undefined);check('Completion records evidence and one private request at the immutable agreed fee');
 await post(doctor.cookie,{...complete,caseId:c.id,version:c.version},409);
 await post(admin.cookie,{action:'expense',caseId:c.id,kind:'consultation',amountNaira:'25000',description:'Synthetic duplicate expense',evidenceReference:'Synthetic completion reference',donorAllocation:'Synthetic fund'},409,true);
 [[count]]=await db.query("SELECT COUNT(*) n FROM diagnostic_finance WHERE case_id=? AND kind='consultation'",[c.id]);assert.equal(count.n,1);check('Repeated completion and manual expenses cannot duplicate the request');
 await post(admin.cookie,{action:'approve_expense',financeId:f.id},400,true);
 await post(admin.cookie,{action:'approve_expense',financeId:f.id,donorAllocation:'Synthetic education and assessment fund'},200,true);
 [[f]]=await db.query('SELECT * FROM diagnostic_finance WHERE id=?',[f.id]);assert.equal(f.status,'approved');assert.equal(f.approved_by,admin.id);assert.equal(f.paid_reference,null);
 const [[transfers]]=await db.query('SELECT COUNT(*) n FROM diagnostic_payouts WHERE finance_id=?',[f.id]);assert.equal(transfers.n,0);check('Foundation allocation and independent approval remain separate from sending money');
 const [[notices]]=await db.query("SELECT COUNT(*) n FROM diagnostic_notifications WHERE source_id=? AND kind='consult_complete'",[c.id]);assert.equal(notices.n,2);
 const mail=fs.readFileSync('/private/tmp/sma-clinician-test-mail.json','utf8');assert.ok(mail.includes('Consultation payment request'));check('Completion queues clinician and foundation confirmations and delivers the notice');
 const donated=await accepted('donated');await post(doctor.cookie,{...complete,caseId:donated.id,version:donated.version});const [[none]]=await db.query("SELECT COUNT(*) n FROM diagnostic_finance WHERE case_id=? AND kind='consultation'",[donated.id]);assert.equal(none.n,0);check('Donated consultations complete without a fee request');
 const concurrent=await accepted();const payload={...complete,caseId:concurrent.id,version:concurrent.version};await db.query('DELETE FROM auth_rate_limit');const attempts=await Promise.all([api('/api/diagnostics',{cookie:doctor.cookie,method:'POST',body:payload}),api('/api/diagnostics',{cookie:doctor.cookie,method:'POST',body:payload})]);assert.deepEqual(attempts.map(x=>x.status).sort(),[200,409]);const [[once]]=await db.query("SELECT COUNT(*) n FROM diagnostic_finance WHERE case_id=? AND kind='consultation'",[concurrent.id]);assert.equal(once.n,1);check('Concurrent completion submits exactly once');
 console.log('PASS all '+checks+' consultation-completion groups');
}finally{
 for(const cid of caseIds){await db.query('DELETE FROM diagnostic_notifications WHERE source_id=?',[cid]);await db.query('DELETE FROM diagnostic_finance WHERE case_id=?',[cid]);await db.query('DELETE FROM diagnostic_cases WHERE id=?',[cid]);}
 for(const {id,scope} of created){await db.query('DELETE FROM diagnostic_clinicians WHERE user_id=?',[id]);if(scope==='administrator')await db.query('DELETE FROM admin_users WHERE auth_user_id=?',[id]);await db.query(`DELETE FROM ${scope}_identity WHERE id=?`,[id]);}await db.end();
}
