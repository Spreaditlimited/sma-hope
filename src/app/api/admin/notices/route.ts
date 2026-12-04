import {after} from 'next/server';
import {requireAdminUser} from '@/lib/admin/server';
import {adminNotices,adminNotice,searchRecipients,previewNotice,sendNotice,retryNotice,flushNoticeEmails} from '@/lib/notices/server';
import {NoticeError} from '@/lib/notices/domain';
import {noticeBody,noticeFailure,privateHeaders} from '@/lib/notices/http';
export const dynamic='force-dynamic';
export const maxDuration=120;
export async function GET(request:Request){try{await requireAdminUser(request,['admin']);const q=new URL(request.url).searchParams;const data=q.has('search')?await searchRecipients(q.get('search')||'',q.get('clinicians')==='1'):q.get('id')?await adminNotice(q.get('id')!,q.get('page')):await adminNotices(q.get('page'));return Response.json(data,{headers:privateHeaders});}catch(e){return noticeFailure(e);}}
export async function POST(request:Request){try{const admin=await requireAdminUser(request,['admin']),v=await noticeBody(request);let result;if(v.action==='preview')result=await previewNotice(v.notice);else if(v.action==='send')result=await sendNotice(v.notice,v.confirmation,admin.userId);else if(v.action==='retry')result=await retryNotice(String(v.id),admin.userId);else throw new NoticeError('Unknown notice action.');if(v.action==='send'||v.action==='retry')after(async()=>{try{await flushNoticeEmails();}catch{console.warn('Notice emails remain queued for retry.');}});return Response.json(result,{headers:privateHeaders});}catch(e){return noticeFailure(e);}}
