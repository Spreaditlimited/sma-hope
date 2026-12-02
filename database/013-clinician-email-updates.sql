-- Durable transactional clinician emails. No historical events are backfilled.
ALTER TABLE diagnostic_notifications
 ADD recipient_user_id varchar(36) DEFAULT NULL,
 ADD payload_json text DEFAULT NULL,
 DROP CHECK diagnostic_notification_kind,
 DROP CHECK diagnostic_notification_status,
 ADD CONSTRAINT diagnostic_notification_kind CHECK(kind IN ('report','clinician','doctor_receipt','doctor_decision','doctor_assignment')),
 ADD CONSTRAINT diagnostic_notification_status CHECK(status IN ('pending','sent','cancelled'));
