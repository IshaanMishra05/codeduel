package com.codeduel.codeduel.controller;

import com.codeduel.codeduel.dto.request.LoginRequest;
import com.codeduel.codeduel.dto.request.RegisterRequest;
import com.codeduel.codeduel.dto.response.AuthResponse;
import com.codeduel.codeduel.dto.response.UserResponse;
import com.codeduel.codeduel.entity.User;
import com.codeduel.codeduel.service.UserService;
import jakarta.validation.Valid;
import jakarta.servlet.http.HttpServletRequest;
import com.codeduel.codeduel.service.AuthLimits;
import com.codeduel.codeduel.security.BrowserSession;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final UserService userService;

    private final AuthLimits limits;

    private final BrowserSession session;

    public AuthController(UserService userService, AuthLimits limits, BrowserSession session) {
        this.userService = userService;
        this.limits = limits;
        this.session = session;
    }

    @GetMapping("/session")
    public ResponseEntity<UserResponse> currentPlayer(
            @RequestAttribute(name = "codeduel.player", required = false) User player) {
        if (player == null) return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(userService.toUserResponse(player));
    }

    @PostMapping("/register")
    public ResponseEntity<AuthResponse> register(@Valid @RequestBody RegisterRequest request, HttpServletRequest http) {
        limits.register(http.getRemoteAddr());
        return authenticated(http, userService.register(request));
    }

    @PostMapping("/login")
    public ResponseEntity<AuthResponse> login(@Valid @RequestBody LoginRequest request, HttpServletRequest http) {
        limits.login(http.getRemoteAddr(), request.getUsername());
        return authenticated(http, userService.login(request));
    }

    private ResponseEntity<AuthResponse> authenticated(HttpServletRequest http, AuthResponse auth) {
        if (!BrowserSession.browserRequest(http)) return ResponseEntity.ok(auth);
        return ResponseEntity.ok().header(HttpHeaders.SET_COOKIE, session.create(auth.getUser().getId()))
                .body(new AuthResponse(null, auth.getUser()));
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(HttpServletRequest request) {
        if (!BrowserSession.browserRequest(request)) return ResponseEntity.status(403).build();
        return ResponseEntity.noContent().header(HttpHeaders.SET_COOKIE, session.clear(request)).build();
    }
}
