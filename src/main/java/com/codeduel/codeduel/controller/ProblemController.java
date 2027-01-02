package com.codeduel.codeduel.controller;

import com.codeduel.codeduel.dto.request.ProblemRequest;
import com.codeduel.codeduel.dto.response.ProblemResponse;
import com.codeduel.codeduel.service.ProblemService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.*;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/problems")
public class ProblemController {

    private final ProblemService problemService;

    public ProblemController(ProblemService problemService) {
        this.problemService = problemService;
    }

    @GetMapping
    public ResponseEntity<List<ProblemResponse>> getAll() {
        return ResponseEntity.ok(problemService.getAllProblems());
    }

    @GetMapping("/{id}")
    public ResponseEntity<ProblemResponse> getById(@PathVariable Long id) {
        return ResponseEntity.ok(problemService.getById(id));
    }

    @PostMapping
    public ResponseEntity<ProblemResponse> create(@Valid @RequestBody ProblemRequest request) {
        return ResponseEntity.ok(problemService.create(request));
    }

    @ExceptionHandler({MethodArgumentNotValidException.class, HttpMessageNotReadableException.class})
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    public Map<String, Object> invalidProblem(Exception error) {
        // Only return constraint messages, never rejected values or parser details.
        Map<String, String> fields = new LinkedHashMap<>();
        if (error instanceof MethodArgumentNotValidException invalid) {
            for (var field : invalid.getBindingResult().getFieldErrors())
                fields.putIfAbsent(field.getField(), field.getDefaultMessage());
        }
        return Map.of("code", "INVALID_PROBLEM", "fields", fields);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<?> delete(@PathVariable Long id) {
        return switch (problemService.delete(id)) {
            case DELETED -> ResponseEntity.noContent().build();
            case NOT_FOUND -> ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of(
                    "code", "PROBLEM_NOT_FOUND", "message", "This problem no longer exists."));
            case IN_USE -> ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of(
                    "code", "PROBLEM_IN_USE",
                    "message", "A duel, match or legacy test case references this problem. It cannot be deleted. "
                            + "Create a new problem if you need a replacement."));
        };
    }
}
