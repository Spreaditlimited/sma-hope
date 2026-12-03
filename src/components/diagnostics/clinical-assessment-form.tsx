'use client';
import {useState} from 'react';
import {DiagnosticSelectField} from './consultation-preference';
import styles from './diagnostics.module.css';
export function ClinicalAssessmentForm({status,busy,paid,onSubmit}:{status:string;busy:boolean;paid:boolean;onSubmit:(values:Record<string,unknown>)=>void}){
 const [stage,setStage]=useState(status),[basis,setBasis]=useState('');
 const completing=stage==='completed';
 const options=[{value:status,label:status==='assessment'?'Assessment in progress':status==='testing_arranged'?'Testing arranged — awaiting review':'Testing recommended — awaiting results'},...(status==='assessment'?[{value:'testing_recommended',label:'Recommend testing — keep consultation open'}]:[]),{value:'completed',label:'Complete this consultation'}];
 return <section className={styles.panel}><p className={styles.meta}>ASSESSMENT AND FOLLOW-UP</p><h2>Record clinical assessment</h2><p>Recommending a test keeps the consultation open. Complete it after explaining the assessment, reviewing the required available results and agreeing the next steps, or after documenting an agreed onward handover.</p>
 <form className={styles.form} onSubmit={e=>{e.preventDefault();const values=Object.fromEntries(new FormData(e.currentTarget));onSubmit({...values,completionConfirmed:values.completionConfirmed==='on'});}}>
  <DiagnosticSelectField name="status" label="Consultation stage" defaultValue={stage} options={options} onValueChange={setStage} disabled={busy} compact/>
  <label>Internal clinical summary — not sent to the family<textarea name="summary" required minLength={40} maxLength={6000} disabled={busy}/></label>
  <label>Clear explanation and next steps for the family<textarea name="familyMessage" required minLength={30} maxLength={4000} disabled={busy}/><small>Write on behalf of SMA Hope. Do not include your name or personal contact details.</small></label>
  {completing&&<section className={styles.formSection}><div className={styles.formSectionHeading}><span>✓</span><div><h3>Before you complete the consultation</h3><p>Confirm what has been finished and how the family will continue.</p></div></div>
   <div className={styles.form}>
    <DiagnosticSelectField name="completionBasis" label="Basis for completion" defaultValue={basis} placeholder="Select the completed pathway" required disabled={busy} compact onValueChange={setBasis} options={[{value:'assessment_complete',label:'Assessment complete — no results outstanding'},{value:'results_reviewed',label:'Laboratory results reviewed and explained'},{value:'agreed_handover',label:'Agreed onward handover or closure'}]}/>
    {basis==='agreed_handover'&&<label>Agreed handover and outstanding work<textarea name="closureReason" required minLength={40} maxLength={1500} disabled={busy}/><small>Explain any tests or follow-up that remain, why this consultation can close, who will take over and what has been agreed with the family.</small></label>}
    <DiagnosticSelectField name="outcome" label="Recorded outcome" defaultValue="" placeholder="Choose an outcome" required disabled={busy} compact options={[{value:'sma_confirmed',label:'Genetically confirmed SMA'},{value:'sma_not_confirmed',label:'SMA not confirmed'},{value:'inconclusive',label:'Inconclusive — onward assessment explained'},{value:'other_referral',label:'Other clinical referral'}]}/>
    <ul className={styles.completionChecklist}><li>The reported concerns, history and available records have been assessed.</li><li>The family has a clear explanation and a written plan for the next steps.</li><li>Required results have been reviewed, or outstanding work is covered by the documented agreed handover.</li><li>Information requests and reasonable follow-up for this referral are resolved.</li></ul>
    <label className={`${styles.check} editor-checkbox`}><input type="checkbox" name="completionConfirmed" required disabled={busy}/><span>I confirm these responsibilities are complete and the family understands the agreed next steps.</span></label>
    <p className={styles.completionNote}>{paid?'Completing this consultation automatically submits the agreed fee for foundation approval. You do not need to request payment separately. No money is sent until admin records the funding allocation, approves the request and authorises payment.':'This consultation is donated. Completion will be recorded without creating a payment request.'}</p>
   </div>
  </section>}
  <div className={styles.actions}><button className="btn btn-primary" disabled={busy}>{busy?'Saving…':completing?(paid?'Complete and submit payment request':'Complete donated consultation'):'Save assessment and keep open'}</button></div>
 </form></section>;
}
