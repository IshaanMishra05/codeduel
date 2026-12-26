package com.codeduel.codeduel.service;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class AuthLimits {
  private final JdbcClient db;

  public AuthLimits(JdbcClient db) { this.db = db; }

  public void login(String address, String username) {
    take("login-origin", address, 120);
    take("login-account", username.toLowerCase(Locale.ROOT), 20);
  }

  public void register(String address) { take("register-origin", address, 25); }

  private void take(String scope, String key, int limit) {
    byte[] digest = org.springframework.util.DigestUtils.md5Digest(key.getBytes(StandardCharsets.UTF_8));
    int bucket = ByteBuffer.wrap(digest).getInt() & 65535;
    int updated = db.sql("""
        INSERT INTO auth_limits AS a(scope,bucket,window_start,attempts) VALUES(?,?,now(),1)
        ON CONFLICT(scope,bucket) DO UPDATE SET
          attempts=CASE WHEN a.window_start <= now()-interval '1 minute' THEN 1 ELSE a.attempts+1 END,
          window_start=CASE WHEN a.window_start <= now()-interval '1 minute' THEN now() ELSE a.window_start END
        WHERE a.attempts < ? OR a.window_start <= now()-interval '1 minute'
        """).param(scope).param(bucket).param(limit).update();
    if (updated == 0)
      throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Too many attempts. Retry in one minute.");
  }
}
