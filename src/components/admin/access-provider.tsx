"use client";
import { useEffect,useState } from "react";
import { usePathname,useRouter } from "next/navigation";
import { AdminSessionContext,emptyAdminSession,type AdminSession } from "@/lib/admin/use-admin-session";
import { canAccessAdminPath } from "@/lib/admin/permissions";
import { WorkspaceShell } from "@/components/workspace-shell";
export function AdminAccessProvider({children}:{children:React.ReactNode}) {
 const pathname=usePathname(),router=useRouter();
 const publicPage=pathname==='/admin/login'||pathname==='/admin/reset-password';
 const [state,setState]=useState<AdminSession>(emptyAdminSession);
 const [failure,setFailure]=useState(false);
 const allowed=!state.loading&&canAccessAdminPath(pathname,state.sections,state.fullAccess);
 useEffect(()=>{
  if(publicPage)return;
  let live=true;
  async function refresh() {
   try {
    const response=await fetch('/api/admin/me',{cache:'no-store'});
    if(!response.ok){if(live){setState(emptyAdminSession);router.replace('/admin/login?next='+encodeURIComponent(pathname));}return;}
    const data=await response.json();
    if(live){setFailure(false);setState({...data,loading:false});}
   }catch{if(live)setFailure(true);}
  }
  void refresh();
  const focus=()=>void refresh();window.addEventListener('focus',focus);
  const timer=window.setInterval(focus,60_000);
  return()=>{live=false;window.removeEventListener('focus',focus);window.clearInterval(timer);};
 },[pathname,publicPage,router]);
 useEffect(()=>{if(!publicPage&&!state.loading&&!allowed)router.replace(state.home);},[allowed,pathname,publicPage,router,state.home,state.loading]);
 if(publicPage)return children;
 return <AdminSessionContext.Provider value={state}>
  {allowed?children:<WorkspaceShell title="Foundation workspace" email={state.email} role={state.role} adminSections={state.sections} fullAdmin={state.fullAccess} pending={!failure}>
   {failure&&<div className="workspace-panel" role="alert"><p>Unable to check your access. Please reload to try again.</p><button className="btn btn-secondary" onClick={()=>window.location.reload()}>Reload</button></div>}
  </WorkspaceShell>}
 </AdminSessionContext.Provider>;
}
