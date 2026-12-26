ALTER TABLE problems ADD COLUMN ranked_generator varchar(32);
-- Only opt in unmodified public starter suites. Preserve previously authored admin suites.
UPDATE problems p SET ranked_generator=p.title
FROM (VALUES
  ('Signal Streak','526cd0dc0696c8880ff105202fb9f244'),
  ('Bracket Relay','5101a1c54e8b0fb80e43c69154f0a4d2'),
  ('Repeat Window','7f9e07ee172e12607aa971644dbc6118'),
  ('Relay Hops','20ce99c3709ea9ceeb7ff3a7ce7388d9'),
  ('Cache Budget','04ccf7d6ca824a77ecd7b85e3842c431')
) known(title,fingerprint)
WHERE p.created_by IS NULL AND p.language='ANY' AND p.title=known.title
AND (SELECT md5(string_agg(c.input || chr(31) || c.expected,chr(30) ORDER BY c.id))
     FROM judge_cases c WHERE c.problem_id=p.id)=known.fingerprint;

-- Fixed bucket space caps storage even under a stream of new identifiers.
CREATE TABLE auth_limits (
 scope varchar(24) NOT NULL,
 bucket integer NOT NULL,
 window_start timestamptz NOT NULL,
 attempts integer NOT NULL,
 PRIMARY KEY(scope,bucket)
);
