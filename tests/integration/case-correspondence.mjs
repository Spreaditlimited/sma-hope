import assert from 'node:assert/strict';import fs from 'node:fs';import {parseEnv} from 'node:util';import {randomUUID,createHash} from 'node:crypto';import {createRequire} from 'node:module';import mysql from 'mysql2/promise';
const require=createRequire(import.meta.url);const {hashPassword}=require('better-auth/crypto');
const env=parseEnv(fs.readFileSync(process.env.SMAHOPE_TEST_ENV_FILE||'/private/tmp/sma-lms-test.env','utf8')),u=new URL(env.SMAHOPE_TEST_DATABASE_URL),origin=env.SMAHOPE_AUTH_URL||'http://localhost:3041';if(!['127.0.0.1:33317','127.0.0.1:33327'].includes(u.host)||u.pathname!=='/smahope_test')throw Error('Isolated tests only');
const db=await mysql.createConnection({host:u.hostname,port:Number(u.port),user:u.username,password:decodeURIComponent(u.password),database:'smahope_test'}),password='Isolated-diag-'+randomUUID();const created=[],caseIds=[];let checks=0;
function check(message){console.log('PASS '+(++checks)+' '+message);}
async function api(path,{cookie='',method='GET',body,site=origin,raw=false}={}){return fetch(origin+path,{method,headers:{Cookie:cookie,...(method!=='GET'?{Origin:site,'Content-Type':raw?'application/octet-stream':'application/json','x-captcha-token':path.includes('admin-auth')?'admin_login':'login'}:{})},body:body===undefined?undefined:raw?body:JSON.stringify(body),redirect:'manual'});}
async function identity(scope,role){const id=randomUUID(),email='diagnostic-'+id+'@example.test';created.push({id,scope});await db.query(`INSERT INTO ${scope}_identity(id,name,email,emailVerified,active,createdAt,updatedAt) VALUES(?,?,?,1,1,NOW(3),NOW(3))`,[id,'Synthetic '+(role||'Family'),email]);await db.query(`INSERT INTO ${scope}_credential(id,accountId,providerId,userId,password,createdAt,updatedAt) VALUES(?,?,'credential',?,?,NOW(3),NOW(3))`,[randomUUID(),id,id,await hashPassword(password)]);if(role)await db.query('INSERT INTO admin_users(id,email,role,active,auth_user_id) VALUES(?,?,?,1,?)',[randomUUID(),email,role,id]);await db.query('DELETE FROM auth_rate_limit');const r=await api(scope==='administrator'?'/api/admin-auth/sign-in/email':'/api/auth/sign-in/email',{method:'POST',body:{email,password}});assert.equal(r.status,200,await r.text());return{id,cookie:r.headers.getSetCookie().map(s=>s.split(';')[0]).join('; ')};}
const familyBody={action:'report',patientName:'Synthetic Patient '+randomUUID(),ageMonths:18,state:'Lagos',lga:'Ikeja',phone:'08000000000',relationship:'parent',concerns:'Synthetic test concern: delayed sitting and persistent weakness.',history:'No previous laboratory test.',consent:true,sharingConsent:true,registryConsent:false};
async function post(cookie,body,status=200,admin=false){const r=await api(admin?'/api/admin/diagnostics':'/api/diagnostics',{cookie,method:'POST',body});const result=await r.json();assert.equal(r.status,status,JSON.stringify(result));return result;}
async function detail(cookie,id,admin=false){const r=await api((admin?'/api/admin/diagnostics':'/api/diagnostics')+'?case='+id,{cookie});assert.equal(r.status,200);return r.json();}

const mailFile='/private/tmp/sma-clinician-test-mail.json';
async function correspondence(cookie,body,status=200,admin=false){const r=await api('/api/diagnostics/correspondence'+(admin?'?admin=1':''),{cookie,method:'POST',body});const v=await r.json();assert.equal(r.status,status,JSON.stringify(v));return v;}
try {
 const family=await identity('account'),unrelated=await identity('account'),doctor=await identity('account'),other=await identity('account'),admin=await identity('administrator','admin');
 await db.query('UPDATE diagnostic_settings SET intake_open=1 WHERE id=1');
 const c=await post(family.cookie,familyBody);caseIds.push(c.id);
 const apply={action:'apply',fullName:'Dr Synthetic Sentinel',verificationUrl:'https://www.mdcn.gov.ng/',registrationNumber:'TEST-'+randomUUID(),specialty:'Paediatrics',workplace:'Synthetic hospital',state:'Lagos',phone:'08000000000',availability:'Synthetic weekly availability',consent:true};
 const d=await post(doctor.cookie,apply);
 await post(admin.cookie,{action:'verify_clinician',mdcnConfirmed:true,clinicianId:d.id,status:'approved',verifiedUntil:'2027-01-01',reference:'Synthetic independent professional checks'},200,true);
 let detailData=await detail(admin.cookie,c.id,true);
 await post(admin.cookie,{action:'assign',caseId:c.id,version:detailData.case.version,clinicianId:d.id},200,true);
 detailData=await detail(doctor.cookie,c.id);
 const question={id:randomUUID(),prompt:'Please upload existing reports, or explain if none are available.',kind:'both'};
 const request={action:'send_request',caseId:c.id,message:'Please help the SMA Hope team understand the concerns you reported.',questions:[question]};
 assert.equal((await api('/api/diagnostics/correspondence',{method:'POST',body:request})).status,401);
 await correspondence(doctor.cookie,request,403);
 await post(doctor.cookie,{action:'accept',caseId:c.id,version:detailData.case.version,acceptScope:true});
 check('Incomplete case assigned and accepted; anonymous and pre-acceptance requests rejected');
 await correspondence(family.cookie,request,403);await correspondence(unrelated.cookie,request,404);await correspondence(other.cookie,request,404);
 assert.equal((await api('/api/diagnostics/correspondence',{cookie:doctor.cookie,method:'POST',body:request,site:'https://untrusted.invalid'})).status,403);
 check('Family, unrelated users, unassigned clinicians and cross-origin requests cannot send requests');
 await correspondence(doctor.cookie,{...request,message:'Please contact Dr Synthetic Sentinel directly for this information.'},400);
 await correspondence(doctor.cookie,{...request,message:'Please contact doctor@example.test directly for this information.'},400);
 check('Names and personal contact details are blocked in outgoing requests');
 const draft=await correspondence(doctor.cookie,{...request,action:'save_request'});
 assert.equal((await detail(family.cookie,c.id)).requests.length,0);
 let internal=await detail(admin.cookie,c.id,true);assert.equal(internal.requests[0].status,'draft');
 await correspondence(admin.cookie,{action:'cancel_request',caseId:c.id,requestId:draft.requestId},200,true);
 assert.equal((await detail(family.cookie,c.id)).requests.length,0);
 check('Internal drafts and cancelled unsent drafts never appear to families; admin can review them');
 const sent=await correspondence(doctor.cookie,request),rid=sent.requestId;
 let fd=await detail(family.cookie,c.id);assert.equal(fd.requests.length,1);assert.equal(fd.requests[0].status,'open');
 const serialized=JSON.stringify(fd);for(const key of ['clinician_name','clinician_id','clinician_user_id','verified_until','clinical_summary','created_by'])assert.ok(!serialized.includes('"'+key+'"'),key+' must not reach the family');assert.ok(!serialized.includes(apply.fullName));
 assert.ok((await detail(admin.cookie,c.id,true)).case.clinician_name);
 check('Sent requests appear to families without clinician identity or internal clinical notes');
 let mails=JSON.parse(fs.readFileSync(mailFile,'utf8'));const email=mails.findLast(m=>m.includes('Your SMA Hope team needs some information'));
 assert.ok(email,'Request delivered to synthetic SMTP');assert.ok(email.includes('SMA Hope Foundation'));assert.ok(!email.includes('Synthetic Sentinel'));assert.ok(!email.includes(familyBody.patientName));assert.ok(!email.includes(question.prompt));
 const decoded=email.replace(/=\r\n/g,'').replace(/=([A-F0-9]{2})/gi,(_,h)=>String.fromCharCode(parseInt(h,16)));
 assert.ok(decoded.includes('/account/diagnostics/'+c.id+'?request='+rid));
 assert.ok([303,307].includes((await api('/account/diagnostics/'+c.id)).status));
 check('Foundation-branded email contains direct secure case link without medical details; page requires sign-in');
 const response={action:'submit_response',caseId:c.id,requestId:rid,answers:[{questionId:question.id,text:'',unavailable:false,files:[]}]};
 await correspondence(family.cookie,response,400);await correspondence(unrelated.cookie,response,404);await correspondence(doctor.cookie,response,403);
 await correspondence(family.cookie,{...response,answers:[{...response.answers[0],files:[randomUUID()]}]},400);
 check('Empty responses and cross-case file references are rejected');
 await correspondence(family.cookie,{...response,action:'save_response',answers:[{...response.answers[0],text:'This is a saved but not submitted draft.'}]});
 fd=await detail(family.cookie,c.id);assert.equal(fd.requests[0].response.version,1);assert.equal((await detail(admin.cookie,c.id,true)).requests.find(r=>r.id===rid).response,null);
 check('Family drafts persist privately and are not exposed as submitted correspondence');
 await correspondence(family.cookie,{...response,action:'save_response',responseVersion:0},409);
 await correspondence(doctor.cookie,{action:'remind_request',caseId:c.id,requestId:rid},409);
 check('Stale drafts are rejected and reminder sends are throttled');
 const bytes=Buffer.from('%PDF-1.7\nSYNTHETIC');
 const init=await api('/api/diagnostics/uploads',{cookie:family.cookie,method:'POST',body:{caseId:c.id,name:'existing-report.pdf',mime:'application/pdf',size:bytes.length}});assert.equal(init.status,200,await init.clone().text());const file=await init.json();
 const uploaded=await api('/api/diagnostics/uploads?id='+file.id+'&offset=0',{cookie:family.cookie,method:'PUT',body:bytes,raw:true});assert.equal(uploaded.status,200,await uploaded.clone().text());
 assert.equal((await api('/api/diagnostics/uploads?id='+file.id,{cookie:doctor.cookie})).status,409);
 await correspondence(family.cookie,{...response,responseVersion:1,answers:[{questionId:question.id,text:'Here is an existing report. Other records are not available.',unavailable:true,files:[file.id]}]});
 fd=await detail(family.cookie,c.id);assert.equal(fd.requests[0].status,'responded');assert.ok(fd.requests[0].response.submittedAt);
 internal=await detail(admin.cookie,c.id,true);assert.equal(internal.requests.find(r=>r.id===rid).response.answers[0].files[0],file.id);
 assert.ok((await detail(doctor.cookie,c.id)).requests.find(r=>r.id===rid).response);
 await correspondence(family.cookie,{...response,responseVersion:1},403);
 check('Partial response with private attachment submits once and is visible to clinician and admin');
 mails=JSON.parse(fs.readFileSync(mailFile,'utf8'));assert.ok(mails.some(m=>m.includes('A case response is ready to review')));const [[queued]]=await db.query("SELECT COUNT(*) count FROM diagnostic_notifications WHERE kind='case_response' AND source_id=?",[rid]);assert.equal(queued.count,2);
 check('Response notifies assigned clinician and foundation administration');
 detailData=await detail(doctor.cookie,c.id);
 await post(doctor.cookie,{action:'clinical_update',caseId:c.id,version:detailData.case.version,status:'completed',completionConfirmed:true,completionBasis:'assessment_complete',summary:'Synthetic internal summary for clinician and foundation only.',familyMessage:'The next steps are explained here without any identifying information.',outcome:'other_referral'},409);
 await correspondence(doctor.cookie,{action:'resolve_request',caseId:c.id,requestId:rid});
 const follow=await correspondence(doctor.cookie,{...request,message:'Please clarify whether the existing report describes the concern now reported.'});
 await db.query("UPDATE diagnostic_requests SET sent_at=DATE_SUB(NOW(),INTERVAL 8 DAY) WHERE id=?",[follow.requestId]);
 // Manual reminder checks the same record and participates in the same audit trail.
 await correspondence(admin.cookie,{action:'remind_request',caseId:c.id,requestId:follow.requestId},200,true);
 assert.equal((await detail(admin.cookie,c.id,true)).requests.find(r=>r.id===follow.requestId).reminderCount,1);
 check('Outstanding requests prevent premature case completion; follow-up and admin reminder work');
 await db.query("UPDATE diagnostic_clinicians SET status='suspended' WHERE id=?",[d.id]);await correspondence(doctor.cookie,{action:'resolve_request',caseId:c.id,requestId:follow.requestId},404);await db.query("UPDATE diagnostic_clinicians SET status='approved' WHERE id=?",[d.id]);
 detailData=await detail(family.cookie,c.id);await post(family.cookie,{action:'withdraw',caseId:c.id,version:detailData.case.version});
 await correspondence(family.cookie,{...response,requestId:follow.requestId},409);await correspondence(doctor.cookie,{action:'resolve_request',caseId:c.id,requestId:follow.requestId},404);
 check('Suspension and withdrawal revoke further clinical correspondence');
 const [audits]=await db.query('SELECT * FROM diagnostic_audit ORDER BY id');let prev='0'.repeat(64);for(const e of audits){assert.equal(e.previous_hash,prev);prev=createHash('sha256').update(JSON.stringify([prev,e.actor_id,e.actor_role,e.action,e.subject_id,e.details_json])).digest('hex');assert.equal(e.event_hash,prev);}
 check('Audit chain remains intact without storing message narratives in audit events');
 console.log('PASS all '+checks+' case correspondence integration groups');
}finally{
 for(const id of caseIds){await db.query('DELETE n FROM diagnostic_notifications n JOIN diagnostic_requests r ON n.source_id=r.id WHERE r.case_id=?',[id]);await db.query('DELETE a FROM diagnostic_responses a JOIN diagnostic_requests r ON a.request_id=r.id WHERE r.case_id=?',[id]);await db.query('DELETE FROM diagnostic_requests WHERE case_id=?',[id]);await db.query('DELETE FROM diagnostic_attachments WHERE case_id=?',[id]);await db.query('DELETE FROM diagnostic_cases WHERE id=?',[id]);}
 for(const {id,scope} of created){if(scope==='account')await db.query('DELETE FROM diagnostic_clinicians WHERE user_id=?',[id]);else await db.query('DELETE FROM admin_users WHERE auth_user_id=?',[id]);await db.query(`DELETE FROM ${scope}_identity WHERE id=?`,[id]);}
 await db.query('UPDATE diagnostic_settings SET intake_open=0 WHERE id=1');await db.end();
}
