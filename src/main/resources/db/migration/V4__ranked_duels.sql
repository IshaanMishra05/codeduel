ALTER TABLE duel_sessions ADD COLUMN ranked boolean NOT NULL DEFAULT false,
 ADD COLUMN winner_id bigint REFERENCES users(id), ADD COLUMN rating_delta integer,
 ADD COLUMN finish_reason varchar(16);
CREATE TABLE judge_cases (
 id bigserial PRIMARY KEY, problem_id bigint NOT NULL REFERENCES problems(id) ON DELETE CASCADE,
 input text NOT NULL, expected text NOT NULL
);
CREATE INDEX judge_cases_problem ON judge_cases(problem_id);
CREATE TABLE duel_attempts (
 request_id uuid PRIMARY KEY, session_id bigint NOT NULL REFERENCES duel_sessions(id),
 user_id bigint NOT NULL REFERENCES users(id), verdict varchar(20) NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX duel_attempts_player ON duel_attempts(user_id,created_at);
INSERT INTO judge_cases(problem_id,input,expected)
SELECT p.id,c.input,c.expected FROM problems p JOIN (VALUES
 ('Signal Streak',E'6\n2 3 5 1 4 4\n','3'),('Signal Streak',E'1\n42\n','1'),('Signal Streak',E'5\n5 4 3 2 1\n','1'),('Signal Streak',E'7\n4 1 1 2 3 4 5\n','5'),
 ('Bracket Relay',E'[()]\n','VALID'),('Bracket Relay',E'([)]\n','INVALID'),('Bracket Relay',E']\n','INVALID'),('Bracket Relay',E'([])[]\n','VALID'),('Bracket Relay',E'((\n','INVALID'),
 ('Repeat Window',E'\n','0'),('Repeat Window',E'abcade\n','5'),('Repeat Window',E'aaaa\n','1'),('Repeat Window',E'abba\n','2'),
 ('Relay Hops',E'4 3 0 3\n0 1\n1 2\n2 3\n','3'),('Relay Hops',E'3 1 0 2\n0 1\n','-1'),('Relay Hops',E'2 0 1 1\n','0'),('Relay Hops',E'3 3 0 2\n1 0\n2 1\n2 0\n','1'),
 ('Cache Budget',E'9 3\n3 4 5\n','9'),('Cache Budget',E'10 1\n3\n','3'),('Cache Budget',E'3 2\n4 5\n','0'),('Cache Budget',E'11 4\n7 6 5 5\n','11')
) c(title,input,expected) ON p.title=c.title AND p.created_by IS NULL AND p.language='ANY';
UPDATE problems SET description=description || E'\nInput: first line n m source target; next m lines each contain two station IDs.'
 WHERE title='Relay Hops' AND id IN (SELECT problem_id FROM judge_cases);
UPDATE problems SET description=description || E'\nInput: first line B n; second line contains n item sizes.'
 WHERE title='Cache Budget' AND id IN (SELECT problem_id FROM judge_cases);
-- Preserve authored suites from the previous test-case API when they fit the worker contract.
INSERT INTO judge_cases(problem_id,input,expected)
SELECT t.problem_id,t.input,t.expected_output FROM test_cases t
WHERE t.problem_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM judge_cases j WHERE j.problem_id=t.problem_id)
AND t.problem_id IN (SELECT problem_id FROM test_cases GROUP BY problem_id HAVING count(*) BETWEEN 1 AND 12
 AND count(input)=count(*) AND count(expected_output)=count(*) AND max(length(input))<=4000 AND max(length(expected_output))<=4000);
