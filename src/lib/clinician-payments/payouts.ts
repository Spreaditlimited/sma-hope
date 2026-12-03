import 'server-only';
import {createHash,randomUUID} from 'node:crypto';
import type {RowDataPacket} from 'mysql2';
import type {PoolConnection} from 'mysql2/promise';
import {audit,rows,transaction,type Actor} from '@/lib/diagnostics/server';
import {DiagnosticError,id,object,text} from '@/lib/diagnostics/domain';
import {fingerprint,unseal} from './security';
import {matchedTransfer,paystack,requireLiveTransfers} from './paystack';
function identity(p:RowDataPacket){return {reference:String(p.reference),amount_kobo:Number(p.amount_kobo),recipient_code:String(p.recipient_code),transfer_code:p.transfer_code?String(p.transfer_code):null};}
async function queuePayoutEmail(db:PoolConnection,p:RowDataPacket,status:string){
 const [[c]]=await db.query<RowDataPacket[]>('SELECT user_id FROM diagnostic_clinicians WHERE id=?',[p.clinician_id]);
 for(const userId of [c.user_id,null]){const event='payout:'+createHash('sha256').update(p.id+':'+status+':'+(userId||'admin')).digest('hex');await db.query('INSERT IGNORE INTO diagnostic_notifications(id,event_key,kind,source_id,recipient_user_id) VALUES(?,?,\'payout_update\',?,?)',[randomUUID(),event,p.id,userId]);}
}
async function finance(db:PoolConnection,fid:string){const [[f]]=await db.query<RowDataPacket[]>(`SELECT f.*,c.clinician_id,c.remuneration,c.status case_status,c.completed_at,c.fee_kobo,d.country_code,d.status clinician_status,d.verified_until,d.licence_expiry,d.nigeria_assessment_approved,d.mdcn_checked_at FROM diagnostic_finance f JOIN diagnostic_cases c ON c.id=f.case_id LEFT JOIN diagnostic_clinicians d ON d.id=c.clinician_id WHERE f.id=? FOR UPDATE`,[fid]);if(!f)throw new DiagnosticError('Consultation expense not found.',404);return f;}
function payable(f:RowDataPacket){if(f.kind!=='consultation'||f.status!=='approved'||f.remuneration!=='paid'||f.country_code!=='NG'||f.case_status!=='completed'||!f.completed_at||!f.approved_by||f.approved_by===f.created_by||Number(f.amount_kobo)!==Number(f.fee_kobo)||!Number.isSafeInteger(Number(f.amount_kobo))||Number(f.amount_kobo)<=0)throw new DiagnosticError('Payout requires a completed paid Nigerian consultation and an independently approved expense matching the agreed fee.',409);if(f.clinician_status!=='approved'||!f.nigeria_assessment_approved||!f.mdcn_checked_at||!f.verified_until||new Date(f.verified_until).getTime()<Date.now()||(f.licence_expiry&&new Date(f.licence_expiry).getTime()+86400000<Date.now()))throw new DiagnosticError('Confirm current clinician verification before paying this consultation.',409);}
export async function payoutPreview(actor:Actor,financeId:string){if(actor.role!=='admin')throw new DiagnosticError('Forbidden',403);return transaction(async db=>{const f=await finance(db,id(financeId));payable(f);const [[b]]=await db.query<RowDataPacket[]>('SELECT bank_name,account_name,last_four,version,verified_at FROM diagnostic_bank_profiles WHERE clinician_id=?',[f.clinician_id]);if(!b)throw new DiagnosticError('The clinician must verify a Nigerian bank account first.',409);const [[p]]=await db.query<RowDataPacket[]>('SELECT id,status,reference FROM diagnostic_payouts WHERE finance_id=?',[f.id]);return{financeId:f.id,amountKobo:Number(f.amount_kobo),bank:b,payout:p||null};});}
export async function payoutAction(actor:Actor,raw:unknown){if(actor.role!=='admin')throw new DiagnosticError('Forbidden',403);const v=object(raw),action=text(v.action,'action',30);requireLiveTransfers();
 if(action==='initiate')return initiate(actor,v);
 const pid=id(v.payoutId);
 if(action==='reconcile')return reconcilePayout(pid,actor);
 if(action==='finalize'){
  const [p]=await rows('SELECT * FROM diagnostic_payouts WHERE id=?',[pid]);if(!p||p.status!=='otp_required'||!p.transfer_code)throw new DiagnosticError('This payout is not awaiting Paystack authorisation.',409);
  const code=text(v.code,'Paystack transfer OTP',10,4);if(!/^\d{4,10}$/.test(code))throw new DiagnosticError('Enter the Paystack transfer OTP.');
  // Verify the immutable transfer again before authorising it; no OTP is persisted or audited.
  const data=await paystack('/transfer/verify/'+encodeURIComponent(p.reference));matchedTransfer(data,identity(p));
  if(data.status!=='otp')return reconcilePayout(pid,actor);
  await paystack('/transfer/finalize_transfer',{transfer_code:p.transfer_code,otp:code});
  await transaction(db=>audit(db,actor,'payout.authorisation_submitted',pid));
  return reconcilePayout(pid,actor);
 }
 throw new DiagnosticError('Unknown payout action.');
}
async function initiate(actor:Actor,v:Record<string,unknown>){
 if(v.confirm!==true)throw new DiagnosticError('Review and confirm the payout first.');
 const prepared=await transaction(async db=>{
  const f=await finance(db,id(v.financeId));
  const [[existing]]=await db.query<RowDataPacket[]>('SELECT * FROM diagnostic_payouts WHERE finance_id=? FOR UPDATE',[f.id]);
  if(existing)return{existing:true,p:existing};
  payable(f);
  const [[b]]=await db.query<RowDataPacket[]>('SELECT * FROM diagnostic_bank_profiles WHERE clinician_id=? FOR UPDATE',[f.clinician_id]);
  if(!b||b.version!==v.bankVersion)throw new DiagnosticError('The bank account changed or is missing. Review the payout again.',409);
  const [[challenge]]=await db.query<RowDataPacket[]>('SELECT status FROM diagnostic_bank_challenges WHERE clinician_id=?',[f.clinician_id]);if(challenge?.status==='confirming')throw new DiagnosticError('The clinician is confirming a bank change. Review the account when complete.',409);
  const account=unseal<{accountNumber:string}>(b.account_cipher,f.clinician_id);
  if(fingerprint({bankCode:b.bank_code,accountNumber:account.accountNumber,accountName:b.account_name,recipientCode:b.recipient_code})!==b.fingerprint)throw new DiagnosticError('The bank verification does not match. Ask the clinician to verify again.',409);
  const pid=randomUUID(),reference='sma-clinician-'+pid;
  await db.query(`INSERT INTO diagnostic_payouts(id,finance_id,clinician_id,amount_kobo,reference,recipient_code,bank_fingerprint,bank_version,bank_name,account_name,last_four,initiated_by) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`,[pid,f.id,f.clinician_id,f.amount_kobo,reference,b.recipient_code,b.fingerprint,b.version,b.bank_name,b.account_name,b.last_four,actor.userId]);
  await audit(db,actor,'payout.reserved',pid,{financeId:f.id,amountKobo:Number(f.amount_kobo),lastFour:b.last_four});
  return{existing:false,p:{id:pid,reference,recipient_code:b.recipient_code,amount_kobo:f.amount_kobo} as RowDataPacket};
 });
 if(prepared.existing)return reconcilePayout(prepared.p.id,actor);
 try{
  const d=await paystack('/transfer',{source:'balance',amount:Number(prepared.p.amount_kobo),currency:'NGN',recipient:prepared.p.recipient_code,reference:prepared.p.reference,reason:'SMA Hope clinician consultation'});
  // Initiation only establishes the transfer code; paid status always comes from verify.
  if(d.reference!==prepared.p.reference||typeof d.transfer_code!=='string'||!/^TRF_[a-zA-Z0-9]+$/.test(d.transfer_code))throw new Error('Unexpected transfer response');
  await transaction(async db=>{await db.query("UPDATE diagnostic_payouts SET transfer_code=?,status=IF(status='submitting','processing',status),updated_at=NOW(3) WHERE id=? AND (transfer_code IS NULL OR transfer_code=?)",[d.transfer_code,prepared.p.id,d.transfer_code]);});
  return await reconcilePayout(prepared.p.id,actor);
 }catch{
  await transaction(async db=>{await db.query("UPDATE diagnostic_payouts SET status='needs_review',last_error='Paystack confirmation required. Reconcile the existing reference; do not create another payment.',updated_at=NOW(3) WHERE id=? AND status IN ('submitting','processing')",[prepared.p.id]);await audit(db,actor,'payout.confirmation_required',prepared.p.id);});
  return{ok:true,status:'needs_review',message:'Payment confirmation is pending. Refresh the existing Paystack status before taking any further action.'};
 }
}
export async function reconcilePayout(pid:string,actor:Actor){
 requireLiveTransfers();const [initial]=await rows('SELECT * FROM diagnostic_payouts WHERE id=?',[id(pid)]);if(!initial)throw new DiagnosticError('Payout not found.',404);
 const verified=await paystack('/transfer/verify/'+encodeURIComponent(initial.reference)),transferCode=matchedTransfer(verified,identity(initial));
 const state=String(verified.status),next=state==='success'?'paid':state==='reversed'?'reversed':['failed','abandoned','rejected','blocked'].includes(state)?'failed':state==='otp'?'otp_required':'processing';
 return transaction(async db=>{
  const [[p]]=await db.query<RowDataPacket[]>('SELECT * FROM diagnostic_payouts WHERE id=? FOR UPDATE',[pid]);
  matchedTransfer(verified,identity(p));
  // A reversal is terminal. Late pending/success deliveries must not resurrect it.
  if(p.status==='reversed'||p.status==='paid'&&next!=='reversed'||p.status==='failed'&&next!=='reversed')return{ok:true,status:p.status};
  const f=await finance(db,p.finance_id);
  if(f.kind!=='consultation'||Number(f.amount_kobo)!==Number(p.amount_kobo)||!f.approved_by||f.approved_by===f.created_by)throw new DiagnosticError('The expense no longer matches this payout. Review required.',409);
  if(next==='paid') {
   if(!['approved','paid'].includes(f.status)||f.paid_reference&&f.paid_reference!==transferCode)throw new DiagnosticError('This expense has different payment evidence. Review required.',409);
   await db.query("UPDATE diagnostic_finance SET status='paid',paid_reference=?,paid_by=? WHERE id=?",[transferCode,p.initiated_by,f.id]);
  }else if(next==='reversed'&&f.paid_reference===transferCode){await db.query("UPDATE diagnostic_finance SET status='approved',paid_reference=NULL,paid_by=NULL WHERE id=?",[f.id]);}
  await db.query('UPDATE diagnostic_payouts SET status=?,provider_state=?,transfer_code=?,last_error=NULL,paid_at=IF(?=\'paid\',COALESCE(paid_at,NOW(3)),paid_at),updated_at=NOW(3) WHERE id=?',[next,state.slice(0,30),transferCode,next,pid]);
  if(next!==p.status){await audit(db,actor,'payout.'+next,pid,{financeId:p.finance_id,amountKobo:Number(p.amount_kobo),reference:p.reference});if(['paid','failed','reversed'].includes(next))await queuePayoutEmail(db,p,next);}
  return{ok:true,status:next};
 });
}
export async function transferWebhook(data:Record<string,unknown>){const ref=typeof data.reference==='string'?data.reference:'';if(!ref.startsWith('sma-clinician-'))return false;const [p]=await rows('SELECT id FROM diagnostic_payouts WHERE reference=?',[ref]);if(!p)return true;await reconcilePayout(p.id,{role:'admin',userId:'paystack-webhook'});return true;}
export async function reconcilePendingPayouts(){
 if((await import('./paystack')).paystackMode()!=='live')return{checked:0};
 const due=await rows("SELECT id FROM diagnostic_payouts WHERE status IN ('submitting','processing','otp_required','needs_review') AND updated_at<DATE_SUB(NOW(3),INTERVAL 10 MINUTE) ORDER BY updated_at LIMIT 1");
 for(const p of due){try{await reconcilePayout(p.id,{role:'admin',userId:'payout-reconciliation'});}catch{/* Preserve the immutable reference for manual review; never send a transfer from cron. */}}
 return{checked:due.length};
}
