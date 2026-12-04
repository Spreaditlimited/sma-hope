import 'server-only';
import {createHash,randomUUID} from 'node:crypto';
import type {PoolConnection} from 'mysql2/promise';
import type {RowDataPacket,ResultSetHeader} from 'mysql2';
import {getPool} from '@/lib/database/pool';
import {sendTransactionalEmail} from '@/lib/email';
import {authOrigin} from '@/lib/auth/server';
import {NoticeError,noticeInput,noticeId,pageNumber,noticeEmail,type NoticeInput} from './domain';
const db=()=>getPool().promise();
const clinician=`(EXISTS(SELECT 1 FROM diagnostic_clinicians c WHERE c.user_id=i.id) OR EXISTS(SELECT 1 FROM diagnostic_public_applications p WHERE p.user_id=i.id))`;
const digest=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
async function recipients(input:NoticeInput,connection?:PoolConnection){
 const where=input.audience==='clinicians'?clinician:input.audience==='selected'?`i.id IN (${input.userIds.map(()=>'?').join(',')})`:'1=1';
 const [rows]=await (connection||db()).query<RowDataPacket[]>(`SELECT i.id FROM account_identity i WHERE i.active=1 AND ${where} ORDER BY i.id`,input.audience==='selected'?input.userIds:[]);
 if(input.audience==='selected'&&rows.length!==input.userIds.length)throw new NoticeError('A selected account is no longer active. Review your recipients.',409);
 if(!rows.length)throw new NoticeError('No active accounts match this audience.');
 return rows.map(r=>String(r.id));
}
const previewHash=(input:NoticeInput,ids:string[])=>digest({input,ids});
export async function previewNotice(raw:unknown){const input=noticeInput(raw),ids=await recipients(input);return {count:ids.length,confirmation:previewHash(input,ids)};}
export async function searchRecipients(search:string,cliniciansOnly:boolean){
 const term=search.trim().slice(0,160);if(term.length<2)return {users:[]};
 const like='%'+term.replace(/[!%_]/g,c=>'!'+c)+'%';
 const [users]=await db().query<RowDataPacket[]>(`SELECT i.id,i.name,i.email,${clinician} clinician FROM account_identity i WHERE i.active=1 AND (i.name LIKE ? ESCAPE '!' OR i.email LIKE ? ESCAPE '!') ${cliniciansOnly?'AND '+clinician:''} ORDER BY i.name,i.id LIMIT 20`,[like,like]);return {users};
}
export async function sendNotice(raw:unknown,confirmation:unknown,actor:string){
 const input=noticeInput(raw),payloadHash=digest(input),connection=await db().getConnection();
 try{
  await connection.beginTransaction();
  const [[existing]]=await connection.query<RowDataPacket[]>('SELECT id,payload_hash,recipient_count FROM foundation_notices WHERE actor_id=? AND request_key=?',[actor,input.requestKey]);
  if(existing){if(existing.payload_hash!==payloadHash)throw new NoticeError('This send reference was already used. Refresh before sending a different notice.',409);await connection.commit();return {id:existing.id,count:existing.recipient_count,duplicate:true};}
  const ids=await recipients(input,connection);
  if(typeof confirmation!=='string'||confirmation!==previewHash(input,ids))throw new NoticeError('The message or audience has changed. Review the recipients again before sending.',409);
  const id=randomUUID();
  await connection.query('INSERT INTO foundation_notices(id,actor_id,request_key,payload_hash,title,body,audience,recipient_count) VALUES(?,?,?,?,?,?,?,?)',[id,actor,input.requestKey,payloadHash,input.title,input.body,input.audience,ids.length]);
  for(let n=0;n<ids.length;n+=500){const batch=ids.slice(n,n+500);await connection.query('INSERT INTO foundation_notice_recipients(notice_id,user_id) VALUES '+batch.map(()=>'(?,?)').join(','),batch.flatMap(user=>[id,user]));}
  await connection.query('INSERT INTO foundation_notice_activity(id,notice_id,actor_id,action) VALUES(?,?,?,?)',[randomUUID(),id,actor,'sent']);
  await connection.commit();return {id,count:ids.length,duplicate:false};
 }catch(e){await connection.rollback();if((e as {code?:string}).code==='ER_DUP_ENTRY'){const [[saved]]=await db().query<RowDataPacket[]>('SELECT id,payload_hash,recipient_count FROM foundation_notices WHERE actor_id=? AND request_key=?',[actor,input.requestKey]);if(saved?.payload_hash===payloadHash)return {id:saved.id,count:saved.recipient_count,duplicate:true};}throw e;}finally{connection.release();}
}
export async function adminNotices(page:unknown){const p=pageNumber(page);const [[count]]=await db().query<RowDataPacket[]>('SELECT COUNT(*) total FROM foundation_notices');const [notices]=await db().query<RowDataPacket[]>(`SELECT n.id,n.title,n.audience,n.recipient_count,n.created_at,COALESCE(SUM(r.read_at IS NOT NULL),0) read_count,COALESCE(SUM(r.email_status='sent'),0) emailed,COALESCE(SUM(r.email_status IN ('queued','sending')),0) pending,COALESCE(SUM(r.email_status='failed'),0) failed,COALESCE(SUM(r.email_status='cancelled'),0) cancelled FROM foundation_notices n LEFT JOIN foundation_notice_recipients r ON r.notice_id=n.id GROUP BY n.id ORDER BY n.created_at DESC,n.id DESC LIMIT 15 OFFSET ?`,[(p-1)*15]);return {notices,total:count.total,page:p};}
export async function adminNotice(id:string,page:unknown){noticeId(id);const p=pageNumber(page);const [[notice]]=await db().query<RowDataPacket[]>('SELECT id,title,body,audience,recipient_count,created_at FROM foundation_notices WHERE id=?',[id]);if(!notice)throw new NoticeError('Notice not found.',404);const [recipients]=await db().query<RowDataPacket[]>('SELECT r.user_id,i.name,i.email,r.read_at,r.email_status,r.attempts,r.sent_at,r.last_error FROM foundation_notice_recipients r LEFT JOIN account_identity i ON i.id=r.user_id WHERE r.notice_id=? ORDER BY i.name,r.user_id LIMIT 25 OFFSET ?',[id,(p-1)*25]);return {notice,recipients,page:p};}
export async function retryNotice(id:string,actor:string){noticeId(id);const connection=await db().getConnection();try{await connection.beginTransaction();const [[n]]=await connection.query<RowDataPacket[]>('SELECT id FROM foundation_notices WHERE id=? FOR UPDATE',[id]);if(!n)throw new NoticeError('Notice not found.',404);const [r]=await connection.query<ResultSetHeader>("UPDATE foundation_notice_recipients SET email_status='queued',attempts=0,next_attempt_at=NOW(3),last_error=NULL,lock_token=NULL,locked_until=NULL WHERE notice_id=? AND email_status='failed'",[id]);await connection.query('INSERT INTO foundation_notice_activity(id,notice_id,actor_id,action) VALUES(?,?,?,?)',[randomUUID(),id,actor,'retry_failed']);await connection.commit();return {queued:r.affectedRows};}catch(e){await connection.rollback();throw e;}finally{connection.release();}}
export async function inbox(user:string,page:unknown,unreadOnly=false){const p=pageNumber(page),unread=unreadOnly?' AND r.read_at IS NULL':'';const [[counts]]=await db().query<RowDataPacket[]>('SELECT COUNT(*) total,COALESCE(SUM(read_at IS NULL),0) unread FROM foundation_notice_recipients WHERE user_id=?',[user]);const [notices]=await db().query<RowDataPacket[]>(`SELECT n.id,n.title,n.created_at,r.read_at FROM foundation_notice_recipients r JOIN foundation_notices n ON n.id=r.notice_id WHERE r.user_id=?${unread} ORDER BY n.created_at DESC,n.id DESC LIMIT 15 OFFSET ?`,[user,(p-1)*15]);return {notices,total:unreadOnly?counts.unread:counts.total,unread:counts.unread,page:p};}
export async function unreadCount(user:string){const [[row]]=await db().query<RowDataPacket[]>('SELECT COUNT(*) unread FROM foundation_notice_recipients WHERE user_id=? AND read_at IS NULL',[user]);return {unread:row.unread};}
export async function readNotice(user:string,id:string){noticeId(id);const [[notice]]=await db().query<RowDataPacket[]>('SELECT n.id,n.title,n.body,n.created_at,r.read_at FROM foundation_notices n JOIN foundation_notice_recipients r ON r.notice_id=n.id WHERE n.id=? AND r.user_id=?',[id,user]);if(!notice)throw new NoticeError('Notice not found.',404);return {notice};}
export async function setRead(user:string,id:string,read:boolean){noticeId(id);const [r]=await db().query<ResultSetHeader>('UPDATE foundation_notice_recipients SET read_at='+ (read?'COALESCE(read_at,NOW(3))':'NULL')+' WHERE notice_id=? AND user_id=?',[id,user]);if(!r.affectedRows){await readNotice(user,id);}return {ok:true};}
export async function flushNoticeEmails(limit=24){
 const connection=await db().getConnection(),token=randomUUID();let rows:RowDataPacket[]=[];
 try{await connection.beginTransaction();[rows]=await connection.query<RowDataPacket[]>(`SELECT notice_id,user_id FROM foundation_notice_recipients WHERE ((email_status='queued' AND next_attempt_at<=NOW(3)) OR (email_status='sending' AND locked_until<NOW(3))) AND attempts<5 ORDER BY next_attempt_at LIMIT ? FOR UPDATE SKIP LOCKED`,[Math.max(1,Math.min(24,limit))]);for(const r of rows)await connection.query("UPDATE foundation_notice_recipients SET email_status='sending',lock_token=?,locked_until=DATE_ADD(NOW(3),INTERVAL 3 MINUTE),attempts=attempts+1 WHERE notice_id=? AND user_id=?",[token,r.notice_id,r.user_id]);await connection.commit();}catch(e){await connection.rollback();throw e;}finally{connection.release();}
 let sent=0,failed=0,cancelled=0;
 for(let n=0;n<rows.length;n+=6)await Promise.all(rows.slice(n,n+6).map(async r=>{
  const args=[r.notice_id,r.user_id,token];
  try{const [[user]]=await db().query<RowDataPacket[]>('SELECT email,active FROM account_identity WHERE id=?',[r.user_id]);if(!user?.active){await db().query("UPDATE foundation_notice_recipients SET email_status='cancelled',last_error='Account inactive',locked_until=NULL,lock_token=NULL WHERE notice_id=? AND user_id=? AND lock_token=?",args);cancelled++;return;}
   const result=await sendTransactionalEmail({to:user.email,...noticeEmail(authOrigin(),r.notice_id),messageId:'<notice-'+r.notice_id+'-'+r.user_id+'@smahope.org>'});if(result.skipped)throw new Error('Email unavailable');
   await db().query("UPDATE foundation_notice_recipients SET email_status='sent',sent_at=NOW(3),last_error=NULL,locked_until=NULL,lock_token=NULL WHERE notice_id=? AND user_id=? AND lock_token=?",args);sent++;
  }catch{await db().query("UPDATE foundation_notice_recipients SET email_status=IF(attempts>=5,'failed','queued'),last_error='Email delivery unavailable',next_attempt_at=TIMESTAMPADD(SECOND,LEAST(21600,60*POW(2,attempts)),NOW(3)),locked_until=NULL,lock_token=NULL WHERE notice_id=? AND user_id=? AND lock_token=?",args);failed++;}
 }));
 // Exhausted leases cannot stay invisible in the queue after an interrupted worker.
 await db().query("UPDATE foundation_notice_recipients SET email_status='failed',last_error='Delivery interrupted; review and retry',lock_token=NULL,locked_until=NULL WHERE email_status='sending' AND locked_until<NOW(3) AND attempts>=5");
 return {processed:rows.length,sent,failed,cancelled};
}
