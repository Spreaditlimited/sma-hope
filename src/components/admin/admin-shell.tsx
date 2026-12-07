"use client";
import { useAdminSession } from "@/lib/admin/use-admin-session";
import { WorkspaceShell } from "@/components/workspace-shell";
export function AdminShell(props: {
  title: string;
  subtitle?: string;
  email: string;
  role: string;
  children: React.ReactNode;
}) {
  const session=useAdminSession();
  return <WorkspaceShell {...props} adminSections={session.sections} fullAdmin={session.fullAccess} pending={!props.email} />;
}
