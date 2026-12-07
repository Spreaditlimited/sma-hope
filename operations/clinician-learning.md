# Clinician learning — private review release

Owner authorised Cloudflare upload and private deployment on 7 December 2026. Clinical review has not yet been completed. Do not enable general clinician enrolment until the clinical sign-off controls have been satisfied and the owner authorises opening access. No reviewer email, notice or invitation is sent by this implementation.

## Entry points

- Admin management: `/admin/learning/clinicians`.
- Admin full preview: `/admin/learning/clinicians/preview`.
- Authorised clinician review and later learning: `/account/clinician/learning`.
- An authorised review entry appears in the clinician dashboard. Ordinary clinicians cannot retrieve the private course, videos, transcripts or question payloads.

The existing account authentication, workspace shells, typography, theme tokens, content width, selectors, player, radio controls and quiz layout are reused. The family course remains on its existing routes and course slug.

## Content and review

Six modules contain 25 checked landscape videos, exact transcripts, English captions and primary references. Each module has five questions; four correct answers pass its check. All practice attempts in private review, including admin preview, are excluded from enrolment, lesson progress and completion records.

An administrator can grant/revoke review access to individual clinician-network accounts with confirmed email addresses. A grant does not approve a clinician for patient work. Reviewers save a decision and timestamped notes per lesson; administrators can read the notes and filter by reviewer. No clinician is assigned review access automatically.

The course revision is derived from the videos’ source hashes, captions, transcripts, references and module questions. Changing any of these invalidates earlier sign-off for release. Previous review decisions remain in their recorded revision. Requested corrections invalidate sign-off and restore private access. Review decisions and access/release changes are audited transactionally.

General availability requires all 25 lessons to have current approval from active reviewers whose professional verification is current, no unresolved correction requests, all protected video assets ready, and an administrator’s recorded sign-off reference. Making the course available is a separate explicit admin action. The initial migration inserts the course as unpublished and assigns no reviewers.

## Playback and participation

Cloudflare Stream requires signed URLs and restricts embedding to SMA Hope and the explicit local test origins. All 25 captions are uploaded separately. Video tokens last at most five minutes. Revocation blocks new tokens immediately; a previously issued token may last until expiry.

After general release, registered clinicians with confirmed accounts can enrol without payment. Saved positions are resume points, not verified viewing time. Study marks are self-reported; module checks and course completion are separate. A completion means all six current module checks have been passed. No accreditation, clinical competence assessment or practising qualification is claimed. Admin enrolment/completion totals cover the full cohort; the private learner directory is paginated.

No patient records, bank details, testing requests or clinical assignments are imported into learning records. No changes are made to clinician consultation fees or payout eligibility. Existing family-course reminder emails do not target this new course.

## Release and verification

Migration: `database/019-clinician-learning.sql`, applied only after the existing encrypted production backup. It creates isolated review/settings/audit tables and adds an unpublished course row. Existing learning/account/clinical records are preserved.

Checks: unit suite, TypeScript, ESLint, production build, isolated SQL/API integration and desktop/mobile light/dark browser inspection. Integration uses only `localhost:3061` and `127.0.0.1:33327/smahope_test`. Its synthetic identities and review decisions must never be imported into production. Live Cloudflare tests confirmed short-lived signed manifests for all 25 videos and denial of unsigned playback. Caption-track readiness is checked separately.

Website deployment follows the existing Git integration. Commit only this feature’s intended files; preserve unrelated local authentication work and keep credentials, test cookies, private exports and source MP4s outside Git.
