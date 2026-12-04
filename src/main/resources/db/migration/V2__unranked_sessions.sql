CREATE TABLE IF NOT EXISTS duel_sessions (
 id BIGSERIAL PRIMARY KEY,
 host_id BIGINT NOT NULL REFERENCES users(id),
 guest_id BIGINT REFERENCES users(id),
 problem_id BIGINT NOT NULL REFERENCES problems(id),
 phase VARCHAR(12) NOT NULL CHECK (phase IN ('WAITING','ACTIVE','CLOSED')),
 queued_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
 paired_at TIMESTAMPTZ,
 ended_at TIMESTAMPTZ,
 CHECK(host_id <> guest_id)
);
CREATE INDEX IF NOT EXISTS duel_open ON duel_sessions(phase, queued_at) WHERE phase <> 'CLOSED';
