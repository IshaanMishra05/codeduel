package com.codeduel.codeduel;

import com.codeduel.codeduel.controller.ArenaController;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.simple.JdbcClient;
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
