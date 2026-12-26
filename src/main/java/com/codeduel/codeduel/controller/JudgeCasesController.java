package com.codeduel.codeduel.controller;

import com.codeduel.codeduel.service.RankedJudge.Case;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/admin/judge-cases/{id}")
public class JudgeCasesController {
  private final JdbcClient db;

  public JudgeCasesController(JdbcClient db) {
    this.db = db;
  }

  @GetMapping
  public List<Case> list(@PathVariable long id) {
    return db.sql("SELECT input,expected FROM judge_cases WHERE problem_id=? ORDER BY id")
        .param(id)
        .query(Case.class)
        .list();
  }

  @PutMapping
  @Transactional
  public void replace(@PathVariable long id, @RequestBody List<Case> cases) {
    if (cases.size() > 12
        || cases.stream()
            .anyMatch(
                c ->
                    c == null
                        || c.input() == null
                        || c.expected() == null
                        || c.input().length() > 4000
                        || c.expected().length() > 4000))
      throw new ResponseStatusException(
          HttpStatus.BAD_REQUEST, "Use up to 12 cases and 4000 characters per field");
    if (db.sql("SELECT id FROM problems WHERE id=? FOR UPDATE")
        .param(id)
        .query(Long.class)
        .optional()
        .isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
    db.sql("UPDATE problems SET ranked_generator=NULL WHERE id=?").param(id).update();
    db.sql("DELETE FROM judge_cases WHERE problem_id=?").param(id).update();
    for (Case c : cases)
      db.sql("INSERT INTO judge_cases(problem_id,input,expected) VALUES (?,?,?)")
          .param(id)
          .param(c.input())
          .param(c.expected())
          .update();
  }
}
