package com.codeduel.codeduel.security;

import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.util.Date;

@Service
public class JwtService {

    @Value("${app.jwt.secret}")
    private String secret;

    @Value("${app.jwt.expiration-ms}")
    private long expirationMs;

    private SecretKey getKey() {
        return Keys.hmacShaKeyFor(secret.getBytes());
    }

    // Handles can be reused after account deletion. Only accept tokens issued for a stable player ID.
    private static final String ISSUER = "codeduel-api";

    public String generateToken(long playerId) {
        return Jwts.builder()
                .issuer(ISSUER)
                .subject(Long.toString(playerId))
                .issuedAt(new Date())
                .expiration(new Date(System.currentTimeMillis() + expirationMs))
                .signWith(getKey())
                .compact();
    }

    public long extractPlayerId(String token) {
        var claims = Jwts.parser()
                .verifyWith(getKey())
                .requireIssuer(ISSUER)
                .build()
                .parseSignedClaims(token)
                .getPayload();
        if (claims.getExpiration() == null) throw new IllegalArgumentException("Missing expiry");
        return Long.parseLong(claims.getSubject());
    }
}
