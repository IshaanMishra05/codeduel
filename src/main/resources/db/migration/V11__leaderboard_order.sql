CREATE INDEX users_leaderboard_order ON users (elo_rating DESC, id ASC)
    WHERE elo_rating IS NOT NULL;
