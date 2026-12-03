'use client';
import {ClinicalAssessmentForm} from './clinical-assessment-form';
import {CaseCorrespondence,type CaseRequest} from './correspondence';
import Link from 'next/link';
import { useEffect, useState, useRef, type FormEvent } from 'react';
import { ConsultationPreferenceField } from './consultation-preference';
import { formatNaira, STATUS_LABELS } from '@/lib/diagnostics/domain';
import styles from './diagnostics.module.css';
type PatientCase = {
    id: string;
    reference: string;
    patient_name: string;
    age_months: number;
    state: string;
    lga: string;
    phone: string;
    relationship: string;
    concerns: string;
    history: string;
    status: string;
    version: number;
    fee_kobo: number | null;
    fee_scope: string | null;
    offered_fee_kobo: number | null;
    remuneration: string;
    clinician_country:string;
    clinician_name: string | null;
    has_clinician?:boolean;
    accepted_at: string | null;
    family_message: string | null;
    clinical_summary: string | null;
    outcome: string | null;
};
type Attachment = {
    id: string;
    name: string;
    mime: string;
    status: string;
    size_bytes: number;
};
export function CaseDetail({ caseId, requestId, admin = false }: {
    caseId: string;
    requestId?:string;
    admin?: boolean;
}) {
    const endpoint = admin ? '/api/admin/diagnostics' : '/api/diagnostics';
    const [data, setData] = useState<{
        case: PatientCase;
        files: Attachment[];
        completionReview?:{basis:string;reason:string;confirmedAt:string}|null;
        consultationPayment?:{id:string;status:string;amount_kobo:number;payout_status:string|null}|null;
        requests: CaseRequest[];
        isAssignedClinician: boolean;
        clinicians?: {
            id: string;
            full_name: string;
            default_remuneration: string;
    clinician_country:string;
        }[];
    } | null>(null), [error, setError] = useState(''), [busy, setBusy] = useState(false), [reload, setReload] = useState(0), [notice, setNotice] = useState('');
    useEffect(() => { const abort = new AbortController(); fetch(endpoint + '?case=' + encodeURIComponent(caseId), { cache: 'no-store', signal: abort.signal }).then(async (r) => { const v = await r.json(); if (!r.ok)
        throw new Error(v.error); if (!abort.signal.aborted) {
        setData(v);
        setError('');
    } }).catch(e => { if (!abort.signal.aborted)
        setError(e.message); }); return () => abort.abort(); }, [caseId, endpoint, reload]);
    const openedRequest=useRef<string|null>(null);
    useEffect(()=>{if(data?.case.id===caseId&&requestId&&openedRequest.current!==requestId){const element=document.getElementById('request-'+requestId);if(element){element.scrollIntoView({block:'start'});openedRequest.current=requestId;}}},[data,caseId,requestId]);
    async function action(values: Record<string, unknown>) { if (busy || !data)
        return; setBusy(true); setError(''); setNotice(''); try {
        const r = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ caseId, version: data.case.version, ...values }) });
        const v = await r.json();
        if (!r.ok)
            throw new Error(v.error);
        setNotice('Saved.');
        setReload(x => x + 1);
    }
    catch (e) {
        setError(e instanceof Error ? e.message : 'Please try again.');
    }
    finally {
        setBusy(false);
    } }
    async function download(file: Attachment) { if (busy)
        return; setBusy(true); setError(''); try {
        const chunks: Blob[] = [];
        for (let offset = 0; offset < file.size_bytes; offset += 2 * 1024 * 1024) {
            const r = await fetch('/api/diagnostics/uploads?id=' + file.id + '&offset=' + offset + (admin ? '&admin=1' : ''), { cache: 'no-store' });
            if (!r.ok) {
                const v = await r.json();
                throw new Error(v.error);
            }
            chunks.push(await r.blob());
        }
        const url = URL.createObjectURL(new Blob(chunks, { type: 'application/octet-stream' }));
        const a = document.createElement('a');
        a.href = url;
        a.download = file.name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    catch (e) {
        setError(e instanceof Error ? e.message : 'Download failed.');
    }
    finally {
        setBusy(false);
    } }
    async function upload(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const form=event.currentTarget, file=new FormData(form).get('file');
        if(file instanceof File && file.size && await uploadFile(file)) form.reset();
    }
    async function uploadFile(file:File):Promise<string|null> {
        if(busy)return null;
        setBusy(true);
        setError('');
        setNotice('');
        const base = '/api/diagnostics/uploads' + (admin ? '?admin=1' : '');
        try {
            const r = await fetch(base, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ caseId, name: file.name, mime: file.type, size: file.size }) });
            const init = await r.json();
            if (!r.ok)
                throw new Error(init.error);
            for (let offset = 0; offset < file.size; offset += init.chunkSize) {
                setNotice(`Uploading… ${Math.round(offset / file.size * 100)}%`);
                const response = await fetch(base + (admin ? '&' : '?') + 'id=' + init.id + '&offset=' + offset, { method: 'PUT', headers: { 'Content-Type': 'application/octet-stream' }, body: file.slice(offset, offset + init.chunkSize) });
                const result = await response.json();
                if (!response.ok)
                    throw new Error(result.error);
            }
            setNotice('Uploaded privately. A safety review is required before it is made available to the assigned clinician.');
            setReload(x => x + 1);
            return init.id;
        }
        catch (e) {
            setError(e instanceof Error ? e.message : 'Upload failed.');
            setNotice('');
            return null;
        }
        finally {
            setBusy(false);
        }
    }
    if (!data)
        return <div className={styles.page}>{error ? <p role="alert">{error}</p> : <p role="status">Loading private case…</p>}</div>;
    const c = data.case, doctor = data.isAssignedClinician, closed = ['completed', 'withdrawn'].includes(c.status);
    return <div className={styles.page}><Link className="text-link" href={admin ? '/admin/diagnostics' : doctor ? '/account/clinician' : '/account/diagnostics'}>← Back to workspace</Link>{error && <p className={styles.alert} role="alert">{error}</p>}{notice && <p role="status" className={styles.alert}>{notice}</p>}
 <section className={styles.panel}><span className={styles.badge}>{STATUS_LABELS[c.status]}</span><p className={styles.meta}>{c.reference}</p><h2>{c.patient_name}</h2><p>{c.age_months} months old · {c.lga}, {c.state}</p><h3>Reported concerns</h3><p className={styles.answer}>{c.concerns}</p>{c.history && <><h3>Previous assessment</h3><p className={styles.answer}>{c.history}</p></>}{(admin || doctor) && <p>Patient contact: {c.phone}</p>}</section>
 {(admin || doctor) && c.clinician_name && <section className={styles.panel}><h2>Your consultation</h2><p>Assigned clinician: <strong>{c.clinician_name}</strong></p>{c.remuneration === 'donated' ? <p><strong>{c.accepted_at ? 'Consultation donated' : 'Donation preference selected'}</strong> · No consultation fee is payable{c.accepted_at ? '.' : ' if the clinician accepts this as a donated consultation.'}</p> : <p>{c.accepted_at ? 'Agreed consultation fee' : 'Offered consultation fee'}: <strong>{formatNaira(c.fee_kobo === null ? null : Number(c.fee_kobo))}</strong>. The foundation pays this fee. It is not a bill for the family.</p>}<p>{c.fee_scope}</p><p className={styles.meta}>Recommending tests does not complete the consultation. Review required results and explain the next steps, or document an agreed onward handover. Paid Nigerian consultations generate a payment request automatically on completion; donated consultations do not.</p>{doctor && !c.accepted_at && c.status === 'assigned' && <form className={styles.form} onSubmit={e => { e.preventDefault(); void action({ action: 'accept', acceptScope: true, remuneration: new FormData(e.currentTarget).get('remuneration') }); }}>{c.clinician_country!=='NG'?<><input type="hidden" name="remuneration" value="donated"/><p>International volunteer consultation. No consultation payment is available.</p></>:<ConsultationPreferenceField name="remuneration" label="For this patient" defaultValue={c.remuneration} disabled={busy} paidLabel={"Receive the offered fee — " + formatNaira(Number(c.offered_fee_kobo ?? c.fee_kobo))} donatedLabel="Donate this consultation — no fee" help="Your choice is recorded when you accept. It applies only to this case; your ongoing preference stays unchanged."/>}<label className={`${styles.check} editor-checkbox`}><input type="checkbox" required/><span>I accept the full consultation responsibilities and the payment or donation choice selected above.</span></label><button className="btn btn-primary" disabled={busy}>Accept consultation</button></form>}</section>}
 {!admin && !doctor && c.has_clinician && <section className={styles.panel}><h2>Your consultation</h2><p>Your case is with the SMA Hope clinical team. Requests and next steps will appear below. The foundation coordinates your consultation; no consultation fee is payable by your family.</p></section>}
 {c.family_message && <section className={styles.panel}><h2>Explanation and next steps</h2><p className={styles.answer}>{c.family_message}</p>{c.outcome && <p className={styles.meta}>Recorded outcome: {c.outcome.replaceAll('_', ' ')}</p>}{(admin || doctor) && <details><summary>Internal clinical summary</summary><p className={styles.answer}>{c.clinical_summary}</p></details>}</section>}
 <CaseCorrespondence caseId={caseId} requests={data.requests} files={data.files} admin={admin} doctor={doctor} canRequest={doctor && Boolean(c.accepted_at) && !closed} closed={closed} onRefresh={()=>setReload(x=>x+1)} onUpload={uploadFile}/>
 <section className={styles.panel}><h2>Private documents, photos and videos</h2><p>Optional. Use clear, relevant files and avoid showing anyone else. Accepted: JPEG, PNG, PDF (up to 8 MB); MP4 or MOV (up to 30 MB). Files are never published.</p><ul className={styles.list}>{data.files.map(f => <li key={f.id}><strong>{f.name}</strong><p className={styles.meta}>{f.status === 'quarantined' ? 'Awaiting safety review' : f.status === 'uploading' ? 'Upload incomplete' : f.status}</p>{(f.status === 'ready' || admin && f.status === 'quarantined') && <button className="text-link" disabled={busy} onClick={() => void download(f)}>Download privately</button>}{admin && f.status === 'quarantined' && <form className={styles.form} onSubmit={e => { e.preventDefault(); void action({ action: 'review_attachment', fileId: f.id, reference: new FormData(e.currentTarget).get('reference') }); }}><label>Safety review evidence<input name="reference" required minLength={10} maxLength={500}/></label><button className="btn btn-secondary" disabled={busy}>Record safety review</button></form>}</li>)}</ul>{!closed && <form onSubmit={upload} className={styles.form}><label>Choose a file<input name="file" type="file" accept="image/jpeg,image/png,video/mp4,video/quicktime,application/pdf" required/></label><button className="btn btn-secondary" disabled={busy}>Upload privately</button></form>}</section>
 {doctor && c.accepted_at && !closed && <ClinicalAssessmentForm status={c.status} busy={busy} paid={c.clinician_country==='NG'&&c.remuneration==='paid'} onSubmit={values=>void action({action:'clinical_update',...values})}/>}
 {(doctor||admin)&&c.status==='completed'&&<section className={styles.panel}><p className={styles.meta}>CONSULTATION COMPLETE</p><h2>{c.remuneration==='donated'?'Thank you for donating this consultation':'Consultation payment request'}</h2>{data.completionReview&&<div className={styles.requestPreview}><h3>Completion record</h3><p>{data.completionReview.basis==='results_reviewed'?'Laboratory results reviewed and explained':data.completionReview.basis==='agreed_handover'?'Agreed onward handover or closure':'Assessment complete — no results outstanding'}</p>{data.completionReview.reason&&<p className={styles.answer}>{data.completionReview.reason}</p>}<p className={styles.meta}>Responsibilities confirmed on {new Date(data.completionReview.confirmedAt).toLocaleDateString('en-GB')}.</p></div>}{c.remuneration==='donated'?<p>No consultation fee is payable for this donated service.</p>:data.consultationPayment?<><p>The agreed fee of <strong>{formatNaira(Number(data.consultationPayment.amount_kobo))}</strong> has been submitted for review. You do not need to submit a separate request.</p><p><span className={styles.badge}>{data.consultationPayment.payout_status?data.consultationPayment.payout_status.replaceAll('_',' '):data.consultationPayment.status==='proposed'?'Awaiting foundation approval':data.consultationPayment.status==='approved'?'Approved — awaiting payment':'Paid'}</span></p><p className={styles.meta}>The foundation confirms the funding allocation and approves payment before authorising a Paystack transfer.</p></>:<p>The foundation will review payment for this completed consultation. This case was completed before automatic payment requests were introduced.</p>}</section>}

 {admin && <section className={styles.panel}><h2>Case coordination and funding</h2>{c.status === 'reported' && <form className={styles.form} onSubmit={e => { e.preventDefault(); void action({ action: 'assign', ...Object.fromEntries(new FormData(e.currentTarget)) }); }}><label>Verified clinician<select className="contact-purpose-select" name="clinicianId" required defaultValue=""><option value="" disabled>Select a clinician</option>{data.clinicians?.map(d => <option key={d.id} value={d.id}>{d.full_name}{d.default_remuneration === "donated" ? " — donates by default" : " — agreed fee by default"}</option>)}</select></label><p className={styles.meta}>Assignment preserves the current default fee and scope. The clinician must accept before beginning work.</p><button className="btn btn-primary" disabled={busy}>Assign consultation</button></form>}{c.status === 'testing_recommended' && <form className={styles.form} onSubmit={e => { e.preventDefault(); void action({ action: 'arrange_testing', ...Object.fromEntries(new FormData(e.currentTarget)) }); }}><label>Laboratory and collection arrangement reference<textarea name="reference" required minLength={15} maxLength={500}/></label><button className="btn btn-primary" disabled={busy}>Record testing arrangements</button></form>}{c.status !== 'withdrawn' && <><h3>Propose a programme expense</h3><form className={styles.form} onSubmit={e => { e.preventDefault(); void action({ action: 'expense', ...Object.fromEntries(new FormData(e.currentTarget)) }); }}><div className={styles.grid}><label>Expense type<select className="contact-purpose-select" name="kind"><option value="laboratory">Laboratory</option>{c.remuneration !== "donated" && !data.consultationPayment && <option value="consultation">Completed consultation</option>}<option value="transport">Transport</option><option value="other">Other</option></select></label><label>Amount in naira<input name="amountNaira" inputMode="decimal" required pattern="[0-9]+([.][0-9]{1,2})?"/></label></div><label>Description<input name="description" required minLength={10} maxLength={500}/></label><label>Invoice or evidence reference<input name="evidenceReference" required minLength={10} maxLength={500}/></label><label>Donor or funding allocation<input name="donorAllocation" required minLength={3} maxLength={180}/></label><p className={styles.meta}>A different administrator must approve this expense. A consultation expense must match the accepted fee and completed clinical work.</p><button className="btn btn-primary" disabled={busy}>Propose expense</button></form></>}</section>}
 {!admin && !doctor && c.status !== 'withdrawn' && <section className={styles.panel}><h2>Your choices</h2><p>You can withdraw this case from the service. The assigned clinician will no longer be able to open it through the portal. This does not automatically delete your records. Contact us if you want to ask about your information or request its deletion.</p><form className={styles.form} onSubmit={e => { e.preventDefault(); void action({ action: 'withdraw' }); }}><label className={`${styles.check} editor-checkbox`}><input type="checkbox" required/><span>I want to withdraw this case from the service.</span></label><button className="btn btn-secondary" disabled={busy}>Withdraw this case</button></form></section>}
 </div>;
}
