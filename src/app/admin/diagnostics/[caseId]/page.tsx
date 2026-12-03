import { diagnosticPageAdmin } from '@/lib/diagnostics/admin-page';
import { AdminShell } from '@/components/admin/admin-shell';
import { CaseDetail } from '@/components/diagnostics/case-detail';
export const dynamic = 'force-dynamic';
export default async function Page({ params,searchParams }: {
    searchParams:Promise<{request?:string}>;
    params: Promise<{
        caseId: string;
    }>;
}) { const { caseId } = await params; const query=await searchParams; const requestId=typeof query.request==='string'&&/^[a-f0-9-]{36}$/.test(query.request)?query.request:undefined; const suffix=requestId?'?request='+requestId:''; const user = await diagnosticPageAdmin('/admin/diagnostics/' + caseId + suffix); return <AdminShell title="Private patient case" email={user.email} role={user.role}><CaseDetail requestId={requestId} caseId={caseId} admin/></AdminShell>; }
