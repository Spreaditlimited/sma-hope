-- Additive upgrade. Existing Nigerian profiles and accepted agreements are preserved.
ALTER TABLE diagnostic_clinicians
 ADD country_code char(2) NOT NULL DEFAULT 'NG',
 ADD registration_authority varchar(180) NOT NULL DEFAULT 'Medical and Dental Council of Nigeria (MDCN)',
 ADD verification_url varchar(500) NOT NULL DEFAULT '',
 ADD licence_expiry date DEFAULT NULL,
 ADD volunteer_consent boolean NOT NULL DEFAULT 0,
 ADD nigeria_assessment_approved boolean NOT NULL DEFAULT 1,
 ADD credential_required boolean NOT NULL DEFAULT 0,
 MODIFY state varchar(120) NOT NULL,
 ADD CONSTRAINT diagnostic_international_volunteer CHECK(country_code='NG' OR (default_remuneration='donated' AND volunteer_consent=1));
CREATE TABLE diagnostic_clinician_credentials (
 id char(36) PRIMARY KEY,
 clinician_id char(36) NOT NULL,
 name varchar(180) NOT NULL,
 mime varchar(80) NOT NULL,
 size_bytes int unsigned NOT NULL,
 provider_id varchar(180) NOT NULL,
 created_at datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 FOREIGN KEY(clinician_id) REFERENCES diagnostic_clinicians(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
