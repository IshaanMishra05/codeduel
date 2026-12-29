-- Frequent lobby and profile reads look up both sides of a duel.
CREATE INDEX duel_sessions_host ON duel_sessions (host_id);
CREATE INDEX duel_sessions_guest ON duel_sessions (guest_id) WHERE guest_id IS NOT NULL;
