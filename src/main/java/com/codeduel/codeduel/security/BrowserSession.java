package com.codeduel.codeduel.security;

import java.util.UUID;
import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Component;

@Component
public class BrowserSession {
    // Firebase Hosting forwards this cookie to the rewritten Cloud Run service.
    static final String NAME = "__session";
    private final JdbcClient db;
    private final boolean secure;
    private final long lifetimeSeconds;

    public BrowserSession(@Value("${APP_ORIGIN:http://localhost:5173}") String origin,
                          @Value("${app.jwt.expiration-ms}") long lifetimeMs, JdbcClient db) {
        this.db = db;
        secure = origin.startsWith("https://");
        lifetimeSeconds = lifetimeMs / 1000;
    }

    public static boolean browserRequest(HttpServletRequest request) {
        return "1".equals(request.getHeader("X-CodeDuel-Client"));
    }

    static String token(HttpServletRequest request) {
        Cookie[] cookies = request.getCookies();
        if (cookies != null) for (Cookie cookie : cookies)
            if (NAME.equals(cookie.getName())) return cookie.getValue();
        return null;
    }

    public String create(long userId) {
        String token = UUID.randomUUID().toString();
        db.sql("DELETE FROM browser_sessions WHERE expires_at <= now()").update();
        db.sql("""
            INSERT INTO browser_sessions (token_hash,user_id,expires_at)
            VALUES (sha256(convert_to(?,'UTF8')),?,now() + ? * interval '1 second')
            """).param(token).param(userId).param(lifetimeSeconds).update();
        return cookie(token);
    }

    Optional<String> username(String token) {
        if (token.length() != 36) return Optional.empty();
        return db.sql("""
            SELECT u.username FROM users u JOIN browser_sessions s ON s.user_id=u.id
            WHERE s.token_hash=sha256(convert_to(?,'UTF8')) AND s.expires_at > now()
            """).param(token).query(String.class).optional();
    }

    public String clear(HttpServletRequest request) {
        String token = token(request);
        if (token != null) db.sql("DELETE FROM browser_sessions WHERE token_hash=sha256(convert_to(?,'UTF8'))")
                .param(token).update();
        return cookie("");
    }

    private String cookie(String token) {
        return ResponseCookie.from(NAME, token).path("/api").httpOnly(true).secure(secure)
                .sameSite("Strict").maxAge(token.isEmpty() ? 0 : lifetimeSeconds).build().toString();
    }
}
