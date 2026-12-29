-- Null preserves attempts made before language tracking was introduced.
ALTER TABLE duel_attempts ADD COLUMN language varchar(12)
    CHECK (language IN ('python', 'java', 'cpp'));
