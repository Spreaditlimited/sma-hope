-- Apply after 014. No historical transfers or bank profiles are created.
ALTER TABLE diagnostic_clinicians ADD mdcn_checked_at datetime(3) DEFAULT NULL;
CREATE TABLE diagnostic_bank_profiles (
 clinician_id char(36) PRIMARY KEY,
 account_cipher text NOT NULL,
 bank_code varchar(12) NOT NULL,
 bank_name varchar(180) NOT NULL,
 account_name varchar(180) NOT NULL,
 last_four char(4) NOT NULL,
 recipient_code varchar(100) NOT NULL,
 fingerprint char(64) NOT NULL,
 version int unsigned NOT NULL DEFAULT 1,
 verified_at datetime(3) NOT NULL,
 FOREIGN KEY(clinician_id) REFERENCES diagnostic_clinicians(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
CREATE TABLE diagnostic_bank_challenges (
 clinician_id char(36) PRIMARY KEY,
 nonce char(36) NOT NULL,
 code_hash char(64) NOT NULL,
 bank_cipher text NOT NULL,
 profile_version int unsigned NOT NULL,
 status varchar(12) NOT NULL,
 attempts int unsigned NOT NULL DEFAULT 0,
 issued_at datetime(3) NOT NULL,
 expires_at datetime(3) NOT NULL,
 window_at datetime(3) NOT NULL,
 sends int unsigned NOT NULL,
 FOREIGN KEY(clinician_id) REFERENCES diagnostic_clinicians(id),
 CONSTRAINT bank_challenge_state CHECK(status IN ('pending','confirming','used','invalid'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
CREATE TABLE diagnostic_payouts (
 id char(36) PRIMARY KEY,
 finance_id char(36) NOT NULL UNIQUE,
 clinician_id char(36) NOT NULL,
 amount_kobo bigint unsigned NOT NULL,
 reference varchar(100) NOT NULL UNIQUE,
 recipient_code varchar(100) NOT NULL,
 bank_fingerprint char(64) NOT NULL,
 bank_version int unsigned NOT NULL,
 bank_name varchar(180) NOT NULL,
 account_name varchar(180) NOT NULL,
 last_four char(4) NOT NULL,
 status varchar(20) NOT NULL DEFAULT 'submitting',
 transfer_code varchar(100) DEFAULT NULL,
 provider_state varchar(30) DEFAULT NULL,
 initiated_by varchar(36) NOT NULL,
 last_error varchar(180) DEFAULT NULL,
 paid_at datetime(3) DEFAULT NULL,
 created_at datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 updated_at datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 FOREIGN KEY(finance_id) REFERENCES diagnostic_finance(id),
 FOREIGN KEY(clinician_id) REFERENCES diagnostic_clinicians(id),
 CONSTRAINT diagnostic_payout_state CHECK(status IN ('submitting','processing','otp_required','needs_review','paid','failed','reversed'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

ALTER TABLE diagnostic_notifications DROP CHECK diagnostic_notification_kind,
 ADD CONSTRAINT diagnostic_notification_kind CHECK(kind IN ('report','clinician','doctor_receipt','doctor_decision','doctor_assignment','case_request','case_response','bank_changed','payout_update'));
