import 'server-only';
import {randomInt,randomUUID} from 'node:crypto';
import type {RowDataPacket} from 'mysql2';
import type {PoolConnection} from 'mysql2/promise';
import {audit,rows,transaction,type Actor} from '@/lib/diagnostics/server';
import {DiagnosticError,id,object,text} from '@/lib/diagnostics/domain';
import {sendTransactionalEmail} from '@/lib/email';
import {bankInput,encryptionConfigured,fingerprint,otpHash,otpMatches,seal,unseal} from './security';
import {banks,paystackMode,recipient,resolveBank} from './paystack';
export async function ownClinician(actor:Actor,db?:PoolConnection){if(actor.role!=='account')throw new DiagnosticError('Use your clinician account.',403);const [list]=await (db|| (await import('@/lib/database/pool')).getPool().promise()).query<RowDataPacket[]>(`SELECT d.id,d.full_name,d.country_code,d.status,d.default_remuneration,i.email,(SELECT COUNT(*) FROM diagnostic_cases c WHERE c.clinician_id=d.id AND c.remuneration='paid' AND c.fee_kobo>0 AND c.accepted_at IS NOT NULL AND c.status<>'withdrawn' AND NOT EXISTS(SELECT 1 FROM diagnostic_finance f WHERE f.case_id=c.id AND f.kind='consultation' AND f.status='paid')) paid_case_due FROM diagnostic_clinicians d JOIN account_identity i ON i.id=d.user_id WHERE d.user_id=? AND i.active=1`,[actor.userId]);const d=list[0];if(!d)throw new DiagnosticError('Submit your clinician application first.',403);if(d.country_code!=='NG')throw new DiagnosticError('Bank payouts are available to Nigerian clinicians only. International services are donated.',403);if(d.default_remuneration!=='paid'&&!Number(d.paid_case_due))throw new DiagnosticError('Bank details are available when you choose paid consultations or have an accepted paid case awaiting payment.',403);if(['suspended','declined'].includes(d.status))throw new DiagnosticError('Bank changes are unavailable while clinician access is inactive.',403);return d;}
async function assertNoPending(db:PoolConnection,cid:string){const [p]=await db.query<RowDataPacket[]>("SELECT id FROM diagnostic_payouts WHERE clinician_id=? AND status IN ('submitting','processing','otp_required','needs_review') LIMIT 1",[cid]);if(p.length)throw new DiagnosticError('A payout to your current bank is awaiting confirmation. Please contact the foundation before changing your bank details.',409);}
export async function bankingWorkspace(actor:Actor){const c=await ownClinician(actor);const [bank]=await rows('SELECT bank_code,bank_name,account_name,last_four,version,verified_at FROM diagnostic_bank_profiles WHERE clinician_id=?',[c.id]);const payments=await rows('SELECT reference,amount_kobo,status,bank_name,last_four,paid_at,created_at FROM diagnostic_payouts WHERE clinician_id=? ORDER BY created_at DESC LIMIT 50',[c.id]);return{bank:bank||null,payments,configured:encryptionConfigured()&&paystackMode()!=='unconfigured',live:paystackMode()==='live'};}
export async function bankList(actor:Actor){await ownClinician(actor);return banks();}
export async function bankAction(actor:Actor,raw:unknown){const v=object(raw),action=text(v.action,'action',30);if(action==='resolve'){await ownClinician(actor);const b=bankInput(v),resolved=await resolveBank(b.bankCode,b.accountNumber);return{accountName:resolved.accountName,lastFour:b.accountNumber.slice(-4)};}if(action==='send_code')return sendCode(actor,v);if(action==='confirm')return confirmBank(actor,v);throw new DiagnosticError('Unknown bank action.');}
async function sendCode(actor:Actor,v:Record<string,unknown>){
 const input=bankInput(v),c=await ownClinician(actor);if(!encryptionConfigured())throw new DiagnosticError('Secure bank storage is not configured.',503);
 const resolved=await resolveBank(input.bankCode,input.accountNumber),code=String(randomInt(100000,1000000)),nonce=randomUUID();
 const result=await transaction(async db=>{
  await ownClinician(actor,db);await assertNoPending(db,c.id);
  const [[old]]=await db.query<RowDataPacket[]>('SELECT * FROM diagnostic_bank_challenges WHERE clinician_id=? FOR UPDATE',[c.id]);
  const now=Date.now();if(old&&(old.status==='confirming'||now-new Date(old.issued_at).getTime()<60000||(now-new Date(old.window_at).getTime()<3600000&&old.sends>=5)))throw new DiagnosticError('Please wait before requesting another code. You can request at most five per hour.',429);
  const [[profile]]=await db.query<RowDataPacket[]>('SELECT version FROM diagnostic_bank_profiles WHERE clinician_id=?',[c.id]);
  const windowAt=old&&now-new Date(old.window_at).getTime()<3600000?old.window_at:new Date(),sends=old&&now-new Date(old.window_at).getTime()<3600000?old.sends+1:1;
  await db.query(`INSERT INTO diagnostic_bank_challenges(clinician_id,nonce,code_hash,bank_cipher,profile_version,status,attempts,issued_at,expires_at,window_at,sends) VALUES(?,?,?,?,?,'pending',0,NOW(3),DATE_ADD(NOW(3),INTERVAL 10 MINUTE),?,?) ON DUPLICATE KEY UPDATE nonce=VALUES(nonce),code_hash=VALUES(code_hash),bank_cipher=VALUES(bank_cipher),profile_version=VALUES(profile_version),status='pending',attempts=0,issued_at=NOW(3),expires_at=VALUES(expires_at),window_at=VALUES(window_at),sends=VALUES(sends)`,[c.id,nonce,otpHash(c.id,nonce,code),seal(resolved,c.id),profile?.version||0,windowAt,sends]);
  await audit(db,actor,'bank.code_requested',c.id,{lastFour:input.accountNumber.slice(-4)});return{challengeId:nonce,accountName:resolved.accountName,lastFour:input.accountNumber.slice(-4)};
 });
 try{const sent=await sendTransactionalEmail({to:c.email,subject:'Confirm your SMA Hope payout bank account',text:`Your verification code is ${code}. It expires in 10 minutes.\n\nThis code confirms the payout account ending ${result.lastFour}. Never share it. If you did not request this, contact help@smahope.org.`,design:{heading:'Confirm your payout account.',eyebrow:'SMA Hope · Account security'}});if(sent.skipped)throw Error();}
 catch{await transaction(async db=>{await db.query("UPDATE diagnostic_bank_challenges SET status='invalid' WHERE clinician_id=? AND nonce=? AND status='pending'",[c.id,nonce]);});throw new DiagnosticError('We could not send the verification email. Your bank details have not changed.',503);}
 return{...result,message:'A verification code has been sent to your existing account email.'};
}
async function confirmBank(actor:Actor,v:Record<string,unknown>){
 const c=await ownClinician(actor),nonce=id(v.challengeId),code=text(v.code,'six-digit verification code',6);
 const reserved=await transaction(async db=>{
  await ownClinician(actor,db);await assertNoPending(db,c.id);
  const [[challenge]]=await db.query<RowDataPacket[]>('SELECT * FROM diagnostic_bank_challenges WHERE clinician_id=? FOR UPDATE',[c.id]);
  if(!challenge||challenge.nonce!==nonce||challenge.status!=='pending'||challenge.attempts>=5||new Date(challenge.expires_at).getTime()<=Date.now())return null;
  const matches=otpMatches(c.id,nonce,challenge.code_hash,code);
  await db.query("UPDATE diagnostic_bank_challenges SET attempts=attempts+1,status=? WHERE clinician_id=?",[matches?'confirming':challenge.attempts+1>=5?'invalid':'pending',c.id]);
  await audit(db,actor,matches?'bank.code_confirmed':'bank.code_rejected',c.id);
  return matches?challenge:null;
 });
 if(!reserved)throw new DiagnosticError('Invalid, expired or exhausted code. Please request another if needed.',409);
 try {
  const bank=unseal<{bankCode:string;accountNumber:string;accountName:string}>(reserved.bank_cipher,c.id);
  // Resolve again after OTP, then create the server-owned recipient; never trust an account name or recipient supplied by the browser.
  const fresh=await resolveBank(bank.bankCode,bank.accountNumber);
  if(fresh.accountName!==bank.accountName)throw new DiagnosticError('The bank returned a different account name. Please start verification again.',409);
  const verified=await recipient(fresh);
  await transaction(async db=>{
   await ownClinician(actor,db);await assertNoPending(db,c.id);
   const [[challenge]]=await db.query<RowDataPacket[]>('SELECT nonce,status,expires_at FROM diagnostic_bank_challenges WHERE clinician_id=? FOR UPDATE',[c.id]);
   const [[profile]]=await db.query<RowDataPacket[]>('SELECT version FROM diagnostic_bank_profiles WHERE clinician_id=? FOR UPDATE',[c.id]);
   if(challenge?.nonce!==nonce||challenge.status!=='confirming'||new Date(challenge.expires_at).getTime()<=Date.now()||(profile?.version||0)!==reserved.profile_version)throw new DiagnosticError('Bank verification changed or expired. Please start again.',409);
   await db.query(`INSERT INTO diagnostic_bank_profiles(clinician_id,account_cipher,bank_code,bank_name,account_name,last_four,recipient_code,fingerprint,verified_at) VALUES(?,?,?,?,?,?,?,?,NOW(3)) ON DUPLICATE KEY UPDATE account_cipher=VALUES(account_cipher),bank_code=VALUES(bank_code),bank_name=VALUES(bank_name),account_name=VALUES(account_name),last_four=VALUES(last_four),recipient_code=VALUES(recipient_code),fingerprint=VALUES(fingerprint),version=version+1,verified_at=NOW(3)`,[c.id,seal({accountNumber:verified.accountNumber},c.id),verified.bankCode,verified.bankName,verified.accountName,verified.accountNumber.slice(-4),verified.recipientCode,fingerprint(verified)]);
   await db.query("UPDATE diagnostic_bank_challenges SET status='used' WHERE clinician_id=? AND nonce=?",[c.id,nonce]);
   await db.query('INSERT INTO diagnostic_notifications(id,event_key,kind,source_id,recipient_user_id,payload_json) VALUES(?,?,\'bank_changed\',?,?,?)',[randomUUID(),'bank:'+nonce,c.id,actor.userId,JSON.stringify({lastFour:verified.accountNumber.slice(-4)})]);
   await audit(db,actor,'bank.verified',c.id,{lastFour:verified.accountNumber.slice(-4),method:'PAYSTACK_EMAIL_OTP'});
  });
  return{ok:true,message:'Bank account verified and saved.'};
 }catch(error){await transaction(async db=>{await db.query("UPDATE diagnostic_bank_challenges SET status='invalid' WHERE clinician_id=? AND nonce=? AND status='confirming'",[c.id,nonce]);});throw error;}
}
