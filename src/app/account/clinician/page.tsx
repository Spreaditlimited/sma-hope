import { requirePageAccount } from '@/lib/auth/require-page-account';
import { AccountWorkspaceShell } from '@/components/account/workspace-shell';
import { ClinicalCourseEntry } from '@/components/clinician-learning/entry';
import { DiagnosticWorkspace } from '@/components/diagnostics/workspace';
export const dynamic = 'force-dynamic';
export default async function Page() { const user = await requirePageAccount('/account/clinician'); return <AccountWorkspaceShell title="Clinician dashboard" subtitle="Review referrals, follow up with families and manage your professional details." email={user.email}><ClinicalCourseEntry/><DiagnosticWorkspace clinician/></AccountWorkspaceShell>; }
