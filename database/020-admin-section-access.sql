-- Existing full administrators retain access; new restricted accounts are explicit.
ALTER TABLE admin_users
 ADD COLUMN access_mode enum('all','selected') NOT NULL DEFAULT 'all',
 ADD COLUMN sections_json json NULL,
 ADD COLUMN access_revision int unsigned NOT NULL DEFAULT 1,
 ADD COLUMN setup_status enum('existing','pending','sent','failed') NOT NULL DEFAULT 'existing',
 ADD COLUMN setup_sent_at datetime(3) NULL;
CREATE TABLE admin_access_control (id tinyint PRIMARY KEY) ENGINE=InnoDB;
INSERT INTO admin_access_control(id) VALUES(1);
CREATE TABLE admin_access_audit (
 id bigint unsigned AUTO_INCREMENT PRIMARY KEY,
 actor_id varchar(36) NOT NULL, target_id varchar(36) NOT NULL,
 action varchar(40) NOT NULL, before_json json NULL, after_json json NULL,
 created_at datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
