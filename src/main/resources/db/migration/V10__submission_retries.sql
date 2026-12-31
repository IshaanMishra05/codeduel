-- Pre-upgrade ranked attempts have no stored source to fingerprint.
ALTER TABLE duel_attempts ADD COLUMN payload_hash text;

CREATE TABLE practice_attempts (
    request_id uuid PRIMARY KEY,
    user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    problem_id bigint NOT NULL REFERENCES problems(id) ON DELETE CASCADE,
    payload_hash text NOT NULL,
    verdict varchar(20) NOT NULL DEFAULT 'PENDING',
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX practice_attempts_expiry ON practice_attempts(created_at);
