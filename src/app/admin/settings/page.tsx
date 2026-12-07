"use client";
import Link from "next/link";
import { useState } from "react";
import { AdminShell } from "@/components/admin/admin-shell";
import { useAdminSession } from "@/lib/admin/use-admin-session";
import { adminFetch } from "@/lib/admin/client";
import styles from "../access/access.module.css";
export default function SettingsPage(){
 const {email,role,fullAccess}=useAdminSession();
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('');
 async function testFez(){setBusy(true);setError('');setMessage('');try{const result=await adminFetch<{tokenExpiry:string}>('/api/admin/integrations/fez/test',{method:'POST'});setMessage('FEZ connection successful. Token expiry: '+result.tokenExpiry);}catch(e){setError(e instanceof Error?e.message:'Unable to test the connection.');}finally{setBusy(false);}}
 return <AdminShell title="Settings" subtitle="Manage foundation integrations and workspace access." email={email} role={role}><div className={styles.page}>{error&&<p className={styles.error} role="alert">{error}</p>}{message&&<p className={styles.notice} role="status">{message}</p>}<section className={styles.panel}><p className="eyebrow">Book delivery</p><h2>FEZ integration</h2><p className={styles.help}>Check the connection used to create and track book shipments.</p><div><button className="btn btn-primary" disabled={busy} onClick={()=>void testFez()}>{busy?'Testing connection…':'Test FEZ connection'}</button></div></section>{fullAccess&&<section className={styles.panel}><p className="eyebrow">People & permissions</p><h2>Administrator access</h2><p className={styles.help}>Create administrator accounts, choose their sections and manage existing access.</p><div><Link href="/admin/access" className="btn btn-secondary">Manage administrators →</Link></div></section>}</div></AdminShell>;
}
