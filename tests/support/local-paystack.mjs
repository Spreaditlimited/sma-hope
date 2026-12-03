// Isolated provider double. This file is never imported by production code.
import './local-diagnostic-services.mjs';
import fs from 'node:fs';import {createHash} from 'node:crypto';
if(process.env.PAYSTACK_SECRET_KEY!=='sk_live_smahope_isolated_provider_double'||process.env.NODE_ENV==='production'||process.env.SMAHOPE_AUTH_URL!=='http://localhost:3051')throw Error('Isolated Paystack provider only');
const original=globalThis.fetch,file='/private/tmp/sma-paystack-fixture.json';
if(!fs.existsSync(file))fs.writeFileSync(file,JSON.stringify({transfers:{},initCalls:[],resolvedName:'SYNTHETIC CLINICIAN',initStatus:'pending'}));
globalThis.fetch=async(input,init={})=>{
 const url=new URL(String(input));if(url.origin!=='https://api.paystack.co')return original(input,init);
 const f=JSON.parse(fs.readFileSync(file,'utf8')),body=init.body?JSON.parse(init.body):{},save=()=>fs.writeFileSync(file,JSON.stringify(f)),ok=data=>Response.json({status:true,data});
 if(url.pathname==='/bank')return ok([{code:'058',name:'Synthetic Bank',active:true}]);
 if(url.pathname==='/bank/resolve'){if(f.resolveFailure)return Response.json({status:false},{status:422});return ok({account_number:url.searchParams.get('account_number'),account_name:f.resolvedName||'SYNTHETIC CLINICIAN'});}
 if(url.pathname==='/transferrecipient')return ok({recipient_code:'RCP_'+createHash('sha256').update(body.bank_code+':'+body.account_number).digest('hex').slice(0,20),currency:f.recipientMismatch?'USD':'NGN',type:'nuban',domain:'live',active:true,details:{account_number:body.account_number,bank_code:body.bank_code,bank_name:'Synthetic Bank'}});
 if(url.pathname==='/transfer'&&init.method==='POST'){
  f.initCalls.push({reference:body.reference,amount:body.amount,recipient:body.recipient});
  if(!f.transfers[body.reference])f.transfers[body.reference]={domain:'live',reference:body.reference,amount:body.amount,currency:'NGN',recipient:{recipient_code:body.recipient},transfer_code:'TRF_'+createHash('sha256').update(body.reference).digest('hex').slice(0,20),status:f.initStatus||'pending'};
  save();if(f.timeoutInitiate)throw new DOMException('Synthetic provider timeout','TimeoutError');return ok(f.transfers[body.reference]);
 }
 if(url.pathname.startsWith('/transfer/verify/')){
  const ref=decodeURIComponent(url.pathname.split('/').pop()),d=f.transfers[ref];if(!d)return Response.json({status:false},{status:404});const data={...d};if(f.verifyMismatch)data[f.verifyMismatch]=f.verifyMismatch==='amount'?999:'wrong';return ok(data);
 }
 if(url.pathname==='/transfer/finalize_transfer'){
  const d=Object.values(f.transfers).find(d=>d.transfer_code===body.transfer_code);if(!d||body.otp!=='123456')return Response.json({status:false},{status:400});d.status='success';save();return ok(d);
 }
 throw Error('Unexpected isolated Paystack request: '+url.pathname);
};
