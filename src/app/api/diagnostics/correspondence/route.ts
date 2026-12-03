import {requireAccount} from '@/lib/auth/server';
import {requireAdminUser} from '@/lib/admin/server';
import {correspondenceAction} from '@/lib/diagnostics/correspondence';
import {tryDiagnosticNotifications} from '@/lib/diagnostics/notifications';
import {failure,input,json} from '@/lib/diagnostics/http';
import {rateLimit} from '@/lib/learning/server';
export const dynamic='force-dynamic';
export async function POST(request:Request) {
 try {
  const admin=new URL(request.url).searchParams.get('admin')==='1';
  const actor=admin?{userId:(await requireAdminUser(request,['admin'])).userId,role:'admin' as const}:{userId:(await requireAccount(request)).id,role:'account' as const};
  await rateLimit(actor.userId+':case-correspondence',20);
  const result=await correspondenceAction(actor,await input(request,100000));
  await tryDiagnosticNotifications();
  return json(result);
 }catch(error){return failure(error);}
}
