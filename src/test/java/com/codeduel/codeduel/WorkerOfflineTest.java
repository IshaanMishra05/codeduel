package com.codeduel.codeduel;

import static org.junit.jupiter.api.Assertions.*;

import com.codeduel.codeduel.controller.ArenaController;
import com.codeduel.codeduel.controller.RankedController;
import com.codeduel.codeduel.service.RankedJudge;
import java.security.Principal;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

// Use an unreachable loopback endpoint even if a developer has a local worker on 8090.
@SpringBootTest(properties = "JUDGE_URL=http://127.0.0.1:1")
@Transactional
class WorkerOfflineTest {
  @Autowired JdbcClient db;
  @Autowired ArenaController arena;
  @Autowired RankedController ranked;
  @Autowired RankedJudge judge;

  private Principal player() {
    String name = "offline-" + UUID.randomUUID();
    db.sql("INSERT INTO users(username,email,password,role) VALUES (?,?,?,?)")
        .param(name).param(name + "@example.test").param("unused").param("PLAYER").update();
    return () -> name;
  }

  private void unavailable(Executable action) {
    var error = assertThrows(ResponseStatusException.class, action);
    assertEquals(HttpStatus.SERVICE_UNAVAILABLE, error.getStatusCode());
  }

  @Test
  void noAdvertisedLanguagesOrRankedQueueEntry() {
    var response = ranked.languages();
    assertTrue(response.getHeaders().getCacheControl().contains("no-store"));
    assertTrue(response.getBody().languages().isEmpty());
    var actor = player();
    unavailable(() -> arena.enter(actor, true));
    assertTrue(arena.history(actor).isEmpty());
  }

  @Test
  void casualPairingStillWorksAndOfflineWorkConsumesNoAttempts() {
    var host = player();
    var guest = player();
    var waiting = arena.enter(host, false);
    var active = arena.enter(guest, false);
    assertEquals(waiting.id(), active.id());
    assertEquals("ACTIVE", active.phase());
    assertFalse(active.ranked());

    // Model an outage after pairing, with a real problem and an active ranked session.
    db.sql("UPDATE duel_sessions SET ranked=true WHERE id=?").param(active.id()).update();
    UUID key = UUID.randomUUID();
    unavailable(() -> judge.submit(active.id(), host.getName(), key, "print(1)", "python"));
    unavailable(() -> judge.practice(active.problemId(), host.getName(), key, "print(1)", "python"));
    assertFalse(db.sql("SELECT EXISTS(SELECT 1 FROM duel_attempts WHERE request_id=?)")
        .param(key).query(Boolean.class).single());
    assertFalse(db.sql("SELECT EXISTS(SELECT 1 FROM practice_attempts WHERE request_id=?)")
        .param(key).query(Boolean.class).single());
    assertFalse(db.sql("SELECT EXISTS(SELECT 1 FROM practice_limits l JOIN users u ON u.id=l.user_id WHERE u.username=?)")
        .param(host.getName()).query(Boolean.class).single());
    assertEquals("ACTIVE", arena.history(host).getFirst().phase());
  }
}
