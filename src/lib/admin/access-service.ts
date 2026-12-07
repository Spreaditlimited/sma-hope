import "server-only";
import { randomUUID,randomBytes } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import type { PoolConnection, RowDataPacket } from "mysql2/promise";
import { getPool } from "@/lib/database/pool";
import { getAuth,authOrigin } from "@/lib/auth/server";
import { requireSetupDelivery } from "@/lib/auth/setup-delivery";
import { fullAdministrator,parseSections,validateAccess } from "./permissions";
export class AccessError extends Error {constructor(message:string,public status=400){super(message);}}
type Row=RowDataPacket & {id:string;auth_user_id:string;name:string;email:string;role:string;active:number;identity_active:number;access_mode:string;sections_json:unknown;access_revision:number;setup_status:string;setup_sent_at:Date|null};
const select=`SELECT a.*,i.name,i.active identity_active FROM admin_users a JOIN administrator_identity i ON i.id=a.auth_user_id`;
function snapshot(row:Row) {return {name:row.name,email:row.email,role:row.role,active:!!row.active,mode:row.access_mode,sections:parseSections(row.sections_json),revision:row.access_revision};}
async function audit(c:PoolConnection,actor:string,target:string,action:string,before:unknown,after:unknown) {
 await c.query('INSERT INTO admin_access_audit(actor_id,target_id,action,before_json,after_json) VALUES(?,?,?,?,?)',[actor,target,action,before?JSON.stringify(before):null,after?JSON.stringify(after):null]);
}
async function locked<T>(actorId:string,work:(c:PoolConnection)=>Promise<T>) {
 const c=await getPool().promise().getConnection();
 try {
  await c.beginTransaction();
  await c.query('SELECT id FROM admin_access_control WHERE id=1 FOR UPDATE');
  const [actors]=await c.query<Row[]>(select+' WHERE a.auth_user_id=?',[actorId]);
  if(!actors[0]?.active||!actors[0].identity_active||!fullAdministrator(actors[0]))throw new AccessError('Forbidden',403);
  const result=await work(c);await c.commit();return result;
 }catch(error){await c.rollback();throw error;}finally{c.release();}
}
function nameFrom(value:unknown) {if(typeof value!=="string"||!value.trim()||value.trim().length>100)throw new AccessError('Enter a name of up to 100 characters.');return value.trim();}
function emailFrom(value:unknown) {if(typeof value!=="string"||value.length>254||! /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim()))throw new AccessError('Enter a valid email address.');return value.trim().toLowerCase();}
export async function adminDirectory() {
 const [rows]=await getPool().promise().query<Row[]>(select+' ORDER BY a.created_at DESC');
 const [history]=await getPool().promise().query<RowDataPacket[]>(`SELECT h.id,h.action,h.target_id,h.created_at,i.email actor_email,t.email target_email FROM admin_access_audit h LEFT JOIN administrator_identity i ON i.id=h.actor_id LEFT JOIN admin_users t ON t.id=h.target_id ORDER BY h.id DESC LIMIT 30`);
 return {rows:rows.map(row=>({...snapshot(row),id:row.id,userId:row.auth_user_id,setupStatus:row.setup_status,setupSentAt:row.setup_sent_at})),history};
}
export async function createAdministrator(actorId:string,input:Record<string,unknown>) {
 const name=nameFrom(input.name),email=emailFrom(input.email),access=validateAccess(input.mode,input.sections);
 const id=randomUUID(),identityId=randomUUID();
 const password=await hashPassword(randomBytes(48).toString('base64url'));
 await locked(actorId,async c=>{
  const [existing]=await c.query<RowDataPacket[]>('SELECT id FROM admin_users WHERE email=?',[email]);
  if(existing.length)throw new AccessError('An administrator with this email already exists. Edit their access instead.',409);
  const [identities]=await c.query<RowDataPacket[]>('SELECT id FROM administrator_identity WHERE email=?',[email]);
  if(identities.length)throw new AccessError('This email already has an administrator identity. Contact the account owner before reusing it.',409);
  await c.query('INSERT INTO administrator_identity(id,name,email,emailVerified,active,createdAt,updatedAt) VALUES(?,?,?,0,1,NOW(3),NOW(3))',[identityId,name,email]);
  await c.query("INSERT INTO administrator_credential(id,accountId,providerId,userId,password,createdAt,updatedAt) VALUES(?,?,'credential',?,?,NOW(3),NOW(3))",[randomUUID(),identityId,identityId,password]);
  await c.query("INSERT INTO admin_users(id,auth_user_id,email,role,active,access_mode,sections_json,setup_status) VALUES(?,?,?,'admin',1,?,?,'pending')",[id,identityId,email,access.mode,JSON.stringify(access.sections)]);
  await audit(c,actorId,id,'created',null,{name,email,mode:access.mode,sections:access.sections,active:true});
 });
 // Email is sent only after the account and exact permissions have committed.
 const sent=await deliverSetup(actorId,id,true);
 return {id,sent};
}
export async function updateAdministrator(actorId:string,input:Record<string,unknown>) {
 const name=nameFrom(input.name),access=validateAccess(input.mode,input.sections);
 if(typeof input.active!=='boolean'||!Number.isInteger(input.revision))throw new AccessError('Invalid account update.');
 return locked(actorId,async c=>{
  const [rows]=await c.query<Row[]>(select+' WHERE a.id=?',[String(input.id||'')]);const row=rows[0];
  if(!row)throw new AccessError('Administrator not found.',404);
  if(row.access_revision!==input.revision)throw new AccessError('This account changed since you opened it. Reload and try again.',409);
  const before=snapshot(row);
  if(row.auth_user_id===actorId && (!input.active||access.mode!=='all'))throw new AccessError('You cannot remove or restrict your own full access.');
  if(row.active&&row.identity_active&&fullAdministrator(row)&&(!input.active||access.mode!=='all')) {
   const [others]=await c.query<RowDataPacket[]>(select+" WHERE a.active=1 AND i.active=1 AND a.role='admin' AND a.access_mode='all' AND a.id<>?",[row.id]);
   if(!others.length)throw new AccessError('At least one active full administrator must remain.');
  }
  await c.query("UPDATE admin_users SET role='admin',active=?,access_mode=?,sections_json=?,access_revision=access_revision+1,updated_at=NOW(3) WHERE id=?",[input.active,access.mode,JSON.stringify(access.sections),row.id]);
  await c.query('UPDATE administrator_identity SET name=?,active=?,updatedAt=NOW(3) WHERE id=?',[name,input.active,row.auth_user_id]);
  // Access changes invalidate sessions; the same server grants are checked again at sign-in.
  const changed=before.active!==input.active||row.access_mode!==access.mode||row.role!=='admin'||JSON.stringify(before.sections)!==JSON.stringify(access.sections);
  if(changed)await c.query('DELETE FROM administrator_session WHERE userId=?',[row.auth_user_id]);
  await audit(c,actorId,row.id,'updated',before,{name,email:row.email,active:input.active,mode:access.mode,sections:access.sections,revision:row.access_revision+1});
  return {id:row.id};
 });
}
export async function deliverSetup(actorId:string,id:string,initial=false) {
 const row=await locked(actorId,async c=>{
  const [rows]=await c.query<Row[]>(select+' WHERE a.id=?',[id]);const row=rows[0];
  if(!row?.active||!row.identity_active)throw new AccessError('Setup emails can only be sent to active administrators.');
  if(!initial && row.setup_sent_at && Date.now()-new Date(row.setup_sent_at).getTime()<60_000)throw new AccessError('Please wait a minute before sending another setup email.',429);
  await c.query("UPDATE admin_users SET setup_status='pending',setup_sent_at=NOW(3) WHERE id=?",[id]);
  await audit(c,actorId,id,'setup_requested',null,null);return row;
 });
 let sent=false;
 try {
  await requireSetupDelivery(()=>getAuth('administrator').api.requestPasswordReset({body:{email:row.email,redirectTo:authOrigin()+'/admin/reset-password'}}));sent=true;
 }catch { /* Preserve the account, show failure, allow an explicit retry. */ }
 await getPool().promise().query('UPDATE admin_users SET setup_status=? WHERE id=?',[sent?'sent':'failed',id]);
 await getPool().promise().query('INSERT INTO admin_access_audit(actor_id,target_id,action) VALUES(?,?,?)',[actorId,id,sent?'setup_sent':'setup_failed']);
 return sent;
}
