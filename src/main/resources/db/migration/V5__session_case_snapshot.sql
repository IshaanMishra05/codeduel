CREATE TABLE session_cases (
 session_id bigint NOT NULL REFERENCES duel_sessions(id), case_number bigint NOT NULL,
 input text NOT NULL, expected text NOT NULL, PRIMARY KEY(session_id,case_number)
);
INSERT INTO session_cases SELECT d.id,c.id,c.input,c.expected FROM duel_sessions d
 JOIN judge_cases c ON c.problem_id=d.problem_id WHERE d.ranked AND d.phase <> 'CLOSED';
CREATE TABLE practice_limits (
 user_id bigint PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 window_start timestamptz NOT NULL, attempts integer NOT NULL
);
