package com.codeduel.codeduel.controller;

import java.time.LocalDate;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/players")
public class ProfileController {
    private final JdbcClient db;
    public ProfileController(JdbcClient db) { this.db = db; }

    public record Player(long id,String username,int eloRating,int wins,int losses,int matchesPlayed) {}
    public record Day(LocalDate day,int sessions) {}
    public record Challenge(long id, String title, int attempts, int solves) {}
    public record Language(String name, int attempts) {}
    public record Profile(Player player, List<Day> activity, List<Challenge> challenges,
                          List<Language> languages) {}

    // Never identify an active problem or count infrastructure and late-arrival failures.
    private static final String SCORED_ATTEMPTS = """
            FROM duel_attempts a JOIN duel_sessions d ON d.id=a.session_id
            JOIN problems p ON p.id=d.problem_id
            WHERE a.user_id=? AND d.phase='CLOSED' AND d.ranked
            AND a.verdict IN ('ACCEPTED','WRONG_ANSWER','TIME_LIMIT','RUNTIME_ERROR','OUTPUT_LIMIT','COMPILE_ERROR')
            """;

    @GetMapping("/{id}")
    public Profile profile(@PathVariable long id) {
        Player player = db.sql("SELECT id,username,elo_rating,wins,losses,total_matches AS matches_played FROM users WHERE id=?")
            .param(id).query(Player.class).optional().orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        List<Day> activity = db.sql("""
            SELECT (paired_at AT TIME ZONE 'UTC')::date AS day,COUNT(*) AS sessions
            FROM duel_sessions WHERE (host_id=? OR guest_id=?) AND
            (paired_at AT TIME ZONE 'UTC')::date >= (now() AT TIME ZONE 'UTC')::date - 83
            GROUP BY day ORDER BY day
            """).param(id).param(id).query(Day.class).list();
        List<Challenge> challenges = db.sql("""
            SELECT p.id, p.title, COUNT(*) AS attempts,
                   COUNT(*) FILTER (WHERE a.verdict='ACCEPTED') AS solves
            """ + SCORED_ATTEMPTS + """
            GROUP BY p.id,p.title ORDER BY attempts DESC,p.id LIMIT 8
            """).param(id).query(Challenge.class).list();
        List<Language> languages = db.sql("""
            SELECT a.language AS name, COUNT(*) AS attempts
            """ + SCORED_ATTEMPTS + """
            AND a.language IS NOT NULL GROUP BY a.language ORDER BY attempts DESC,a.language
            """).param(id).query(Language.class).list();
        return new Profile(player,activity,challenges,languages);
    }
}
