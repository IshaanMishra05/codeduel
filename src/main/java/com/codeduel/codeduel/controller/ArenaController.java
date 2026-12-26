package com.codeduel.codeduel.controller;

import com.codeduel.codeduel.service.RankedJudge;
import com.codeduel.codeduel.service.RankedCases;
import java.security.Principal;
import java.time.OffsetDateTime;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/arena")
@Transactional
public class ArenaController {
  private final JdbcClient db;
  private final RankedJudge judge;

  public ArenaController(JdbcClient db, RankedJudge judge) {
    this.db = db;
    this.judge = judge;
  }

  public record Session(
      long id,
      long problemId,
      String phase,
      String host,
      String guest,
      OffsetDateTime queuedAt,
      OffsetDateTime pairedAt,
      OffsetDateTime endedAt,
      boolean ranked,
      String winner,
      Integer ratingDelta,
      String finishReason) {}

  // One transaction-scoped matchmaking lock serializes membership changes across instances.
  private void lock() {
    db.sql("SELECT pg_advisory_xact_lock(72460811)").query((rs, n) -> true).single();
    db.sql(
            """
            UPDATE duel_sessions SET phase='CLOSED', ended_at=now()
            WHERE (phase='WAITING' AND queued_at < now()-interval '5 minutes')
               OR (phase='ACTIVE' AND paired_at < now()-interval '1 hour')
            """)
        .update();
  }

  private List<Session> sessions(String name) {
    return db.sql(
            """
SELECT d.id,problem_id,phase,h.username AS host,g.username AS guest,queued_at,paired_at,ended_at,ranked,w.username AS winner,rating_delta,finish_reason
FROM duel_sessions d JOIN users h ON d.host_id=h.id LEFT JOIN users g ON d.guest_id=g.id
LEFT JOIN users w ON d.winner_id=w.id
WHERE h.username=:name OR g.username=:name ORDER BY d.id DESC LIMIT 10
""")
        .param("name", name)
        .query(Session.class)
        .list();
  }

  @GetMapping
  public List<Session> history(Principal actor) {
    lock();
    return sessions(actor.getName());
  }

  public Session enter(Principal actor) {
    return enter(actor, false);
  }

  @PostMapping
  public Session enter(Principal actor, @RequestParam(defaultValue = "false") boolean ranked) {
    lock();
    String name = actor.getName();
    var previous = sessions(name);
    if (!previous.isEmpty() && !previous.getFirst().phase().equals("CLOSED"))
      return previous.getFirst();
    if (ranked && judge.languages().isEmpty())
      throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Judge unavailable");
    long user =
        db.sql("SELECT id FROM users WHERE username=?").param(name).query(Long.class).single();
    int joined =
        db.sql(
                """
UPDATE duel_sessions SET guest_id=?,phase='ACTIVE',paired_at=now() WHERE id=(
    SELECT id FROM duel_sessions WHERE phase='WAITING' AND ranked=? ORDER BY queued_at,id LIMIT 1)
""")
            .param(user)
            .param(ranked)
            .update();
    if (joined == 0) {
      int created =
          db.sql(
                  """
                  INSERT INTO duel_sessions(host_id,problem_id,phase,ranked)
                  SELECT ?,id,'WAITING',? FROM problems p WHERE NOT ? OR EXISTS
                  (SELECT 1 FROM judge_cases c WHERE c.problem_id=p.id) ORDER BY random() LIMIT 1
                  """)
              .param(user)
              .param(ranked)
              .param(ranked)
              .update();
      if (ranked && created == 1) {
        var session = sessions(name).getFirst();
        String generator = db.sql("SELECT COALESCE(ranked_generator,'') FROM problems WHERE id=? FOR SHARE")
            .param(session.problemId()).query(String.class).single();
        int snapshots = 0;
        if (!generator.isEmpty()) {
          for (var test : RankedCases.generate(generator)) {
            db.sql("INSERT INTO session_cases(session_id,case_number,input,expected) VALUES(?,?,?,?)")
                .param(session.id()).param(++snapshots).param(test.input()).param(test.expected()).update();
          }
        } else {
          snapshots = db.sql("INSERT INTO session_cases SELECT ?,id,input,expected FROM judge_cases WHERE problem_id=?")
              .param(session.id()).param(session.problemId()).update();
        }
        if (snapshots == 0)
          throw new ResponseStatusException(HttpStatus.CONFLICT, "Test suite changed; retry");
      }
      if (created == 0)
        throw new ResponseStatusException(HttpStatus.CONFLICT, "Publish a problem first");
    }
    return sessions(name).getFirst();
  }

  @DeleteMapping("/{id}")
  public void leave(@PathVariable long id, Principal actor) {
    lock();
    if (db.sql(
                    "SELECT count(*) FROM duel_sessions d JOIN users u ON u.id"
                        + " IN(d.host_id,d.guest_id) WHERE d.id=? AND d.ranked AND d.phase='ACTIVE'"
                        + " AND u.username=?")
                .param(id)
                .param(actor.getName())
                .query(Integer.class)
                .single()
            > 0
        && judge.forfeit(id, actor.getName())) return;
    db.sql(
            """
            UPDATE duel_sessions SET phase='CLOSED',ended_at=now()
            WHERE id=? AND phase<>'CLOSED' AND
            (SELECT id FROM users WHERE username=?) IN (host_id,guest_id)
            """)
        .param(id)
        .param(actor.getName())
        .update();
  }
}
