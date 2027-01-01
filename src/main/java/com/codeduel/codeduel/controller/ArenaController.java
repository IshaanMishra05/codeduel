package com.codeduel.codeduel.controller;

import com.codeduel.codeduel.entity.User;
import com.codeduel.codeduel.service.RankedJudge;
import com.codeduel.codeduel.service.RankedCases;
import java.security.Principal;
import java.time.OffsetDateTime;
import java.util.List;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/arena")
public class ArenaController {
  private final JdbcClient db;
  private final RankedJudge judge;

  private final TransactionTemplate tx;

  public ArenaController(JdbcClient db, RankedJudge judge, TransactionTemplate tx) {
    this.tx = tx;
    this.db = db;
    this.judge = judge;
  }

  public record Session(
      long id,
      Long problemId,
      String phase,
      String host,
      String guest,
      OffsetDateTime serverTime,
      OffsetDateTime queuedAt,
      OffsetDateTime queueExpiresAt,
      OffsetDateTime pairedAt,
      OffsetDateTime endedAt,
      boolean ranked,
      String winner,
      Integer ratingDelta,
      String finishReason) {}

  // Use the database clock after any lock wait. A delayed poll records the deadline,
  // not the time the player happened to reconnect.
  private static final String QUEUE_DEADLINE = "queued_at + interval '5 minutes'";
  private static final String EXPIRE = """
      UPDATE duel_sessions SET phase='CLOSED',
        ended_at=CASE WHEN phase='WAITING' THEN %1$s ELSE %2$s END,
        finish_reason=CASE WHEN phase='WAITING' THEN 'QUEUE_EXPIRED' ELSE 'MATCH_EXPIRED' END
      WHERE ((phase='WAITING' AND %1$s <= statement_timestamp())
          OR (phase='ACTIVE' AND %2$s <= statement_timestamp()))
      """.formatted(QUEUE_DEADLINE, "paired_at + interval '1 hour'");

  // One transaction-scoped matchmaking lock serializes membership changes across instances.
  private void lock() {
    db.sql("SELECT pg_advisory_xact_lock(72460811)").query((rs, n) -> true).single();
    db.sql(EXPIRE).update();
  }

  private List<Session> sessions(String name) {
    return db.sql(
            """
SELECT d.id, CASE WHEN paired_at IS NOT NULL THEN problem_id END AS problem_id,
       phase,h.username AS host,g.username AS guest,statement_timestamp() AS server_time,
       queued_at,CASE WHEN phase='WAITING' THEN %s END AS queue_expires_at,paired_at,ended_at,
       ranked,w.username AS winner,rating_delta,finish_reason
FROM duel_sessions d JOIN users h ON d.host_id=h.id LEFT JOIN users g ON d.guest_id=g.id
LEFT JOIN users w ON d.winner_id=w.id
WHERE (SELECT id FROM users WHERE username=:name) IN (host_id,guest_id)
ORDER BY (phase <> 'CLOSED') DESC, COALESCE(ended_at,paired_at,queued_at) DESC,d.id DESC LIMIT 10
""".formatted(QUEUE_DEADLINE))
        .param("name", name)
        .query(Session.class)
        .list();
  }

  @GetMapping
  @Transactional
  public List<Session> history(Principal actor) {
    // Polls only touch expired rows for this player. Never acquire the global queue lock here.
    db.sql(EXPIRE + " AND (SELECT id FROM users WHERE username=?) IN (host_id,guest_id)")
        .param(actor.getName()).update();
    return sessions(actor.getName());
  }

  public record ReplayVerdict(OffsetDateTime submittedAt, String language, String verdict) {}

  @GetMapping("/{id}/verdicts")
  public ResponseEntity<List<ReplayVerdict>> verdicts(
      @PathVariable long id, @RequestAttribute("codeduel.player") User player) {
    // Keep ownership in the join so a participant with no submissions gets an
    // empty list. A missing, unpaired or inaccessible duel returns no rows.
    var rows = db.sql("""
        SELECT a.created_at AS submitted_at, a.language, a.verdict
        FROM duel_sessions d
        LEFT JOIN duel_attempts a ON a.session_id=d.id AND a.user_id=:player
        WHERE d.id=:id AND :player IN (d.host_id,d.guest_id)
          AND d.ranked AND d.phase='CLOSED' AND d.paired_at IS NOT NULL
        ORDER BY a.created_at, a.request_id
        """)
        .param("player", player.getId())
        .param("id", id)
        .query(ReplayVerdict.class)
        .list();
    if (rows.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
    return ResponseEntity.ok().cacheControl(CacheControl.noStore())
        .body(rows.getFirst().submittedAt() == null ? List.of() : rows);
  }

  public Session enter(Principal actor) {
    return enter(actor, false);
  }

  @PostMapping
  public Session enter(Principal actor, @RequestParam(defaultValue = "false") boolean ranked) {
    // Worker readiness can take seconds. Don't hold a connection or block casual games for it.
    boolean available = !ranked || !judge.languages().isEmpty();
    return tx.execute(status -> match(actor.getName(), ranked, available));
  }

  private Session match(String name, boolean ranked, boolean available) {
    lock();
    var previous = sessions(name);
    if (!previous.isEmpty() && !previous.getFirst().phase().equals("CLOSED"))
      return previous.getFirst();
    if (!available)
      throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Judge unavailable");
    long user =
        db.sql("SELECT id FROM users WHERE username=?").param(name).query(Long.class).single();
    int joined =
        db.sql(
                """
UPDATE duel_sessions SET guest_id=?,phase='ACTIVE',paired_at=statement_timestamp()
WHERE phase='WAITING' AND id=(
    SELECT id FROM duel_sessions WHERE phase='WAITING' AND ranked=? AND %s > statement_timestamp()
    ORDER BY queued_at,id LIMIT 1)
""".formatted(QUEUE_DEADLINE))
            .param(user)
            .param(ranked)
            .update();
    if (joined == 0) {
      record Created(long id, long problemId) {}
      var session =
          db.sql(
                  """
                  INSERT INTO duel_sessions(host_id,problem_id,phase,ranked,queued_at)
                  SELECT ?,id,'WAITING',?,statement_timestamp() FROM problems p WHERE NOT ? OR EXISTS
                  (SELECT 1 FROM judge_cases c WHERE c.problem_id=p.id) ORDER BY random() LIMIT 1
                  RETURNING id,problem_id
                  """)
              .param(user)
              .param(ranked)
              .param(ranked)
              .query(Created.class)
              .optional()
              .orElseThrow(() -> new ResponseStatusException(HttpStatus.CONFLICT, "Publish a problem first"));
      if (ranked) {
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
    }
    return sessions(name).getFirst();
  }

  @DeleteMapping("/{id}")
  @Transactional
  public void leave(@PathVariable long id, Principal actor) {
    lock();
    // A stale cancellation must never become an implicit ranked forfeit.
    int changed = db.sql("""
        UPDATE duel_sessions SET phase='CLOSED',ended_at=statement_timestamp(),
          finish_reason=CASE WHEN phase='WAITING' THEN 'CANCELLED' END
        WHERE id=? AND (phase='WAITING' OR (phase='ACTIVE' AND NOT ranked))
          AND (SELECT id FROM users WHERE username=?) IN (host_id,guest_id)
        """).param(id).param(actor.getName()).update();
    if (changed == 0 && db.sql("""
        SELECT EXISTS (SELECT 1 FROM duel_sessions
          WHERE id=? AND phase='ACTIVE' AND ranked
          AND (SELECT id FROM users WHERE username=?) IN (host_id,guest_id))
        """).param(id).param(actor.getName()).query(Boolean.class).single())
      throw new ResponseStatusException(HttpStatus.CONFLICT, "Already paired");
  }

  @PostMapping("/{id}/forfeit")
  @Transactional
  public void forfeit(@PathVariable long id, Principal actor) {
    if (!judge.forfeit(id, actor.getName()))
      throw new ResponseStatusException(HttpStatus.CONFLICT, "No active ranked duel");
  }
}
