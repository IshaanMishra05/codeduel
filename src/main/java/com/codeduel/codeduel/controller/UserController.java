package com.codeduel.codeduel.controller;

import com.codeduel.codeduel.dto.request.UserRequest;
import com.codeduel.codeduel.dto.response.UserResponse;
import com.codeduel.codeduel.service.CodeExecutionService;
import com.codeduel.codeduel.service.UserService;
import jakarta.validation.Valid;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.*;

@RestController
@RequestMapping("/api/users")
public class UserController {

    private final UserService userService;
    private final CodeExecutionService codeExecutionService;


    public UserController(UserService userService, CodeExecutionService codeExecutionService) {
        this.userService = userService;
        this.codeExecutionService = codeExecutionService;
    }

    @GetMapping
    public ResponseEntity<List<UserResponse>> getAll() {
        return ResponseEntity.ok(userService.getAll());
    }

    @GetMapping("/leaderboard")
    public ResponseEntity<List<UserService.Standing>> getLeaderboard(
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "10") int size) {
        var standings = userService.getLeaderboard(page, size);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .header("X-Has-Next-Page", Boolean.toString(standings.hasNext()))
                .body(standings.players());
    }

    @GetMapping("/{id}")
    public ResponseEntity<UserResponse> findById(@PathVariable Long id) {
        return ResponseEntity.ok(userService.getById(id));
    }

    @PostMapping
    public ResponseEntity<UserResponse> create(@Valid @RequestBody UserRequest request) {
        return ResponseEntity.ok(userService.create(request));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        userService.delete(id);
        return ResponseEntity.noContent().build();
    }
}
