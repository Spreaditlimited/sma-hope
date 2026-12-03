'use client';
import Link from 'next/link';
import { captchaHeaders } from '@/lib/captcha-client';
import { ConsultationPreferenceField, DiagnosticSelectField } from './consultation-preference';
import { CaptchaNotice } from '@/components/captcha-notice';
import { useState, type FormEvent } from 'react';
import { STATES } from '@/lib/diagnostics/domain';
import styles from './diagnostics.module.css';
import { COUNTRY_OPTIONS, registrationGuidance } from '@/lib/diagnostics/countries';
export function StateField() { return <DiagnosticSelectField name="state" label="State or FCT" required defaultValue="" placeholder="Select your state or FCT" options={STATES.map(state => ({value:state,label:state}))}/>; }
export function ConcernForm({ intakeOpen, onSaved, publicReport = false }: {
    publicReport?: boolean;
    intakeOpen: boolean;
    onSaved: () => void;
}) {
    const [busy, setBusy] = useState(false), [error, setError] = useState('');
    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (busy)
            return;
        setBusy(true);
        setError('');
        const form = event.currentTarget, d = new FormData(form);
        try {
            const response = await fetch(publicReport ? '/api/diagnostic-reports' : '/api/diagnostics', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(publicReport ? await captchaHeaders('register') : {}) }, body: JSON.stringify({ action: 'report', ...Object.fromEntries(d), ageMonths: Number(d.get('ageMonths')), consent: d.has('consent'), sharingConsent: d.has('sharingConsent'), registryConsent: d.has('registryConsent'), terms: d.has('terms') }) });
            const result = await response.json();
            if (!response.ok)
                throw new Error(result.error);
            form.reset();
            onSaved();
        }
        catch (e) {
            setError(e instanceof Error ? e.message : 'Please try again.');
        }
        finally {
            setBusy(false);
        }
    }
    if (!intakeOpen)
        return <div className={styles.alert}><strong>Reporting is currently paused.</strong><p>If you are worried about possible symptoms, please speak to a doctor now. Do not wait for reporting to resume.</p></div>;
    return <form className={styles.form} onSubmit={submit}><fieldset disabled={busy} style={{ border: 0, padding: 0, margin: 0, minWidth: 0, display: 'contents' }}><legend className={styles.srOnly}>Report a concern</legend>{publicReport && <div className={styles.grid}><label>Your name<input name="contactName" required minLength={2} maxLength={180} autoComplete="name"/></label><label>Your email address<input name="email" type="email" autoComplete="email" required maxLength={254}/><small>Your secure password setup link is sent here.</small></label></div>}
 <div className={styles.grid}><label>Patient’s name<input name="patientName" required minLength={2} maxLength={180}/></label><label>Age in months<input name="ageMonths" type="number" required min={0} max={1440}/><small>For example, a two-year-old is 24 months.</small></label><StateField /><label>Local government area<input name="lga" required maxLength={100}/></label><label>Contact phone number<input name="phone" type="tel" required minLength={7} maxLength={30}/></label><label>Your relationship<select className="contact-purpose-select" name="relationship" defaultValue="parent"><option value="parent">Parent of a child</option><option value="guardian">Legal guardian of a child</option><option value="self">Adult patient — myself</option></select></label></div>
 <label>What have you noticed?<textarea name="concerns" required minLength={20} maxLength={4000}/><small>Describe the changes, when they began and any difficulties with movement, feeding or breathing.</small></label>
 <label>Previous assessment or tests<textarea name="history" maxLength={4000}/><small>Optional. Tell us about existing referrals or assessments. You can add documents privately after submitting.</small></label>
 <label className={`${styles.check} editor-checkbox`}><input name="consent" type="checkbox" required/><span>I am the adult patient or the child’s parent/legal guardian. I authorise SMA Hope to hold this health record and contact me about this referral. I have read the <Link href="/report-a-concern/privacy">case privacy notice</Link>.</span></label>
 <label className={`${styles.check} editor-checkbox`}><input name="sharingConsent" type="checkbox" required/><span>I authorise relevant information to be shared privately with the clinician assigned to this case. I understand this report is not a diagnosis or a promise of funded testing.</span></label>
 <label className={`${styles.check} editor-checkbox`}><input name="registryConsent" type="checkbox"/><span>You may contact me about joining a future SMA registry. Optional. This does not enrol me in research or authorise publication of my information.</span></label>
 {publicReport && <label className={`${styles.check} editor-checkbox`}><input name="terms" type="checkbox" required/><span>I agree to the <Link href="/terms">terms</Link> and <Link href="/privacy-policy">privacy notice</Link>. Submitting this form creates my private SMA Hope account and sends me a secure password setup link.</span></label>}{publicReport && <CaptchaNotice />}<button className="btn btn-primary" type="submit" disabled={busy}>{busy ? 'Saving your report…' : 'Submit concern securely'}</button></fieldset>{error && <p role="alert">{error}</p>}</form>;
}
export function ClinicianForm({ onSaved, publicApplication = false }: {publicApplication?:boolean;onSaved:()=>void}) {
 const [country,setCountry]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const guidance=registrationGuidance(country),international=country!==''&&country!=='NG';
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(busy)return;setBusy(true);setError('');
  const d=new FormData(e.currentTarget);
  try{
   const r=await fetch(publicApplication?'/api/clinician-applications':'/api/diagnostics',{method:'POST',headers:{'Content-Type':'application/json',...(publicApplication?await captchaHeaders('register'):{})},body:JSON.stringify({action:'apply',...Object.fromEntries(d),countryCode:country,defaultRemuneration:international?'donated':d.get('defaultRemuneration'),volunteerConsent:d.has('volunteerConsent'),consent:d.has('consent'),terms:d.has('terms')})});
   const result=await r.json();if(!r.ok)throw new Error(result.error);onSaved();
  }catch(e){setError(e instanceof Error?e.message:'Please try again.');}finally{setBusy(false);}
 }
 return <form className={styles.form} onSubmit={submit}><fieldset disabled={busy} className={styles.applicationFields}><legend className={styles.srOnly}>Clinician application</legend>
 <DiagnosticSelectField name="countryCode" label="Country of clinical practice" defaultValue="" required placeholder="Select your country" options={COUNTRY_OPTIONS} onValueChange={setCountry} help="Choose where you are currently registered and practising. This determines the professional evidence we request." compact/>
 {country&&<div key={country} className={styles.applicationDetails}>
 <section className={styles.formSection}><div className={styles.formSectionHeading}><span>01</span><div><h3>Contact and practice</h3><p>How we can reach you, and where you work.</p></div></div>
 <div className={styles.grid}><label>Full professional name<input name="fullName" required minLength={2} maxLength={180} autoComplete="name"/></label>{publicApplication&&<label>Email address<input name="email" type="email" autoComplete="email" required maxLength={254}/><small>Your password setup link is sent here.</small></label>}<label>Contact number including country code<input name="phone" type="tel" required minLength={7} maxLength={30} autoComplete="tel"/></label><label>Hospital or practice<input name="workplace" required maxLength={240}/></label></div></section>
 <section className={styles.formSection}><div className={styles.formSectionHeading}><span>02</span><div><h3>Professional registration</h3><p>Your current registration and authority to practise.</p></div></div>
 <div className={styles.grid}><label>Medical regulator or licensing authority<input name="registrationAuthority" defaultValue={guidance.authority} required minLength={3} maxLength={180}/></label><label>{guidance.number}<input name="registrationNumber" required maxLength={80}/></label><label>Specialty<input name="specialty" required maxLength={180}/></label>{country==='NG'?<StateField/>:<label>{guidance.region}<input name="state" required minLength={2} maxLength={120}/></label>}<label>Licence expiry or renewal date<input name="licenceExpiry" type="date"/><small>If your regulator does not set an expiry date, leave this blank. We will still periodically recheck your registration.</small></label><label>Official register verification link<input name="verificationUrl" type="url" pattern="https://.*" maxLength={500} placeholder="https://"/><small>Optional if uploading evidence after sign-in. Use your regulator’s official register.</small></label></div></section>
 <aside className={styles.alert}><strong>Proof of current practice</strong><p>{guidance.help}</p><p>You can upload your licence or current registration evidence privately in your clinician account after submitting. Provide an official verification link or upload evidence before your application can be approved.</p></aside>
 <section className={styles.formSection}><div className={styles.formSectionHeading}><span>03</span><div><h3>Your contribution</h3><p>Tell us how you would like to support families.</p></div></div><div className={styles.applicationDetails}>
 {international?<label className={`${styles.check} editor-checkbox`}><input type="checkbox" name="volunteerConsent" required/><span>I am joining as an international volunteer and agree to donate my services. No consultation payment is available. My role and permitted patient locations must be verified before case access is granted.</span></label>:<ConsultationPreferenceField name="defaultRemuneration" label="Consultation preference" defaultValue="paid" disabled={busy} help="You may receive the agreed Nigerian consultation fee or donate your services. You can change this preference or choose separately before accepting a case."/>}
 <label>Your availability and proposed role<textarea name="availability" required minLength={10} maxLength={1000}/></label>
 </div></section>
 <div className={styles.consentGroup}>
 <label className={`${styles.check} editor-checkbox`}><input name="consent" type="checkbox" required/><span>I agree to professional credential and identity verification, private case handling and a written consultation scope before accepting work. Applying does not grant access to patient records.</span></label>
 {publicApplication&&<><label className={`${styles.check} editor-checkbox`}><input name="terms" type="checkbox" required/><span>I agree to the <Link href="/terms">terms</Link> and <Link href="/privacy-policy">privacy notice</Link>. Submitting creates my SMA Hope account and sends a secure password setup link.</span></label><CaptchaNotice/></>}
 </div><button className="btn btn-primary" disabled={busy}>{busy?'Sending application…':'Apply to the clinician network'}</button></div>}
 </fieldset>{error&&<p role="alert">{error}</p>}</form>;
}
