import {requirePageAccount}from'@/lib/auth/require-page-account';
import {AccountWorkspaceShell}from'@/components/account/workspace-shell';
import {ClinicalCourse}from'@/components/clinician-learning/course';
export const dynamic='force-dynamic';
export default async function Page(){const user=await requirePageAccount('/account/clinician/learning');return <AccountWorkspaceShell title="Clinician learning" subtitle="Recognising SMA: early identification, assessment and referral." email={user.email}><ClinicalCourse/></AccountWorkspaceShell>;}
