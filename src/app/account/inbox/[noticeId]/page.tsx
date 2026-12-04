import {requirePageAccount} from '@/lib/auth/require-page-account';
import {AccountWorkspaceShell} from '@/components/account/workspace-shell';
import {NoticeInbox} from '@/components/notices/inbox';
import {noticeId as validateId} from '@/lib/notices/domain';
import {notFound} from 'next/navigation';
export const dynamic='force-dynamic';
export default async function Page({params}:{params:Promise<{noticeId:string}>}){const {noticeId}=await params;try{validateId(noticeId);}catch{notFound();}const user=await requirePageAccount('/account/inbox/'+noticeId);return <AccountWorkspaceShell title="Your inbox" subtitle="Private updates and notices from SMA Hope Foundation." email={user.email}><NoticeInbox id={noticeId}/></AccountWorkspaceShell>;}
