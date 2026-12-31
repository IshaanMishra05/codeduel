package com.codeduel.codeduel;

import com.codeduel.codeduel.security.BrowserSession;
import com.codeduel.codeduel.security.JwtService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.simple.JdbcClient;
import java.net.URI;
import java.net.http.*;
import java.util.UUID;
import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class HttpContractTest {
    @LocalServerPort int port;
    @Autowired JdbcClient db;
    @Autowired JwtService tokens;
    @Autowired BrowserSession sessions;

    private HttpResponse<String> get(String path, String token) throws Exception {
        var request = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path));
        if (token != null) request.header("Authorization", "Bearer " + token);
        return HttpClient.newHttpClient().send(request.GET().build(),HttpResponse.BodyHandlers.ofString());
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
