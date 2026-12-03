import {paystackMode} from '@/lib/clinician-payments/paystack';
import {correspondence} from './correspondence';
import {familyText} from './correspondence-domain';
import { COUNTRY_CODES } from './countries';
import 'server-only';
import { randomUUID, createHash } from 'node:crypto';
import type { PoolConnection } from 'mysql2/promise';
import type { RowDataPacket } from 'mysql2';
import { getPool } from '@/lib/database/pool';
import { CONSULTATION_SCOPE, CONSENT_VERSION, completionReview, DiagnosticError, assertTransition, caseInput, clinicianInput, choice, id, integer, moneyKobo, object, OUTCOMES, text } from './domain';
import { queueDiagnosticNotification, queueClinicianEmail } from './notifications';
import { storageConfigured, verifyStorage } from './storage';
export type Actor = {
    userId: string;
    role: 'account' | 'admin';
};
export async function rows(sql: string, values: unknown[] = [], db = getPool().promise()) { const [result] = await db.query<RowDataPacket[]>(sql, values); return result; }
export async function transaction<T>(fn: (db: PoolConnection) => Promise<T>) { const db = await getPool().promise().getConnection(); try {
    await db.beginTransaction();
    await db.query(`SELECT id FROM diagnostic_settings WHERE id=1 FOR UPDATE`);
    const result = await fn(db);
    await db.commit();
    return result;
}
catch (e) {
    await db.rollback();
    throw e;
}
finally {
    db.release();
} }
export async function audit(db: PoolConnection, actor: Actor, action: string, subject: string, details: Record<string, unknown> = {}) {
    const [last] = await db.query<RowDataPacket[]>(`SELECT event_hash FROM diagnostic_audit ORDER BY id DESC LIMIT 1`);
    const previous = last[0]?.event_hash || '0'.repeat(64), json = JSON.stringify(details);
    const hash = createHash('sha256').update(JSON.stringify([previous, actor.userId, actor.role, action, subject, json])).digest('hex');
    await db.query(`INSERT INTO diagnostic_audit(actor_id,actor_role,action,subject_id,details_json,previous_hash,event_hash) VALUES(?,?,?,?,?,?,?)`, [actor.userId, actor.role, action, subject, json, previous, hash]);
}
export async function settings() { const [s] = await rows(`SELECT intake_open,consultation_fee_kobo,readiness_reference,updated_at FROM diagnostic_settings WHERE id=1`); if (!s)
    throw new DiagnosticError('Programme setup is incomplete.', 503); return s; }
export async function clinician(userId: string) { return (await rows(`SELECT * FROM diagnostic_clinicians WHERE user_id=?`, [userId]))[0]; }
export function isVerified(c: RowDataPacket | undefined) { return c?.status === 'approved' && c.verified_until && new Date(c.verified_until).getTime() >= Date.now() && (!c.licence_expiry || new Date(c.licence_expiry).getTime()+86400000>Date.now()); }
export async function caseAccess(actor: Actor, caseId: string, db?: PoolConnection) {
    const query = `SELECT c.*,d.full_name clinician_name,d.user_id clinician_user_id,d.status clinician_status,d.verified_until,d.country_code clinician_country,d.nigeria_assessment_approved,d.licence_expiry FROM diagnostic_cases c LEFT JOIN diagnostic_clinicians d ON d.id=c.clinician_id WHERE c.id=?` + (db ? ' FOR UPDATE' : '');
    const [list] = await (db || getPool().promise()).query<RowDataPacket[]>(query, [id(caseId)]);
    const c = list[0];
    if (!c || (actor.role !== 'admin' && c.user_id !== actor.userId && !(c.clinician_user_id === actor.userId && c.clinician_status === 'approved' && c.nigeria_assessment_approved && (!c.licence_expiry || new Date(c.licence_expiry).getTime()+86400000>=Date.now()) && c.verified_until && new Date(c.verified_until).getTime() >= Date.now() && c.sharing_consent && c.status !== 'withdrawn')))
        throw new DiagnosticError('Case not found.', 404);
    return c;
}
export async function workspace(actor: Actor, caseId?: string) {
    if (caseId)
        return transaction(async (db) => {
            const c = await caseAccess(actor, caseId, db);
            await audit(db, actor, 'case.viewed', c.id);
            const [files] = await db.query<RowDataPacket[]>(`SELECT id,name,mime,size_bytes,status,created_at,uploaded_by FROM diagnostic_attachments WHERE case_id=? AND status<>'deleted' ORDER BY created_at`, [c.id]);
            const { clinician_user_id: _, clinician_status: __, verified_until: ___, ...safe } = c;
            void _;
            void __;
            void ___;
            const [eligible] = actor.role === 'admin' ? await db.query<RowDataPacket[]>("SELECT id,full_name,default_remuneration,country_code FROM diagnostic_clinicians WHERE status='approved' AND nigeria_assessment_approved=1 AND verified_until>NOW() AND (licence_expiry IS NULL OR licence_expiry>=CURDATE()) AND user_id<>? ORDER BY full_name", [c.user_id]) : [[]];
            const doctor = actor.role === 'account' && c.clinician_user_id === actor.userId && c.user_id !== actor.userId;
            const family = actor.role !== 'admin' && !doctor;
            // Use an explicit allowlist: family responses never contain clinician IDs, names, payment or internal clinical notes.
            const patientView = {id:c.id,reference:c.reference,patient_name:c.patient_name,age_months:c.age_months,state:c.state,lga:c.lga,phone:c.phone,relationship:c.relationship,concerns:c.concerns,history:c.history,status:c.status,version:c.version,has_clinician:Boolean(c.clinician_id),family_message:familyText(c.family_message,c.clinician_name),outcome:c.outcome};
            const [consultationFinance]=family?[[]]:await db.query<RowDataPacket[]>("SELECT f.id,f.status,f.amount_kobo,p.status payout_status FROM diagnostic_finance f LEFT JOIN diagnostic_payouts p ON p.finance_id=f.id WHERE f.case_id=? AND f.kind='consultation' ORDER BY f.created_at DESC LIMIT 1",[c.id]);
            return { case: family ? patientView : safe, ...(!family?{consultationPayment:consultationFinance[0]||null,completionReview:c.completion_review_json?JSON.parse(c.completion_review_json):null}:{}), files:files.map(({uploaded_by,...f})=>({...f,name:family?familyText(f.name,c.clinician_name):f.name,responseEligible:uploaded_by===actor.userId})), clinicians: eligible, isAssignedClinician: doctor, requests:await correspondence(db,actor,c) };
        });
    const profile = await clinician(actor.userId);
    const verified = isVerified(profile);
    const cases = await rows(`SELECT id,reference,patient_name,state,status,created_at,(SELECT COUNT(*) FROM diagnostic_requests r WHERE r.case_id=diagnostic_cases.id AND r.status='open') awaiting_information FROM diagnostic_cases WHERE user_id=? ORDER BY created_at DESC LIMIT 100`, [actor.userId]);
    const assigned = verified && profile.nigeria_assessment_approved ? await rows(`SELECT id,reference,patient_name,state,status,fee_kobo,accepted_at,(SELECT COUNT(*) FROM diagnostic_requests r WHERE r.case_id=diagnostic_cases.id AND r.status='open') awaiting_information,(SELECT COUNT(*) FROM diagnostic_requests r WHERE r.case_id=diagnostic_cases.id AND r.status='responded') responses_to_review FROM diagnostic_cases WHERE clinician_id=? AND user_id<>? AND sharing_consent=1 AND status<>'withdrawn' ORDER BY created_at DESC LIMIT 100`, [profile.id, actor.userId]) : [];
    const [paidCase]=profile?.country_code==='NG'&&profile.default_remuneration!=='paid'?await rows("SELECT c.id FROM diagnostic_cases c WHERE c.clinician_id=? AND c.remuneration='paid' AND c.fee_kobo>0 AND c.accepted_at IS NOT NULL AND c.status<>'withdrawn' AND NOT EXISTS(SELECT 1 FROM diagnostic_finance f WHERE f.case_id=c.id AND f.kind='consultation' AND f.status='paid') LIMIT 1",[profile.id]):[];
    const payoutEligible=profile?.country_code==='NG'&&(profile.default_remuneration==='paid'||Boolean(paidCase));
    return { cases, assigned, profile: profile ? { id: profile.id, payoutEligible, status: profile.status, fullName: profile.full_name, defaultRemuneration: profile.country_code==='NG'?profile.default_remuneration:'donated', countryCode: profile.country_code, registrationAuthority:profile.registration_authority, verificationUrl:profile.verification_url } : null, settings: { intakeOpen: Boolean((await settings()).intake_open), uploadsAvailable: storageConfigured() } };
}
export async function reportCase(actor: Actor, raw: unknown, notificationSource?: string) {
    const input = caseInput(raw);
    return transaction(async (db) => {
        const [s] = await db.query<RowDataPacket[]>(`SELECT intake_open FROM diagnostic_settings WHERE id=1`);
        if (!s[0]?.intake_open)
            throw new DiagnosticError('Reporting will open once the clinical service is ready.', 409);
        const [existing] = await db.query<RowDataPacket[]>(`SELECT id FROM diagnostic_cases WHERE user_id=? AND patient_name=? AND age_months=? AND status<>'withdrawn'`, [actor.userId, input.patientName, input.ageMonths]);
        if (existing.length)
            throw new DiagnosticError('A matching report already exists in your account. Please open it rather than submit again.', 409);
        const caseId = randomUUID(), ref = 'SH-' + randomUUID().slice(0, 8).toUpperCase();
        await db.query(`INSERT INTO diagnostic_cases(id,reference,user_id,patient_name,age_months,state,lga,phone,relationship,concerns,history,consent_version,sharing_consent,registry_consent) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,1,?)`, [caseId, ref, actor.userId, input.patientName, input.ageMonths, input.state, input.lga, input.phone, input.relationship, input.concerns, input.history, CONSENT_VERSION, input.registryConsent]);
        await queueDiagnosticNotification(db,'report',notificationSource || caseId);
        await audit(db, actor, 'case.reported', caseId, { consentVersion: CONSENT_VERSION, registryConsent: input.registryConsent });
        return { id: caseId, reference: ref };
    });
}
export async function applyClinician(actor: Actor, raw: unknown, notificationSource?: string) {
    const v = clinicianInput(raw);
    if(!COUNTRY_CODES.includes(v.countryCode)) throw new DiagnosticError('Select a valid country of clinical practice.');
    return transaction(async (db) => {
        const [existing] = await db.query<RowDataPacket[]>(`SELECT id FROM diagnostic_clinicians WHERE user_id=?`, [actor.userId]);
        if (existing.length)
            throw new DiagnosticError('Your application is already on file.', 409);
        const cid = randomUUID();
        await db.query(`INSERT INTO diagnostic_clinicians(id,user_id,full_name,registration_number,specialty,workplace,state,phone,availability,default_remuneration,country_code,registration_authority,verification_url,licence_expiry,volunteer_consent,nigeria_assessment_approved,credential_required) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1)`, [cid, actor.userId, v.fullName, v.registrationNumber, v.specialty, v.workplace, v.state, v.phone, v.availability, v.defaultRemuneration, v.countryCode, v.registrationAuthority, v.verificationUrl, v.licenceExpiry||null, v.volunteerConsent, v.countryCode==='NG']);
        await queueDiagnosticNotification(db,'clinician',notificationSource || cid);
        await queueClinicianEmail(db,'doctor_receipt',cid,actor.userId,{international:v.countryCode!=='NG'});
        await audit(db, actor, 'clinician.applied', cid);
        return { id: cid };
    });
}
export async function accountAction(actor: Actor, raw: unknown) {
    const v = object(raw), action = text(v.action, 'action', 40);
    if (action === 'report')
        return reportCase(actor, v);
    if (action === 'apply')
        return applyClinician(actor, v);
    if (action === 'consultation_preference') {
        const preference = choice(v.remuneration, ['paid','donated'], 'consultation preference');
        return transaction(async db => {
            const [profile] = await db.query<RowDataPacket[]>('SELECT id,country_code FROM diagnostic_clinicians WHERE user_id=?', [actor.userId]);
            if (!profile[0]) throw new DiagnosticError('Submit your clinician application first.', 409);
            if(profile[0].country_code!=='NG' && preference!=='donated') throw new DiagnosticError('International clinicians donate their services.',403);
            await db.query('UPDATE diagnostic_clinicians SET default_remuneration=? WHERE user_id=?', [preference,actor.userId]);
            await audit(db,actor,'clinician.consultation_preference_changed',profile[0].id,{remuneration:preference});
            return {ok:true};
        });
    }
    return transaction(async (db) => {
        const c = await caseAccess(actor, id(v.caseId), db);
        integer(v.version, 'case version', 2147483647, 1);
        if (v.version !== c.version)
            throw new DiagnosticError('This case changed. Reload before continuing.', 409);
        if (action === 'withdraw') {
            if (c.user_id !== actor.userId || c.status === 'withdrawn')
                throw new DiagnosticError('This action is unavailable.', 403);
            await db.query(`UPDATE diagnostic_cases SET status='withdrawn',sharing_consent=0,version=version+1,updated_at=NOW(3) WHERE id=?`, [c.id]);
            await audit(db, actor, 'case.withdrawn', c.id);
            return { ok: true };
        }
        if (c.clinician_user_id !== actor.userId || c.user_id === actor.userId || !c.sharing_consent || c.status === 'withdrawn')
            throw new DiagnosticError('Only the assigned independent clinician can do this.', 403);
        if (action === 'accept') {
            if (c.status !== 'assigned' || c.accepted_at || v.acceptScope !== true)
                throw new DiagnosticError('Please accept the consultation fee and scope.', 409);
            const remuneration = choice(v.remuneration ?? c.remuneration, ['paid','donated'], 'consultation choice');
            if(c.clinician_country!=='NG'&&remuneration!=='donated') throw new DiagnosticError('International clinicians donate their services.',403);
            const offeredFee = Number(c.offered_fee_kobo ?? c.fee_kobo);
            if (!Number.isSafeInteger(offeredFee) || (c.clinician_country==='NG' ? offeredFee <= 0 : offeredFee !== 0)) throw new DiagnosticError('The offered consultation fee is missing. Ask the foundation to review this assignment.',409);
            const agreedFee = remuneration === 'donated' ? 0 : offeredFee;
            await db.query(`UPDATE diagnostic_cases SET status='assessment',accepted_at=NOW(3),remuneration=?,fee_kobo=?,version=version+1,updated_at=NOW(3) WHERE id=?`, [remuneration,agreedFee,c.id]);
            await audit(db, actor, 'consultation.accepted', c.id, { feeKobo: agreedFee, offeredFeeKobo:offeredFee, remuneration });
            return { ok: true };
        }
        if (action !== 'clinical_update' || !c.accepted_at)
            throw new DiagnosticError('Accept the assigned consultation before recording clinical work.', 409);
        const status = choice(v.status, ['assessment', 'testing_recommended', 'testing_arranged', 'completed'], 'next stage');
        if(status==='completed') { const [pending]=await db.query<RowDataPacket[]>("SELECT id FROM diagnostic_requests WHERE case_id=? AND status IN ('open','responded') LIMIT 1",[c.id]); if(pending.length)throw new DiagnosticError('Resolve or cancel outstanding information requests before completing this consultation.',409); }
        if(status!==c.status)assertTransition(c.status, status, 'clinician');
        if(status==='completed'&&c.status==='completed')throw new DiagnosticError('This consultation is already completed.',409);
        const summary = text(v.summary, 'clinical summary', 6000, 40), message = text(v.familyMessage, 'explanation for the family', 4000, 30);
        if(familyText(message,c.clinician_name)!==message)throw new DiagnosticError('Please remove your name from the family explanation. This is sent on behalf of SMA Hope.');
        const outcome = status === 'completed' ? choice(v.outcome, OUTCOMES, 'clinical outcome') : null;
        const completion=status==='completed'?completionReview(v,c.status,outcome!):null;
        if (completion?.basis === 'results_reviewed') {
            const [reports] = await db.query<RowDataPacket[]>(`SELECT id FROM diagnostic_attachments WHERE case_id=? AND status='ready' AND mime='application/pdf'`, [c.id]);
            if (!reports.length)
                throw new DiagnosticError('Add and verify the laboratory report before confirming that results have been reviewed.');
        }
        await db.query(`UPDATE diagnostic_cases SET status=?,clinical_summary=?,family_message=?,outcome=?,completed_at=?,version=version+1,updated_at=NOW(3) WHERE id=?`, [status, summary, message, outcome, status === 'completed' ? new Date() : null, c.id]);
        if(completion){
            await db.query('UPDATE diagnostic_cases SET completion_review_json=? WHERE id=?',[JSON.stringify({...completion,confirmedBy:actor.userId,confirmedAt:new Date().toISOString()}),c.id]);
            let financeId:string|null=null;
            if(c.clinician_country==='NG'&&c.remuneration==='paid'&&Number(c.fee_kobo)>0){
                const [existing]=await db.query<RowDataPacket[]>("SELECT id FROM diagnostic_finance WHERE case_id=? AND kind='consultation'",[c.id]);
                financeId=String(existing[0]?.id||randomUUID());
                if(!existing.length){
                    await db.query("INSERT INTO diagnostic_finance(id,case_id,kind,amount_kobo,description,evidence_reference,created_by,donor_allocation) VALUES(?,?,'consultation',?,?,?,?,?)",[financeId,c.id,c.fee_kobo,'Completed consultation — automatic payout request','Consultation completion record: '+c.reference,actor.userId,'']);
                    await audit(db,actor,'consultation.payout_requested',financeId,{caseId:c.id,amountKobo:Number(c.fee_kobo),automatic:true});
                }
            }
            for(const recipient of [actor.userId,null])await db.query("INSERT INTO diagnostic_notifications(id,event_key,kind,source_id,recipient_user_id,payload_json) VALUES(?,?,'consult_complete',?,?,?)",[randomUUID(),'completion:'+c.id+':'+(recipient||'admin'),c.id,recipient,JSON.stringify({financeId})]);
        }
        await audit(db, actor, 'clinical.' + status, c.id, { outcome });
        return { ok: true };
    });
}
export async function adminWorkspace(actor: Actor, caseId?: string, page = 1) {
    if (actor.role !== 'admin')
        throw new DiagnosticError('Forbidden', 403);
    if (caseId)
        return workspace(actor, caseId);
    const offset = (integer(page, 'page', 100000, 1) - 1) * 30;
    return transaction(async (db) => {
        const query = async (sql: string, args: unknown[] = []) => (await db.query<RowDataPacket[]>(sql, args))[0];
        const cases = await query(`SELECT c.id,c.reference,c.patient_name,c.state,c.status,c.remuneration,c.accepted_at,c.created_at,d.full_name clinician_name,(SELECT COUNT(*) FROM diagnostic_requests r WHERE r.case_id=c.id AND r.status='open') awaiting_information,(SELECT COUNT(*) FROM diagnostic_requests r WHERE r.case_id=c.id AND r.status='responded') responses_to_review FROM diagnostic_cases c LEFT JOIN diagnostic_clinicians d ON d.id=c.clinician_id ORDER BY c.created_at DESC LIMIT 30 OFFSET ?`, [offset]);
        const clinicians = await query(`SELECT id,full_name,registration_number,specialty,workplace,state,phone,availability,default_remuneration,status,verified_until,verification_reference,country_code,registration_authority,verification_url,licence_expiry,nigeria_assessment_approved,credential_required,mdcn_checked_at FROM diagnostic_clinicians ORDER BY created_at DESC LIMIT 100`);
        const [notificationStats] = await query(`SELECT SUM(status='pending') pending,SUM(status='sent') sent FROM diagnostic_notifications`);
        const publicReports = await query(`SELECT p.id,p.email_confirmed_at,i.email FROM diagnostic_public_reports p JOIN account_identity i ON i.id=p.user_id WHERE p.case_id IS NULL ORDER BY p.created_at DESC LIMIT 100`);
        const publicApplications = await query(`SELECT p.id,p.profile_json,p.created_at,i.email FROM diagnostic_public_applications p JOIN account_identity i ON i.id=p.user_id WHERE p.claimed_at IS NULL ORDER BY p.created_at DESC LIMIT 100`);
        const finance = await query(`SELECT f.*,c.reference,b.bank_name,b.account_name,b.last_four,b.verified_at bank_verified_at,p.id payout_id,p.status payout_status,p.reference payout_reference,p.last_error payout_error FROM diagnostic_finance f JOIN diagnostic_cases c ON c.id=f.case_id LEFT JOIN diagnostic_bank_profiles b ON b.clinician_id=c.clinician_id LEFT JOIN diagnostic_payouts p ON p.finance_id=f.id ORDER BY f.created_at DESC LIMIT 100`);
        const history = await query(`SELECT id,actor_id,actor_role,action,subject_id,details_json,event_hash,previous_hash,created_at FROM diagnostic_audit ORDER BY id DESC LIMIT 100`);
        const [counts] = await query(`SELECT COUNT(*) total,SUM(status='completed') completed,SUM(outcome='sma_confirmed') confirmed FROM diagnostic_cases`);
        const [totals] = await query(`SELECT COALESCE(SUM(IF(status='paid',amount_kobo,0)),0) paid_kobo,COALESCE(SUM(IF(status='approved',amount_kobo,0)),0) committed_kobo FROM diagnostic_finance`);
        const [s] = await query(`SELECT * FROM diagnostic_settings WHERE id=1`);
        await audit(db, actor, 'programme.workspace_viewed', 'programme', { page });
        return { paystackMode:paystackMode(), cases, clinicians, notificationStats, publicReports, publicApplications: publicApplications.map(p => ({id:p.id,email:p.email,...JSON.parse(p.profile_json)})), finance, history, counts, totals, settings: { ...s, storageConfigured: storageConfigured() }, page };
    });
}
export async function adminAction(actor: Actor, raw: unknown) {
    if (actor.role !== 'admin')
        throw new DiagnosticError('Forbidden', 403);
    const v = object(raw), action = text(v.action, 'action', 40);
    if (action === 'settings' && v.intakeOpen === true) {
        if (v.readinessConfirmed !== true)
            throw new DiagnosticError('Confirm report-review, consent and privacy readiness first.');
        await verifyStorage();
    }
    return transaction(async (db) => {
        if (action === 'settings') {
            const fee = moneyKobo(v.feeNaira);
            const ref = text(v.readinessReference ?? '', 'readiness reference', 500, v.intakeOpen === true ? 20 : 0);
            const reminderDays=integer(Number(v.reminderDays ?? 7),'reminder interval',30,0), reminderLimit=integer(Number(v.reminderLimit ?? 2),'reminder limit',5,0);
            await db.query('UPDATE diagnostic_settings SET request_reminder_days=?,request_reminder_limit=? WHERE id=1',[reminderDays,reminderLimit]);
            await db.query(`UPDATE diagnostic_settings SET consultation_fee_kobo=?,intake_open=?,readiness_reference=?,updated_at=NOW(3) WHERE id=1`, [fee, v.intakeOpen === true, ref]);
            await audit(db, actor, 'settings.changed', 'programme', { reminderDays, reminderLimit, feeKobo: fee, intakeOpen: v.intakeOpen === true, readinessReference: ref });
            return { ok: true };
        }
        if (action === 'verify_clinician') {
            const cid = id(v.clinicianId), status = choice(v.status, ['approved', 'suspended', 'declined'], 'verification status'), ref = text(v.reference, 'verification evidence', 500, 15);
            const until = status === 'approved' ? text(v.verifiedUntil, 'verification expiry', 10) : null;
            if (until && (!/^20\d{2}-\d{2}-\d{2}$/.test(until) || !Number.isFinite(Date.parse(until)) || new Date(until).getTime() <= Date.now() || new Date(until).getTime() > Date.now() + 367 * 86400000))
                throw new DiagnosticError('Set a valid future verification review date within one year.');
            const [c] = await db.query<RowDataPacket[]>(`SELECT * FROM diagnostic_clinicians WHERE id=?`, [cid]);
            if (!c.length)
                throw new DiagnosticError('Application not found.', 404);
            const [evidence]=await db.query<RowDataPacket[]>('SELECT id FROM diagnostic_clinician_credentials WHERE clinician_id=?',[cid]);
            if(status==='approved'&&c[0].credential_required&&!c[0].verification_url&&!evidence.length)throw new DiagnosticError('The clinician must provide current practice evidence before approval.');
            if(status==='approved'&&c[0].licence_expiry&&(!until||new Date(until).getTime()>new Date(c[0].licence_expiry).getTime()))throw new DiagnosticError('Verification cannot extend beyond the licence expiry.');
            const nigeriaApproved=status==='approved'&&(c[0].country_code==='NG'||v.nigeriaAssessmentApproved===true);
            if(status==='approved'&&c[0].country_code==='NG'&&v.mdcnConfirmed!==true)throw new DiagnosticError('Confirm the MDCN registration and current practising status check before approving this Nigerian clinician.');
            if(status==='approved'&&c[0].country_code==='NG')await db.query('UPDATE diagnostic_clinicians SET mdcn_checked_at=NOW(3) WHERE id=?',[cid]);
            await db.query(`UPDATE diagnostic_clinicians SET status=?,verification_reference=?,verified_until=?,verified_by=?,nigeria_assessment_approved=? WHERE id=?`, [status, ref, until, actor.userId,nigeriaApproved,cid]);
            if(c[0].status!==status||Boolean(c[0].nigeria_assessment_approved)!==Boolean(nigeriaApproved))
                await queueClinicianEmail(db,'doctor_decision',cid,c[0].user_id,{status,nigeriaAssessmentApproved:nigeriaApproved,international:c[0].country_code!=='NG'},randomUUID());
            await audit(db, actor, 'clinician.' + status, cid, { reference: ref, verifiedUntil: until, nigeriaAssessmentApproved:nigeriaApproved,countryCode:c[0].country_code,mdcnConfirmed:c[0].country_code==='NG'&&v.mdcnConfirmed===true });
            return { ok: true };
        }
        if (action === 'approve_expense' || action === 'record_payment') {
            const fid = id(v.financeId);
            const [r] = await db.query<RowDataPacket[]>(`SELECT * FROM diagnostic_finance WHERE id=? FOR UPDATE`, [fid]);
            const f = r[0];
            if (!f)
                throw new DiagnosticError('Expense not found.', 404);
            if (action === 'approve_expense') {
                if (f.status !== 'proposed' || f.created_by === actor.userId)
                    throw new DiagnosticError('Another administrator must approve this expense.', 409);
                const allocation=text(v.donorAllocation??f.donor_allocation,'funding allocation',180,3);
                await db.query(`UPDATE diagnostic_finance SET status='approved',approved_by=?,donor_allocation=? WHERE id=?`, [actor.userId,allocation,fid]);
            }
            else {
                if (f.status !== 'approved')
                    throw new DiagnosticError('Only an independently approved expense can be recorded as paid.', 409);
                const [transfers]=await db.query<RowDataPacket[]>('SELECT id FROM diagnostic_payouts WHERE finance_id=?',[fid]);
                if(transfers.length)throw new DiagnosticError('A Paystack payout already exists. Reconcile that transfer instead of recording a separate payment.',409);
                const reference = text(v.paymentReference, 'external payment reference', 180, 5);
                await db.query(`UPDATE diagnostic_finance SET status='paid',paid_reference=?,paid_by=? WHERE id=?`, [reference, actor.userId, fid]);
            }
            await audit(db, actor, action, fid, { caseId: f.case_id, amountKobo: f.amount_kobo, ...(action === 'record_payment' ? { paymentReference: v.paymentReference } : {}) });
            return { ok: true };
        }
        const c = await caseAccess(actor, id(v.caseId), db);
        if (action === 'review_attachment') {
            const fid = id(v.fileId), ref = text(v.reference, 'file review evidence', 500, 10);
            const [a] = await db.query<RowDataPacket[]>(`SELECT id FROM diagnostic_attachments WHERE id=? AND case_id=? AND status='quarantined' AND provider_id IS NOT NULL`, [fid, c.id]);
            if (!a.length)
                throw new DiagnosticError('Upload is not ready for review.', 409);
            await db.query(`UPDATE diagnostic_attachments SET status='ready' WHERE id=?`, [fid]);
            await audit(db, actor, 'attachment.reviewed', c.id, { fileId: fid, reference: ref });
            return { ok: true };
        }
        if (action === 'expense') {
            if (c.status === 'withdrawn')
                throw new DiagnosticError('Review the withdrawn case before creating costs.', 409);
            const kind = choice(v.kind, ['consultation', 'laboratory', 'transport', 'other'], 'expense type'), amount = moneyKobo(v.amountNaira), description = text(v.description, 'description', 500, 10), evidence = text(v.evidenceReference, 'evidence reference', 500, 10), allocation = text(v.donorAllocation, 'funding allocation', 180, 3);
            if (kind === 'consultation') {
                if (c.clinician_country!=='NG'||c.remuneration === 'donated') throw new DiagnosticError('This clinician donated the consultation. No consultation payment is due.',409);
                if (c.status !== 'completed' || !c.completed_at || amount !== Number(c.fee_kobo))
                    throw new DiagnosticError('Consultation payment must match the agreed fee and completed work.', 409);
                const [f] = await db.query<RowDataPacket[]>(`SELECT id FROM diagnostic_finance WHERE case_id=? AND kind='consultation'`, [c.id]);
                if (f.length)
                    throw new DiagnosticError('This consultation already has an expense record.', 409);
            }
            const fid = randomUUID();
            await db.query(`INSERT INTO diagnostic_finance(id,case_id,kind,amount_kobo,description,evidence_reference,created_by,donor_allocation) VALUES(?,?,?,?,?,?,?,?)`, [fid, c.id, kind, amount, description, evidence, actor.userId, allocation]);
            await audit(db, actor, 'expense.proposed', fid, { caseId: c.id, kind, amountKobo: amount, allocation });
            return { ok: true };
        }
        integer(v.version, 'case version', 2147483647, 1);
        if (v.version !== c.version)
            throw new DiagnosticError('This case changed. Reload before continuing.', 409);
        if (action === 'assign') {
            if (c.status !== 'reported' || c.clinician_id)
                throw new DiagnosticError('This case already has an assignment. Reassignment needs a separate case review.', 409);
            const cid = id(v.clinicianId);
            const [d] = await db.query<RowDataPacket[]>(`SELECT * FROM diagnostic_clinicians WHERE id=?`, [cid]);
            if (!isVerified(d[0]) || !d[0].nigeria_assessment_approved || d[0].user_id === c.user_id)
                throw new DiagnosticError('Choose a verified, independent clinician.');
            const [s] = await db.query<RowDataPacket[]>(`SELECT consultation_fee_kobo FROM diagnostic_settings WHERE id=1`);
            if (!s[0]?.consultation_fee_kobo)
                throw new DiagnosticError('Set the programme consultation fee first.', 409);
            const remuneration = d[0].country_code!=='NG'||d[0].default_remuneration === 'donated' ? 'donated' : 'paid';
            const offeredFee = d[0].country_code==='NG'?Number(s[0].consultation_fee_kobo):0, agreedFee = remuneration === 'donated' ? 0 : offeredFee;
            await db.query(`UPDATE diagnostic_cases SET clinician_id=?,fee_kobo=?,offered_fee_kobo=?,remuneration=?,fee_scope=?,status='assigned',version=version+1,updated_at=NOW(3) WHERE id=?`, [cid,agreedFee,offeredFee,remuneration,CONSULTATION_SCOPE,c.id]);
            await queueClinicianEmail(db,'doctor_assignment',c.id,d[0].user_id,{caseId:c.id,international:d[0].country_code!=='NG'});
            await audit(db, actor, 'case.assigned', c.id, { clinicianId: cid, feeKobo: agreedFee, offeredFeeKobo:offeredFee, remuneration, scope: CONSULTATION_SCOPE });
            return { ok: true };
        }
        if (action === 'arrange_testing') {
            assertTransition(c.status, 'testing_arranged', 'admin');
            const ref = text(v.reference, 'collection and laboratory arrangement', 500, 15);
            await db.query(`UPDATE diagnostic_cases SET status='testing_arranged',version=version+1,updated_at=NOW(3) WHERE id=?`, [c.id]);
            await audit(db, actor, 'testing.arranged', c.id, { reference: ref });
            return { ok: true };
        }
        throw new DiagnosticError('Unknown action.');
    });
}
