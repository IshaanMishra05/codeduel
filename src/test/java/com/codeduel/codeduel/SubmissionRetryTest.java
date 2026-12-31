package com.codeduel.codeduel;

import static org.junit.jupiter.api.Assertions.*;

import com.codeduel.codeduel.service.RankedJudge;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@SpringBootTest
class SubmissionRetryTest {
  @Autowired RankedJudge judge;
  @Autowired JdbcClient db;

  @Test
  @Transactional
  void pendingPracticeRetryNeedsNoWorkerAndCannotChangeThePayload() throws Exception {
    UUID key = UUID.randomUUID();
    String name = "retry-" + key;
    long player = db.sql("INSERT INTO users(username,email,password,role) VALUES (?,?,?,?) RETURNING id")
        .param(name).param(name + "@example.test").param("unused").param("PLAYER")
        .query(Long.class).single();
    long problem = db.sql("SELECT id FROM problems ORDER BY id LIMIT 1").query(Long.class).single();
    String source = "print(1)";
    String hash = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
        .digest(("python\0" + source).getBytes(StandardCharsets.UTF_8)));
    db.sql("INSERT INTO practice_attempts(request_id,user_id,problem_id,payload_hash) VALUES (?,?,?,?)")
        .param(key).param(player).param(problem).param(hash).update();

    assertEquals("PENDING", judge.practice(problem, name, key, source, "python"));
    assertEquals(409, assertThrows(ResponseStatusException.class,
        () -> judge.practice(problem, name, key, source, "java")).getStatusCode().value());
    assertEquals(409, assertThrows(ResponseStatusException.class,
        () -> judge.practice(problem + 1, name, key, source, "python")).getStatusCode().value());
    db.sql("UPDATE practice_attempts SET created_at=now()-interval '3 minutes' WHERE request_id=?")
        .param(key).update();
    assertEquals("JUDGE_ERROR", judge.practice(problem, name, key, source, "python"));
    assertEquals("JUDGE_ERROR", judge.practice(problem, name, key, source, "python"));
    assertFalse(db.sql("SELECT EXISTS(SELECT 1 FROM practice_limits WHERE user_id=?)")
        .param(player).query(Boolean.class).single());
  }
}
