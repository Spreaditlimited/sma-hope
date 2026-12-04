import {cronAuthorised} from '@/lib/learning/reminders';
import {flushNoticeEmails} from '@/lib/notices/server';
export const dynamic='force-dynamic';
export const maxDuration=120;
export async function GET(request:Request){if(!cronAuthorised(request.headers.get('authorization')))return Response.json({error:'Unauthorized'},{status:401});try{return Response.json(await flushNoticeEmails(),{headers:{'Cache-Control':'no-store'}});}catch{return Response.json({error:'Notice emails remain queued for retry.'},{status:503});}}
