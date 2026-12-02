 'use client';
import {useEffect,useState,type FormEvent} from 'react';
import styles from './diagnostics.module.css';
type Evidence={id:string;name:string};
export function ClinicianEvidence({clinicianId}:{clinicianId?:string}){
 const [files,setFiles]=useState<Evidence[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState(''),[reload,setReload]=useState(0);
 const endpoint='/api/diagnostics/credentials'+(clinicianId?'?admin=1&clinician='+encodeURIComponent(clinicianId):'');
 useEffect(()=>{const controller=new AbortController();fetch(endpoint,{cache:'no-store',signal:controller.signal}).then(async r=>{const v=await r.json();if(!r.ok)throw Error(v.error);setFiles(v.files);}).catch(e=>{if(!controller.signal.aborted)setError(e.message);});return()=>controller.abort();},[endpoint,reload]);
 async function upload(e:FormEvent<HTMLFormElement>){e.preventDefault();if(busy)return;const form=e.currentTarget;setBusy(true);setError('');try{const r=await fetch(endpoint,{method:'POST',body:new FormData(form)});const v=await r.json();if(!r.ok)throw Error(v.error);form.reset();setReload(n=>n+1);}catch(e){setError(e instanceof Error?e.message:'Upload failed.');}finally{setBusy(false);}}
 return <div className={styles.credentialPanel}><h3>Proof of current practice</h3>{error&&<p role="alert">{error}</p>}{files.length?<ul>{files.map(f=><li key={f.id}><a className="text-link" href={endpoint+(clinicianId?'&':'?')+'file='+f.id}>Download {f.name}</a></li>)}</ul>:<p>No documents uploaded yet. An official regulator verification link can also support the application.</p>}{!clinicianId&&<form className={styles.form} onSubmit={upload}><label>Current licence or registration evidence<input name="file" type="file" accept="application/pdf,image/jpeg,image/png" required/><small>PDF, JPEG or PNG up to 3 MB. Documents are private and accessible only to you and authorised administrators. Upload current practice evidence, not patient records.</small></label><button className="btn btn-secondary" disabled={busy}>{busy?'Uploading…':'Upload practice evidence'}</button></form>}</div>;
}
