package com.codeduel.codeduel.service;

import java.net.URI;
import java.net.http.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.util.HexFormat;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Semaphore;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.ObjectMapper;

@Service
public class RankedJudge {
  public record Case(String input, String expected) {}

  public record Job(String language, String source, List<Case> cases) {}

  public record Verdict(String verdict) {}

  private record Attempt(long targetId, long userId, String verdict, String payloadHash) {}

  private record Duel(long hostId, Long guestId, long problemId, boolean ranked, boolean live) {}

  private final JdbcClient db;
  private final TransactionTemplate tx;
  private final ObjectMapper json;
  private final HttpClient http =
      HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(2)).build();
  private final Semaphore capacity = new Semaphore(2);
  private final URI worker;
  private static final List<String> LANGUAGES = List.of("python", "java", "cpp");
  private static final Set<String> VERDICTS =
      Set.of(
          "ACCEPTED",
          "WRONG_ANSWER",
          "TIME_LIMIT",
          "RUNTIME_ERROR",
          "OUTPUT_LIMIT",
          "COMPILE_ERROR");

  public RankedJudge(
      JdbcClient db,
      TransactionTemplate tx,
      ObjectMapper json,
      @Value("${JUDGE_URL:http://127.0.0.1:8090}") String url) {
    this.db = db;
    this.tx = tx;
    this.json = json;
    this.worker = URI.create(url);
  }

  private static ResponseStatusException failure(HttpStatus status, String message) {
    return new ResponseStatusException(status, message);
  }

  public record Languages(List<String> languages) {}

  public List<String> languages() {
    try {
      var response =
          http.send(
              HttpRequest.newBuilder(worker.resolve("/ready"))
                  .timeout(Duration.ofSeconds(2))
                  .GET()
                  .build(),
              HttpResponse.BodyHandlers.ofString());
      if (response.statusCode() != 200) return List.of();
      var ready = json.readValue(response.body(), Languages.class);
      if (ready == null || ready.languages() == null) return List.of();
      return LANGUAGES.stream().filter(ready.languages()::contains).toList();
    } catch (java.io.IOException | tools.jackson.core.JacksonException e) {
      return List.of();
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
      return List.of();
    }
  }

  // Check only new work. Replaying a stored result never needs a live worker.
  private void requireLanguage(String language) {
    var supported = languages();
    if (supported.isEmpty()) throw failure(HttpStatus.SERVICE_UNAVAILABLE, "Judge unavailable");
    if (!supported.contains(language)) throw failure(HttpStatus.BAD_REQUEST, "Unsupported language");
  }

  private Duel lockDuel(long id, long player) {
    return db.sql(
            """
            SELECT host_id,guest_id,problem_id,ranked,
                   (phase='ACTIVE' AND paired_at > clock_timestamp()-interval '1 hour') AS live
            FROM duel_sessions WHERE id=? AND ? IN (host_id,guest_id) FOR UPDATE
            """)
        .param(id)
        .param(player)
        .query(Duel.class)
        .optional()
        .orElseThrow(() -> failure(HttpStatus.NOT_FOUND, "Session unavailable"));
  }

  private long player(String name) {
    return db.sql("SELECT id FROM users WHERE username=?").param(name).query(Long.class).single();
  }

  private static String payloadHash(String source, String language) {
    if (source == null
        || source.isBlank()
        || source.getBytes(StandardCharsets.UTF_8).length > 32768
        || language == null || !LANGUAGES.contains(language))
      throw failure(HttpStatus.BAD_REQUEST, "A submission of at most 32 KiB is required");
    try {
      var digest = MessageDigest.getInstance("SHA-256");
      digest.update(language.getBytes(StandardCharsets.UTF_8));
      digest.update((byte) 0);
      return HexFormat.of().formatHex(digest.digest(source.getBytes(StandardCharsets.UTF_8)));
    } catch (NoSuchAlgorithmException impossible) {
      throw new IllegalStateException(impossible);
    }
  }

  // Replays must work even when all worker slots are busy or the judge is offline.
  private String replay(boolean practice, UUID key, long user, long target, String hash) {
    var attempt = db.sql(practice
            ? "SELECT problem_id AS target_id,user_id,verdict,payload_hash FROM practice_attempts WHERE request_id=?"
            : "SELECT session_id AS target_id,user_id,verdict,payload_hash FROM duel_attempts WHERE request_id=?")
        .param(key).query(Attempt.class).optional().orElse(null);
    if (attempt == null) return null;
    if (attempt.userId() != user || attempt.targetId() != target
        || (attempt.payloadHash() != null && !hash.equals(attempt.payloadHash())))
      throw failure(HttpStatus.CONFLICT, "Request ID in use");
    if ("PENDING".equals(attempt.verdict())) {
      String table = practice ? "practice_attempts" : "duel_attempts";
      int expired = db.sql("UPDATE " + table + " SET verdict='JUDGE_ERROR' WHERE request_id=?"
              + " AND verdict='PENDING' AND created_at < now()-interval '2 minutes'")
          .param(key).update();
      if (expired > 0) return "JUDGE_ERROR";
    }
    return attempt.verdict();
  }

  public String submit(long id, String name, UUID key, String source, String language) {
    if (key == null) throw failure(HttpStatus.BAD_REQUEST, "A request ID is required");
    String hash = payloadHash(source, language);
    long user = player(name);
    String previous = replay(false, key, user, id, hash);
    if (previous != null) return previous;
    requireLanguage(language);
    if (!capacity.tryAcquire()) throw failure(HttpStatus.TOO_MANY_REQUESTS, "Judge busy");
    try {
      // Reserve the attempt before external execution. Never hold a database lock while code runs.
      var reservation =
          tx.execute(
              status -> {
                var duel = lockDuel(id, user);
                db.sql(
                        """
UPDATE duel_attempts SET verdict='JUDGE_ERROR' WHERE session_id=? AND verdict='PENDING'
AND created_at < now()-interval '2 minutes'
""")
                    .param(id)
                    .update();
                String existing = replay(false, key, user, id, hash);
                if (existing != null) return new Reservation(existing, List.of());
                if (!duel.ranked() || !duel.live())
                  throw failure(HttpStatus.CONFLICT, "Ranked session is no longer active");
                int count =
                    db.sql(
                            "SELECT count(*) FROM duel_attempts WHERE user_id=? AND"
                                + " created_at>now()-interval '1 minute'")
                        .param(user)
                        .query(Integer.class)
                        .single();
                if (count >= 12)
                  throw failure(HttpStatus.TOO_MANY_REQUESTS, "Submission limit reached");
                var cases =
                    db.sql(
                            "SELECT input,expected FROM session_cases WHERE session_id=? ORDER BY"
                                + " case_number")
                        .param(id)
                        .query(Case.class)
                        .list();
                if (cases.isEmpty())
                  throw failure(HttpStatus.CONFLICT, "Problem has no judge cases");
                int inserted = db.sql(
                        "INSERT INTO duel_attempts(request_id,session_id,user_id,verdict,language,payload_hash)"
                            + " VALUES(?,?,?,'PENDING',?,?) ON CONFLICT (request_id) DO NOTHING")
                    .param(key)
                    .param(id)
                    .param(user)
                    .param(language)
                    .param(hash)
                    .update();
                if (inserted == 0) throw failure(HttpStatus.CONFLICT, "Request ID in use");
                return new Reservation(null, cases);
              });
      if (reservation.verdict() != null) return reservation.verdict();
      String verdict = evaluate(new Job(language, source, reservation.cases()));
      return tx.execute(
          status -> {
            var duel = lockDuel(id, user);
            String result = verdict.equals("ACCEPTED") && !duel.live() ? "MATCH_CLOSED" : verdict;
            int finished = db.sql("UPDATE duel_attempts SET verdict=? WHERE request_id=? AND verdict='PENDING'")
                .param(result)
                .param(key)
                .update();
            if (finished == 0) return "JUDGE_ERROR";
            if (result.equals("ACCEPTED")) settle(id, duel, user, "SOLVED");
            return result;
          });
    } finally {
      capacity.release();
    }
  }

  public String practice(long problem, String name, UUID requestId, String source, String language) {
    // Older practice clients may omit the key. Each such request is a new run.
    UUID key = requestId == null ? UUID.randomUUID() : requestId;
    String hash = payloadHash(source, language);
    long user = player(name);
    String previous = replay(true, key, user, problem, hash);
    if (previous != null) return previous;
    requireLanguage(language);
    if (!capacity.tryAcquire()) throw failure(HttpStatus.TOO_MANY_REQUESTS, "Judge busy");
    try {
      var reservation = tx.execute(status -> reservePractice(problem, user, key, hash));
      if (reservation.verdict() != null) return reservation.verdict();
      String verdict = evaluate(new Job(language, source, reservation.cases()));
      int finished = db.sql("UPDATE practice_attempts SET verdict=? WHERE request_id=? AND verdict='PENDING'")
          .param(verdict).param(key).update();
      return finished == 1 ? verdict : "JUDGE_ERROR";
    } finally {
      capacity.release();
    }
  }

  private Reservation reservePractice(long problem, long user, UUID key, String hash) {
    var cases = db.sql("SELECT input,expected FROM judge_cases WHERE problem_id=? ORDER BY id")
        .param(problem).query(Case.class).list();
    if (cases.isEmpty()) throw failure(HttpStatus.CONFLICT, "No test suite for this problem");
    // The unique insert and rate-limit charge commit together before worker I/O.
    int claimed = db.sql("""
        INSERT INTO practice_attempts(request_id,user_id,problem_id,payload_hash)
        VALUES (?,?,?,?) ON CONFLICT (request_id) DO NOTHING
        """).param(key).param(user).param(problem).param(hash).update();
    if (claimed == 0) {
      String existing = replay(true, key, user, problem, hash);
      if (existing == null) throw failure(HttpStatus.CONFLICT, "Request expired");
      return new Reservation(existing, List.of());
    }
    int admitted = db.sql("""
INSERT INTO practice_limits(user_id,window_start,attempts) VALUES (?,now(),1)
ON CONFLICT(user_id) DO UPDATE SET
 attempts=CASE WHEN practice_limits.window_start<now()-interval '1 minute' THEN 1 ELSE practice_limits.attempts+1 END,
 window_start=CASE WHEN practice_limits.window_start<now()-interval '1 minute' THEN now() ELSE practice_limits.window_start END
WHERE practice_limits.window_start<now()-interval '1 minute' OR practice_limits.attempts<12
""").param(user).update();
    if (admitted == 0)
      throw failure(HttpStatus.TOO_MANY_REQUESTS, "Practice submission limit reached");
    db.sql("""
        DELETE FROM practice_attempts WHERE request_id IN (
          SELECT request_id FROM practice_attempts WHERE created_at < now()-interval '1 day'
          ORDER BY created_at LIMIT 100 FOR UPDATE SKIP LOCKED)
        """).update();
    return new Reservation(null, cases);
  }

  private record Reservation(String verdict, List<Case> cases) {}

  private String evaluate(Job job) {
    try {
      var req =
          HttpRequest.newBuilder(worker.resolve("/judge"))
              .timeout(Duration.ofSeconds(42))
              .header("Content-Type", "application/json")
              .POST(HttpRequest.BodyPublishers.ofByteArray(json.writeValueAsBytes(job)))
              .build();
      var response = http.send(req, HttpResponse.BodyHandlers.ofString());
      if (response.statusCode() == 200) {
        var result = json.readValue(response.body(), Verdict.class).verdict();
        if (VERDICTS.contains(result)) return result;
      }
    } catch (java.io.IOException | tools.jackson.core.JacksonException e) {
      return "JUDGE_ERROR";
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
    }
    return "JUDGE_ERROR";
  }

  // Called inside ArenaController.forfeit's transaction.
  public boolean forfeit(long id, String name) {
    long user = player(name);
    var duel = lockDuel(id, user);
    if (!duel.ranked() || !duel.live()) return false;
    settle(id, duel, user == duel.hostId() ? duel.guestId() : duel.hostId(), "FORFEIT");
    return true;
  }

  private void settle(long id, Duel duel, long winner, String reason) {
    long loser = winner == duel.hostId() ? duel.guestId() : duel.hostId();
    record Rating(long id, int rating) {}
    var ratings =
        db.sql("SELECT id,elo_rating AS rating FROM users WHERE id IN (?,?) ORDER BY id FOR UPDATE")
            .param(winner)
            .param(loser)
            .query(Rating.class)
            .list();
    int difference = ratings.get(0).rating() - ratings.get(1).rating();
    if (ratings.get(0).id() != winner) difference = -difference;
    int delta = (int) Math.round(32.0 / (1.0 + Math.pow(10, difference / 400.0)));
    db.sql(
            "UPDATE users SET elo_rating=elo_rating+?,wins=wins+1,total_matches=total_matches+1"
                + " WHERE id=?")
        .param(delta)
        .param(winner)
        .update();
    db.sql(
            "UPDATE users SET elo_rating=elo_rating-?,losses=losses+1,total_matches=total_matches+1"
                + " WHERE id=?")
        .param(delta)
        .param(loser)
        .update();
    db.sql(
            "UPDATE duel_sessions SET"
                + " phase='CLOSED',ended_at=now(),winner_id=?,rating_delta=?,finish_reason=? WHERE"
                + " id=?")
        .param(winner)
        .param(delta)
        .param(reason)
        .param(id)
        .update();
  }
}
