import {requireAccount} from '@/lib/auth/server';
import {inbox,readNotice,setRead,unreadCount} from '@/lib/notices/server';
import {NoticeError} from '@/lib/notices/domain';
import {noticeBody,noticeFailure,privateHeaders} from '@/lib/notices/http';
export const dynamic='force-dynamic';
export async function GET(request:Request){try{const user=await requireAccount(request),q=new URL(request.url).searchParams;return Response.json(q.get('id')?await readNotice(user.id,q.get('id')!):q.get('count')==='1'?await unreadCount(user.id):await inbox(user.id,q.get('page'),q.get('unread')==='1'),{headers:privateHeaders});}catch(e){return noticeFailure(e);}}
export async function POST(request:Request){try{const user=await requireAccount(request),v=await noticeBody(request);if(v.action!=='read'&&v.action!=='unread')throw new NoticeError('Unknown inbox action.');return Response.json(await setRead(user.id,String(v.id),v.action==='read'),{headers:privateHeaders});}catch(e){return noticeFailure(e);}}
