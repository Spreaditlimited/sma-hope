-- Completion evidence is private. Historical cases are not re-closed or billed.
ALTER TABLE diagnostic_cases ADD completion_review_json text DEFAULT NULL;
ALTER TABLE diagnostic_notifications DROP CHECK diagnostic_notification_kind,
 ADD CONSTRAINT diagnostic_notification_kind CHECK(kind IN ('report','clinician','doctor_receipt','doctor_decision','doctor_assignment','case_request','case_response','bank_changed','payout_update','consult_complete'));
