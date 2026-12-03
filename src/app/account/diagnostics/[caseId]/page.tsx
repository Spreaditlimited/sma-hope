import { requirePageAccount } from '@/lib/auth/require-page-account';
import { AccountWorkspaceShell } from '@/components/account/workspace-shell';
import { CaseDetail } from '@/components/diagnostics/case-detail';
export const dynamic = 'force-dynamic';
export default async function Page({ params,searchParams }: {
    searchParams:Promise<{request?:string}>;
    params: Promise<{
        caseId: string;
    }>;
}) { const { caseId } = await params; const query=await searchParams; const requestId=typeof query.request==='string'&&/^[a-f0-9-]{36}$/.test(query.request)?query.request:undefined; const suffix=requestId?'?request='+requestId:''; const user = await requirePageAccount('/account/diagnostics/' + caseId + suffix); return <AccountWorkspaceShell title="Private case" subtitle="Your referral, consultation and next steps." email={user.email}><CaseDetail requestId={requestId} caseId={caseId}/></AccountWorkspaceShell>; }
