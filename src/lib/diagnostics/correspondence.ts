import 'server-only';
import {randomUUID} from 'node:crypto';
import type {PoolConnection} from 'mysql2/promise';
import type {RowDataPacket} from 'mysql2';
import {audit,caseAccess,transaction,type Actor} from './server';
import {DiagnosticError,id,object,text} from './domain';
import {familyText,requestInput,responseInput,type Question} from './correspondence-domain';

export async function queueCaseEmail(db:PoolConnection,kind:'case_request'|'case_response',requestId:string,caseId:string,userId:string|null,eventId=randomUUID()) {
 await db.query('INSERT INTO diagnostic_notifications(id,event_key,kind,source_id,recipient_user_id,payload_json) VALUES(?,?,?,?,?,?)',[randomUUID(),kind+':'+eventId,kind,requestId,userId,JSON.stringify({caseId})]);
}
export async function correspondence(db:PoolConnection,actor:Actor,c:RowDataPacket) {
 const internal=actor.role==='admin'||c.user_id!==actor.userId;
 const [requests]=await db.query<RowDataPacket[]>(`SELECT id,message,questions_json,status,version,sent_at,resolved_at,created_at,reminder_count FROM diagnostic_requests WHERE case_id=? ${internal?'':"AND sent_at IS NOT NULL"} ORDER BY created_at DESC`,[c.id]);
 const result=[];
 for(const r of requests) {
  const [responses]=await db.query<RowDataPacket[]>(`SELECT id,answers_json,submitted_at,version,updated_at FROM diagnostic_responses WHERE request_id=? ${internal?'AND submitted_at IS NOT NULL':''}`,[r.id]);
  const [delivery]=internal?await db.query<RowDataPacket[]>("SELECT status,attempts,last_error,sent_at FROM diagnostic_notifications WHERE source_id=? AND kind='case_request' ORDER BY created_at DESC LIMIT 1",[r.id]):[[]];
  const clean=(s:string)=>internal?s:familyText(s,c.clinician_name);
  result.push({id:r.id,message:clean(r.message),questions:(JSON.parse(r.questions_json) as Question[]).map(q=>({...q,prompt:clean(q.prompt)})),status:r.status,version:r.version,sentAt:r.sent_at,resolvedAt:r.resolved_at,createdAt:r.created_at,reminderCount:r.reminder_count,delivery:delivery[0]||null,response:responses[0]?{id:responses[0].id,answers:JSON.parse(responses[0].answers_json),submittedAt:responses[0].submitted_at,version:responses[0].version,updatedAt:responses[0].updated_at}:null});
 }
 return result;
}
export async function correspondenceAction(actor:Actor,raw:unknown) {
 const v=object(raw),action=text(v.action,'action',40);
 return transaction(async db=>{
  const c=await caseAccess(actor,id(v.caseId),db);
  const doctor=actor.role==='account'&&c.clinician_user_id===actor.userId&&c.user_id!==actor.userId;
  const family=actor.role==='account'&&c.user_id===actor.userId;
  if(['completed','withdrawn'].includes(c.status))throw new DiagnosticError('This case is closed to new correspondence.',409);
  if(action==='save_request'||action==='send_request') {
   if(!doctor||!c.accepted_at)throw new DiagnosticError('Only the assigned clinician can request information after accepting the consultation.',403);
   const input=requestInput(v),rid=v.requestId?id(v.requestId):randomUUID();
   // Block accidental signatures, names, email addresses and telephone numbers in outgoing requests.
   const outgoing=[input.message,...input.questions.map(q=>q.prompt)].join('\n');
   if(familyText(outgoing,c.clinician_name)!==outgoing||/[\w.+-]+@[\w.-]+\.[a-z]{2,}|(?:\+?\d[\s()-]*){9,}/i.test(outgoing))throw new DiagnosticError('Please remove clinician names and personal contact details. This message is sent on behalf of SMA Hope.');
   if(v.requestId) {
    const [[r]]=await db.query<RowDataPacket[]>('SELECT status,version FROM diagnostic_requests WHERE id=? AND case_id=? FOR UPDATE',[rid,c.id]);
    if(!r||r.status!=='draft'||r.version!==v.requestVersion)throw new DiagnosticError('This request changed. Reload before editing.',409);
    await db.query('UPDATE diagnostic_requests SET message=?,questions_json=?,version=version+1,updated_at=NOW(3) WHERE id=?',[input.message,JSON.stringify(input.questions),rid]);
   }else await db.query('INSERT INTO diagnostic_requests(id,case_id,created_by,message,questions_json) VALUES(?,?,?,?,?)',[rid,c.id,actor.userId,input.message,JSON.stringify(input.questions)]);
   if(action==='send_request') {
    await db.query("UPDATE diagnostic_requests SET status='open',sent_at=NOW(3),updated_at=NOW(3) WHERE id=?",[rid]);
    await queueCaseEmail(db,'case_request',rid,c.id,c.user_id);
   }
   await audit(db,actor,action==='send_request'?'request.sent':'request.drafted',c.id,{requestId:rid,items:input.questions.length});
   return {ok:true,requestId:rid};
  }
  const rid=id(v.requestId);
  const [[r]]=await db.query<RowDataPacket[]>('SELECT * FROM diagnostic_requests WHERE id=? AND case_id=? FOR UPDATE',[rid,c.id]);
  if(!r)throw new DiagnosticError('Request not found.',404);
  if(action==='save_response'||action==='submit_response') {
   if(!family||r.status!=='open')throw new DiagnosticError('This request is not open for your response.',403);
   const answers=responseInput(v,JSON.parse(r.questions_json),action==='submit_response');
   for(const fid of answers.flatMap(a=>a.files)) {
    const [[f]]=await db.query<RowDataPacket[]>("SELECT id FROM diagnostic_attachments WHERE id=? AND case_id=? AND uploaded_by=? AND status IN ('quarantined','ready')",[fid,c.id,actor.userId]);
    if(!f)throw new DiagnosticError('Choose a completed upload from your own case.');
   }
   const [[existing]]=await db.query<RowDataPacket[]>('SELECT id,submitted_at,version FROM diagnostic_responses WHERE request_id=? AND user_id=? FOR UPDATE',[rid,actor.userId]);
   if(existing&&(existing.submitted_at||existing.version!==v.responseVersion))throw new DiagnosticError('Your response changed. Reload before continuing.',409);
   const submitted=action==='submit_response',responseId=existing?.id||randomUUID();
   if(existing)await db.query('UPDATE diagnostic_responses SET answers_json=?,submitted_at=?,version=version+1,updated_at=NOW(3) WHERE id=?',[JSON.stringify(answers),submitted?new Date():null,responseId]);
   else await db.query('INSERT INTO diagnostic_responses(id,request_id,user_id,answers_json,submitted_at) VALUES(?,?,?,?,?)',[responseId,rid,actor.userId,JSON.stringify(answers),submitted?new Date():null]);
   if(submitted) {
    await db.query("UPDATE diagnostic_requests SET status='responded',version=version+1,updated_at=NOW(3) WHERE id=?",[rid]);
    await queueCaseEmail(db,'case_response',rid,c.id,c.clinician_user_id);
    await queueCaseEmail(db,'case_response',rid,c.id,null);
   }
   await audit(db,actor,submitted?'response.submitted':'response.drafted',c.id,{requestId:rid,responseId});
   return {ok:true};
  }
  if(!doctor&&actor.role!=='admin')throw new DiagnosticError('This action is unavailable.',403);
  if(action==='remind_request') {
   if(r.status!=='open'||Date.now()-new Date(r.last_reminded_at||r.sent_at).getTime()<86400000)throw new DiagnosticError('A reminder can be sent after 24 hours while awaiting a response.',409);
   await queueCaseEmail(db,'case_request',rid,c.id,c.user_id);
   await db.query('UPDATE diagnostic_requests SET reminder_count=reminder_count+1,last_reminded_at=NOW(3) WHERE id=?',[rid]);
  }else if(action==='resolve_request'||action==='cancel_request') {
   if(!['open','responded','draft'].includes(r.status))throw new DiagnosticError('This request is already closed.',409);
   await db.query('UPDATE diagnostic_requests SET status=?,resolved_at=NOW(3),version=version+1,updated_at=NOW(3) WHERE id=?',[action==='resolve_request'?'resolved':'cancelled',rid]);
  }else throw new DiagnosticError('Unknown correspondence action.');
  await audit(db,actor,action,c.id,{requestId:rid});
  return {ok:true};
 });
}

// Run by the existing authenticated notification cron. The same transaction lock prevents duplicate reminders.
export async function queueRequestReminders() {
 return transaction(async db=>{
  const [[settings]]=await db.query<RowDataPacket[]>('SELECT request_reminder_days,request_reminder_limit FROM diagnostic_settings WHERE id=1');
  if(!settings?.request_reminder_days||!settings.request_reminder_limit)return 0;
  const [due]=await db.query<RowDataPacket[]>(`SELECT r.id,r.case_id,c.user_id FROM diagnostic_requests r JOIN diagnostic_cases c ON c.id=r.case_id WHERE r.status='open' AND c.status NOT IN ('completed','withdrawn') AND r.reminder_count<? AND COALESCE(r.last_reminded_at,r.sent_at)<TIMESTAMPADD(DAY,-?,NOW(3)) ORDER BY r.sent_at LIMIT 10 FOR UPDATE`,[settings.request_reminder_limit,settings.request_reminder_days]);
  for(const r of due) {
   await queueCaseEmail(db,'case_request',r.id,r.case_id,r.user_id);
   await db.query('UPDATE diagnostic_requests SET reminder_count=reminder_count+1,last_reminded_at=NOW(3) WHERE id=?',[r.id]);
   await audit(db,{userId:'system',role:'admin'},'request.auto_reminded',r.case_id,{requestId:r.id});
  }
  return due.length;
 });
}
