INSERT IGNORE INTO learning_courses(slug,title,is_free,is_published) VALUES('recognising-sma-clinicians','Recognising SMA: Early Identification, Assessment and Referral',1,0);
CREATE TABLE IF NOT EXISTS clinician_learning_settings (
 id tinyint PRIMARY KEY, approved_revision varchar(64), approved_by varchar(36), approved_at datetime(3), review_reference varchar(500), updated_at datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
INSERT IGNORE INTO clinician_learning_settings(id) VALUES(1);
CREATE TABLE IF NOT EXISTS clinician_learning_reviewers (
 user_id varchar(36) PRIMARY KEY, active boolean NOT NULL DEFAULT true, granted_by varchar(36) NOT NULL, updated_at datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 FOREIGN KEY(user_id) REFERENCES account_identity(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
CREATE TABLE IF NOT EXISTS clinician_learning_reviews (
 user_id varchar(36) NOT NULL, lesson_slug varchar(120) NOT NULL, revision varchar(64) NOT NULL, decision enum('reviewed','changes_requested','approved') NOT NULL, notes text NOT NULL, updated_at datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 PRIMARY KEY(user_id,lesson_slug,revision), FOREIGN KEY(user_id) REFERENCES account_identity(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
CREATE TABLE IF NOT EXISTS clinician_learning_audit (
 id bigint unsigned AUTO_INCREMENT PRIMARY KEY, actor_id varchar(36) NOT NULL, actor_role enum('admin','clinician') NOT NULL, action varchar(80) NOT NULL, details_json json NOT NULL, created_at datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
