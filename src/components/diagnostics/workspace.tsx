'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ConsultationPreferenceField } from './consultation-preference';
import { STATUS_LABELS } from '@/lib/diagnostics/domain';
import { ConcernForm, ClinicianForm } from './forms';
import styles from './diagnostics.module.css';
import {ClinicianBanking} from './clinician-banking';
import { ClinicianEvidence } from './clinician-evidence';
import { countryName } from '@/lib/diagnostics/countries';
type CaseList = {
    id: string;
    reference: string;
    patient_name: string;
    state: string;
    status: string;
    awaiting_information?:number; responses_to_review?:number;
};
type Data = {
    cases: CaseList[];
    assigned: CaseList[];
    profile: {
        status: string;
        fullName: string;
        defaultRemuneration: string;
        payoutEligible:boolean;
        countryCode: string; registrationAuthority:string; verificationUrl:string;
    } | null;
    settings: {
        intakeOpen: boolean;
    };
};
export function DiagnosticWorkspace({ clinician = false }: {
    clinician?: boolean;
}) {
    const [data, setData] = useState<Data | null>(null), [error, setError] = useState(''), [reload, setReload] = useState(0);
    const [savingPreference,setSavingPreference] = useState(false);
    const load = () => setReload(x => x + 1);
    async function savePreference(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault(); if(savingPreference)return; setSavingPreference(true); setError('');
        try {const response=await fetch('/api/diagnostics',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'consultation_preference',remuneration:new FormData(event.currentTarget).get('remuneration')})});const result=await response.json();if(!response.ok)throw new Error(result.error);load();}
        catch(error){setError(error instanceof Error?error.message:'Please try again.');}
        finally{setSavingPreference(false);}
    }
    useEffect(() => { const abort = new AbortController(); fetch('/api/diagnostics', { cache: 'no-store', signal: abort.signal }).then(async (r) => { const v = await r.json(); if (!r.ok)
        throw new Error(v.error); if (!abort.signal.aborted) {
        setData(v);
        setError('');
    } }).catch(e => { if (!abort.signal.aborted)
        setError(e instanceof Error ? e.message : 'Please try again.'); }); return () => abort.abort(); }, [reload]);
    return <div className={styles.page}>{error && <p role="alert">{error} <button className="text-link" onClick={() => void load()}>Try again</button></p>}{!data && !error && <p role="status">Loading your private workspace…</p>}{data && <>
 {clinician ? <>
 {data.profile?.status==='approved'&&<div className={`${styles.stats} ${styles.clinicianStats}`} aria-label="Consultation overview">
 <div><strong>{data.assigned.filter(c=>c.status!=='completed').length}</strong><span>Active cases</span></div>
 <div><strong>{data.assigned.filter(c=>Number(c.awaiting_information)>0).length}</strong><span>Awaiting reply</span></div>
 <div><strong>{data.assigned.filter(c=>Number(c.responses_to_review)>0).length}</strong><span>Replies to review</span></div>
 </div>}
 <nav className={styles.clinicianJumpLinks} aria-label="Clinician dashboard sections"><a href="#assigned-consultations">Assigned consultations</a><a href="#clinician-profile">Professional profile</a>{data.profile?.countryCode==='NG'&&data.profile.payoutEligible&&<a href="#clinician-payouts">Payout details</a>}</nav>
 <section id="assigned-consultations" className={styles.panel}><div className={styles.correspondenceHeading}><div><p className={styles.meta}>YOUR CLINICAL WORK</p><h2>Assigned consultations</h2></div></div><p>Open a case to review the referral, request information and record your assessment. You will receive an email when a consultation is assigned.</p><Cases cases={data.assigned}/></section>
 <section id="clinician-profile" className={styles.panel}>
 <div className={styles.correspondenceHeading}><div><p className={styles.meta}>YOUR PROFESSIONAL PROFILE</p><h2>{data.profile?data.profile.fullName:'Join the clinician network'}</h2></div>{data.profile&&<span className={styles.badge}>{({pending:'Awaiting verification',approved:'Approved',suspended:'Access paused',declined:'Application not approved'} as Record<string,string>)[data.profile.status]||data.profile.status}</span>}</div>
 {!data.profile?<><p>Tell us about your registration and experience. We check your professional details before assigning patient cases.</p><ClinicianForm onSaved={()=>void load()}/></>:<>
 <p>{countryName(data.profile.countryCode)} · {data.profile.registrationAuthority}</p>
 {data.profile.status==='pending'&&<p className={styles.meta}>Your application is being reviewed. Provide current practice evidence or an official register link so the foundation can complete verification.</p>}
 {data.profile.countryCode!=='NG'&&<p className={styles.meta}>International volunteer · Consultations are donated. Patient access depends on verified professional scope and approval for the patient’s location.</p>}
 <details className={styles.profileDetails} open={data.profile.status!=='approved'}><summary>Practice evidence{data.profile.countryCode==='NG'?' and consultation preference':''}</summary>
 {data.profile.verificationUrl&&<p><a className="text-link" href={data.profile.verificationUrl} target="_blank" rel="noopener noreferrer">View official verification record ↗</a></p>}
 <ClinicianEvidence/>
 {data.profile.countryCode==='NG'&&<div className={styles.profilePreference}><h3>Consultation preference</h3><form className={`${styles.form} ${styles.bankForm}`} onSubmit={savePreference}><ConsultationPreferenceField key={data.profile.defaultRemuneration} name="remuneration" label="Your preference for future cases" defaultValue={data.profile.defaultRemuneration} disabled={savingPreference} help="Choose an agreed fee or donate your services. You can choose differently before accepting an individual case."/><button className="btn btn-secondary" disabled={savingPreference}>{savingPreference?'Saving…':'Save preference'}</button></form></div>}
 </details></>}
 </section>
 {data.profile?.countryCode==='NG'&&data.profile.payoutEligible&&<ClinicianBanking/>}
 </> : <><aside className={styles.alert}><strong>Do not wait for an online response in an emergency.</strong><p>Serious breathing difficulty, choking or inability to swallow needs urgent medical attention. This reporting service does not provide emergency care.</p></aside><section className={styles.panel}><h2>Your reports</h2><Cases cases={data.cases}/></section><section className={styles.panel}><h2>Tell us what you’ve noticed</h2><p>Tell us what has been worrying you so we can help arrange an assessment. After submitting a report, you can add documents, photos or videos privately if you wish.</p><ConcernForm intakeOpen={data.settings.intakeOpen} onSaved={() => void load()}/></section></>}
 </>}</div>;
}
function Cases({ cases }: {
    cases: CaseList[];
}) { return cases.length ? <ul className={styles.list}>{cases.map(c => <li key={c.id}><Link href={'/account/diagnostics/' + c.id}>{c.patient_name}</Link><p className={styles.meta}>{c.reference} · {c.state} · {STATUS_LABELS[c.status] || c.status}{Number(c.awaiting_information)>0?' · Information requested':''}{Number(c.responses_to_review)>0?' · Response awaiting review':''}</p></li>)}</ul> : <p className={styles.meta}>No cases to show yet.</p>; }
