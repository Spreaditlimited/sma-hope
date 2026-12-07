"use client";
import { useEffect,useRef,useState,type FormEvent } from "react";
import { AdminShell } from "@/components/admin/admin-shell";
import { useAdminSession } from "@/lib/admin/use-admin-session";
import { adminFetch } from "@/lib/admin/client";
import { adminSections,type AdminSection } from "@/lib/admin/permissions";
import { DiagnosticSelectField } from "@/components/diagnostics/consultation-preference";
import styles from "./access.module.css";
type Member={id:string;userId:string;name:string;email:string;role:string;active:boolean;mode:"all"|"selected";sections:AdminSection[];revision:number;setupStatus:string};
type History={id:number;action:string;actor_email:string;target_email:string;created_at:string};
type Directory={rows:Member[];history:History[]};
type Draft={id?:string;name:string;email:string;active:boolean;mode:"all"|"selected";sections:AdminSection[];revision?:number};
const blank=():Draft=>({name:"",email:"",active:true,mode:"selected",sections:[]});
const date=(value:string)=>new Date(value).toLocaleString("en-GB",{dateStyle:"medium",timeStyle:"short"});
export default function AdministratorsPage() {
 const session=useAdminSession();
 const [data,setData]=useState<Directory|null>(null),[retry,setRetry]=useState(0),[error,setError]=useState(""),[message,setMessage]=useState(""),[busy,setBusy]=useState(false),[draft,setDraft]=useState<Draft|null>(null),[confirmDisable,setConfirmDisable]=useState(false);
 const formHeading=useRef<HTMLHeadingElement>(null);
 useEffect(()=>{
  if(session.loading||!session.fullAccess)return;
  let live=true;
  adminFetch<Directory>('/api/admin/users').then(d=>{if(live)setData(d);}).catch(e=>{if(live)setError(e.message);});
  return()=>{live=false;};
 },[session.loading,session.fullAccess,retry]);
 function edit(value:Draft){setDraft(value);setConfirmDisable(false);setError("");setMessage("");requestAnimationFrame(()=>formHeading.current?.focus());}
 function toggle(section:AdminSection){setDraft(d=>d?{...d,sections:d.sections.includes(section)?d.sections.filter(s=>s!==section):[...d.sections,section]}:d);}
 async function submit(event:FormEvent) {
  event.preventDefault();if(!draft)return;
  setError("");setMessage("");
  if(draft.mode==='selected'&&!draft.sections.length){setError('Select at least one section.');return;}
  if(draft.id&&!draft.active&&!confirmDisable){setConfirmDisable(true);return;}
  setBusy(true);
  try{
   const result=await adminFetch<{sent?:boolean}>('/api/admin/users',{method:'POST',body:JSON.stringify({...draft,action:draft.id?'update':'create'})});
   setMessage(draft.id?'Administrator access updated. Changed access takes effect immediately.':result.sent?'Administrator created. A password setup email has been sent.':'Administrator created, but the setup email could not be delivered. Use Send setup email to retry.');
   setDraft(null);setRetry(v=>v+1);
  }catch(e){setError(e instanceof Error?e.message:'Unable to save this account.');}finally{setBusy(false);}
 }
 async function resend(row:Member) {
  if(!window.confirm(`Send a password setup email to ${row.email}?`))return;
  setBusy(true);setError('');setMessage('');
  try{const result=await adminFetch<{sent:boolean}>('/api/admin/users',{method:'POST',body:JSON.stringify({action:'send_setup',id:row.id})});setMessage(result.sent?`Password setup email sent to ${row.email}.`:'The email could not be delivered. Please try again.');setRetry(v=>v+1);}catch(e){setError(e instanceof Error?e.message:'Unable to send setup email.');}finally{setBusy(false);}
 }
 const self=!!draft?.id&&data?.rows.find(r=>r.id===draft.id)?.userId===session.userId;
 return <AdminShell title="Administrators" subtitle="Give each person the access they need to support the foundation." email={session.email} role={session.role}>
 <div className={styles.page}>
 {error&&<div className={styles.error} role="alert">{error}</div>}{message&&<div className={styles.notice} role="status">{message}</div>}
 <section className={styles.intro}><div><p className="eyebrow">People & permissions</p><h2>A focused workspace for your team.</h2><p>Choose one or more sections for each administrator. Full administrators can manage all sections and other administrator accounts.</p></div><button className="btn btn-primary" onClick={()=>edit(blank())} disabled={busy}>Add administrator</button></section>
 {draft&&<section className={styles.panel} aria-labelledby="access-form-title"><div className={styles.sectionHead}><div><p className="eyebrow">{draft.id?'Account permissions':'New team member'}</p><h2 id="access-form-title" ref={formHeading} tabIndex={-1}>{draft.id?'Edit administrator':'Create administrator'}</h2></div><button type="button" className="btn btn-secondary" disabled={busy} onClick={()=>setDraft(null)}>Cancel</button></div>
 <form onSubmit={submit} className={styles.form}><fieldset disabled={busy}>
 <div className={styles.fields}><label>Name<input autoComplete="name" required maxLength={100} value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/></label><label>Email address<input type="email" autoComplete="email" required maxLength={254} disabled={!!draft.id} value={draft.email} onChange={e=>setDraft({...draft,email:e.target.value})}/></label></div>
 <div className={styles.accessChoice}><DiagnosticSelectField key={draft.id||'new'} name="access_mode" label="Access level" defaultValue={draft.mode} disabled={self} options={[{value:'selected',label:'Selected sections'},{value:'all',label:'Full administrator'}]} onValueChange={value=>setDraft({...draft,mode:value as Draft['mode']})}/></div>
 {draft.mode==='selected'?<div><h3>Allowed sections</h3><p className={styles.help}>This person can view and manage the sections you select.</p><div className={styles.checkGrid}>{adminSections.map(section=><label className={`editor-checkbox ${styles.check}`} key={section.id}><input type="checkbox" checked={draft.sections.includes(section.id)} onChange={()=>toggle(section.id)}/><span><strong>{section.label}</strong><small>{section.description}</small></span></label>)}</div></div>:<p className={styles.notice}>Full access includes donations, patient records, funding and administrator management.</p>}
 {draft.id&&<label className={`editor-checkbox ${styles.check}`}><input type="checkbox" disabled={self} checked={draft.active} onChange={e=>{setDraft({...draft,active:e.target.checked});setConfirmDisable(false);}}/><span><strong>Account active</strong><small>{self?'Your own full access cannot be removed here.':'Turn off to block sign-in and end existing sessions.'}</small></span></label>}
 {confirmDisable&&<p role="alert" className={styles.error}>This will disable the account and sign it out. Select Confirm and disable below to continue.</p>}
 <div className={styles.saveBar}><p>{draft.id?'Permission changes do not send an email.':'A branded email will invite this person to set their own password.'}</p><button className="btn btn-primary" disabled={busy}>{busy?'Saving…':confirmDisable?'Confirm and disable':draft.id?'Save access':'Create and send setup email'}</button></div>
 </fieldset></form></section>}
 <section className={styles.panel}><div className={styles.sectionHead}><div><p className="eyebrow">Your team</p><h2>Administrator accounts</h2></div><span className={styles.badge}>{data?.rows.filter(r=>r.active).length??'—'} active</span></div>
 {!data?<p className={styles.help}>Loading administrators…</p>:<div className={styles.directory}>{data.rows.map(row=><article className={styles.member} key={row.id}><div className={styles.memberTop}><span className={styles.avatar} aria-hidden="true">{row.name.slice(0,1).toUpperCase()}</span><div className={styles.identity}><h3>{row.name}{row.userId===session.userId&&<small> You</small>}</h3><p>{row.email}</p></div><span className={styles.badge}>{row.active?'Active':'Disabled'}</span></div><div className={styles.grants}>{row.mode==='all'?<span className={styles.badge}>{row.role==='ops'?'Legacy operations':'Full administrator'}</span>:row.sections.map(s=><span className={styles.badge} key={s}>{adminSections.find(a=>a.id===s)?.label}</span>)}</div><div className={styles.memberBottom}><p>{row.setupStatus==='existing'?'Existing account':row.setupStatus==='sent'?'Setup email sent':row.setupStatus==='failed'?'Setup email not delivered':'Setup email pending'}</p><div><button className="btn btn-secondary" disabled={busy} onClick={()=>edit({...row,mode:row.role==='ops'?'selected':row.mode,sections:row.role==='ops'?adminSections.filter(a=>!['settings','diagnostics','funding','notices','clinician_learning'].includes(a.id)).map(a=>a.id):row.sections})}>Edit access</button>{row.active&&row.userId!==session.userId&&<button className="btn btn-secondary" disabled={busy} onClick={()=>void resend(row)}>Send setup email</button>}</div></div></article>)}</div>}
 </section>
 <section className={styles.panel}><p className="eyebrow">Accountability</p><h2>Recent access changes</h2><p className={styles.help}>Account creation, permission changes and setup email delivery are recorded here.</p>{data?.history.length?<ol className={styles.history}>{data.history.map(item=><li key={item.id}><div><strong>{({created:'Account created',updated:'Access updated',setup_requested:'Setup email requested',setup_sent:'Setup email sent',setup_failed:'Setup email failed'} as Record<string,string>)[item.action]||item.action}</strong><p>{item.target_email}</p><small>By {item.actor_email}</small></div><time dateTime={item.created_at}>{date(item.created_at)}</time></li>)}</ol>:<p className={styles.help}>No access changes recorded yet.</p>}</section>
 </div></AdminShell>;
}
