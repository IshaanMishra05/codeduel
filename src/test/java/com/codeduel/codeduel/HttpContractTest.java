package com.codeduel.codeduel;

import com.codeduel.codeduel.security.BrowserSession;
import com.codeduel.codeduel.security.JwtService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.simple.JdbcClient;
import tools.jackson.databind.ObjectMapper;
import java.net.URI;
import java.net.http.*;
import java.util.Map;
import java.util.UUID;
import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class HttpContractTest {
    @LocalServerPort int port;
    @Autowired JdbcClient db;
    @Autowired JwtService tokens;
    @Autowired BrowserSession sessions;
    @Autowired ObjectMapper json;

    private HttpResponse<String> get(String path, String token) throws Exception {
        var request = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path));
        if (token != null) request.header("Authorization", "Bearer " + token);
        return HttpClient.newHttpClient().send(request.GET().build(),HttpResponse.BodyHandlers.ofString());
    }

    private HttpResponse<String> writeProblem(String token, String path, String body) throws Exception {
        var request = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/problems" + path));
        if (token != null) request.header("Authorization", "Bearer " + token);
        if (body == null) request.DELETE();
        else request.header("Content-Type", "application/json").POST(HttpRequest.BodyPublishers.ofString(body));
        try (var client = HttpClient.newHttpClient()) {
            return client.send(request.build(), HttpResponse.BodyHandlers.ofString());
        }
    }

    @Test
    void problemValidationIsAdminOnlyAndNeverEchoesRejectedValues() throws Exception {
        String name = "validation-" + UUID.randomUUID();
        long user = db.sql("INSERT INTO users(username,email,password,role) VALUES (?,?,'unused','PLAYER') RETURNING id")
                .param(name).param(name + "@example.test").query(Long.class).single();
        try {
            String token = tokens.generateToken(user);
            String bad = json.writeValueAsString(Map.of("title", "x".repeat(256), "description", "   ",
                    "difficulty", "unsupported", "language", "private-value"));
            assertEquals(401, writeProblem(null, "", bad).statusCode());
            assertEquals(403, writeProblem(token, "", bad).statusCode());
            assertEquals(403, writeProblem(token, "/-1", null).statusCode());
            db.sql("UPDATE users SET role='ADMIN' WHERE id=?").param(user).update();

            var rejected = writeProblem(token, "", bad);
            assertEquals(400, rejected.statusCode());
            var error = json.readTree(rejected.body());
            assertEquals("INVALID_PROBLEM", error.get("code").asString());
            var fields = error.get("fields");
            assertEquals(4, fields.size());
            assertTrue(fields.get("title").asString().contains("255"));
            assertTrue(fields.has("description") && fields.has("difficulty") && fields.has("language"));
            assertFalse(rejected.body().contains("private-value"));
            var malformed = writeProblem(token, "", "{private-value");
            assertEquals(400, malformed.statusCode());
            assertFalse(malformed.body().contains("private-value"));
        } finally {
            db.sql("DELETE FROM users WHERE id=?").param(user).update();
        }
    }

    @Test
    void problemDeletionPreservesHistoryAndDistinguishesMissingRows() throws Exception {
        String name = "catalog-" + UUID.randomUUID();
        long admin = db.sql("INSERT INTO users(username,email,password,role) VALUES (?,?,'unused','ADMIN') RETURNING id")
                .param(name).param(name + "@example.test").query(Long.class).single();
        long id = 0;
        try {
            String token = tokens.generateToken(admin);
            String title = "🧩".repeat(255);
            var created = writeProblem(token, "", json.writeValueAsString(Map.of(
                    "title", " " + title + " ", "description", " Example ", "difficulty", "easy", "language", "ANY")));
            assertEquals(200, created.statusCode());
            var problem = json.readTree(created.body());
            id = problem.get("id").asLong();
            assertEquals(title, problem.get("title").asString());
            assertEquals("EASY", problem.get("difficulty").asString());
            String path = "/" + id;
            db.sql("INSERT INTO judge_cases(problem_id,input,expected) VALUES (?,'private input','private answer')")
                    .param(id).update();
            db.sql("INSERT INTO duel_sessions(host_id,problem_id,phase,ended_at) VALUES (?,?,'CLOSED',now())")
                    .param(admin).param(id).update();
            var conflict = writeProblem(token, path, null);
            assertEquals(409, conflict.statusCode());
            assertEquals("PROBLEM_IN_USE", json.readTree(conflict.body()).get("code").asString());
            assertFalse(conflict.body().contains("duel_sessions") || conflict.body().contains("private"));
            assertEquals(200, get("/api/problems" + path, null).statusCode());
            assertTrue(get("/api/admin/judge-cases" + path, token).body().contains("private answer"));
            assertEquals(1, db.sql("DELETE FROM duel_sessions WHERE host_id=?").param(admin).update());

            db.sql("INSERT INTO test_cases(problem_id) VALUES (?)").param(id).update();
            assertEquals(409, writeProblem(token, path, null).statusCode());
            db.sql("DELETE FROM test_cases WHERE problem_id=?").param(id).update();
            assertEquals(204, writeProblem(token, path, null).statusCode());
            var missing = writeProblem(token, path, null);
            assertEquals(404, missing.statusCode());
            assertEquals("PROBLEM_NOT_FOUND", json.readTree(missing.body()).get("code").asString());
        } finally {
            db.sql("DELETE FROM duel_sessions WHERE host_id=?").param(admin).update();
            if (id != 0) {
                db.sql("DELETE FROM test_cases WHERE problem_id=?").param(id).update();
                db.sql("DELETE FROM problems WHERE id=?").param(id).update();
            }
            db.sql("DELETE FROM users WHERE id=?").param(admin).update();
        }
    }

    @Test
    void rankedReplayOnlyReturnsTheCallersVerdictsAfterClosure() throws Exception {
        String prefix = "replay-" + UUID.randomUUID() + "-";
        long duel = 0;
        try {
            long[] players = new long[3];
            for (int i = 0; i < players.length; i++) {
                String name = prefix + i;
                players[i] = db.sql("INSERT INTO users(username,email,password,role) VALUES (?,?,'unused','PLAYER') RETURNING id")
                        .param(name).param(name + "@example.test").query(Long.class).single();
            }
            String host = tokens.generateToken(players[0]);
            String guest = tokens.generateToken(players[1]);
            String outsider = tokens.generateToken(players[2]);
            duel = db.sql("""
                    INSERT INTO duel_sessions(host_id,guest_id,problem_id,phase,ranked,paired_at)
                    SELECT ?,?,id,'ACTIVE',true,now() FROM problems ORDER BY id LIMIT 1 RETURNING id
                    """).param(players[0]).param(players[1]).query(Long.class).single();
            db.sql("INSERT INTO session_cases VALUES (?,1,'private input','private answer')").param(duel).update();
            db.sql("""
                    INSERT INTO duel_attempts(request_id,session_id,user_id,verdict,language,payload_hash,created_at)
                    VALUES (?, ?, ?, 'ACCEPTED', 'python', 'private hash', now()),
                           (?, ?, ?, 'WRONG_ANSWER', null, null, now()-interval '1 second'),
                           (?, ?, ?, 'COMPILE_ERROR', 'cpp', 'other hash', now())
                    """).param(UUID.randomUUID()).param(duel).param(players[0])
                    .param(UUID.randomUUID()).param(duel).param(players[0])
                    .param(UUID.randomUUID()).param(duel).param(players[1]).update();

            String path = "/api/arena/" + duel + "/verdicts";
            assertEquals(404, get(path, host).statusCode());
            db.sql("UPDATE duel_sessions SET phase='CLOSED', ended_at=now() WHERE id=?").param(duel).update();
            assertEquals(401, get(path, null).statusCode());
            assertEquals(404, get(path, outsider).statusCode());
            assertEquals(404, get("/api/arena/-1/verdicts", host).statusCode());

            var response = get(path, host);
            assertEquals(200, response.statusCode());
            assertTrue(response.headers().firstValue("Cache-Control").orElseThrow().contains("no-store"));
            var mine = json.readTree(response.body());
            assertEquals(2, mine.size());
            for (var row : mine) {
                assertEquals(3, row.size());
                assertTrue(row.has("submittedAt") && row.has("language") && row.has("verdict"));
            }
            assertTrue(mine.get(0).get("language").isNull());
            assertEquals("WRONG_ANSWER", mine.get(0).get("verdict").asString());
            assertEquals("ACCEPTED", mine.get(1).get("verdict").asString());
            var theirs = json.readTree(get(path + "?userId=" + players[0], guest).body());
            assertEquals(1, theirs.size());
            assertEquals("COMPILE_ERROR", theirs.get(0).get("verdict").asString());
            db.sql("UPDATE duel_sessions SET ranked=false WHERE id=?").param(duel).update();
            assertEquals(404, get(path, host).statusCode());
        } finally {
            db.sql("DELETE FROM duel_attempts WHERE session_id=?").param(duel).update();
            db.sql("DELETE FROM session_cases WHERE session_id=?").param(duel).update();
            db.sql("DELETE FROM duel_sessions WHERE id=?").param(duel).update();
            db.sql("DELETE FROM users WHERE username LIKE ?").param(prefix + "%").update();
        }
    }

    @Test
    void leaderboardKeepsGlobalRanksAcrossPagesAndOrdersPeersById() throws Exception {
        String prefix = "standings-" + UUID.randomUUID() + "-";
        String path = "/api/users/leaderboard";
        try {
            // Insert tied players in reverse alphabetical order, with the leader between them.
            String[] names = {"z", "leader", "a", "last", "unrated"};
            Integer[] ratings = {1500, 1600, 1500, 1400, null};
            long[] ids = new long[names.length];
            for (int i = 0; i < names.length; i++) {
                String name = prefix + names[i];
                ids[i] = db.sql("""
                        INSERT INTO users(username,email,password,role,elo_rating,wins,losses,total_matches)
                        VALUES (?,?,'unused','PLAYER',?,0,0,0) RETURNING id
                        """).param(name).param(name + "@example.test").param(ratings[i])
                        .query(Long.class).single();
            }

            var first = get(path + "?size=2", null);
            var second = get(path + "?page=2&size=2", null);
            assertEquals(200, first.statusCode());
            assertEquals(200, second.statusCode());
            assertEquals("true", first.headers().firstValue("X-Has-Next-Page").orElseThrow());
            assertEquals("false", second.headers().firstValue("X-Has-Next-Page").orElseThrow());
            assertEquals(second.body(), get(path + "?page=2&size=2", null).body());

            var expectedIds = new long[]{ids[1], ids[0], ids[2], ids[3]};
            var ranks = new long[]{1, 2, 2, 4};
            var pages = java.util.List.of(json.readTree(first.body()), json.readTree(second.body()));
            for (int i = 0; i < expectedIds.length; i++) {
                var page = pages.get(i / 2);
                assertEquals(2, page.size());
                var player = page.get(i % 2);
                assertEquals(expectedIds[i], player.get("id").asLong());
                assertEquals(ranks[i], player.get("rank").asLong());
                assertFalse(player.has("email") || player.has("password"));
            }
            assertEquals("[]", get(path + "?page=3&size=2", null).body());
            assertEquals(4, json.readTree(get(path, null).body()).size());
        } finally {
            db.sql("DELETE FROM users WHERE username LIKE ?").param(prefix + "%").update();
        }
    }

    @Test
    void leaderboardRejectsInvalidBoundsAndUsesLongOffsets() throws Exception {
        String path = "/api/users/leaderboard?";
        for (String query : new String[]{"page=0", "page=-1", "size=0", "size=51", "page=abc"})
            assertEquals(400, get(path + query, null).statusCode(), query);
        var empty = get(path + "page=2147483647&size=50", null);
        assertEquals(200, empty.statusCode());
        assertEquals("[]", empty.body());
        assertEquals("false", empty.headers().firstValue("X-Has-Next-Page").orElseThrow());
    }

    @Test
    void expiredBrowserSessionLosesAccessEvenIfTheCookieRemains() throws Exception {
        String name = "expiry-" + UUID.randomUUID();
        long id = db.sql("INSERT INTO users(username,email,password,role) VALUES (?,?,?,?) RETURNING id")
                .param(name).param(name + "@example.test").param("unused").param("PLAYER").query(Long.class).single();
        try {
            String cookie = sessions.create(id).split(";", 2)[0];
            var origin = URI.create("http://localhost:" + port);
            var session = HttpRequest.newBuilder(origin.resolve("/api/auth/session")).header("Cookie", cookie).build();
            var arena = HttpRequest.newBuilder(origin.resolve("/api/arena")).header("Cookie", cookie).build();
            try (var http = HttpClient.newHttpClient()) {
                var body = HttpResponse.BodyHandlers.discarding();
                assertEquals(200, http.send(session, body).statusCode());
                assertEquals(200, http.send(arena, body).statusCode());
                assertEquals(1, db.sql("UPDATE browser_sessions SET expires_at = now() WHERE user_id = ?")
                        .param(id).update());
                assertEquals(401, http.send(arena, body).statusCode());
                assertEquals(204, http.send(session, body).statusCode());
            }
        } finally {
            db.sql("DELETE FROM users WHERE id = ?").param(id).update();
        }
    }

    @Test
    void publicAndPrivateRoutesRespectIdentityAndRole() throws Exception {
        String name="http-test-"+UUID.randomUUID();
        long playerId=db.sql("INSERT INTO users(username,email,password,role) VALUES (?,?,?,?) RETURNING id")
            .param(name).param(name+"@example.test").param("unused").param("PLAYER").query(Long.class).single();
        try {
            String token=tokens.generateToken(playerId);
            assertEquals(204,get("/api/health/ready",null).statusCode());
            assertEquals(200,get("/api/problems",null).statusCode());
            assertEquals(404,get("/api/problems/-1",null).statusCode());
            assertEquals(401,get("/api/arena",null).statusCode());
            assertEquals(200,get("/api/arena",token).statusCode());
            assertEquals(403,get("/api/test-cases",token).statusCode());
            assertEquals(403,get("/api/admin/judge-cases/1",token).statusCode());
            assertFalse(get("/api/users/leaderboard",null).body().contains("@example.test"));
            db.sql("UPDATE users SET role='ADMIN' WHERE username=?").param(name).update();
            assertEquals(200,get("/api/test-cases",token).statusCode());
            long problem=db.sql("INSERT INTO problems(title,description) VALUES ('test suite fixture','test') RETURNING id").query(Long.class).single();
            try {
                String path="/api/admin/judge-cases/"+problem;
                var request=HttpRequest.newBuilder(URI.create("http://localhost:"+port+path))
                        .header("Authorization","Bearer "+token).header("Content-Type","application/json")
                        .PUT(HttpRequest.BodyPublishers.ofString("[{\"input\":\"7\",\"expected\":\"49\"}]")).build();
                assertEquals(200,HttpClient.newHttpClient().send(request,HttpResponse.BodyHandlers.discarding()).statusCode());
                assertTrue(get(path,token).body().contains("49"));
                assertFalse(get("/api/problems/"+problem,null).body().contains("expected"));
            } finally { db.sql("DELETE FROM problems WHERE id=?").param(problem).update(); }
            db.sql("DELETE FROM users WHERE id=?").param(playerId).update();
            long replacement=db.sql("INSERT INTO users(username,email,password,role) VALUES (?,?,?,?) RETURNING id")
                .param(name).param(name+"@example.test").param("unused").param("PLAYER").query(Long.class).single();
            assertNotEquals(playerId, replacement);
            assertEquals(401,get("/api/arena",token).statusCode());
            assertEquals(200,get("/api/arena",tokens.generateToken(replacement)).statusCode());
        } finally {
            db.sql("DELETE FROM users WHERE username=?").param(name).update();
        }
    }
}
