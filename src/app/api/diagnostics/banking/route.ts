import {requireAccount} from '@/lib/auth/server';
import {bankingWorkspace,bankList,bankAction} from '@/lib/clinician-payments/banking';
import {tryDiagnosticNotifications} from '@/lib/diagnostics/notifications';
import {failure,input,json} from '@/lib/diagnostics/http';
import {rateLimit} from '@/lib/learning/server';
export const dynamic='force-dynamic';
export const maxDuration=60;
export async function GET(request:Request){try{const u=await requireAccount(request),actor={userId:u.id,role:'account' as const};await rateLimit(u.id+':bank-read',30);return json(new URL(request.url).searchParams.get('banks')==='1'?{banks:await bankList(actor)}:await bankingWorkspace(actor));}catch(e){return failure(e);}}
export async function POST(request:Request){try{const u=await requireAccount(request),v=await input(request);const lookup=v?.action==='resolve';await rateLimit(u.id+':bank-'+(lookup?'resolve':v?.action==='send_code'?'codes':'confirm'),lookup?30:v?.action==='send_code'?5:20,lookup?900:3600);const result=await bankAction({userId:u.id,role:'account'},v);if(!lookup)await tryDiagnosticNotifications();return json(result);}catch(e){return failure(e);}}
