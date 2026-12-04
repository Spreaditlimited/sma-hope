import {requirePageAccount} from '@/lib/auth/require-page-account';
import {AccountWorkspaceShell} from '@/components/account/workspace-shell';
import {NoticeInbox} from '@/components/notices/inbox';
export const dynamic='force-dynamic';
export default async function Page(){const user=await requirePageAccount('/account/inbox');return <AccountWorkspaceShell title="Your inbox" subtitle="Private updates and notices from SMA Hope Foundation." email={user.email}><NoticeInbox/></AccountWorkspaceShell>;}
