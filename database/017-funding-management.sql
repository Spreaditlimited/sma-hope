-- Private funding workspace. Additive; apply to the isolated database for testing first.
CREATE TABLE IF NOT EXISTS funding_profile (
 id tinyint unsigned PRIMARY KEY,
 content json NOT NULL,
 revision int unsigned NOT NULL DEFAULT 0,
 updated_at datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
INSERT IGNORE INTO funding_profile(id,content,revision) VALUES(1,JSON_OBJECT(),0);
CREATE TABLE IF NOT EXISTS funding_records (
 id varchar(80) PRIMARY KEY,
 kind varchar(24) NOT NULL,
 name varchar(180) NOT NULL,
 content json NOT NULL,
 revision int unsigned NOT NULL,
 archived boolean NOT NULL DEFAULT false,
 created_at datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 updated_at datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
 INDEX funding_directory(kind,archived,updated_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
CREATE TABLE IF NOT EXISTS funding_versions (
 record_id varchar(80) NOT NULL,
 revision int unsigned NOT NULL,
 snapshot json NOT NULL,
 actor_id varchar(36) NOT NULL,
 created_at datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 PRIMARY KEY(record_id,revision)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
CREATE TABLE IF NOT EXISTS funding_activity (
 id varchar(36) PRIMARY KEY,
 record_id varchar(80) NOT NULL,
 action varchar(60) NOT NULL,
 detail json NOT NULL,
 actor_id varchar(36) NOT NULL,
 created_at datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 INDEX funding_activity_record(record_id,created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
CREATE TABLE IF NOT EXISTS funding_documents (
 id varchar(36) PRIMARY KEY,
 record_id varchar(80) NOT NULL,
 name varchar(180) NOT NULL,
 mime varchar(120) NOT NULL,
 size_bytes int unsigned NOT NULL,
 sha256 char(64) NOT NULL,
 file_data mediumblob NOT NULL,
 actor_id varchar(36) NOT NULL,
 created_at datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 INDEX funding_document_record(record_id),
 FOREIGN KEY(record_id) REFERENCES funding_records(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
CREATE TABLE IF NOT EXISTS funding_research_runs (
 id varchar(36) PRIMARY KEY,
 state varchar(24) NOT NULL,
 mode varchar(24) NOT NULL,
 scope json NOT NULL,
 profile_revision int unsigned NOT NULL,
 profile_snapshot json NOT NULL,
 response_id varchar(180) NULL,
 result json NULL,
 error_text varchar(1000) NULL,
 actor_id varchar(36) NOT NULL,
 created_at datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 updated_at datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
 INDEX funding_run_state(state,created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
