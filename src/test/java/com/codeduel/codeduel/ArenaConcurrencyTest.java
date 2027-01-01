package com.codeduel.codeduel;

import com.codeduel.codeduel.controller.ArenaController;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.annotation.Transactional;
import java.security.Principal;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
class ArenaConcurrencyTest {
    @Autowired ArenaController arena;
    @Autowired JdbcClient db;

    private Principal player() {
        String name = "queue-test-" + UUID.randomUUID();
        db.sql("INSERT INTO users(username,email,password,role) VALUES (?,?,?,?)")
            .param(name).param(name+"@example.test").param("unusable-test-password").param("PLAYER").update();
        return () -> name;
    }

    @Test
    @Transactional
    void reconnectUsesTheOriginalDeadlineAndOnlyExpiresTheCallersQueue() {
        Principal host = player(), outsider = player();
        var waiting = arena.enter(host);
        assertEquals(waiting.queuedAt().plusMinutes(5), waiting.queueExpiresAt());
        assertFalse(waiting.serverTime().isBefore(waiting.queuedAt()));
        assertTrue(waiting.serverTime().isBefore(waiting.queueExpiresAt()));
        assertEquals(waiting.queueExpiresAt(), arena.enter(host).queueExpiresAt());

        db.sql("UPDATE duel_sessions SET queued_at=statement_timestamp()-interval '6 minutes' WHERE id=?")
            .param(waiting.id()).update();
        assertTrue(arena.history(outsider).isEmpty());
        assertEquals("WAITING", db.sql("SELECT phase FROM duel_sessions WHERE id=?")
            .param(waiting.id()).query(String.class).single());

        var expired = arena.history(host).getFirst();
        assertEquals("CLOSED", expired.phase());
        assertEquals("QUEUE_EXPIRED", expired.finishReason());
        assertEquals(expired.queuedAt().plusMinutes(5), expired.endedAt());
        assertTrue(expired.endedAt().isBefore(expired.serverTime()));
        assertNull(expired.queueExpiresAt());
        assertNull(expired.problemId());
        arena.leave(expired.id(), host);
        assertEquals("QUEUE_EXPIRED", arena.history(host).getFirst().finishReason());

        var retry = arena.enter(host);
        assertNotEquals(expired.id(), retry.id());
        arena.leave(retry.id(), host);
        assertEquals("CANCELLED", arena.history(host).getFirst().finishReason());
    }

    @Test
    @Transactional
    void matchmakingSkipsExpiredSearchesAndPairedSessionsHaveNoQueueDeadline() {
        Principal host = player(), guest = player();
        var old = arena.enter(host);
        db.sql("UPDATE duel_sessions SET queued_at=statement_timestamp()-interval '5 minutes' WHERE id=?")
            .param(old.id()).update();
        var next = arena.enter(guest);
        assertNotEquals(old.id(), next.id());
        assertEquals("WAITING", next.phase());
        assertEquals("QUEUE_EXPIRED", arena.history(host).getFirst().finishReason());
        var paired = arena.enter(host);
        assertEquals(next.id(), paired.id());
        assertEquals("ACTIVE", paired.phase());
        assertNull(paired.queueExpiresAt());

        db.sql("UPDATE duel_sessions SET paired_at=statement_timestamp()-interval '61 minutes' WHERE id=?")
            .param(paired.id()).update();
        var ended = arena.history(guest).getFirst();
        assertEquals("MATCH_EXPIRED", ended.finishReason());
        assertEquals(ended.pairedAt().plusHours(1), ended.endedAt());
        assertNull(ended.winner());
        assertNull(ended.ratingDelta());
    }

    @Test
    void concurrentAndRepeatedRequestsShareOneSession() throws Exception {
        Principal a = player(), b = player(), outsider = player();
        try (var pool = Executors.newFixedThreadPool(3)) {
            var gate = new CountDownLatch(1);
            var first = pool.submit(() -> { gate.await(); return arena.enter(a); });
            var second = pool.submit(() -> { gate.await(); return arena.enter(b); });
            var retry = pool.submit(() -> { gate.await(); return arena.enter(a); });
            gate.countDown();
            long id = first.get().id();
            assertEquals(id, second.get().id());
            assertEquals(id, retry.get().id());
            arena.leave(id, outsider);
            assertEquals("ACTIVE",arena.history(a).getFirst().phase());
            arena.leave(id, a);
            arena.leave(id, b);
            assertEquals("CLOSED",arena.history(b).getFirst().phase());
        } finally {
            db.sql("DELETE FROM duel_sessions WHERE host_id IN (SELECT id FROM users WHERE username IN (?,?))")
                .param(a.getName()).param(b.getName()).update();
            db.sql("DELETE FROM users WHERE username IN (?,?,?)").param(a.getName()).param(b.getName()).param(outsider.getName()).update();
        }
    }
}
