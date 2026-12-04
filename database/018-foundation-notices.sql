-- Private foundation notices and durable, per-recipient email delivery.
CREATE TABLE IF NOT EXISTS foundation_notices (
 id varchar(36) PRIMARY KEY,
 actor_id varchar(36) NOT NULL,
 request_key varchar(36) NOT NULL,
 payload_hash char(64) NOT NULL,
 title varchar(160) NOT NULL,
 body text NOT NULL,
 audience varchar(20) NOT NULL,
 recipient_count int unsigned NOT NULL,
 created_at datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 UNIQUE KEY notice_request(actor_id,request_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
CREATE TABLE IF NOT EXISTS foundation_notice_recipients (
 notice_id varchar(36) NOT NULL,
 user_id varchar(36) NOT NULL,
 read_at datetime(3) NULL,
 email_status varchar(16) NOT NULL DEFAULT 'queued',
 attempts int unsigned NOT NULL DEFAULT 0,
 sent_at datetime(3) NULL,
 last_error varchar(160) NULL,
 next_attempt_at datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 lock_token varchar(36) NULL,
 locked_until datetime(3) NULL,
 PRIMARY KEY(notice_id,user_id),
 INDEX notice_inbox(user_id,read_at,notice_id),
 INDEX notice_delivery(email_status,next_attempt_at),
 FOREIGN KEY(notice_id) REFERENCES foundation_notices(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
CREATE TABLE IF NOT EXISTS foundation_notice_activity (
 id varchar(36) PRIMARY KEY,
 notice_id varchar(36) NOT NULL,
 actor_id varchar(36) NOT NULL,
 action varchar(32) NOT NULL,
 created_at datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 INDEX notice_activity(notice_id,created_at),
 FOREIGN KEY(notice_id) REFERENCES foundation_notices(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
