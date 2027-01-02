package com.codeduel.codeduel;

import static org.junit.jupiter.api.Assertions.*;
import static org.junit.jupiter.api.Assumptions.assumeTrue;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.configuration.FluentConfiguration;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.support.PropertiesLoaderUtils;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;

class PostgresRecoveryTest {
  private final String password = UUID.randomUUID().toString();
  private String container;
  private String address;

  @BeforeEach
  void startDisposablePostgres() throws Exception {
    assumeTrue("true".equals(System.getenv("GITHUB_ACTIONS"))
        || "1".equals(System.getenv("CODEDUEL_TEST_RECOVERY")));
    String id = docker("run", "--rm", "--detach", "--pull=never", "--tmpfs",
        "/var/lib/postgresql/data", "--tmpfs", "/tmp", "--publish", "127.0.0.1::5432",
        "--env", "POSTGRES_PASSWORD", "--env", "POSTGRES_DB=legacy", "postgres:16");
    assertTrue(id.matches("[0-9a-f]{64}"));
    container = id;
    // The image starts a temporary socket-only server during initialization.
    docker("exec", container, "sh", "-ec",
        "until pg_isready -q -h 127.0.0.1 -U postgres -d legacy; do sleep 0.2; done");
    address = docker("port", container, "5432/tcp");
    assertTrue(address.matches("127[.]0[.]0[.]1:[0-9]+"));
  }

  @AfterEach
  void discardClusterAndArchives() throws Exception {
    if (container != null) docker("rm", "--force", container);
  }

  private String docker(String... args) throws Exception {
    // Pin the local socket even when the developer normally uses a remote Docker context.
    var command = new ArrayList<>(List.of("docker", "--host=unix:///var/run/docker.sock"));
    command.addAll(List.of(args));
    var builder = new ProcessBuilder(command).redirectError(ProcessBuilder.Redirect.INHERIT);
    builder.environment().put("POSTGRES_PASSWORD", password);
    var process = builder.start();
    try {
      assertTrue(process.waitFor(45, TimeUnit.SECONDS), "Timed out running " + command);
      assertEquals(0, process.exitValue(), "Failed running " + command);
      return new String(process.getInputStream().readAllBytes()).strip();
    } finally {
      if (process.isAlive()) process.destroyForcibly();
    }
  }

  private DataSource database(String name) {
    return new DriverManagerDataSource("jdbc:postgresql://" + address + "/" + name,
        "postgres", password);
  }

  private DataSource restoreCopy(String source, String target) throws Exception {
    String archive = "/tmp/" + source + ".dump";
    docker("exec", container, "pg_dump", "-U", "postgres", "-Fc", "-f", archive, source);
    docker("exec", container, "createdb", "-U", "postgres", "-T", "template0", target);
    docker("exec", container, "pg_restore", "-U", "postgres", "--exit-on-error",
        "--no-owner", "-d", target, archive);
    return database(target);
  }

  private FluentConfiguration migrations(DataSource database) throws Exception {
    var settings = PropertiesLoaderUtils.loadProperties(new ClassPathResource("application.properties"));
    return Flyway.configure().dataSource(database)
        .baselineOnMigrate(Boolean.parseBoolean(settings.getProperty("spring.flyway.baseline-on-migrate")))
        .baselineVersion(settings.getProperty("spring.flyway.baseline-version"));
  }

  @Test
  void restoreLegacyAndRankedBackupsThenUpgradeWithoutLosingHistory() throws Exception {
    var legacy = database("legacy");
    new ResourceDatabasePopulator(new ClassPathResource("db/migration/V1__legacy_schema.sql"))
        .execute(legacy);
    var original = JdbcClient.create(legacy);
    var ids = original.sql("""
        INSERT INTO users(username,email,password,role,elo_rating,wins,losses,total_matches)
        VALUES ('host','host@example.test','unused','PLAYER',1216,1,0,1),
               ('guest','guest@example.test','unused','PLAYER',1184,0,1,1)
        RETURNING id
        """).query(Long.class).list();
    long host = ids.getFirst();
    long guest = ids.getLast();
    long problem = original.sql("""
        INSERT INTO problems(title,description,difficulty,language,created_by)
        VALUES ('Double','Double the input','EASY','ANY',?) RETURNING id
        """).param(host).query(Long.class).single();
    original.sql("INSERT INTO test_cases(problem_id,input,expected_output,is_hidden) VALUES (?,'7','14',true)")
        .param(problem).update();

    var ranked = restoreCopy("legacy", "ranked");
    migrations(ranked).target("9").load().migrate();
    var previous = JdbcClient.create(ranked);
    assertTrue(previous.sql("""
        SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE type='BASELINE' AND version='0')
        """).query(Boolean.class).single());
    long session = previous.sql("""
        INSERT INTO duel_sessions(host_id,guest_id,problem_id,phase,paired_at,ended_at,ranked,
                                  winner_id,rating_delta,finish_reason)
        VALUES (?,?,?,'CLOSED',now(),now(),true,?,16,'SOLVED') RETURNING id
        """).param(host).param(guest).param(problem).param(host).query(Long.class).single();
    UUID request = UUID.randomUUID();
    previous.sql("""
        INSERT INTO duel_attempts(request_id,session_id,user_id,verdict,language)
        VALUES (?,?,?,'ACCEPTED','python')
        """).param(request).param(session).param(host).update();

    // V9 has language data but no payload hashes. Upgrade only a restored copy.
    var upgraded = restoreCopy("ranked", "upgraded");
    var flyway = migrations(upgraded).load();
    assertEquals("9", flyway.info().current().getVersion().toString());
    assertTrue(flyway.migrate().migrationsExecuted > 0);
    flyway.validate();

    var restored = restoreCopy("upgraded", "restored");
    var recovered = migrations(restored).load();
    recovered.validate();
    assertEquals(0, recovered.migrate().migrationsExecuted);
    var current = JdbcClient.create(restored);
    String players = "SELECT id,username,elo_rating,wins,losses,total_matches FROM users ORDER BY id";
    assertEquals(original.sql(players).query().listOfRows(), current.sql(players).query().listOfRows());
    assertEquals(6, current.sql("SELECT count(*) FROM problems").query(Integer.class).single());
    String duels = """
        SELECT id,host_id,guest_id,problem_id,phase,ranked,winner_id,rating_delta,finish_reason,
               queued_at,paired_at,ended_at FROM duel_sessions ORDER BY id
        """;
    assertEquals(previous.sql(duels).query().listOfRows(), current.sql(duels).query().listOfRows());
    assertTrue(current.sql("""
        SELECT EXISTS(SELECT 1 FROM problems p JOIN judge_cases c ON c.problem_id=p.id
          WHERE p.id=? AND p.created_by=? AND c.input='7' AND c.expected='14')
        """).param(problem).param(host).query(Boolean.class).single(), "Missing legacy judge case");
    assertTrue(current.sql("""
        SELECT EXISTS(SELECT 1 FROM duel_attempts WHERE request_id=? AND session_id=? AND user_id=?
          AND verdict='ACCEPTED' AND language='python' AND payload_hash IS NULL)
        """).param(request).param(session).param(host).query(Boolean.class).single(), "Lost V9 attempt");
    assertTrue(current.sql("""
        SELECT to_regclass('users_leaderboard_order') IS NOT NULL
           AND to_regclass('duel_attempts_replay') IS NOT NULL
        """).query(Boolean.class).single(), "Missing leaderboard or replay index");
    // Restoring rows alone would leave the next generated ID colliding with the original duel.
    assertTrue(current.sql("""
        INSERT INTO duel_sessions(host_id,problem_id,phase) VALUES (?,?,'WAITING') RETURNING id
        """).param(guest).param(problem).query(Long.class).single() > session);
    assertEquals("9", migrations(ranked).load().info().current().getVersion().toString());
    assertTrue(original.sql("SELECT to_regclass('flyway_schema_history') IS NULL").query(Boolean.class).single());
  }
}
