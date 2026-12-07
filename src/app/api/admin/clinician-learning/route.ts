import {requireAdminUser} from '@/lib/admin/server';
import {rateLimit} from '@/lib/learning/server';
import {clinicalAdminOverview,clinicalAdminAction,clinicalState,clinicalPlayback,clinicalQuiz,ClinicalLearningError} from '@/lib/clinician-learning/server';
import {clinicalJson,clinicalFailure,clinicalBody} from '@/lib/clinician-learning/http';
export const dynamic='force-dynamic';
export async function GET(request:Request){try{const u=await requireAdminUser(request,['admin']),url=new URL(request.url);if(url.searchParams.has('playback')){await rateLimit(u.userId+':clinical-admin-playback',40);return clinicalJson(await clinicalPlayback(u.userId,url.searchParams.get('playback')||'',true));}if(url.searchParams.get('view')==='course')return clinicalJson(await clinicalState(u.userId,true));return clinicalJson(await clinicalAdminOverview(Number(url.searchParams.get('page')||1)));}catch(e){return clinicalFailure(e);}}
export async function POST(request:Request){try{const u=await requireAdminUser(request,['admin']),b=await clinicalBody(request);await rateLimit(u.userId+':clinical-admin',60);if(b.action==='quiz'){if(typeof b.lesson!=='string')throw new ClinicalLearningError('Choose a module.');return clinicalJson(await clinicalQuiz(u.userId,b.lesson,b.answers,true));}await clinicalAdminAction(u.userId,b);return clinicalJson({ok:true});}catch(e){return clinicalFailure(e);}}
