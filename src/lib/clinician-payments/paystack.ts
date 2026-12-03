import 'server-only';
import {DiagnosticError} from '@/lib/diagnostics/domain';
export function paystackMode(){const key=process.env.PAYSTACK_SECRET_KEY||'';return key.startsWith('sk_live_')?'live':key.startsWith('sk_test_')?'test':'unconfigured';}
async function providerResponse(path:string,body?:unknown){
 if(!/^\/(bank(?:[/?]|$)|transfer(?:[/?]|$)|transferrecipient(?:[/?]|$))/.test(path))throw new Error('Invalid Paystack endpoint');
 const mode=paystackMode();if(mode==='unconfigured')throw new DiagnosticError('Paystack is not configured.',503);
 const response=await fetch('https://api.paystack.co'+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+process.env.PAYSTACK_SECRET_KEY,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)});
 let result;try{result=await response.json();}catch{throw new DiagnosticError('Paystack has not confirmed this request. Please check the existing status before retrying.',503);}
 if(!response.ok||result.status!==true||!result.data)throw new DiagnosticError('Paystack could not confirm this request. No new payment should be assumed.',503);
 return result;
}
export async function paystack(path:string,body?:unknown){return (await providerResponse(path,body)).data;}
export function requireLiveTransfers(){if(paystackMode()!=='live')throw new DiagnosticError('Live Paystack credentials are required before clinician payouts can be sent.',503);}
export async function banks(){
 const result=new Map<string,{code:string;name:string}>(),seen=new Set<string>();let cursor='';
 for(let page=0;page<10;page++){
  const query=new URLSearchParams({country:'nigeria',currency:'NGN',perPage:'100',use_cursor:'true'});if(cursor)query.set('next',cursor);
  const response=await providerResponse('/bank?'+query),list=response.data;if(!Array.isArray(list))throw new DiagnosticError('The bank list is temporarily unavailable.',503);
  for(const b of list)if(b.active!==false&&b.is_deleted!==true&&(b.currency===undefined||b.currency==='NGN')&&(b.type===undefined||b.type==='nuban')&&/^\d{3,12}$/.test(b.code)&&typeof b.name==='string')result.set(String(b.code),{code:String(b.code),name:String(b.name).slice(0,180)});
  const next=response.meta?.next;if(!next)return [...result.values()].sort((a,b)=>a.name.localeCompare(b.name));
  if(typeof next!=='string'||next.length>500||seen.has(next))throw new DiagnosticError('The bank list could not be completed. Please try again.',503);seen.add(next);cursor=next;
 }
 throw new DiagnosticError('The bank list could not be completed. Please try again.',503);
}
export async function resolveBank(bankCode:string,accountNumber:string){const data=await paystack('/bank/resolve?'+new URLSearchParams({bank_code:bankCode,account_number:accountNumber}));if(data.account_number!==accountNumber||typeof data.account_name!=='string'||!data.account_name.trim()||data.account_name.length>180)throw new DiagnosticError('Paystack could not validate this bank account.',409);return{bankCode,accountNumber,accountName:data.account_name.trim()};}
export async function recipient(bank:Awaited<ReturnType<typeof resolveBank>>){const d=await paystack('/transferrecipient',{type:'nuban',name:bank.accountName,account_number:bank.accountNumber,bank_code:bank.bankCode,currency:'NGN'});if(!/^RCP_[a-zA-Z0-9]+$/.test(d.recipient_code)||d.type!=='nuban'||d.currency!=='NGN'||d.active!==true||d.domain!==paystackMode()||d.details?.account_number!==bank.accountNumber||d.details?.bank_code!==bank.bankCode||typeof d.details?.bank_name!=='string')throw new DiagnosticError('Paystack recipient details did not match. Your bank account has not changed.',409);return {...bank,bankName:String(d.details.bank_name).slice(0,180),recipientCode:String(d.recipient_code)};}
export type TransferIdentity={reference:string;amount_kobo:number|string;recipient_code:string;transfer_code?:string|null};
export function matchedTransfer(data:Record<string,unknown>,p:TransferIdentity){const r=data.recipient as {recipient_code?:string}|undefined;if(data.domain!==paystackMode()||data.reference!==p.reference||data.currency!=='NGN'||data.amount!==Number(p.amount_kobo)||r?.recipient_code!==p.recipient_code||typeof data.transfer_code!=='string'||!/^TRF_[a-zA-Z0-9]+$/.test(data.transfer_code)||(p.transfer_code&&data.transfer_code!==p.transfer_code))throw new DiagnosticError('Paystack transfer details do not match this payout. The payment needs review.',409);return data.transfer_code;}
