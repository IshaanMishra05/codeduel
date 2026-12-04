CREATE TABLE IF NOT EXISTS users (
 id BIGSERIAL PRIMARY KEY, username VARCHAR(255) NOT NULL UNIQUE,
 email VARCHAR(255) NOT NULL UNIQUE, password VARCHAR(255) NOT NULL,
 elo_rating INTEGER, wins INTEGER, losses INTEGER, total_matches INTEGER,
 avatar_url VARCHAR(255), is_active BOOLEAN, role VARCHAR(255), created_at TIMESTAMP
);
CREATE TABLE IF NOT EXISTS problems (
 id BIGSERIAL PRIMARY KEY, title VARCHAR(255) NOT NULL, description TEXT NOT NULL,
 difficulty VARCHAR(255), language VARCHAR(255), created_by BIGINT REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS matches (
 id BIGSERIAL PRIMARY KEY, room_code VARCHAR(255), problem_id BIGINT REFERENCES problems(id),
 status VARCHAR(255), started_at TIMESTAMP, ended_at TIMESTAMP, winner_id BIGINT REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS match_players (
 id BIGSERIAL PRIMARY KEY, match_id BIGINT REFERENCES matches(id), user_id BIGINT REFERENCES users(id), is_ready BOOLEAN
);
CREATE TABLE IF NOT EXISTS submissions (
 id BIGSERIAL PRIMARY KEY, match_id BIGINT REFERENCES matches(id), user_id BIGINT REFERENCES users(id),
 code TEXT, language VARCHAR(255), status VARCHAR(255), tests_passed INTEGER, total_tests INTEGER,
 execution_ms BIGINT, submitted_at TIMESTAMP
);
CREATE TABLE IF NOT EXISTS test_cases (
 id BIGSERIAL PRIMARY KEY, problem_id BIGINT REFERENCES problems(id), input TEXT, expected_output TEXT, is_hidden BOOLEAN
);
