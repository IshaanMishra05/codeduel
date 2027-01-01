package com.codeduel.codeduel.controller;

import com.codeduel.codeduel.service.RankedJudge;
import java.security.Principal;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/arena")
public class RankedController {
  private final RankedJudge judge;

  public RankedController(RankedJudge judge) {
    this.judge = judge;
  }

  public record Submission(UUID requestId, String language, String source) {}

  @GetMapping("/languages")
  public ResponseEntity<RankedJudge.Languages> languages() {
    return ResponseEntity.ok().cacheControl(CacheControl.noStore())
        .body(new RankedJudge.Languages(judge.languages()));
  }

  @PostMapping("/practice/{id}")
  public RankedJudge.Verdict practice(
      @PathVariable long id, @RequestBody Submission submission, Principal actor) {
    return new RankedJudge.Verdict(
        judge.practice(
            id,
            actor.getName(),
            submission.requestId(),
            submission.source(),
            submission.language()));
  }

  @PostMapping("/{id}/submit")
  public RankedJudge.Verdict submit(
      @PathVariable long id, @RequestBody Submission submission, Principal actor) {
    return new RankedJudge.Verdict(
        judge.submit(
            id,
            actor.getName(),
            submission.requestId(),
            submission.source(),
            submission.language()));
  }
}
