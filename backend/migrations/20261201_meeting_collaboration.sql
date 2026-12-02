-- Faz 6: mevcut kayıtları koruyan ek tablolar.
BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS meeting_participants (
	id SERIAL NOT NULL, 
	meeting_id INTEGER NOT NULL, 
	user_id INTEGER NOT NULL, 
	invited_by INTEGER NOT NULL, 
	response VARCHAR NOT NULL, 
	created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL, 
	responded_at TIMESTAMP WITHOUT TIME ZONE, 
	PRIMARY KEY (id), 
	CONSTRAINT uq_meeting_participant UNIQUE (meeting_id, user_id), 
	CONSTRAINT ck_meeting_participant_response CHECK (response IN ('pending', 'accepted', 'declined')), 
	FOREIGN KEY(meeting_id) REFERENCES meetings (id), 
	FOREIGN KEY(user_id) REFERENCES users (id), 
	FOREIGN KEY(invited_by) REFERENCES users (id)
);

CREATE INDEX IF NOT EXISTS ix_meeting_participants_meeting_id ON meeting_participants (meeting_id);

CREATE TABLE IF NOT EXISTS meeting_decisions (
	id SERIAL NOT NULL, 
	meeting_id INTEGER NOT NULL, 
	content TEXT NOT NULL, 
	created_by INTEGER NOT NULL, 
	created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL, 
	task_id INTEGER, 
	PRIMARY KEY (id), 
	CONSTRAINT uq_meeting_decision_task UNIQUE (task_id), 
	FOREIGN KEY(meeting_id) REFERENCES meetings (id), 
	FOREIGN KEY(created_by) REFERENCES users (id), 
	FOREIGN KEY(task_id) REFERENCES tasks (id)
);

CREATE INDEX IF NOT EXISTS ix_meeting_decisions_meeting_id ON meeting_decisions (meeting_id);

COMMIT;
