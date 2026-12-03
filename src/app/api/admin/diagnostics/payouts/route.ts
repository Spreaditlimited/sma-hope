import {requireAdminUser} from '@/lib/admin/server';
import {payoutAction,payoutPreview} from '@/lib/clinician-payments/payouts';
import {tryDiagnosticNotifications} from '@/lib/diagnostics/notifications';
import {failure,input,json} from '@/lib/diagnostics/http';
import {rateLimit} from '@/lib/learning/server';
export const dynamic='force-dynamic';
export const maxDuration=60;
export async function GET(request:Request){try{const u=await requireAdminUser(request,['admin']);return json(await payoutPreview({userId:u.userId,role:'admin'},new URL(request.url).searchParams.get('finance')||''));}catch(e){return failure(e);}}
export async function POST(request:Request){try{const u=await requireAdminUser(request,['admin']);await rateLimit(u.userId+':clinician-payout',15);const result=await payoutAction({userId:u.userId,role:'admin'},await input(request));await tryDiagnosticNotifications();return json(result);}catch(e){return failure(e);}}
