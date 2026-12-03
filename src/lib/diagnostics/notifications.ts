import 'server-only';
import {randomUUID} from 'node:crypto';
import type {PoolConnection} from 'mysql2/promise';
import type {RowDataPacket} from 'mysql2';
import {getPool} from '@/lib/database/pool';
import {sendTransactionalEmail} from '@/lib/email';
import {authOrigin} from '@/lib/auth/server';
import {clinicianMessage,type ClinicianMessageKind,type ClinicianMessageContext} from './clinician-messages';
type Kind='report'|'clinician';
export async function queueClinicianEmail(db:PoolConnection,kind:ClinicianMessageKind,sourceId:string,userId:string,payload:ClinicianMessageContext,eventId?:string){
 const key=kind+':'+sourceId+(eventId?':'+eventId:'');
 await db.query('INSERT IGNORE INTO diagnostic_notifications(id,event_key,kind,source_id,recipient_user_id,payload_json) VALUES(?,?,?,?,?,?)',[randomUUID(),key,kind,sourceId,userId,JSON.stringify(payload)]);
}
async function clinicianDelivery(row:RowDataPacket){
 const [[user]]=await getPool().promise().query<RowDataPacket[]>('SELECT email,active FROM account_identity WHERE id=?',[row.recipient_user_id]);
 if(!user?.active)return null;
 const payload=JSON.parse(row.payload_json||'{}') as ClinicianMessageContext;
 if(row.kind==='doctor_assignment'){
  const [[c]]=await getPool().promise().query<RowDataPacket[]>("SELECT c.status,c.sharing_consent,c.user_id,d.user_id doctor_user,d.status doctor_status,d.verified_until,d.licence_expiry,d.nigeria_assessment_approved FROM diagnostic_cases c JOIN diagnostic_clinicians d ON d.id=c.clinician_id WHERE c.id=?",[row.source_id]);
  if(!c||c.doctor_user!==row.recipient_user_id||c.user_id===row.recipient_user_id||!c.sharing_consent||c.status!=='assigned'||c.doctor_status!=='approved'||!c.nigeria_assessment_approved||!c.verified_until||new Date(c.verified_until).getTime()<Date.now()||(c.licence_expiry&&new Date(c.licence_expiry).getTime()+86400000<Date.now()))return null;
 }else{
  const [[profile]]=await getPool().promise().query<RowDataPacket[]>('SELECT status,nigeria_assessment_approved FROM diagnostic_clinicians WHERE id=? AND user_id=?',[row.source_id,row.recipient_user_id]);
  if(!profile||(row.kind==='doctor_receipt'?profile.status!=='pending':profile.status!==payload.status||Boolean(profile.nigeria_assessment_approved)!==Boolean(payload.nigeriaAssessmentApproved)))return null;
 }
 return {to:user.email,...clinicianMessage(row.kind as ClinicianMessageKind,authOrigin(),payload)};
}

async function caseDelivery(row:RowDataPacket) {
 const [[r]]=await getPool().promise().query<RowDataPacket[]>(`SELECT r.status request_status,c.id,c.user_id,c.status,c.sharing_consent,d.user_id doctor_user,d.status doctor_status,d.verified_until,d.licence_expiry,d.nigeria_assessment_approved FROM diagnostic_requests r JOIN diagnostic_cases c ON c.id=r.case_id LEFT JOIN diagnostic_clinicians d ON d.id=c.clinician_id WHERE r.id=?`,[row.source_id]);
 if(!r||r.status==='withdrawn'||r.status==='completed')return null;
 const family=row.kind==='case_request';
 if(family&&(r.request_status!=='open'||row.recipient_user_id!==r.user_id))return null;
 const admin=!family&&!row.recipient_user_id;
 if(!family&&!admin&&(row.recipient_user_id!==r.doctor_user||r.doctor_status!=='approved'||!r.nigeria_assessment_approved||!r.sharing_consent||!r.verified_until||new Date(r.verified_until).getTime()<Date.now()||(r.licence_expiry&&new Date(r.licence_expiry).getTime()+86400000<Date.now())))return null;
 let to='help@smahope.org';
 if(!admin){const [[user]]=await getPool().promise().query<RowDataPacket[]>('SELECT email,active FROM account_identity WHERE id=?',[row.recipient_user_id]);if(!user?.active)return null;to=user.email;}
 const path=(admin?'/admin/diagnostics/':'/account/diagnostics/')+r.id+'?request='+row.source_id+'#request-'+row.source_id;
 const url=authOrigin()+path;
 const heading=family?'Your SMA Hope team needs some information.':'A case response is ready to review.';
 return {to,subject:family?'A private request from SMA Hope':'Case response received — SMA Hope',text:heading+'\n\n'+(family?'Please sign in to read the request and respond securely. You can upload documents, photographs or videos, or tell us if something is unavailable.':'Sign in to the private case to review the response and any uploads.')+'\n\n'+url+'\n\nFor your privacy, medical details are not included in this email. Please respond through the secure form rather than replying with medical files. If you need help accessing it, contact help@smahope.org. This service is not for emergencies.',design:{heading,eyebrow:'SMA Hope · Private case correspondence',action:{label:family?'View and respond securely':'Review case response',url}}};
}

async function financeDelivery(row:RowDataPacket){
 if(row.kind==='consult_complete'){
  const [[c]]=await getPool().promise().query<RowDataPacket[]>("SELECT c.status,c.remuneration,c.fee_kobo,d.user_id,i.email,i.active FROM diagnostic_cases c JOIN diagnostic_clinicians d ON d.id=c.clinician_id JOIN account_identity i ON i.id=d.user_id WHERE c.id=?",[row.source_id]);
  if(!c||c.status!=='completed'||row.recipient_user_id&&(row.recipient_user_id!==c.user_id||!c.active))return null;
  const admin=!row.recipient_user_id,paid=c.remuneration==='paid'&&Number(c.fee_kobo)>0,url=authOrigin()+(admin?'/admin/diagnostics':'/account/diagnostics/'+row.source_id);
  const heading=paid?'Consultation completed. Payment review requested.':'A donated consultation is complete.';
  const explanation=paid?'The agreed consultation fee has been submitted for foundation review. The foundation must record its funding allocation and approve the request before authorising payment. Completion does not send money automatically.':'The consultation was donated, so no payment request has been created.';
  return {to:admin?'help@smahope.org':c.email,subject:paid?'Consultation payment request — SMA Hope':'Consultation completed — SMA Hope',text:heading+'\n\n'+explanation+'\n\n'+url+'\n\nPatient information is available only in the private dashboard.',design:{heading,eyebrow:'SMA Hope · Consultation completion',action:{label:admin?'Review in administration':'Review consultation',url}}};
 }
 if(row.kind==='bank_changed'){
  const [[c]]=await getPool().promise().query<RowDataPacket[]>('SELECT i.email FROM diagnostic_clinicians d JOIN account_identity i ON i.id=d.user_id WHERE d.id=? AND d.user_id=? AND i.active=1',[row.source_id,row.recipient_user_id]);if(!c)return null;
  const payload=JSON.parse(row.payload_json||'{}'),lastFour=String(payload.lastFour||'').replace(/[^0-9]/g,'').slice(-4),url=authOrigin()+'/account/clinician';
  return {to:c.email,subject:'Your SMA Hope payout bank account was updated',text:'Your payout bank account ending '+lastFour+' was validated by Paystack and saved after email verification. If you did not make this change, contact help@smahope.org immediately.\n\n'+url,design:{heading:'Your payout account was updated.',action:{label:'Review payout details',url}}};
 }
 const [[p]]=await getPool().promise().query<RowDataPacket[]>('SELECT p.status,p.reference,d.user_id,i.email,i.active FROM diagnostic_payouts p JOIN diagnostic_clinicians d ON d.id=p.clinician_id JOIN account_identity i ON i.id=d.user_id WHERE p.id=?',[row.source_id]);
 if(!p||row.recipient_user_id&&(row.recipient_user_id!==p.user_id||!p.active))return null;
 const admin=!row.recipient_user_id,url=authOrigin()+(admin?'/admin/diagnostics':'/account/clinician');
 return {to:admin?'help@smahope.org':p.email,subject:'Clinician payout update — SMA Hope',text:'The current status of payout '+p.reference+' is '+p.status+'. Sign in to review the payment details. No patient or bank account details are included in this email.\n\n'+url,design:{heading:'A clinician payout update.',action:{label:'Review payment status',url}}};
}

export async function queueDiagnosticNotification(db:PoolConnection,kind:Kind,sourceId:string) {
  await db.query('INSERT IGNORE INTO diagnostic_notifications(id,event_key,kind,source_id) VALUES(?,?,?,?)',[randomUUID(),kind+':'+sourceId,kind,sourceId]);
}
export async function flushDiagnosticNotifications(limit=3) {
  const connection=await getPool().promise().getConnection(),token=randomUUID();let pending:RowDataPacket[]=[];
  try{
    await connection.beginTransaction();
    [pending]=await connection.query<RowDataPacket[]>("SELECT id,kind,source_id,recipient_user_id,payload_json FROM diagnostic_notifications WHERE status='pending' AND next_attempt_at<=NOW(3) AND (locked_until IS NULL OR locked_until<NOW(3)) ORDER BY created_at LIMIT ? FOR UPDATE SKIP LOCKED",[Math.max(1,Math.min(3,limit))]);
    for(const row of pending) await connection.query('UPDATE diagnostic_notifications SET lock_token=?,locked_until=DATE_ADD(NOW(3),INTERVAL 2 MINUTE),attempts=attempts+1 WHERE id=?',[token,row.id]);
    await connection.commit();
  }catch(error){await connection.rollback();throw error;}finally{connection.release();}
  let sent=0,failed=0;
  for(const row of pending){
    try{
      let result:{ok:boolean;skipped?:boolean};
      if(['bank_changed','payout_update','consult_complete'].includes(row.kind)){
        const message=await financeDelivery(row);
        if(!message){await getPool().promise().query("UPDATE diagnostic_notifications SET status='cancelled',locked_until=NULL,lock_token=NULL WHERE id=? AND lock_token=?",[row.id,token]);continue;}
        result=await sendTransactionalEmail({...message,messageId:'<diagnostic-'+row.id+'@smahope.org>'});
      }else if(String(row.kind).startsWith('case_')) {
        const message=await caseDelivery(row);
        if(!message){await getPool().promise().query("UPDATE diagnostic_notifications SET status='cancelled',locked_until=NULL,lock_token=NULL WHERE id=? AND lock_token=?",[row.id,token]);continue;}
        result=await sendTransactionalEmail({...message,messageId:'<diagnostic-'+row.id+'@smahope.org>'});
      }else if(String(row.kind).startsWith('doctor_')){
        const message=await clinicianDelivery(row);
        if(!message){await getPool().promise().query("UPDATE diagnostic_notifications SET status='cancelled',last_error=NULL,locked_until=NULL,lock_token=NULL WHERE id=? AND lock_token=?",[row.id,token]);continue;}
        result=await sendTransactionalEmail({...message,messageId:'<diagnostic-'+row.id+'@smahope.org>'});
      }else{
      const report=row.kind==='report',subject=report?'New diagnostic report — SMA Hope':'New clinician application — SMA Hope';
      result=await sendTransactionalEmail({to:'help@smahope.org',subject,
        messageId:'<diagnostic-'+row.id+'@smahope.org>',
        text:(report?'A new diagnostic report has been received.':'A new clinician application has been received.')+'\n\nSign in to review it in the private admin area. Public submissions may still be awaiting email confirmation. No patient or applicant details are included in this email.\n\n'+authOrigin()+'/admin/diagnostics\n\nNotification reference: '+row.source_id,
        design:{heading:report?'A new report needs your attention.':'A clinician has applied.',eyebrow:'SMA Hope · Private administration',action:{label:'Open diagnostic administration',url:authOrigin()+'/admin/diagnostics'}}});
      }
      if(result.skipped)throw new Error('Delivery unavailable');
      await getPool().promise().query("UPDATE diagnostic_notifications SET status='sent',sent_at=NOW(3),last_error=NULL,locked_until=NULL,lock_token=NULL WHERE id=? AND lock_token=?",[row.id,token]);sent++;
    }catch{
      await getPool().promise().query("UPDATE diagnostic_notifications SET last_error='Email delivery unavailable',next_attempt_at=TIMESTAMPADD(SECOND,LEAST(21600,60*POW(2,LEAST(attempts,8))),NOW(3)),locked_until=NULL,lock_token=NULL WHERE id=? AND lock_token=?",[row.id,token]);failed++;
    }
  }
  return {processed:pending.length,sent,failed};
}
export async function tryDiagnosticNotifications(){try{await flushDiagnosticNotifications();}catch{console.warn('Diagnostic notifications remain queued for retry.');}}
