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
    public record Profile(Player player,List<Day> activity) {}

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
        return new Profile(player,activity);
    }
}
