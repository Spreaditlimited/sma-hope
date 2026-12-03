-- Private, auditable information requests. No historical messages are sent.
CREATE TABLE diagnostic_requests (
 id char(36) PRIMARY KEY,
 case_id char(36) NOT NULL,
 created_by varchar(36) NOT NULL,
 message text NOT NULL,
 questions_json text NOT NULL,
 status varchar(12) NOT NULL DEFAULT 'draft',
 version int unsigned NOT NULL DEFAULT 1,
 sent_at datetime(3) DEFAULT NULL,
 resolved_at datetime(3) DEFAULT NULL,
 last_reminded_at datetime(3) DEFAULT NULL,
 reminder_count int unsigned NOT NULL DEFAULT 0,
 created_at datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 updated_at datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 INDEX request_case(case_id,created_at),
 CONSTRAINT request_case_fk FOREIGN KEY(case_id) REFERENCES diagnostic_cases(id),
 CONSTRAINT request_state CHECK(status IN ('draft','open','responded','resolved','cancelled'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
CREATE TABLE diagnostic_responses (
 id char(36) PRIMARY KEY,
 request_id char(36) NOT NULL,
 user_id varchar(36) NOT NULL,
 answers_json mediumtext NOT NULL,
 submitted_at datetime(3) DEFAULT NULL,
 version int unsigned NOT NULL DEFAULT 1,
 created_at datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 updated_at datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 UNIQUE KEY response_per_request(request_id,user_id),
 CONSTRAINT response_request_fk FOREIGN KEY(request_id) REFERENCES diagnostic_requests(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
ALTER TABLE diagnostic_notifications
 DROP CHECK diagnostic_notification_kind,
 ADD CONSTRAINT diagnostic_notification_kind CHECK(kind IN ('report','clinician','doctor_receipt','doctor_decision','doctor_assignment','case_request','case_response'));

ALTER TABLE diagnostic_settings
 ADD request_reminder_days int unsigned NOT NULL DEFAULT 7,
 ADD request_reminder_limit int unsigned NOT NULL DEFAULT 2;
